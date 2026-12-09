use crate::db::{now, Database};
use crate::error::{CoreError, CoreResult};
use crate::models::{
    AddGameInput, AddGameResult, Game, LaunchKind, LaunchTarget, LaunchTargetInfo, Platform,
};
use serde_json::json;
use sha2::{Digest, Sha256};
use std::fs;
use std::path::{Path, PathBuf};
use std::time::UNIX_EPOCH;

#[derive(Debug, Clone)]
pub struct ExecSpec {
    pub program: String,
    pub args: Vec<String>,
}

#[derive(Debug, Clone)]
pub struct DesktopEntry {
    pub name: String,
    pub exec: ExecSpec,
    pub path: Option<PathBuf>,
    pub icon: Option<String>,
    pub terminal: bool,
    pub categories: Vec<String>,
    pub publisher: Option<String>,
}

pub fn add_game(db: &mut Database, input: AddGameInput) -> CoreResult<AddGameResult> {
    let info = inspect_launch_target(&input.path)?;
    if info.kind == LaunchKind::Script && !input.allow_scripts {
        return Err(CoreError::InvalidTarget(
            "les scripts .sh exigent une confirmation explicite (allow_scripts)".into(),
        ));
    }

    let game_id = uuid::Uuid::new_v4().to_string();
    let target_id = uuid::Uuid::new_v4().to_string();
    let timestamp = now();
    let title = input.title.unwrap_or_else(|| info.title.clone());
    let platform = input.platform.unwrap_or(info.platform);
    let canonical = info.canonical_path.to_string_lossy().to_string();

    if !input.allow_duplicate {
        if let Some(existing) =
            db.find_duplicate(&canonical, &info.fingerprint, &info.stable_key)?
        {
            return Err(CoreError::Duplicate {
                existing_id: existing,
            });
        }
    }

    let args = if input.args.is_empty() {
        info.args.clone()
    } else {
        input.args
    };
    let workdir = input
        .workdir
        .or_else(|| info.workdir.clone())
        .map(|path| path.to_string_lossy().to_string());

    let game = Game {
        id: game_id.clone(),
        title,
        platform,
        device_id: db.device_id()?,
        favorite: false,
        added_at: timestamp.clone(),
        updated_at: timestamp.clone(),
        deleted_at: None,
        last_launched_at: None,
        playtime_seconds: 0,
        cover_id: None,
        fingerprint: Some(info.fingerprint.clone()),
        metadata: json!({
            "source": info.kind.as_str(),
            "stable_key": info.stable_key,
        }),
    };

    let target = LaunchTarget {
        id: target_id,
        game_id: game_id.clone(),
        kind: info.kind,
        path: canonical,
        args,
        workdir,
        fingerprint: Some(info.fingerprint),
        created_at: timestamp,
    };

    db.insert_game(&game, &target)?;
    crate::sync::enqueue_game_upsert(db, &game)?;
    Ok(AddGameResult { game, target })
}

pub fn inspect_launch_target(path: &Path) -> CoreResult<LaunchTargetInfo> {
    let canonical = path.canonicalize().map_err(|_| {
        CoreError::InvalidTarget(format!("chemin introuvable : {}", path.display()))
    })?;
    let metadata = fs::metadata(&canonical)?;
    let extension = canonical
        .extension()
        .and_then(|value| value.to_str())
        .unwrap_or("")
        .to_ascii_lowercase();
    let stem = title_from_path(&canonical);
    let platform = Platform::current();

    match extension.as_str() {
        "desktop" => {
            if !metadata.is_file() {
                return Err(CoreError::InvalidTarget(
                    "un fichier .desktop doit être un fichier".into(),
                ));
            }
            let entry = parse_desktop_entry(&canonical)?;
            let program_name = Path::new(&entry.exec.program)
                .file_name()
                .and_then(|value| value.to_str())
                .unwrap_or(&entry.exec.program);
            let stable_key = format!(
                "desktop:{}|{}",
                normalize_key(&entry.name),
                normalize_key(program_name)
            );
            let workdir = entry.path.clone();
            let fingerprint = fingerprint_for(&canonical, &metadata, Some(&stable_key))?;
            Ok(LaunchTargetInfo {
                canonical_path: canonical,
                kind: LaunchKind::DesktopEntry,
                title: entry.name.clone(),
                args: entry.exec.args.clone(),
                workdir,
                icon_path: entry.icon.clone(),
                fingerprint,
                stable_key,
                platform,
            })
        }
        "lnk" => {
            #[cfg(windows)]
            {
                let fingerprint = fingerprint_for(&canonical, &metadata, Some(&stem))?;
                Ok(LaunchTargetInfo {
                    canonical_path: canonical.clone(),
                    kind: LaunchKind::WindowsShortcut,
                    title: stem.clone(),
                    args: Vec::new(),
                    workdir: canonical.parent().map(Path::to_path_buf),
                    icon_path: None,
                    fingerprint,
                    stable_key: format!("windows:{}", normalize_key(&stem)),
                    platform,
                })
            }
            #[cfg(not(windows))]
            {
                let _ = (metadata, stem);
                Err(CoreError::UnsupportedPlatform(
                    "la résolution des raccourcis .lnk nécessite Windows".into(),
                ))
            }
        }
        "app" => {
            #[cfg(target_os = "macos")]
            {
                if !metadata.is_dir() {
                    return Err(CoreError::InvalidTarget(
                        "un .app doit être un dossier".into(),
                    ));
                }
                let (bundle_name, bundle_id) = read_macos_bundle(&canonical)
                    .unwrap_or((stem.clone(), format!("unknown.{}", normalize_key(&stem))));
                let fingerprint = fingerprint_for(&canonical, &metadata, Some(&bundle_id))?;
                Ok(LaunchTargetInfo {
                    canonical_path: canonical.clone(),
                    kind: LaunchKind::MacApp,
                    title: bundle_name,
                    args: Vec::new(),
                    workdir: canonical.parent().map(Path::to_path_buf),
                    icon_path: None,
                    fingerprint,
                    stable_key: format!("macos:{}", normalize_key(&bundle_id)),
                    platform,
                })
            }
            #[cfg(not(target_os = "macos"))]
            {
                let _ = (metadata, stem);
                Err(CoreError::UnsupportedPlatform(
                    "les bundles .app nécessitent macOS".into(),
                ))
            }
        }
        "exe" => {
            #[cfg(windows)]
            {
                let fingerprint = fingerprint_for(&canonical, &metadata, Some(&stem))?;
                Ok(LaunchTargetInfo {
                    canonical_path: canonical.clone(),
                    kind: LaunchKind::Executable,
                    title: stem.clone(),
                    args: Vec::new(),
                    workdir: canonical.parent().map(Path::to_path_buf),
                    icon_path: None,
                    fingerprint,
                    stable_key: format!("exe:{}", normalize_key(&stem)),
                    platform,
                })
            }
            #[cfg(not(windows))]
            {
                let _ = (metadata, stem);
                Err(CoreError::UnsupportedPlatform(
                    "les exécutables Windows .exe ne se lancent pas directement sur cet OS".into(),
                ))
            }
        }
        "appimage" => {
            if !metadata.is_file() {
                return Err(CoreError::InvalidTarget("AppImage invalide".into()));
            }
            check_executable(&canonical, &metadata)?;
            let fingerprint = fingerprint_for(&canonical, &metadata, Some(&stem))?;
            Ok(LaunchTargetInfo {
                canonical_path: canonical.clone(),
                kind: LaunchKind::Executable,
                title: stem.clone(),
                args: Vec::new(),
                workdir: canonical.parent().map(Path::to_path_buf),
                icon_path: None,
                fingerprint,
                stable_key: format!("appimage:{}", normalize_key(&stem)),
                platform,
            })
        }
        "sh" => {
            if !metadata.is_file() {
                return Err(CoreError::InvalidTarget("script invalide".into()));
            }
            let fingerprint = fingerprint_for(&canonical, &metadata, Some(&stem))?;
            Ok(LaunchTargetInfo {
                canonical_path: canonical.clone(),
                kind: LaunchKind::Script,
                title: stem.clone(),
                args: Vec::new(),
                workdir: canonical.parent().map(Path::to_path_buf),
                icon_path: None,
                fingerprint,
                stable_key: format!("script:{}", normalize_key(&stem)),
                platform,
            })
        }
        "url" | "webloc" => {
            let fingerprint = fingerprint_for(&canonical, &metadata, Some(&stem))?;
            Ok(LaunchTargetInfo {
                canonical_path: canonical.clone(),
                kind: LaunchKind::Url,
                title: stem.clone(),
                args: Vec::new(),
                workdir: None,
                icon_path: None,
                fingerprint,
                stable_key: format!("url:{}", normalize_key(&stem)),
                platform,
            })
        }
        _ => {
            if !metadata.is_file() {
                return Err(CoreError::InvalidTarget(
                    "la cible doit être un exécutable ou un raccourci natif".into(),
                ));
            }
            check_executable(&canonical, &metadata)?;
            let fingerprint = fingerprint_for(&canonical, &metadata, Some(&stem))?;
            Ok(LaunchTargetInfo {
                canonical_path: canonical.clone(),
                kind: LaunchKind::Executable,
                title: stem.clone(),
                args: Vec::new(),
                workdir: canonical.parent().map(Path::to_path_buf),
                icon_path: None,
                fingerprint,
                stable_key: format!("exe:{}", normalize_key(&stem)),
                platform,
            })
        }
    }
}

pub fn parse_desktop_entry(path: &Path) -> CoreResult<DesktopEntry> {
    let text = fs::read_to_string(path)?;
    let mut in_entry = false;
    let mut values: std::collections::HashMap<String, String> = std::collections::HashMap::new();

    for raw_line in text.lines() {
        let line = raw_line.trim();
        if line.is_empty() || line.starts_with('#') {
            continue;
        }
        if line.starts_with('[') && line.ends_with(']') {
            in_entry = line == "[Desktop Entry]";
            continue;
        }
        if !in_entry {
            continue;
        }
        if let Some((key, value)) = line.split_once('=') {
            values.insert(key.trim().to_string(), unescape_desktop_value(value.trim()));
        }
    }

    let name = values
        .get("Name")
        .filter(|value| !value.trim().is_empty())
        .cloned()
        .or_else(|| values.get("GenericName").cloned())
        .ok_or_else(|| CoreError::InvalidTarget("le .desktop n'a pas de Name".into()))?;
    let exec_raw = values
        .get("Exec")
        .ok_or_else(|| CoreError::InvalidTarget("le .desktop n'a pas de Exec".into()))?;
    let exec = parse_exec(exec_raw)?;
    let workdir = values
        .get("Path")
        .filter(|value| !value.is_empty())
        .map(|value| {
            let configured = PathBuf::from(value);
            if configured.is_absolute() {
                configured
            } else {
                path.parent()
                    .unwrap_or_else(|| Path::new("."))
                    .join(configured)
            }
        });
    let categories = values
        .get("Categories")
        .map(|value| {
            value
                .split(';')
                .map(str::trim)
                .filter(|item| !item.is_empty())
                .map(str::to_string)
                .collect()
        })
        .unwrap_or_default();

    Ok(DesktopEntry {
        name,
        exec,
        path: workdir,
        icon: values.get("Icon").cloned(),
        terminal: values
            .get("Terminal")
            .map(|value| value.eq_ignore_ascii_case("true"))
            .unwrap_or(false),
        categories,
        publisher: values.get("X-GameLauncher-Publisher").cloned(),
    })
}

pub fn parse_exec(raw: &str) -> CoreResult<ExecSpec> {
    let mut tokens = tokenize_exec(raw);
    if tokens.is_empty() {
        return Err(CoreError::InvalidTarget("Exec vide".into()));
    }

    if tokens[0] == "env" {
        tokens.remove(0);
        while tokens
            .first()
            .map(|token| is_env_assignment(token))
            .unwrap_or(false)
        {
            tokens.remove(0);
        }
    }

    if tokens.is_empty() {
        return Err(CoreError::InvalidTarget(
            "Exec ne contient aucune commande".into(),
        ));
    }

    let program = tokens.remove(0);
    let program_name = Path::new(&program)
        .file_name()
        .and_then(|value| value.to_str())
        .unwrap_or(&program)
        .to_ascii_lowercase();
    if matches!(
        program_name.as_str(),
        "sh" | "bash"
            | "zsh"
            | "dash"
            | "fish"
            | "cmd"
            | "cmd.exe"
            | "powershell"
            | "powershell.exe"
            | "pwsh"
            | "python"
            | "python3"
            | "perl"
            | "ruby"
    ) {
        return Err(CoreError::InvalidTarget(
            "les interpréteurs shell/script ne sont pas autorisés ; ciblez directement l'exécutable du jeu"
                .into(),
        ));
    }

    let args = tokens
        .into_iter()
        .filter_map(|token| strip_field_code(&token))
        .collect();

    Ok(ExecSpec { program, args })
}

fn tokenize_exec(raw: &str) -> Vec<String> {
    let mut tokens = Vec::new();
    let mut current = String::new();
    let mut quote: Option<char> = None;
    let mut chars = raw.chars().peekable();

    while let Some(c) = chars.next() {
        match c {
            '\\' => {
                if let Some(next) = chars.next() {
                    current.push(next);
                }
            }
            '"' | '\'' => {
                if quote == Some(c) {
                    quote = None;
                } else if quote.is_none() {
                    quote = Some(c);
                } else {
                    current.push(c);
                }
            }
            c if c.is_whitespace() && quote.is_none() => {
                if !current.is_empty() {
                    tokens.push(std::mem::take(&mut current));
                }
            }
            _ => current.push(c),
        }
    }

    if !current.is_empty() {
        tokens.push(current);
    }
    tokens
}

fn strip_field_code(token: &str) -> Option<String> {
    if let Some(rest) = token.strip_prefix('%') {
        if rest.len() == 1 {
            return match rest {
                "f" | "F" | "u" | "U" | "d" | "D" | "n" | "N" | "i" | "c" | "k" | "v" | "m" => None,
                "%" => Some("%".to_string()),
                _ => Some(token.to_string()),
            };
        }
    }
    Some(token.to_string())
}

fn is_env_assignment(token: &str) -> bool {
    let Some((key, _)) = token.split_once('=') else {
        return false;
    };
    !key.is_empty()
        && key.chars().all(|c| c.is_ascii_alphanumeric() || c == '_')
        && key
            .chars()
            .next()
            .map(|c| c.is_ascii_alphabetic() || c == '_')
            .unwrap_or(false)
}

fn unescape_desktop_value(value: &str) -> String {
    value
        .replace("\\s", " ")
        .replace("\\n", "\n")
        .replace("\\t", "\t")
        .replace("\\r", "\r")
        .replace("\\\\", "\\")
}

fn check_executable(path: &Path, metadata: &fs::Metadata) -> CoreResult<()> {
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        if metadata.permissions().mode() & 0o111 == 0 {
            return Err(CoreError::InvalidTarget(format!(
                "{} n'est pas exécutable (chmod +x requis)",
                path.display()
            )));
        }
    }
    #[cfg(not(unix))]
    {
        let _ = (path, metadata);
    }
    Ok(())
}

fn fingerprint_for(
    path: &Path,
    metadata: &fs::Metadata,
    extra: Option<&str>,
) -> CoreResult<String> {
    let modified = metadata
        .modified()
        .ok()
        .and_then(|value| value.duration_since(UNIX_EPOCH).ok())
        .map(|value| value.as_secs())
        .unwrap_or(0);
    let mut hasher = Sha256::new();
    hasher.update(path.to_string_lossy().as_bytes());
    hasher.update(metadata.len().to_le_bytes());
    hasher.update(modified.to_le_bytes());
    if let Some(extra) = extra {
        hasher.update(extra.as_bytes());
    }
    Ok(format!("{:x}", hasher.finalize()))
}

fn title_from_path(path: &Path) -> String {
    path.file_stem()
        .and_then(|value| value.to_str())
        .or_else(|| path.file_name().and_then(|value| value.to_str()))
        .unwrap_or("Jeu local")
        .to_string()
}

pub fn normalize_key(value: &str) -> String {
    let mut normalized = String::new();
    let mut last_was_dash = false;
    for character in value.trim().to_lowercase().chars() {
        if character.is_alphanumeric() {
            normalized.push(character);
            last_was_dash = false;
        } else if !normalized.is_empty() && !last_was_dash {
            normalized.push('-');
            last_was_dash = true;
        }
    }
    while normalized.ends_with('-') {
        normalized.pop();
    }
    normalized
}

pub fn read_macos_bundle(path: &Path) -> Option<(String, String)> {
    let info = path.join("Contents/Info.plist");
    let text = fs::read_to_string(info).ok()?;
    let name = plist_value(&text, "CFBundleName")
        .or_else(|| plist_value(&text, "CFBundleExecutable"))
        .unwrap_or_else(|| title_from_path(path));
    let bundle_id = plist_value(&text, "CFBundleIdentifier")
        .unwrap_or_else(|| format!("unknown.{}", normalize_key(&name)));
    Some((name, bundle_id))
}

fn plist_value(text: &str, key: &str) -> Option<String> {
    let marker = format!("<key>{key}</key>");
    let start = text.find(&marker)? + marker.len();
    let rest = &text[start..];
    let string_start = rest.find("<string>")? + "<string>".len();
    let rest = &rest[string_start..];
    let string_end = rest.find("</string>")?;
    Some(rest[..string_end].trim().to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_desktop_exec_and_strips_field_codes() {
        let spec = parse_exec(r#""/opt/My Game/game" --fullscreen %U"#).unwrap();
        assert_eq!(spec.program, "/opt/My Game/game");
        assert_eq!(spec.args, vec!["--fullscreen"]);
    }

    #[test]
    fn rejects_shell_wrappers() {
        assert!(matches!(
            parse_exec(r#"sh -c "touch /tmp/pwned""#),
            Err(CoreError::InvalidTarget(_))
        ));
    }

    #[test]
    fn normalizes_stable_keys() {
        assert_eq!(normalize_key("My Game: Deluxe!"), "my-game-deluxe");
    }
}
