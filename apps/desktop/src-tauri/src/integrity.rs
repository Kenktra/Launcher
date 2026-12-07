use std::io::Read;
use std::path::{Component, Path, PathBuf};
use sha2::{Digest, Sha256};
use tokio::io::AsyncReadExt;

use crate::models::{GameManifest, LauncherError};

/// Taille du tampon de lecture streaming SHA-256 (64 Kio, empreinte mémoire O(1)).
const STREAM_HASH_BUFFER_SIZE: usize = 64 * 1024;

/// Métacaractères d'injection shell formellement interdits dans les chemins, points d'entrée et arguments.
pub const FORBIDDEN_SHELL_CHARS: &[char] = &[';', '&', '|', '`', '$', '<', '>', '\r', '\n', '\0'];

/// Détecte la présence de métacaractères shell interdits.
pub fn contains_shell_metacharacters(value: &str) -> bool {
    value.chars().any(|c| FORBIDDEN_SHELL_CHARS.contains(&c))
}

/// Vérifie qu'une chaîne correspond à une empreinte SHA-256 hexadécimale de 64 caractères.
pub fn is_valid_sha256_hex(value: &str) -> bool {
    let trimmed = value.trim();
    trimmed.len() == 64 && trimmed.bytes().all(|b| b.is_ascii_hexdigit())
}

/// Comparaison en temps constant de deux empreintes hexadécimales SHA-256 (insensible à la casse).
pub fn constant_time_sha256_eq(actual_hex: &str, expected_hex: &str) -> bool {
    let a = actual_hex.trim().as_bytes();
    let b = expected_hex.trim().as_bytes();
    if a.len() != 64 || b.len() != 64 {
        return false;
    }

    let mut diff: u8 = 0;
    for i in 0..64 {
        let ca = a[i].to_ascii_lowercase();
        let cb = b[i].to_ascii_lowercase();
        diff |= ca ^ cb;
    }
    diff == 0
}

/// Calcule l'empreinte SHA-256 d'un fichier en streaming asynchrone (Tokio) sans charger le fichier complet en RAM.
pub async fn compute_file_sha256_async(path: &Path) -> Result<String, LauncherError> {
    let mut file = tokio::fs::File::open(path).await?;
    let mut hasher = Sha256::new();
    let mut buffer = vec![0u8; STREAM_HASH_BUFFER_SIZE];

    loop {
        let read_count = file.read(&mut buffer).await?;
        if read_count == 0 {
            break;
        }
        hasher.update(&buffer[..read_count]);
    }

    Ok(hex::encode(hasher.finalize()))
}

/// Calcule l'empreinte SHA-256 d'un fichier en streaming synchrone (pour les tâches `spawn_blocking` / extraction).
pub fn compute_file_sha256_sync(path: &Path) -> Result<String, LauncherError> {
    let mut file = std::fs::File::open(path)?;
    let mut hasher = Sha256::new();
    let mut buffer = [0u8; STREAM_HASH_BUFFER_SIZE];

    loop {
        let read_count = file.read(&mut buffer)?;
        if read_count == 0 {
            break;
        }
        hasher.update(&buffer[..read_count]);
    }

    Ok(hex::encode(hasher.finalize()))
}

/// Vérifie en streaming asynchrone que l'empreinte SHA-256 d'un fichier correspond à la valeur attendue.
pub async fn verify_file_sha256_async(
    path: &Path,
    expected_sha256: &str,
) -> Result<String, LauncherError> {
    let expected_norm = expected_sha256.trim().to_ascii_lowercase();
    if !is_valid_sha256_hex(&expected_norm) {
        return Err(LauncherError::InvalidSha256Format {
            value: expected_sha256.to_string(),
        });
    }

    let actual = compute_file_sha256_async(path).await?;
    if !constant_time_sha256_eq(&actual, &expected_norm) {
        return Err(LauncherError::HashMismatch {
            expected: expected_norm,
            actual,
        });
    }

    Ok(actual)
}

/// Vérifie en streaming synchrone que l'empreinte SHA-256 d'un fichier correspond à la valeur attendue.
pub fn verify_file_sha256_sync(
    path: &Path,
    expected_sha256: &str,
) -> Result<String, LauncherError> {
    let expected_norm = expected_sha256.trim().to_ascii_lowercase();
    if !is_valid_sha256_hex(&expected_norm) {
        return Err(LauncherError::InvalidSha256Format {
            value: expected_sha256.to_string(),
        });
    }

    let actual = compute_file_sha256_sync(path)?;
    if !constant_time_sha256_eq(&actual, &expected_norm) {
        return Err(LauncherError::HashMismatch {
            expected: expected_norm,
            actual,
        });
    }

    Ok(actual)
}

/// Valide un identifiant sûr (`gameId`, `buildId`, `taskId`) : `[A-Za-z0-9_-]{1,64}`.
pub fn validate_safe_identifier(value: &str, field_name: &str) -> Result<(), LauncherError> {
    let trimmed = value.trim();
    if trimmed.is_empty() || trimmed.len() > 64 {
        return Err(LauncherError::PathTraversal {
            context: field_name.to_string(),
            reason: "identifiant vide ou dépassant 64 caractères.".to_string(),
        });
    }

    if contains_shell_metacharacters(trimmed) {
        return Err(LauncherError::ShellInjection {
            field: field_name.to_string(),
        });
    }

    if !trimmed
        .bytes()
        .all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_')
    {
        return Err(LauncherError::PathTraversal {
            context: field_name.to_string(),
            reason: format!(
                "caractères non autorisés dans '{trimmed}' (attendu [A-Za-z0-9_-])."
            ),
        });
    }

    Ok(())
}

/// Valide strictement un chemin relatif interne à un dossier de jeu :
/// - interdit les métacaractères shell (`;`, `&`, `|`, `` ` ``, `$`, `<`, `>`)
/// - interdit les chemins absolus, lecteurs Windows (`:`), antislashs (`\`) et traversées (`..`, `.`)
pub fn validate_safe_relative_path(
    raw_path: &str,
    field_name: &str,
) -> Result<PathBuf, LauncherError> {
    if raw_path.trim().is_empty() {
        return Err(LauncherError::PathTraversal {
            context: field_name.to_string(),
            reason: "chemin vide.".to_string(),
        });
    }

    if raw_path.len() > 260 {
        return Err(LauncherError::PathTraversal {
            context: field_name.to_string(),
            reason: "chemin supérieur à 260 caractères.".to_string(),
        });
    }

    if contains_shell_metacharacters(raw_path) {
        return Err(LauncherError::ShellInjection {
            field: field_name.to_string(),
        });
    }

    if raw_path.contains(':') || raw_path.contains('\\') {
        return Err(LauncherError::PathTraversal {
            context: field_name.to_string(),
            reason: "séparateur Windows '\\' ou préfixe de lecteur ':' interdit.".to_string(),
        });
    }

    if raw_path.starts_with('/') || Path::new(raw_path).is_absolute() {
        return Err(LauncherError::PathTraversal {
            context: field_name.to_string(),
            reason: "chemin absolu interdit.".to_string(),
        });
    }

    let mut clean = PathBuf::new();
    for segment in raw_path.split('/') {
        if segment.is_empty() || segment == "." || segment == ".." {
            return Err(LauncherError::PathTraversal {
                context: field_name.to_string(),
                reason: "traversée de répertoire ('..', '.' ou segment vide) détectée.".to_string(),
            });
        }

        let seg_path = Path::new(segment);
        let mut components = seg_path.components();
        match (components.next(), components.next()) {
            (Some(Component::Normal(part)), None) => clean.push(part),
            _ => {
                return Err(LauncherError::PathTraversal {
                    context: field_name.to_string(),
                    reason: format!("segment de chemin invalide : '{segment}'."),
                });
            }
        }
    }

    if clean.as_os_str().is_empty() {
        return Err(LauncherError::PathTraversal {
            context: field_name.to_string(),
            reason: "aucun segment valide dans le chemin.".to_string(),
        });
    }

    Ok(clean)
}

/// Valide une liste d'arguments de ligne de commande (aucun métacaractère shell autorisé).
pub fn validate_safe_arguments(args: &[String], field_name: &str) -> Result<(), LauncherError> {
    if args.len() > 16 {
        return Err(LauncherError::ManifestInvalid(format!(
            "{field_name} dépasse la limite maximale de 16 arguments."
        )));
    }

    for (idx, arg) in args.iter().enumerate() {
        if arg.is_empty() || arg.len() > 128 {
            return Err(LauncherError::ManifestInvalid(format!(
                "{field_name}[{idx}] doit contenir entre 1 et 128 caractères."
            )));
        }
        if contains_shell_metacharacters(arg) {
            return Err(LauncherError::ShellInjection {
                field: format!("{field_name}[{idx}]"),
            });
        }
    }

    Ok(())
}

/// Supprime le préfixe Windows `\\?\` après vérification canonique afin de préserver la compatibilité des runtimes tiers.
pub fn normalize_display_path(path: PathBuf) -> PathBuf {
    #[cfg(windows)]
    {
        if let Some(s) = path.to_str() {
            if let Some(stripped) = s.strip_prefix(r"\\?\") {
                if !stripped.starts_with(r"UNC\") && stripped.len() < 240 {
                    return PathBuf::from(stripped);
                }
            }
        }
    }
    path
}

/// Résout un chemin relatif strictement confiné à l'intérieur de `base_dir` (bloque `..` et l'évasion par lien symbolique).
pub fn resolve_confined_path(
    base_dir: &Path,
    relative_path: &str,
) -> Result<PathBuf, LauncherError> {
    let clean_rel = validate_safe_relative_path(relative_path, "relativePath")?;

    let canonical_base = std::fs::canonicalize(base_dir).map_err(|_| LauncherError::PathTraversal {
        context: "baseDir".to_string(),
        reason: "répertoire racine d'installation introuvable ou inaccessible.".to_string(),
    })?;

    let candidate = canonical_base.join(&clean_rel);

    // Vérifie chaque ancêtre existant afin de bloquer toute évasion via symlink intermédiaire
    let mut probe = canonical_base.clone();
    for component in clean_rel.components() {
        probe.push(component.as_os_str());
        if probe.exists() || probe.symlink_metadata().is_ok() {
            let meta = probe.symlink_metadata()?;
            if meta.file_type().is_symlink() {
                return Err(LauncherError::PathTraversal {
                    context: relative_path.to_string(),
                    reason: "lien symbolique interdit à l'intérieur du dossier d'installation."
                        .to_string(),
                });
            }
            let resolved_probe = std::fs::canonicalize(&probe)?;
            if !resolved_probe.starts_with(&canonical_base) {
                return Err(LauncherError::PathTraversal {
                    context: relative_path.to_string(),
                    reason: "évasion hors du répertoire confiné détectée.".to_string(),
                });
            }
        }
    }

    if !candidate.starts_with(&canonical_base) {
        return Err(LauncherError::PathTraversal {
            context: relative_path.to_string(),
            reason: "chemin résolu hors du périmètre autorisé.".to_string(),
        });
    }

    Ok(normalize_display_path(candidate))
}

/// Masque les paramètres de requête pré-signés S3 (`?X-Amz-Signature=...`) et identifiants avant journalisation/erreur UI.
pub fn sanitize_url_for_display(url: &str) -> String {
    let without_query = url.split('?').next().unwrap_or(url);
    let without_fragment = without_query.split('#').next().unwrap_or(without_query);

    if let Some((scheme, rest)) = without_fragment.split_once("://") {
        if let Some((_userinfo, host_and_path)) = rest.split_once('@') {
            return format!("{scheme}://***@{host_and_path}");
        }
    }
    without_fragment.to_string()
}

/// Valide la conformité et la sécurité d'un `GameManifest` (`game.manifest.json`).
pub fn validate_game_manifest(manifest: &GameManifest) -> Result<(), LauncherError> {
    if manifest.manifest_version != 1 {
        return Err(LauncherError::ManifestInvalid(format!(
            "manifestVersion doit valoir 1 (reçu : {}).",
            manifest.manifest_version
        )));
    }

    validate_safe_identifier(&manifest.game_id, "manifest.gameId")?;

    if manifest.name.trim().len() < 2 || manifest.name.len() > 120 {
        return Err(LauncherError::ManifestInvalid(
            "manifest.name doit contenir entre 2 et 120 caractères.".to_string(),
        ));
    }

    if manifest.developer.trim().len() < 2 || manifest.developer.len() > 120 {
        return Err(LauncherError::ManifestInvalid(
            "manifest.developer doit contenir entre 2 et 120 caractères.".to_string(),
        ));
    }

    if manifest.version.trim().is_empty() || contains_shell_metacharacters(&manifest.version) {
        return Err(LauncherError::ManifestInvalid(
            "manifest.version invalide.".to_string(),
        ));
    }

    if let Some(save_rel) = &manifest.save_data_relative_path {
        validate_safe_relative_path(save_rel, "manifest.saveDataRelativePath")?;
    }

    if manifest.targets.is_empty() {
        return Err(LauncherError::ManifestInvalid(
            "manifest.targets doit contenir au moins une cible.".to_string(),
        ));
    }

    for (idx, target) in manifest.targets.iter().enumerate() {
        let field_prefix = format!("manifest.targets[{idx}]");
        validate_safe_relative_path(&target.entry_point, &format!("{field_prefix}.entryPoint"))?;

        if let Some(work_dir) = &target.working_directory {
            validate_safe_relative_path(work_dir, &format!("{field_prefix}.workingDirectory"))?;
        }

        if let Some(args) = &target.arguments {
            validate_safe_arguments(args, &format!("{field_prefix}.arguments"))?;
        }

        if let Some(archive_sha) = &target.archive_sha256 {
            if !is_valid_sha256_hex(archive_sha) {
                return Err(LauncherError::InvalidSha256Format {
                    value: archive_sha.clone(),
                });
            }
        }

        if let Some(files) = &target.files {
            for (f_idx, f_entry) in files.iter().enumerate() {
                validate_safe_relative_path(
                    &f_entry.relative_path,
                    &format!("{field_prefix}.files[{f_idx}].relativePath"),
                )?;
                if !is_valid_sha256_hex(&f_entry.sha256) {
                    return Err(LauncherError::InvalidSha256Format {
                        value: f_entry.sha256.clone(),
                    });
                }
            }
        }
    }

    Ok(())
}

/// Désérialise et valide un fichier `game.manifest.json`.
pub fn parse_and_validate_manifest_json(raw_json: &str) -> Result<GameManifest, LauncherError> {
    let manifest: GameManifest = serde_json::from_str(raw_json)
        .map_err(|e| LauncherError::ManifestInvalid(format!("JSON invalide : {e}")))?;
    validate_game_manifest(&manifest)?;
    Ok(manifest)
}

#[cfg(test)]
mod tests {
    use super::*;
    use sha2::{Digest, Sha256};

    #[tokio::test]
    async fn sha256_streaming_succeeds_for_valid_multi_chunk_file() {
        let tmp = tempfile::tempdir().expect("tempdir");
        let file_path = tmp.path().join("payload.bin");

        // Génère ~200 Kio (> 3 tampons de 64 Kio) afin de tester réellement la boucle de streaming
        let mut content = Vec::with_capacity(200_000);
        for i in 0..200_000u32 {
            content.push((i % 251) as u8);
        }
        tokio::fs::write(&file_path, &content).await.expect("write");

        let expected = hex::encode(Sha256::digest(&content));
        let verified = verify_file_sha256_async(&file_path, &expected)
            .await
            .expect("SHA-256 must match");

        assert_eq!(verified, expected);
    }

    #[tokio::test]
    async fn sha256_streaming_rejects_file_tampered_by_single_byte() {
        let tmp = tempfile::tempdir().expect("tempdir");
        let file_path = tmp.path().join("payload_tampered.bin");

        let mut original = vec![0x42u8; 150_000];
        let expected_sha = hex::encode(Sha256::digest(&original));

        // Altère exactement 1 octet au milieu du fichier
        original[98_765] ^= 0x01;
        tokio::fs::write(&file_path, &original)
            .await
            .expect("write tampered");

        let err = verify_file_sha256_async(&file_path, &expected_sha)
            .await
            .expect_err("Tampered file must be rejected");

        assert!(matches!(err, LauncherError::HashMismatch { .. }));
    }

    #[test]
    fn path_and_shell_validation_blocks_traversal_and_metacharacters() {
        assert!(validate_safe_relative_path("bin/game.exe", "entryPoint").is_ok());
        assert!(validate_safe_relative_path("../evil.exe", "entryPoint").is_err());
        assert!(validate_safe_relative_path("sub/../../evil.exe", "entryPoint").is_err());
        assert!(validate_safe_relative_path("/etc/passwd", "entryPoint").is_err());
        assert!(validate_safe_relative_path(r"C:\Windows\System32\cmd.exe", "entryPoint").is_err());
        assert!(validate_safe_relative_path("game.exe; calc.exe", "entryPoint").is_err());
        assert!(validate_safe_relative_path("game.exe && whoami", "entryPoint").is_err());
        assert!(validate_safe_relative_path("game.exe | nc", "entryPoint").is_err());
        assert!(validate_safe_relative_path("$(reboot)", "entryPoint").is_err());
        assert!(validate_safe_relative_path("`id`", "entryPoint").is_err());

        assert!(validate_safe_arguments(&["--fullscreen".to_string(), "--lang=fr".to_string()], "args").is_ok());
        assert!(validate_safe_arguments(&["--opt;rm -rf /".to_string()], "args").is_err());
    }

    #[test]
    fn url_sanitizer_strips_presigned_query_tokens() {
        let presigned = "https://s3.local/builds/cybergrid.zip?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Signature=deadbeef";
        assert_eq!(
            sanitize_url_for_display(presigned),
            "https://s3.local/builds/cybergrid.zip"
        );
    }
}
