use std::fs;
use std::io::{Read, Write};
use std::path::{Component, Path, PathBuf};
use chrono::Utc;
use sha2::{Digest, Sha256};
use uuid::Uuid;

use crate::integrity::{
    compute_file_sha256_sync, constant_time_sha256_eq, contains_shell_metacharacters,
    is_valid_sha256_hex, normalize_display_path, parse_and_validate_manifest_json,
    resolve_confined_path, sanitize_url_for_display, validate_safe_identifier,
    validate_safe_relative_path, verify_file_sha256_async, verify_file_sha256_sync,
};
use crate::models::{
    GameInstallationDto, LauncherError, LocalInstallationRecord, ManifestFileEntry,
    StartDesktopDownloadInput, UninstallGameInput, VerifyOrRepairInput, VerifyOrRepairResult,
};

pub const INSTALL_METADATA_FILENAME: &str = ".gamelauncher-install.json";
pub const MANIFEST_FILENAME: &str = "game.manifest.json";
const INTERNAL_CACHE_DIR: &str = ".gamelauncher-cache";
const CACHED_ARCHIVE_NAME: &str = "package.archive";
const DEFAULT_USERDATA_DIR: &str = "userdata";
/// Seuil maximal d'extraction totale d'une archive (32 Gio) contre les Zip Bombs.
const MAX_TOTAL_EXTRACTED_BYTES: u64 = 32 * 1024 * 1024 * 1024;
/// Taille maximale d'archive conservée dans le cache local de réparation hors-ligne (256 Mio).
const MAX_CACHED_REPAIR_ARCHIVE_BYTES: u64 = 256 * 1024 * 1024;

/// Détermine le répertoire racine d'installation par défaut selon l'OS hôte.
pub fn default_install_root() -> PathBuf {
    #[cfg(target_os = "windows")]
    {
        if let Some(local_app_data) = std::env::var_os("LOCALAPPDATA") {
            return PathBuf::from(local_app_data)
                .join("GameLauncher")
                .join("Games");
        }
        if let Some(user_profile) = std::env::var_os("USERPROFILE") {
            return PathBuf::from(user_profile)
                .join("AppData")
                .join("Local")
                .join("GameLauncher")
                .join("Games");
        }
        PathBuf::from(r"C:\GameLauncher\Games")
    }

    #[cfg(target_os = "macos")]
    {
        if let Some(home) = std::env::var_os("HOME") {
            return PathBuf::from(home)
                .join("Library")
                .join("Application Support")
                .join("GameLauncher")
                .join("Games");
        }
        PathBuf::from("/tmp/GameLauncher/Games")
    }

    #[cfg(all(not(target_os = "windows"), not(target_os = "macos")))]
    {
        if let Some(xdg) = std::env::var_os("XDG_DATA_HOME") {
            return PathBuf::from(xdg).join("GameLauncher").join("Games");
        }
        if let Some(home) = std::env::var_os("HOME") {
            return PathBuf::from(home)
                .join(".local")
                .join("share")
                .join("GameLauncher")
                .join("Games");
        }
        PathBuf::from("/tmp/GameLauncher/Games")
    }
}

/// Résout le dossier racine d'installation (personnalisé ou par défaut) après validation basique.
pub fn resolve_install_root(custom_root: Option<&str>) -> Result<PathBuf, LauncherError> {
    match custom_root.map(str::trim).filter(|s| !s.is_empty()) {
        Some(raw) => {
            if contains_shell_metacharacters(raw) {
                return Err(LauncherError::ShellInjection {
                    field: "installRoot".to_string(),
                });
            }
            let path = PathBuf::from(raw);
            if path.components().any(|c| matches!(c, Component::ParentDir)) {
                return Err(LauncherError::PathTraversal {
                    context: "installRoot".to_string(),
                    reason: "segment '..' interdit dans installRoot.".to_string(),
                });
            }
            Ok(path)
        }
        None => Ok(default_install_root()),
    }
}

/// Interroge l'espace disque libre réel disponible sur le volume hébergeant `target_dir`.
pub fn query_disk_free_bytes(target_dir: &Path) -> Option<u64> {
    let mut probe = target_dir.to_path_buf();
    while !probe.exists() {
        if !probe.pop() {
            break;
        }
    }

    #[cfg(windows)]
    {
        use std::os::windows::ffi::OsStrExt;

        #[link(name = "kernel32")]
        extern "system" {
            fn GetDiskFreeSpaceExW(
                lp_directory_name: *const u16,
                lp_free_bytes_available_to_caller: *mut u64,
                lp_total_number_of_bytes: *mut u64,
                lp_total_number_of_free_bytes: *mut u64,
            ) -> i32;
        }

        let wide: Vec<u16> = probe
            .as_os_str()
            .encode_wide()
            .chain(std::iter::once(0))
            .collect();
        let mut free_available: u64 = 0;
        let mut total_bytes: u64 = 0;
        let mut total_free: u64 = 0;

        // SAFETY: Appel FFI Win32 standard avec chaîne UTF-16 terminée par NUL et pointeurs valides sur la pile.
        let ok = unsafe {
            GetDiskFreeSpaceExW(
                wide.as_ptr(),
                &mut free_available,
                &mut total_bytes,
                &mut total_free,
            )
        };
        if ok != 0 {
            return Some(free_available);
        }
        None
    }

    #[cfg(not(windows))]
    {
        let output = std::process::Command::new("df")
            .arg("-Pk")
            .arg(&probe)
            .output()
            .ok()?;
        if !output.status.success() {
            return None;
        }
        let stdout = String::from_utf8_lossy(&output.stdout);
        let data_line = stdout.lines().nth(1)?;
        let available_kb: u64 = data_line.split_whitespace().nth(3)?.parse().ok()?;
        Some(available_kb.saturating_mul(1024))
    }
}

/// Valide strictement le nom brut d'une entrée ZIP contre toute attaque **Zip Slip** ou injection.
fn validate_zip_entry_relative_path(raw_name: &str) -> Result<Option<PathBuf>, LauncherError> {
    if raw_name.is_empty() {
        return Ok(None);
    }

    if raw_name.contains('\0') || contains_shell_metacharacters(raw_name) {
        return Err(LauncherError::ZipSlip {
            entry: raw_name.to_string(),
        });
    }

    if raw_name.starts_with('/')
        || raw_name.starts_with('\\')
        || raw_name.contains(':')
        || Path::new(raw_name).is_absolute()
    {
        return Err(LauncherError::ZipSlip {
            entry: raw_name.to_string(),
        });
    }

    let trimmed_dir = raw_name.trim_end_matches(['/', '\\']);
    if trimmed_dir.is_empty() {
        return Err(LauncherError::ZipSlip {
            entry: raw_name.to_string(),
        });
    }

    let mut normalized = PathBuf::new();
    for seg in trimmed_dir.split(['/', '\\']) {
        if seg.is_empty() || seg == "." || seg == ".." {
            return Err(LauncherError::ZipSlip {
                entry: raw_name.to_string(),
            });
        }

        let mut comps = Path::new(seg).components();
        match (comps.next(), comps.next()) {
            (Some(Component::Normal(os_seg)), None) => normalized.push(os_seg),
            _ => {
                return Err(LauncherError::ZipSlip {
                    entry: raw_name.to_string(),
                });
            }
        }
    }

    Ok(Some(normalized))
}

/// Extrait une archive `.zip` dans `dest_dir` avec protection stricte contre **Zip Slip**,
/// rejet des liens symboliques et calcul streaming des empreintes SHA-256 de chaque fichier extrait.
pub fn extract_zip_archive_confined(
    archive_path: &Path,
    dest_dir: &Path,
    entry_point_hint: Option<&str>,
) -> Result<Vec<ManifestFileEntry>, LauncherError> {
    fs::create_dir_all(dest_dir)?;
    let canonical_dest = fs::canonicalize(dest_dir)?;

    let archive_file = fs::File::open(archive_path)?;
    let mut archive = zip::ZipArchive::new(archive_file)?;
    let mut extracted_entries = Vec::new();
    let mut total_extracted: u64 = 0;

    for idx in 0..archive.len() {
        let mut entry = archive.by_index(idx)?;
        let raw_name = entry.name().to_string();

        // Rejet absolu des liens symboliques UNIX embarqués dans une archive ZIP
        if entry.is_symlink() {
            return Err(LauncherError::ZipSlip {
                entry: format!("{raw_name} (symlink interdit)"),
            });
        }
        if let Some(unix_mode) = entry.unix_mode() {
            if (unix_mode & 0o170000) == 0o120000 {
                return Err(LauncherError::ZipSlip {
                    entry: format!("{raw_name} (mode S_IFLNK interdit)"),
                });
            }
        }

        let Some(rel_path) = validate_zip_entry_relative_path(&raw_name)? else {
            continue;
        };

        let out_path = canonical_dest.join(&rel_path);
        if !out_path.starts_with(&canonical_dest) {
            return Err(LauncherError::ZipSlip { entry: raw_name });
        }

        if entry.is_dir() || raw_name.ends_with('/') || raw_name.ends_with('\\') {
            fs::create_dir_all(&out_path)?;
            continue;
        }

        if let Some(parent) = out_path.parent() {
            fs::create_dir_all(parent)?;
            let canonical_parent = fs::canonicalize(parent)?;
            if !canonical_parent.starts_with(&canonical_dest) {
                return Err(LauncherError::ZipSlip { entry: raw_name });
            }
        }

        let mut out_file = fs::File::create(&out_path)?;
        let mut hasher = Sha256::new();
        let mut buffer = [0u8; 64 * 1024];
        let mut file_bytes: u64 = 0;

        loop {
            let n = entry.read(&mut buffer)?;
            if n == 0 {
                break;
            }
            total_extracted = total_extracted.saturating_add(n as u64);
            if total_extracted > MAX_TOTAL_EXTRACTED_BYTES {
                return Err(LauncherError::Archive(
                    "Taille extraite maximale dépassée (protection anti-Zip-Bomb).".to_string(),
                ));
            }
            out_file.write_all(&buffer[..n])?;
            hasher.update(&buffer[..n]);
            file_bytes += n as u64;
        }
        out_file.flush()?;

        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            let rel_slash = rel_path.to_string_lossy().replace('\\', "/");
            let is_entry = entry_point_hint.is_some_and(|ep| ep == rel_slash);
            let mode = entry.unix_mode().unwrap_or(if is_entry { 0o755 } else { 0o644 });
            let final_mode = if is_entry { mode | 0o755 } else { mode & 0o777 };
            if final_mode > 0 {
                let _ = fs::set_permissions(&out_path, fs::Permissions::from_mode(final_mode));
            }
        }
        #[cfg(not(unix))]
        let _ = entry_point_hint;

        let rel_posix = rel_path
            .components()
            .map(|c| c.as_os_str().to_string_lossy().into_owned())
            .collect::<Vec<_>>()
            .join("/");

        extracted_entries.push(ManifestFileEntry {
            relative_path: rel_posix,
            size_bytes: file_bytes,
            sha256: hex::encode(hasher.finalize()),
        });
    }

    Ok(extracted_entries)
}

/// Détecte si un fichier commence par la signature magique ZIP (`PK\x03\x04` ou `PK\x05\x06`).
fn has_zip_magic_header(path: &Path) -> Result<bool, LauncherError> {
    let mut f = fs::File::open(path)?;
    let mut magic = [0u8; 4];
    let n = f.read(&mut magic)?;
    Ok(n >= 4
        && magic[0] == 0x50
        && magic[1] == 0x4B
        && ((magic[2] == 0x03 && magic[3] == 0x04) || (magic[2] == 0x05 && magic[3] == 0x06)))
}

/// Copie récursivement le contenu d'un dossier de données utilisateur préservé (`userdata/` ou `saveDataRelativePath`).
fn copy_dir_recursive_preserve_userdata(src: &Path, dst: &Path) -> Result<(), LauncherError> {
    if !src.exists() {
        return Ok(());
    }
    fs::create_dir_all(dst)?;
    for entry in fs::read_dir(src)? {
        let entry = entry?;
        let file_type = entry.file_type()?;
        if file_type.is_symlink() {
            continue;
        }
        let src_path = entry.path();
        let dst_path = dst.join(entry.file_name());
        if file_type.is_dir() {
            copy_dir_recursive_preserve_userdata(&src_path, &dst_path)?;
        } else if file_type.is_file() {
            fs::copy(&src_path, &dst_path)?;
        }
    }
    Ok(())
}

/// Lit l'enregistrement local `.gamelauncher-install.json` s'il est présent.
pub fn read_local_installation_record(install_dir: &Path) -> Option<LocalInstallationRecord> {
    let meta_path = install_dir.join(INSTALL_METADATA_FILENAME);
    let raw = fs::read_to_string(meta_path).ok()?;
    serde_json::from_str::<LocalInstallationRecord>(&raw).ok()
}

/// Écrit de manière atomique (`.tmp` + rename) l'enregistrement `.gamelauncher-install.json`.
pub fn write_local_installation_record(
    install_dir: &Path,
    record: &LocalInstallationRecord,
) -> Result<(), LauncherError> {
    let meta_path = install_dir.join(INSTALL_METADATA_FILENAME);
    let tmp_path = install_dir.join(format!("{INSTALL_METADATA_FILENAME}.tmp"));
    let serialized = serde_json::to_string_pretty(record)
        .map_err(|e| LauncherError::Io(format!("Sérialisation métadonnées : {e}")))?;

    {
        let mut f = fs::File::create(&tmp_path)?;
        f.write_all(serialized.as_bytes())?;
        f.flush()?;
        f.sync_all()?;
    }
    fs::rename(&tmp_path, &meta_path)?;
    Ok(())
}

/// Vérifie si un chemin relatif appartient à une zone de données utilisateur préservée (`userdata/` ou `saveDataRelativePath`).
fn is_preserved_userdata_file(relative_posix: &str, custom_save_rel: Option<&str>) -> bool {
    let norm = relative_posix.trim_matches('/');
    if norm == DEFAULT_USERDATA_DIR || norm.starts_with("userdata/") {
        return true;
    }
    if let Some(save_rel) = custom_save_rel.map(|s| s.trim_matches('/')) {
        if !save_rel.is_empty()
            && (norm == save_rel || norm.starts_with(&format!("{save_rel}/")))
        {
            return true;
        }
    }
    false
}

/// Installe ou met à jour de façon atomique un paquet de jeu déjà téléchargé, en :
/// 1. Vérifiant son empreinte SHA-256,
/// 2. Extrayant en zone de `.staging` avec protection Anti-Zip-Slip,
/// 3. Préservant `userdata/` et `saveDataRelativePath` de toute installation existante,
/// 4. Permutant atomiquement le dossier d'installation avec rollback automatique en cas d'erreur.
pub fn install_verified_package_sync(
    package_path: &Path,
    input: &StartDesktopDownloadInput,
    preserve_first_launch_flag: bool,
) -> Result<GameInstallationDto, LauncherError> {
    validate_safe_identifier(&input.game_id, "gameId")?;
    validate_safe_relative_path(&input.entry_point, "entryPoint")?;

    let verified_sha = verify_file_sha256_sync(package_path, &input.expected_sha256)?;
    let package_size = fs::metadata(package_path)?.len();

    let install_root = resolve_install_root(input.install_root.as_deref())?;
    fs::create_dir_all(&install_root)?;
    let canonical_root = normalize_display_path(fs::canonicalize(&install_root)?);

    let final_install_dir = canonical_root.join(&input.game_id);
    let staging_parent = canonical_root.join(".staging");
    fs::create_dir_all(&staging_parent)?;
    let staging_dir = staging_parent.join(format!("{}-{}", input.game_id, Uuid::new_v4()));

    let install_result = (|| -> Result<GameInstallationDto, LauncherError> {
        fs::create_dir_all(&staging_dir)?;

        // Extraction ZIP sécurisée (ou placement direct si fichier exécutable/script unitaire hors archive ZIP)
        let is_zip = has_zip_magic_header(package_path)?
            || package_path
                .extension()
                .and_then(|e| e.to_str())
                .is_some_and(|ext| ext.eq_ignore_ascii_case("zip"));

        let extracted_files = if is_zip {
            extract_zip_archive_confined(package_path, &staging_dir, Some(&input.entry_point))?
        } else {
            let clean_entry = validate_safe_relative_path(&input.entry_point, "entryPoint")?;
            let target_file = staging_dir.join(&clean_entry);
            if let Some(parent) = target_file.parent() {
                fs::create_dir_all(parent)?;
            }
            fs::copy(package_path, &target_file)?;
            #[cfg(unix)]
            {
                use std::os::unix::fs::PermissionsExt;
                let _ = fs::set_permissions(&target_file, fs::Permissions::from_mode(0o755));
            }
            vec![ManifestFileEntry {
                relative_path: input.entry_point.clone(),
                size_bytes: package_size,
                sha256: verified_sha.clone(),
            }]
        };

        // Si un `game.manifest.json` est présent dans l'archive, le valider immédiatement
        let mut manifest_save_rel: Option<String> = None;
        let staged_manifest_path = staging_dir.join(MANIFEST_FILENAME);
        if staged_manifest_path.exists() {
            let raw_manifest = fs::read_to_string(&staged_manifest_path)?;
            let parsed_manifest = parse_and_validate_manifest_json(&raw_manifest)?;
            manifest_save_rel = parsed_manifest.save_data_relative_path;
        }

        // Vérifie que `entryPoint` existe réellement dans le staging
        let staged_entry = resolve_confined_path(&staging_dir, &input.entry_point)?;
        if !staged_entry.exists() {
            return Err(LauncherError::RuntimeValidation(format!(
                "Point d'entrée '{}' introuvable dans l'archive extraite.",
                input.entry_point
            )));
        }

        // Lecture de l'installation existante éventuelle pour préserver `userdata/` et `saveDataRelativePath`
        let previous_record = if final_install_dir.exists() {
            read_local_installation_record(&final_install_dir)
        } else {
            None
        };

        if manifest_save_rel.is_none() {
            manifest_save_rel = previous_record
                .as_ref()
                .and_then(|r| r.save_data_relative_path.clone());
        }

        // Préservation stricte de `userdata/` et de `saveDataRelativePath`
        if final_install_dir.exists() {
            let existing_userdata = final_install_dir.join(DEFAULT_USERDATA_DIR);
            if existing_userdata.exists() {
                let staged_userdata = staging_dir.join(DEFAULT_USERDATA_DIR);
                copy_dir_recursive_preserve_userdata(&existing_userdata, &staged_userdata)?;
            }

            if let Some(ref custom_save) = manifest_save_rel {
                let clean_save = validate_safe_relative_path(custom_save, "saveDataRelativePath")?;
                if clean_save != Path::new(DEFAULT_USERDATA_DIR) {
                    let existing_custom = final_install_dir.join(&clean_save);
                    if existing_custom.exists() {
                        let staged_custom = staging_dir.join(&clean_save);
                        copy_dir_recursive_preserve_userdata(&existing_custom, &staged_custom)?;
                    }
                }
            }
        }

        // Assure la présence du sous-dossier `userdata/` confiné
        fs::create_dir_all(staging_dir.join(DEFAULT_USERDATA_DIR))?;

        // Conserve une copie locale vérifiée de l'archive (<= 256 Mio) pour permettre la réparation hors-ligne
        if package_size <= MAX_CACHED_REPAIR_ARCHIVE_BYTES {
            let cache_dir = staging_dir.join(INTERNAL_CACHE_DIR);
            fs::create_dir_all(&cache_dir)?;
            let _ = fs::copy(package_path, cache_dir.join(CACHED_ARCHIVE_NAME));
        }

        let total_installed_bytes: u64 = extracted_files
            .iter()
            .map(|f| f.size_bytes)
            .sum::<u64>()
            .max(package_size);

        let existing_inst = previous_record.as_ref().map(|r| &r.installation);
        let same_binary = existing_inst
            .is_some_and(|prev| constant_time_sha256_eq(&prev.sha256, &verified_sha));

        let first_launch_confirmed = if preserve_first_launch_flag && same_binary {
            existing_inst.is_some_and(|prev| prev.first_launch_confirmed)
        } else {
            false
        };

        let installation_id = existing_inst
            .map(|prev| prev.id.clone())
            .unwrap_or_else(|| Uuid::new_v4().to_string());

        let now_iso = Utc::now().to_rfc3339();
        let dto = GameInstallationDto {
            id: installation_id,
            game_id: input.game_id.clone(),
            game_title: input.game_title.clone(),
            cover_image_url: input.cover_image_url.clone(),
            installed_version: input.version_number.clone(),
            latest_version: input.version_number.clone(),
            update_available: false,
            platform: input.platform,
            architecture: input.architecture,
            runtime: input.runtime,
            install_path: final_install_dir.to_string_lossy().into_owned(),
            entry_point: input.entry_point.clone(),
            size_bytes: total_installed_bytes,
            sha256: verified_sha,
            first_launch_confirmed,
            installed_at: now_iso,
            last_launched_at: existing_inst.and_then(|prev| prev.last_launched_at.clone()),
        };

        let record = LocalInstallationRecord {
            installation: dto.clone(),
            build_id: input.build_id.clone(),
            save_data_relative_path: manifest_save_rel,
            files: extracted_files,
        };

        write_local_installation_record(&staging_dir, &record)?;

        // Swap atomique : `final_install_dir` -> `backup_dir`, puis `staging_dir` -> `final_install_dir`
        let backup_dir = staging_parent.join(format!("{}-backup-{}", input.game_id, Uuid::new_v4()));
        let had_existing = final_install_dir.exists();
        if had_existing {
            fs::rename(&final_install_dir, &backup_dir)?;
        }

        if let Err(swap_err) = fs::rename(&staging_dir, &final_install_dir) {
            if had_existing && backup_dir.exists() {
                let _ = fs::rename(&backup_dir, &final_install_dir);
            }
            return Err(LauncherError::Io(format!(
                "Échec de permutation atomique du dossier d'installation : {swap_err}"
            )));
        }

        if had_existing && backup_dir.exists() {
            let _ = fs::remove_dir_all(&backup_dir);
        }

        Ok(dto)
    })();

    // Nettoyage systématique du staging en cas d'échec (ex. Zip Slip détecté)
    if install_result.is_err() && staging_dir.exists() {
        let _ = fs::remove_dir_all(&staging_dir);
    }

    install_result
}

/// Liste toutes les installations locales présentes dans `install_root`.
pub fn list_local_installations_sync(
    custom_root: Option<&str>,
) -> Result<Vec<GameInstallationDto>, LauncherError> {
    let root = resolve_install_root(custom_root)?;
    if !root.exists() {
        return Ok(Vec::new());
    }

    let mut installations = Vec::new();
    for entry in fs::read_dir(&root)? {
        let entry = entry?;
        let path = entry.path();
        if !path.is_dir() {
            continue;
        }
        let dir_name = entry.file_name().to_string_lossy().into_owned();
        if dir_name.starts_with('.') {
            continue;
        }
        if let Some(mut record) = read_local_installation_record(&path) {
            let normalized = normalize_display_path(
                fs::canonicalize(&path).unwrap_or_else(|_| path.clone()),
            );
            record.installation.install_path = normalized.to_string_lossy().into_owned();
            installations.push(record.installation);
        }
    }

    installations.sort_by(|a, b| b.installed_at.cmp(&a.installed_at));
    Ok(installations)
}

/// Vérifie l'intégrité SHA-256 complète d'une installation locale et tente une réparation automatique si nécessaire.
pub async fn verify_or_repair_installation(
    input: VerifyOrRepairInput,
    http_client: &reqwest::Client,
) -> Result<VerifyOrRepairResult, LauncherError> {
    validate_safe_identifier(&input.game_id, "gameId")?;
    validate_safe_relative_path(&input.entry_point, "entryPoint")?;
    if !is_valid_sha256_hex(&input.expected_sha256) {
        return Err(LauncherError::InvalidSha256Format {
            value: input.expected_sha256,
        });
    }

    let install_dir = PathBuf::from(&input.install_path);
    if !install_dir.exists() || !install_dir.is_dir() {
        return Ok(VerifyOrRepairResult {
            valid: false,
            repaired: false,
            computed_sha256: None,
            message: Some("Dossier d'installation local introuvable.".to_string()),
        });
    }

    let expected_norm = input.expected_sha256.trim().to_ascii_lowercase();
    let check_dir = install_dir.clone();
    let check_entry = input.entry_point.clone();
    let check_expected = expected_norm.clone();

    // Contrôle d'intégrité en thread bloquant dédié pour ne pas bloquer les workers Tokio
    let integrity_outcome = tokio::task::spawn_blocking(move || {
        inspect_installation_integrity_sync(&check_dir, &check_entry, &check_expected)
    })
    .await
    .map_err(|e| LauncherError::Io(format!("Tâche de vérification interrompue : {e}")))??;

    if integrity_outcome.valid {
        return Ok(integrity_outcome);
    }

    // Tentative de réparation automatique depuis le cache local vérifié ou `downloadUrl`
    let existing_record = read_local_installation_record(&install_dir);
    let cached_archive = install_dir
        .join(INTERNAL_CACHE_DIR)
        .join(CACHED_ARCHIVE_NAME);

    let temp_repair_holder = tempfile::Builder::new()
        .prefix("gamelauncher-repair-")
        .tempdir()
        .ok();

    let mut usable_repair_package: Option<PathBuf> = None;

    if cached_archive.exists() {
        if verify_file_sha256_async(&cached_archive, &expected_norm)
            .await
            .is_ok()
        {
            if let Some(ref tmp_dir) = temp_repair_holder {
                let copy_path = tmp_dir.path().join("cached_repair.archive");
                if tokio::fs::copy(&cached_archive, &copy_path).await.is_ok() {
                    usable_repair_package = Some(copy_path);
                }
            }
        }
    }

    if usable_repair_package.is_none() {
        if let Some(ref url) = input.download_url {
            if let Some(ref tmp_dir) = temp_repair_holder {
                let dl_path = tmp_dir.path().join("downloaded_repair.archive");
                if download_repair_archive_to_file(http_client, url, &dl_path)
                    .await
                    .is_ok()
                    && verify_file_sha256_async(&dl_path, &expected_norm)
                        .await
                        .is_ok()
                {
                    usable_repair_package = Some(dl_path);
                }
            }
        }
    }

    if let Some(pkg_path) = usable_repair_package {
        let parent_root = install_dir
            .parent()
            .map(|p| p.to_string_lossy().into_owned());
        let rebuild_input = if let Some(rec) = existing_record {
            StartDesktopDownloadInput {
                game_id: input.game_id.clone(),
                build_id: rec.build_id,
                version_number: rec.installation.installed_version,
                game_title: rec.installation.game_title,
                cover_image_url: rec.installation.cover_image_url,
                download_url: input.download_url.unwrap_or_default(),
                expected_sha256: expected_norm.clone(),
                total_bytes: rec.installation.size_bytes,
                platform: rec.installation.platform,
                architecture: rec.installation.architecture,
                runtime: rec.installation.runtime,
                entry_point: input.entry_point.clone(),
                install_root: parent_root,
            }
        } else {
            StartDesktopDownloadInput {
                game_id: input.game_id.clone(),
                build_id: "repair".to_string(),
                version_number: "1.0.0".to_string(),
                game_title: input.game_id.clone(),
                cover_image_url: String::new(),
                download_url: input.download_url.unwrap_or_default(),
                expected_sha256: expected_norm.clone(),
                total_bytes: 0,
                platform: crate::runtime_manager::detect_host_platform(),
                architecture: crate::runtime_manager::detect_host_architecture(),
                runtime: crate::models::RuntimeKind::Native,
                entry_point: input.entry_point.clone(),
                install_root: parent_root,
            }
        };

        let repaired_dto = tokio::task::spawn_blocking(move || {
            install_verified_package_sync(&pkg_path, &rebuild_input, true)
        })
        .await
        .map_err(|e| LauncherError::Io(format!("Tâche de réparation interrompue : {e}")))??;

        return Ok(VerifyOrRepairResult {
            valid: true,
            repaired: true,
            computed_sha256: Some(repaired_dto.sha256),
            message: Some(
                "Fichiers altérés réparés automatiquement et revalidés par SHA-256.".to_string(),
            ),
        });
    }

    Ok(integrity_outcome)
}

fn inspect_installation_integrity_sync(
    install_dir: &Path,
    entry_point: &str,
    expected_sha256: &str,
) -> Result<VerifyOrRepairResult, LauncherError> {
    let entry_path = resolve_confined_path(install_dir, entry_point)?;
    if !entry_path.exists() {
        return Ok(VerifyOrRepairResult {
            valid: false,
            repaired: false,
            computed_sha256: None,
            message: Some(format!("Point d'entrée manquant : '{entry_point}'.")),
        });
    }

    if let Some(record) = read_local_installation_record(install_dir) {
        let save_rel = record.save_data_relative_path.as_deref();
        for f_entry in &record.files {
            if is_preserved_userdata_file(&f_entry.relative_path, save_rel) {
                continue;
            }
            let full = resolve_confined_path(install_dir, &f_entry.relative_path)?;
            if !full.exists() {
                return Ok(VerifyOrRepairResult {
                    valid: false,
                    repaired: false,
                    computed_sha256: None,
                    message: Some(format!(
                        "Fichier manquant détecté : '{}'.",
                        f_entry.relative_path
                    )),
                });
            }
            let actual_sha = compute_file_sha256_sync(&full)?;
            if !constant_time_sha256_eq(&actual_sha, &f_entry.sha256) {
                return Ok(VerifyOrRepairResult {
                    valid: false,
                    repaired: false,
                    computed_sha256: Some(actual_sha),
                    message: Some(format!(
                        "Corruption SHA-256 détectée sur '{}'.",
                        f_entry.relative_path
                    )),
                });
            }
        }

        return Ok(VerifyOrRepairResult {
            valid: true,
            repaired: false,
            computed_sha256: Some(record.installation.sha256),
            message: Some("Intégrité SHA-256 de tous les fichiers locaux validée.".to_string()),
        });
    }

    // Cas sans `.gamelauncher-install.json` : vérifie directement le fichier `entryPoint` contre `expectedSha256`
    let actual_entry_sha = compute_file_sha256_sync(&entry_path)?;
    let matches = constant_time_sha256_eq(&actual_entry_sha, expected_sha256);
    Ok(VerifyOrRepairResult {
        valid: matches,
        repaired: false,
        computed_sha256: Some(actual_entry_sha),
        message: Some(if matches {
            "Intégrité SHA-256 du point d'entrée validée.".to_string()
        } else {
            "Empreinte SHA-256 du point d'entrée non conforme.".to_string()
        }),
    })
}

async fn download_repair_archive_to_file(
    client: &reqwest::Client,
    url: &str,
    dest: &Path,
) -> Result<(), LauncherError> {
    use futures_util::StreamExt;
    use tokio::io::AsyncWriteExt;

    if !url.starts_with("http://") && !url.starts_with("https://") {
        return Err(LauncherError::Network(
            "Schéma d'URL de réparation non autorisé.".to_string(),
        ));
    }

    let response = client.get(url).send().await.map_err(|e| {
        LauncherError::Network(format!(
            "Échec de téléchargement depuis {} ({})",
            sanitize_url_for_display(url),
            e.status().map(|s| s.to_string()).unwrap_or_else(|| "erreur réseau".to_string())
        ))
    })?;

    if !response.status().is_success() {
        return Err(LauncherError::Network(format!(
            "Statut HTTP {} sur {}",
            response.status(),
            sanitize_url_for_display(url)
        )));
    }

    let mut file = tokio::fs::File::create(dest).await?;
    let mut stream = response.bytes_stream();
    while let Some(chunk) = stream.next().await {
        let bytes = chunk.map_err(|_| {
            LauncherError::Network("Flux interrompu pendant la réparation.".to_string())
        })?;
        file.write_all(&bytes).await?;
    }
    file.flush().await?;
    file.sync_all().await?;
    Ok(())
}

/// Désinstalle un jeu de manière strictement confinée à son sous-dossier dédié `<installRoot>/<gameId>`.
pub fn uninstall_game_confined(
    input: &UninstallGameInput,
    allowed_root: Option<&Path>,
) -> Result<bool, LauncherError> {
    validate_safe_identifier(&input.game_id, "gameId")?;

    if contains_shell_metacharacters(&input.install_path) {
        return Err(LauncherError::ShellInjection {
            field: "installPath".to_string(),
        });
    }

    let raw_target = PathBuf::from(input.install_path.trim());
    if raw_target
        .components()
        .any(|c| matches!(c, Component::ParentDir))
    {
        return Err(LauncherError::PathTraversal {
            context: "installPath".to_string(),
            reason: "traversée '..' interdite lors de la désinstallation.".to_string(),
        });
    }

    if !raw_target.exists() {
        return Ok(false);
    }

    let meta = fs::symlink_metadata(&raw_target)?;
    if meta.file_type().is_symlink() {
        return Err(LauncherError::PathTraversal {
            context: "installPath".to_string(),
            reason: "désinstallation d'un lien symbolique refusée.".to_string(),
        });
    }

    let canonical_target = fs::canonicalize(&raw_target)?;
    let normal_depth = canonical_target
        .components()
        .filter(|c| matches!(c, Component::Normal(_)))
        .count();

    if normal_depth < 2 {
        return Err(LauncherError::PathTraversal {
            context: "installPath".to_string(),
            reason: "refus absolu de supprimer un répertoire système ou racine.".to_string(),
        });
    }

    let leaf_matches = canonical_target
        .file_name()
        .and_then(|n| n.to_str())
        .is_some_and(|leaf| leaf.eq_ignore_ascii_case(&input.game_id));

    let metadata_matches = read_local_installation_record(&canonical_target)
        .is_some_and(|rec| rec.installation.game_id == input.game_id);

    if !leaf_matches && !metadata_matches {
        return Err(LauncherError::PathTraversal {
            context: "installPath".to_string(),
            reason: format!(
                "le dossier cible ne correspond pas au sous-dossier confiné du jeu '{}'.",
                input.game_id
            ),
        });
    }

    if let Some(root) = allowed_root {
        if root.exists() {
            let canonical_root = fs::canonicalize(root)?;
            if !canonical_target.starts_with(&canonical_root) || canonical_target == canonical_root
            {
                return Err(LauncherError::PathTraversal {
                    context: "installPath".to_string(),
                    reason: "cible de désinstallation située hors de installRoot.".to_string(),
                });
            }
        }
    }

    fs::remove_dir_all(&canonical_target)?;
    Ok(true)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::models::{CpuArchitecture, RuntimeKind, TargetPlatform};
    use zip::write::SimpleFileOptions;

    fn create_zip_bytes(entries: &[(&str, &[u8])]) -> Vec<u8> {
        let mut cursor = std::io::Cursor::new(Vec::new());
        {
            let mut zip = zip::ZipWriter::new(&mut cursor);
            let opts = SimpleFileOptions::default()
                .compression_method(zip::CompressionMethod::Deflated);
            for (name, data) in entries {
                zip.start_file(*name, opts).expect("start zip entry");
                zip.write_all(data).expect("write zip entry");
            }
            zip.finish().expect("finish zip");
        }
        cursor.into_inner()
    }

    #[test]
    fn anti_zip_slip_rejects_parent_traversal_entry() {
        let tmp = tempfile::tempdir().expect("tempdir");
        let zip_bytes = create_zip_bytes(&[
            ("index.html", b"<html>ok</html>"),
            ("../../evil.exe", b"MZ-malicious"),
        ]);
        let zip_path = tmp.path().join("malicious.zip");
        fs::write(&zip_path, &zip_bytes).expect("write malicious zip");

        let dest = tmp.path().join("install_root").join("game");
        let err = extract_zip_archive_confined(&zip_path, &dest, Some("index.html"))
            .expect_err("Zip Slip must be rejected");

        assert!(matches!(err, LauncherError::ZipSlip { .. }));
        assert!(
            !tmp.path().join("evil.exe").exists(),
            "Aucun fichier ne doit jamais s'échapper hors du dossier cible"
        );
    }

    #[test]
    fn valid_zip_install_and_userdata_preserved_across_update() {
        let tmp = tempfile::tempdir().expect("tempdir");
        let install_root = tmp.path().join("Games");

        // Installation v1.0.0
        let v1_bytes = create_zip_bytes(&[
            ("index.html", b"<html>v1.0.0</html>"),
            ("userdata/default.cfg", b"volume=50"),
        ]);
        let v1_sha = hex::encode(Sha256::digest(&v1_bytes));
        let v1_zip = tmp.path().join("v1.zip");
        fs::write(&v1_zip, &v1_bytes).expect("write v1");

        let input_v1 = StartDesktopDownloadInput {
            game_id: "cybergrid-protocol".to_string(),
            build_id: "build-v1".to_string(),
            version_number: "1.0.0".to_string(),
            game_title: "Cybergrid Protocol".to_string(),
            cover_image_url: "/assets/covers/cybergrid-protocol.png".to_string(),
            download_url: "http://127.0.0.1/v1.zip".to_string(),
            expected_sha256: v1_sha,
            total_bytes: v1_bytes.len() as u64,
            platform: TargetPlatform::Web,
            architecture: CpuArchitecture::Any,
            runtime: RuntimeKind::Web,
            entry_point: "index.html".to_string(),
            install_root: Some(install_root.to_string_lossy().into_owned()),
        };

        let dto_v1 =
            install_verified_package_sync(&v1_zip, &input_v1, false).expect("install v1");
        let game_dir = PathBuf::from(&dto_v1.install_path);
        assert_eq!(dto_v1.installed_version, "1.0.0");

        // L'utilisateur crée une sauvegarde et modifie ses préférences dans `userdata/`
        fs::write(game_dir.join("userdata/slot1.sav"), b"LEVEL=42;CREDITS=9900")
            .expect("write user save");
        fs::write(game_dir.join("userdata/default.cfg"), b"volume=95")
            .expect("customize user cfg");

        // Mise à jour v2.0.0 contenant un nouveau binaire/HTML et un `userdata/default.cfg` par défaut
        let v2_bytes = create_zip_bytes(&[
            ("index.html", b"<html>v2.0.0-updated</html>"),
            ("assets/app.js", b"console.log('v2');"),
            ("userdata/default.cfg", b"volume=10"),
        ]);
        let v2_sha = hex::encode(Sha256::digest(&v2_bytes));
        let v2_zip = tmp.path().join("v2.zip");
        fs::write(&v2_zip, &v2_bytes).expect("write v2");

        let input_v2 = StartDesktopDownloadInput {
            build_id: "build-v2".to_string(),
            version_number: "2.0.0".to_string(),
            expected_sha256: v2_sha,
            total_bytes: v2_bytes.len() as u64,
            ..input_v1
        };

        let dto_v2 =
            install_verified_package_sync(&v2_zip, &input_v2, false).expect("update v2");
        assert_eq!(dto_v2.installed_version, "2.0.0");

        // Le code du jeu est bien mis à jour en v2.0.0 ET `userdata/` de l'utilisateur est 100 % préservé !
        assert_eq!(
            fs::read_to_string(game_dir.join("index.html")).unwrap(),
            "<html>v2.0.0-updated</html>"
        );
        assert_eq!(
            fs::read_to_string(game_dir.join("userdata/slot1.sav")).unwrap(),
            "LEVEL=42;CREDITS=9900"
        );
        assert_eq!(
            fs::read_to_string(game_dir.join("userdata/default.cfg")).unwrap(),
            "volume=95"
        );
    }

    #[tokio::test]
    async fn verify_or_repair_detects_corruption_and_repairs_from_verified_cache() {
        let tmp = tempfile::tempdir().expect("tempdir");
        let install_root = tmp.path().join("Games");

        let zip_bytes = create_zip_bytes(&[
            ("index.html", b"<html>authentic-build</html>"),
            ("data/levels.json", b"{\"levels\":10}"),
        ]);
        let sha = hex::encode(Sha256::digest(&zip_bytes));
        let zip_path = tmp.path().join("pkg.zip");
        fs::write(&zip_path, &zip_bytes).expect("write pkg");

        let input = StartDesktopDownloadInput {
            game_id: "void-drift".to_string(),
            build_id: "b1".to_string(),
            version_number: "1.2.0".to_string(),
            game_title: "Void Drift".to_string(),
            cover_image_url: String::new(),
            download_url: "http://127.0.0.1/pkg.zip".to_string(),
            expected_sha256: sha.clone(),
            total_bytes: zip_bytes.len() as u64,
            platform: TargetPlatform::Web,
            architecture: CpuArchitecture::Any,
            runtime: RuntimeKind::Html5,
            entry_point: "index.html".to_string(),
            install_root: Some(install_root.to_string_lossy().into_owned()),
        };

        let dto = install_verified_package_sync(&zip_path, &input, false).expect("install");
        let game_dir = PathBuf::from(&dto.install_path);

        // Corrompt un fichier du jeu tout en conservant une sauvegarde dans `userdata/`
        fs::write(game_dir.join("userdata/highscores.json"), b"[9999]").unwrap();
        fs::write(game_dir.join("data/levels.json"), b"CORRUPTED!").unwrap();

        let client = reqwest::Client::new();
        let res = verify_or_repair_installation(
            VerifyOrRepairInput {
                game_id: "void-drift".to_string(),
                installation_id: Some(dto.id),
                install_path: dto.install_path.clone(),
                expected_sha256: sha,
                download_url: None,
                entry_point: "index.html".to_string(),
            },
            &client,
        )
        .await
        .expect("verify_or_repair");

        assert!(res.valid);
        assert!(res.repaired);
        assert_eq!(
            fs::read_to_string(game_dir.join("data/levels.json")).unwrap(),
            "{\"levels\":10}"
        );
        assert_eq!(
            fs::read_to_string(game_dir.join("userdata/highscores.json")).unwrap(),
            "[9999]"
        );
    }

    #[test]
    fn uninstall_confinement_blocks_outside_or_traversal_paths() {
        let tmp = tempfile::tempdir().expect("tempdir");
        let install_root = tmp.path().join("Games");
        let other_dir = tmp.path().join("ImportantUserDocs");
        fs::create_dir_all(&install_root).unwrap();
        fs::create_dir_all(&other_dir).unwrap();
        fs::write(other_dir.join("secret.txt"), b"keep").unwrap();

        // Tentative de supprimer `other_dir` en prétendant désinstaller `nebula-vanguard`
        let err = uninstall_game_confined(
            &UninstallGameInput {
                game_id: "nebula-vanguard".to_string(),
                installation_id: None,
                install_path: other_dir.to_string_lossy().into_owned(),
            },
            Some(&install_root),
        )
        .expect_err("Uninstall outside confined game folder must fail");

        assert!(matches!(err, LauncherError::PathTraversal { .. }));
        assert!(other_dir.join("secret.txt").exists());
    }
}
