use crate::add::{normalize_key, parse_desktop_entry, read_macos_bundle};
use crate::models::{Platform, ScanCandidate, ScanSource};
use chrono::{SecondsFormat, Utc};
use serde_json::json;
use std::fs;
use std::path::Path;
use std::time::SystemTime;

pub const DEFAULT_EXCLUSIONS: &[&str] = &[
    "System32",
    "SysWOW64",
    "WinSxS",
    "Windows",
    "$Recycle.Bin",
    "node_modules",
    ".git",
    ".svn",
    ".hg",
    "target",
    "Library/Caches",
    "/proc",
    "/sys",
    "/dev",
    "/run",
    "AppData/Local/Temp",
];

pub fn is_excluded(path: &Path, exclusions: &[String]) -> bool {
    let normalized = path
        .to_string_lossy()
        .replace('\\', "/")
        .to_ascii_lowercase();
    exclusions.iter().any(|exclusion| {
        let candidate = exclusion.replace('\\', "/").to_ascii_lowercase();
        let candidate = candidate.trim_end_matches('/');
        if candidate.is_empty() {
            return false;
        }
        if candidate.starts_with('/') {
            normalized == candidate || normalized.starts_with(&format!("{candidate}/"))
        } else {
            let candidate = candidate.trim_start_matches('/');
            normalized == candidate
                || normalized.ends_with(&format!("/{candidate}"))
                || normalized.contains(&format!("/{candidate}/"))
        }
    })
}

pub fn is_app_bundle(path: &Path) -> bool {
    path.is_dir()
        && path
            .extension()
            .and_then(|value| value.to_str())
            .map(|value| value.eq_ignore_ascii_case("app"))
            .unwrap_or(false)
}

pub fn classify_file(path: &Path, metadata: &fs::Metadata) -> Option<ScanCandidate> {
    let file_name = path.file_name()?.to_string_lossy().to_string();
    let lower = file_name.to_ascii_lowercase();
    let stem = path
        .file_stem()
        .and_then(|value| value.to_str())
        .unwrap_or("Jeu local")
        .to_string();
    let modified_at = modified_at(metadata);
    let common = |stable_key: String,
                  title: String,
                  source: ScanSource,
                  metadata_json: serde_json::Value| ScanCandidate {
        stable_key,
        title,
        path: path.to_path_buf(),
        platform: Platform::current(),
        source,
        size_bytes: metadata.len(),
        modified_at: modified_at.clone(),
        metadata: metadata_json,
    };

    if lower.starts_with("appmanifest_") && lower.ends_with(".acf") {
        if let Some((appid, name)) = parse_steam_manifest(path) {
            return Some(common(
                format!("steam:{}", normalize_key(&appid)),
                name,
                ScanSource::Steam,
                json!({ "appid": appid }),
            ));
        }
    }

    if lower.ends_with(".desktop") {
        if let Ok(entry) = parse_desktop_entry(path) {
            let program_name = Path::new(&entry.exec.program)
                .file_name()
                .and_then(|value| value.to_str())
                .unwrap_or(&entry.exec.program);
            return Some(common(
                format!(
                    "desktop:{}|{}",
                    normalize_key(&entry.name),
                    normalize_key(program_name)
                ),
                entry.name.clone(),
                ScanSource::DesktopEntry,
                json!({
                    "categories": entry.categories,
                    "publisher": entry.publisher,
                    "icon": entry.icon,
                    "terminal": entry.terminal,
                }),
            ));
        }
        return None;
    }

    if lower.ends_with(".lnk") {
        return Some(common(
            format!("windows:{}", normalize_key(&stem)),
            stem.clone(),
            ScanSource::WindowsShortcut,
            json!({ "shortcut": true }),
        ));
    }

    if lower.ends_with(".appimage") {
        return Some(common(
            format!("appimage:{}", normalize_key(&stem)),
            stem.clone(),
            ScanSource::Generic,
            json!({ "appimage": true }),
        ));
    }

    if lower.ends_with(".url") || lower.ends_with(".webloc") {
        return Some(common(
            format!("url:{}", normalize_key(&stem)),
            stem.clone(),
            ScanSource::Generic,
            json!({ "url": true }),
        ));
    }

    if lower.ends_with(".exe") {
        let uninstall = lower.contains("unins") || lower.contains("uninstall");
        let engine = engine_hint(path);
        let source = if uninstall {
            ScanSource::UninstallEntry
        } else {
            engine.unwrap_or(ScanSource::Generic)
        };
        return Some(common(
            format!("exe:{}", normalize_key(&stem)),
            stem.clone(),
            source,
            json!({
                "uninstall": uninstall,
                "engine": engine.map(ScanSource::as_str),
            }),
        ));
    }

    None
}

pub fn classify_dir(path: &Path) -> Option<ScanCandidate> {
    if !is_app_bundle(path) {
        return None;
    }
    let metadata = fs::metadata(path).ok()?;
    let (name, bundle_id) = read_macos_bundle(path).unwrap_or_else(|| {
        let fallback = path
            .file_stem()
            .and_then(|value| value.to_str())
            .unwrap_or("Application macOS")
            .to_string();
        (
            fallback.clone(),
            format!("unknown.{}", normalize_key(&fallback)),
        )
    });
    Some(ScanCandidate {
        stable_key: format!("macos:{}", normalize_key(&bundle_id)),
        title: name,
        path: path.to_path_buf(),
        platform: Platform::current(),
        source: ScanSource::MacApp,
        size_bytes: 0,
        modified_at: modified_at(&metadata),
        metadata: json!({ "bundle_id": bundle_id }),
    })
}

fn modified_at(metadata: &fs::Metadata) -> Option<String> {
    metadata.modified().ok().map(|value| into_rfc3339(value))
}

fn into_rfc3339(value: SystemTime) -> String {
    let datetime: chrono::DateTime<Utc> = value.into();
    datetime.to_rfc3339_opts(SecondsFormat::Secs, true)
}

fn parse_steam_manifest(path: &Path) -> Option<(String, String)> {
    let text = fs::read_to_string(path).ok()?;
    let mut appid = None;
    let mut name = None;
    for line in text.lines().take(400) {
        let parts: Vec<&str> = line.split('"').collect();
        if parts.len() >= 4 && parts[1].eq_ignore_ascii_case("appid") {
            appid = Some(parts[3].trim().to_string());
        } else if parts.len() >= 4 && parts[1].eq_ignore_ascii_case("name") {
            name = Some(parts[3].trim().to_string());
        }
    }
    Some((appid?, name?))
}

fn engine_hint(path: &Path) -> Option<ScanSource> {
    let mut current = path.parent();
    for _ in 0..4 {
        let dir = current?;
        let Ok(entries) = fs::read_dir(dir) else {
            current = dir.parent();
            continue;
        };
        let mut has_unity = false;
        let mut has_godot = false;
        let mut has_unreal = false;
        for entry in entries.flatten() {
            let name = entry.file_name().to_string_lossy().to_ascii_lowercase();
            if name == "unityplayer.dll" || name == "gameassembly.dll" {
                has_unity = true;
            }
            if name.ends_with(".pck") {
                has_godot = true;
            }
            if name.ends_with(".uproject") || name == "binaries" || name == "content" {
                has_unreal = true;
            }
        }
        if has_unity {
            return Some(ScanSource::Unity);
        }
        if has_godot {
            return Some(ScanSource::Godot);
        }
        if has_unreal {
            return Some(ScanSource::Unreal);
        }
        current = dir.parent();
    }
    None
}
