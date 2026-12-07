use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::Arc;
use std::time::{Duration, Instant};

use futures_util::StreamExt;
use reqwest::StatusCode;
use tokio::io::{AsyncWriteExt, BufWriter};
use tokio::sync::{Mutex, RwLock};
use tokio_util::sync::CancellationToken;
use uuid::Uuid;

use crate::installer::{install_verified_package_sync, resolve_install_root};
use crate::integrity::{
    is_valid_sha256_hex, sanitize_url_for_display, validate_safe_identifier,
    validate_safe_relative_path, verify_file_sha256_async,
};
use crate::models::{
    DesktopDownloadTaskDto, DesktopEventSink, InstallationState, LauncherError, NoopEventSink,
    StartDesktopDownloadInput,
};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum TaskControlIntent {
    Running,
    Paused,
    Cancelled,
}

struct ManagedDownloadTask {
    dto: DesktopDownloadTaskDto,
    input: StartDesktopDownloadInput,
    part_path: PathBuf,
    cancel_token: CancellationToken,
    intent: TaskControlIntent,
    generation: u64,
    io_gate: Arc<Mutex<()>>,
}

/// Moteur de téléchargement asynchrone résilient avec Pause, Reprise HTTP `Range` (`206 Partial Content`),
/// Annulation, calcul de débit réel, vérification `SHA-256` streaming et installation atomique.
#[derive(Clone)]
pub struct DownloadManager {
    client: reqwest::Client,
    tasks: Arc<RwLock<HashMap<String, ManagedDownloadTask>>>,
    event_sink: Arc<dyn DesktopEventSink>,
}

impl Default for DownloadManager {
    fn default() -> Self {
        Self::new(Arc::new(NoopEventSink))
    }
}

impl DownloadManager {
    pub fn new(event_sink: Arc<dyn DesktopEventSink>) -> Self {
        let client = reqwest::Client::builder()
            .user_agent(concat!("GameLauncher-Desktop/", env!("CARGO_PKG_VERSION")))
            .connect_timeout(Duration::from_secs(20))
            .build()
            .unwrap_or_else(|_| reqwest::Client::new());

        Self {
            client,
            tasks: Arc::new(RwLock::new(HashMap::new())),
            event_sink,
        }
    }

    pub fn http_client(&self) -> &reqwest::Client {
        &self.client
    }

    pub async fn set_event_sink(&mut self, sink: Arc<dyn DesktopEventSink>) {
        self.event_sink = sink;
    }

    /// Retourne une copie de l'état courant d'une tâche (utile pour l'UI et les tests).
    pub async fn get_task(&self, task_id: &str) -> Option<DesktopDownloadTaskDto> {
        let guard = self.tasks.read().await;
        guard.get(task_id).map(|t| t.dto.clone())
    }

    /// Démarre (ou relance proprement) un téléchargement de jeu Desktop.
    pub async fn start_download(
        &self,
        input: StartDesktopDownloadInput,
        override_sink: Option<Arc<dyn DesktopEventSink>>,
    ) -> Result<DesktopDownloadTaskDto, LauncherError> {
        validate_safe_identifier(&input.game_id, "gameId")?;
        validate_safe_identifier(&input.build_id, "buildId")?;
        validate_safe_relative_path(&input.entry_point, "entryPoint")?;

        let expected_sha = input.expected_sha256.trim().to_ascii_lowercase();
        if !is_valid_sha256_hex(&expected_sha) {
            return Err(LauncherError::InvalidSha256Format {
                value: input.expected_sha256,
            });
        }

        if !input.download_url.starts_with("http://") && !input.download_url.starts_with("https://")
        {
            return Err(LauncherError::Network(
                "Seules les URLs HTTP/HTTPS sont autorisées pour le téléchargement.".to_string(),
            ));
        }

        let install_root = resolve_install_root(input.install_root.as_deref())?;
        let downloads_dir = install_root.join(".downloads");
        tokio::fs::create_dir_all(&downloads_dir).await?;

        let part_path = downloads_dir.join(format!("{}-{}.part", input.game_id, input.build_id));
        let existing_offset = tokio::fs::metadata(&part_path)
            .await
            .map(|m| m.len())
            .unwrap_or(0);

        let sink = override_sink.unwrap_or_else(|| Arc::clone(&self.event_sink));
        let task_id = Uuid::new_v4().to_string();
        let cancel_token = CancellationToken::new();
        let io_gate = Arc::new(Mutex::new(()));

        let mut normalized_input = input;
        normalized_input.expected_sha256 = expected_sha.clone();

        let dto = DesktopDownloadTaskDto {
            task_id: task_id.clone(),
            game_id: normalized_input.game_id.clone(),
            build_id: normalized_input.build_id.clone(),
            version_number: normalized_input.version_number.clone(),
            game_title: normalized_input.game_title.clone(),
            cover_image_url: normalized_input.cover_image_url.clone(),
            download_url: normalized_input.download_url.clone(),
            expected_sha256: expected_sha,
            total_bytes: normalized_input.total_bytes,
            downloaded_bytes: existing_offset,
            speed_bytes_per_sec: 0,
            state: InstallationState::Queued,
            error_message: None,
        };

        {
            let mut guard = self.tasks.write().await;
            // Si une tâche précédente existe pour le même `gameId`, l'annule sans supprimer `.part` si même build
            let stale_ids: Vec<String> = guard
                .iter()
                .filter(|(_, t)| t.input.game_id == normalized_input.game_id)
                .map(|(k, _)| k.clone())
                .collect();
            for old_id in stale_ids {
                if let Some(mut old_task) = guard.remove(&old_id) {
                    old_task.intent = TaskControlIntent::Paused;
                    old_task.cancel_token.cancel();
                }
            }

            guard.insert(
                task_id.clone(),
                ManagedDownloadTask {
                    dto: dto.clone(),
                    input: normalized_input,
                    part_path,
                    cancel_token: cancel_token.clone(),
                    intent: TaskControlIntent::Running,
                    generation: 1,
                    io_gate: Arc::clone(&io_gate),
                },
            );
        }

        sink.emit_download_progress(&dto);
        self.spawn_worker(task_id, 1, cancel_token, io_gate, sink);

        Ok(dto)
    }

    /// Met en pause un téléchargement actif en conservant le fichier `.part` sur disque pour reprise HTTP Range.
    pub async fn pause_download(
        &self,
        task_id: Option<&str>,
        game_id: Option<&str>,
        override_sink: Option<Arc<dyn DesktopEventSink>>,
    ) -> Result<bool, LauncherError> {
        let sink = override_sink.unwrap_or_else(|| Arc::clone(&self.event_sink));
        let (resolved_id, io_gate, paused_dto) = {
            let mut guard = self.tasks.write().await;
            let Some(id) = resolve_task_key(&guard, task_id, game_id) else {
                return Err(LauncherError::TaskNotFound(
                    task_id.or(game_id).unwrap_or("unknown").to_string(),
                ));
            };

            let task = guard.get_mut(&id).expect("key verified");
            if !matches!(
                task.dto.state,
                InstallationState::Queued
                    | InstallationState::Downloading
                    | InstallationState::Paused
            ) {
                return Ok(false);
            }

            task.intent = TaskControlIntent::Paused;
            task.cancel_token.cancel();
            task.dto.state = InstallationState::Paused;
            task.dto.speed_bytes_per_sec = 0;

            (id, Arc::clone(&task.io_gate), task.dto.clone())
        };

        // Attend que le worker en cours flush et relâche proprement le descripteur `.part`
        let _flush_barrier = io_gate.lock().await;
        let final_dto = {
            let mut guard = self.tasks.write().await;
            if let Some(task) = guard.get_mut(&resolved_id) {
                if let Ok(meta) = tokio::fs::metadata(&task.part_path).await {
                    task.dto.downloaded_bytes = meta.len();
                }
                task.dto.state = InstallationState::Paused;
                task.dto.speed_bytes_per_sec = 0;
                task.dto.clone()
            } else {
                paused_dto
            }
        };

        sink.emit_download_progress(&final_dto);
        Ok(true)
    }

    /// Reprend un téléchargement en pause via requête HTTP `Range: bytes=<offset>-` (`206 Partial Content`).
    pub async fn resume_download(
        &self,
        task_id: Option<&str>,
        game_id: Option<&str>,
        override_sink: Option<Arc<dyn DesktopEventSink>>,
    ) -> Result<bool, LauncherError> {
        let sink = override_sink.unwrap_or_else(|| Arc::clone(&self.event_sink));
        let (resolved_id, generation, new_token, io_gate, dto) = {
            let mut guard = self.tasks.write().await;
            let Some(id) = resolve_task_key(&guard, task_id, game_id) else {
                return Err(LauncherError::TaskNotFound(
                    task_id.or(game_id).unwrap_or("unknown").to_string(),
                ));
            };

            let task = guard.get_mut(&id).expect("key verified");
            if matches!(task.dto.state, InstallationState::Downloading)
                && task.intent == TaskControlIntent::Running
            {
                return Ok(true);
            }
            if matches!(task.dto.state, InstallationState::Installed) {
                return Ok(false);
            }

            // S'assure que tout ancien token est annulé avant de créer la nouvelle génération
            task.cancel_token.cancel();
            let next_gen = task.generation.wrapping_add(1);
            let token = CancellationToken::new();

            task.generation = next_gen;
            task.cancel_token = token.clone();
            task.intent = TaskControlIntent::Running;
            task.dto.state = InstallationState::Downloading;
            task.dto.error_message = None;

            (
                id,
                next_gen,
                token,
                Arc::clone(&task.io_gate),
                task.dto.clone(),
            )
        };

        sink.emit_download_progress(&dto);
        self.spawn_worker(resolved_id, generation, new_token, io_gate, sink);
        Ok(true)
    }

    /// Annule définitivement un téléchargement et supprime immédiatement le fichier partiel `.part`.
    pub async fn cancel_download(
        &self,
        task_id: Option<&str>,
        game_id: Option<&str>,
    ) -> Result<bool, LauncherError> {
        let removed = {
            let mut guard = self.tasks.write().await;
            let Some(id) = resolve_task_key(&guard, task_id, game_id) else {
                return Ok(false);
            };
            let mut task = guard.remove(&id).expect("key verified");
            task.intent = TaskControlIntent::Cancelled;
            task.cancel_token.cancel();
            task
        };

        let _io_barrier = removed.io_gate.lock().await;
        if removed.part_path.exists() {
            let _ = tokio::fs::remove_file(&removed.part_path).await;
        }
        Ok(true)
    }

    fn spawn_worker(
        &self,
        task_id: String,
        generation: u64,
        cancel_token: CancellationToken,
        io_gate: Arc<Mutex<()>>,
        sink: Arc<dyn DesktopEventSink>,
    ) {
        let manager = self.clone();
        tokio::spawn(async move {
            manager
                .execute_download_pipeline(task_id, generation, cancel_token, io_gate, sink)
                .await;
        });
    }

    async fn execute_download_pipeline(
        &self,
        task_id: String,
        generation: u64,
        cancel_token: CancellationToken,
        io_gate: Arc<Mutex<()>>,
        sink: Arc<dyn DesktopEventSink>,
    ) {
        let io_guard = io_gate.lock().await;

        let Some((input, part_path)) = ({
            let mut guard = self.tasks.write().await;
            match guard.get_mut(&task_id) {
                Some(t) if t.generation == generation && t.intent == TaskControlIntent::Running => {
                    t.dto.state = InstallationState::Downloading;
                    t.dto.error_message = None;
                    let snapshot = t.dto.clone();
                    let inp = t.input.clone();
                    let p = t.part_path.clone();
                    drop(guard);
                    sink.emit_download_progress(&snapshot);
                    Some((inp, p))
                }
                _ => None,
            }
        }) else {
            return;
        };

        let offset = tokio::fs::metadata(&part_path)
            .await
            .map(|m| m.len())
            .unwrap_or(0);

        let mut req = self.client.get(&input.download_url);
        if offset > 0 {
            req = req.header(reqwest::header::RANGE, format!("bytes={offset}-"));
        }

        let response = tokio::select! {
            biased;
            _ = cancel_token.cancelled() => {
                drop(io_guard);
                self.finalize_interrupted_worker(&task_id, generation, &sink).await;
                return;
            }
            res = req.send() => {
                match res {
                    Ok(resp) => resp,
                    Err(err) => {
                        drop(io_guard);
                        let safe_url = sanitize_url_for_display(&input.download_url);
                        let detail = if err.is_timeout() {
                            format!("Délai réseau dépassé sur {safe_url}.")
                        } else {
                            format!("Connexion impossible vers {safe_url}.")
                        };
                        self.fail_task(&task_id, generation, detail, &sink).await;
                        return;
                    }
                }
            }
        };

        let status = response.status();

        // Cas où le fichier `.part` complet existait déjà avant une pause finale (`416 Range Not Satisfiable`)
        let skip_streaming = offset > 0 && status == StatusCode::RANGE_NOT_SATISFIABLE;

        if !skip_streaming {
            let (mut writer, mut downloaded_bytes, resolved_total) = match (offset > 0, status) {
                (true, StatusCode::PARTIAL_CONTENT) => {
                    let total = parse_total_from_content_range(response.headers())
                        .or_else(|| response.content_length().map(|rem| offset + rem))
                        .unwrap_or(input.total_bytes.max(offset));

                    let file = match tokio::fs::OpenOptions::new()
                        .create(true)
                        .append(true)
                        .open(&part_path)
                        .await
                    {
                        Ok(f) => f,
                        Err(e) => {
                            drop(io_guard);
                            self.fail_task(
                                &task_id,
                                generation,
                                format!("Impossible d'ouvrir le fichier partiel en reprise : {e}"),
                                &sink,
                            )
                            .await;
                            return;
                        }
                    };
                    (BufWriter::with_capacity(128 * 1024, file), offset, total)
                }
                (_, StatusCode::OK) | (false, StatusCode::PARTIAL_CONTENT) => {
                    // Si le serveur répond `200 OK` malgré `Range`, on repart proprement de 0 sans corrompre `.part`
                    let total = response
                        .content_length()
                        .unwrap_or(input.total_bytes);

                    let file = match tokio::fs::OpenOptions::new()
                        .create(true)
                        .write(true)
                        .truncate(true)
                        .open(&part_path)
                        .await
                    {
                        Ok(f) => f,
                        Err(e) => {
                            drop(io_guard);
                            self.fail_task(
                                &task_id,
                                generation,
                                format!("Impossible de créer le fichier de téléchargement : {e}"),
                                &sink,
                            )
                            .await;
                            return;
                        }
                    };
                    (BufWriter::with_capacity(128 * 1024, file), 0u64, total)
                }
                _ => {
                    drop(io_guard);
                    let safe_url = sanitize_url_for_display(&input.download_url);
                    self.fail_task(
                        &task_id,
                        generation,
                        format!("Réponse HTTP inattendue ({status}) depuis {safe_url}."),
                        &sink,
                    )
                    .await;
                    return;
                }
            };

            let mut byte_stream = response.bytes_stream();
            let started_at = Instant::now();
            let mut window_started = Instant::now();
            let mut window_bytes: u64 = 0;
            let mut session_bytes: u64 = 0;
            let mut smoothed_speed: u64 = 0;
            let mut last_emit = Instant::now()
                .checked_sub(Duration::from_millis(200))
                .unwrap_or_else(Instant::now);

            loop {
                let next_chunk = tokio::select! {
                    biased;
                    _ = cancel_token.cancelled() => {
                        let _ = writer.flush().await;
                        if let Ok(inner) = writer.into_inner().sync_data().await {
                            let _ = inner;
                        }
                        drop(io_guard);
                        self.finalize_interrupted_worker(&task_id, generation, &sink).await;
                        return;
                    }
                    item = byte_stream.next() => item,
                };

                let Some(chunk_res) = next_chunk else {
                    break;
                };

                let chunk = match chunk_res {
                    Ok(bytes) => bytes,
                    Err(_) => {
                        let _ = writer.flush().await;
                        drop(io_guard);
                        self.fail_task(
                            &task_id,
                            generation,
                            "Flux réseau interrompu pendant le téléchargement.".to_string(),
                            &sink,
                        )
                        .await;
                        return;
                    }
                };

                if let Err(e) = writer.write_all(&chunk).await {
                    drop(io_guard);
                    self.fail_task(
                        &task_id,
                        generation,
                        format!("Erreur d'écriture disque : {e}"),
                        &sink,
                    )
                    .await;
                    return;
                }

                let len = chunk.len() as u64;
                downloaded_bytes = downloaded_bytes.saturating_add(len);
                window_bytes = window_bytes.saturating_add(len);
                session_bytes = session_bytes.saturating_add(len);

                let win_elapsed = window_started.elapsed();
                if win_elapsed >= Duration::from_millis(100) {
                    let sample_bps =
                        ((window_bytes as u128 * 1_000_000) / win_elapsed.as_micros().max(1)) as u64;
                    smoothed_speed = if smoothed_speed == 0 {
                        sample_bps
                    } else {
                        (smoothed_speed * 6 + sample_bps * 4) / 10
                    };
                    window_started = Instant::now();
                    window_bytes = 0;
                } else if smoothed_speed == 0 {
                    let total_micros = started_at.elapsed().as_micros().max(1);
                    smoothed_speed = ((session_bytes as u128 * 1_000_000) / total_micros) as u64;
                }

                if last_emit.elapsed() >= Duration::from_millis(75) {
                    last_emit = Instant::now();
                    if let Some(snapshot) = self
                        .update_progress(
                            &task_id,
                            generation,
                            downloaded_bytes,
                            resolved_total.max(downloaded_bytes),
                            smoothed_speed.max(1),
                            InstallationState::Downloading,
                        )
                        .await
                    {
                        sink.emit_download_progress(&snapshot);
                    }
                }
            }

            if let Err(e) = writer.flush().await {
                drop(io_guard);
                self.fail_task(
                    &task_id,
                    generation,
                    format!("Échec de synchronisation du tampon disque : {e}"),
                    &sink,
                )
                .await;
                return;
            }
            let file = writer.into_inner();
            let _ = file.sync_all().await;
        }

        if cancel_token.is_cancelled() {
            drop(io_guard);
            self.finalize_interrupted_worker(&task_id, generation, &sink)
                .await;
            return;
        }

        let final_file_len = tokio::fs::metadata(&part_path)
            .await
            .map(|m| m.len())
            .unwrap_or(0);

        // Étape Verifying : contrôle cryptographique SHA-256 obligatoire en streaming
        if let Some(verifying_dto) = self
            .update_progress(
                &task_id,
                generation,
                final_file_len,
                final_file_len,
                0,
                InstallationState::Verifying,
            )
            .await
        {
            sink.emit_download_progress(&verifying_dto);
        } else {
            return;
        }

        if let Err(hash_err) = verify_file_sha256_async(&part_path, &input.expected_sha256).await {
            let _ = tokio::fs::remove_file(&part_path).await;
            drop(io_guard);
            self.fail_task(&task_id, generation, hash_err.to_string(), &sink)
                .await;
            return;
        }

        // Étape Extracting : extraction confinée Anti-Zip-Slip et swap atomique
        if let Some(extracting_dto) = self
            .update_progress(
                &task_id,
                generation,
                final_file_len,
                final_file_len,
                0,
                InstallationState::Extracting,
            )
            .await
        {
            sink.emit_download_progress(&extracting_dto);
        } else {
            return;
        }

        let part_for_install = part_path.clone();
        let input_for_install = input.clone();
        let install_res = tokio::task::spawn_blocking(move || {
            install_verified_package_sync(&part_for_install, &input_for_install, false)
        })
        .await;

        match install_res {
            Ok(Ok(_installed_dto)) => {
                let _ = tokio::fs::remove_file(&part_path).await;
                drop(io_guard);
                if let Some(done_dto) = self
                    .update_progress(
                        &task_id,
                        generation,
                        final_file_len,
                        final_file_len,
                        0,
                        InstallationState::Installed,
                    )
                    .await
                {
                    sink.emit_download_progress(&done_dto);
                }
            }
            Ok(Err(err)) => {
                let _ = tokio::fs::remove_file(&part_path).await;
                drop(io_guard);
                self.fail_task(&task_id, generation, err.to_string(), &sink)
                    .await;
            }
            Err(join_err) => {
                drop(io_guard);
                self.fail_task(
                    &task_id,
                    generation,
                    format!("Tâche d'installation interrompue : {join_err}"),
                    &sink,
                )
                .await;
            }
        }
    }

    async fn update_progress(
        &self,
        task_id: &str,
        generation: u64,
        downloaded_bytes: u64,
        total_bytes: u64,
        speed_bytes_per_sec: u64,
        state: InstallationState,
    ) -> Option<DesktopDownloadTaskDto> {
        let mut guard = self.tasks.write().await;
        let task = guard.get_mut(task_id)?;
        if task.generation != generation || task.intent != TaskControlIntent::Running {
            return None;
        }
        task.dto.downloaded_bytes = downloaded_bytes;
        task.dto.total_bytes = total_bytes;
        task.dto.speed_bytes_per_sec = speed_bytes_per_sec;
        task.dto.state = state;
        Some(task.dto.clone())
    }

    async fn finalize_interrupted_worker(
        &self,
        task_id: &str,
        generation: u64,
        sink: &Arc<dyn DesktopEventSink>,
    ) {
        let paused_snapshot = {
            let mut guard = self.tasks.write().await;
            if let Some(task) = guard.get_mut(task_id) {
                if task.generation == generation && task.intent == TaskControlIntent::Paused {
                    if let Ok(meta) = tokio::fs::metadata(&task.part_path).await {
                        task.dto.downloaded_bytes = meta.len();
                    }
                    task.dto.state = InstallationState::Paused;
                    task.dto.speed_bytes_per_sec = 0;
                    Some(task.dto.clone())
                } else {
                    None
                }
            } else {
                None
            }
        };

        if let Some(dto) = paused_snapshot {
            sink.emit_download_progress(&dto);
        }
    }

    async fn fail_task(
        &self,
        task_id: &str,
        generation: u64,
        error_message: String,
        sink: &Arc<dyn DesktopEventSink>,
    ) {
        let failed_snapshot = {
            let mut guard = self.tasks.write().await;
            if let Some(task) = guard.get_mut(task_id) {
                if task.generation == generation {
                    task.dto.state = InstallationState::Failed;
                    task.dto.speed_bytes_per_sec = 0;
                    task.dto.error_message = Some(error_message);
                    Some(task.dto.clone())
                } else {
                    None
                }
            } else {
                None
            }
        };

        if let Some(dto) = failed_snapshot {
            sink.emit_download_progress(&dto);
        }
    }
}

fn resolve_task_key(
    map: &HashMap<String, ManagedDownloadTask>,
    task_id: Option<&str>,
    game_id: Option<&str>,
) -> Option<String> {
    if let Some(tid) = task_id.map(str::trim).filter(|s| !s.is_empty()) {
        if map.contains_key(tid) {
            return Some(tid.to_string());
        }
    }
    if let Some(gid) = game_id.map(str::trim).filter(|s| !s.is_empty()) {
        if let Some((k, _)) = map.iter().find(|(_, v)| v.dto.game_id == gid) {
            return Some(k.clone());
        }
    }
    None
}

/// Extrait la taille totale depuis `Content-Range: bytes start-end/total`.
fn parse_total_from_content_range(headers: &reqwest::header::HeaderMap) -> Option<u64> {
    let raw = headers.get(reqwest::header::CONTENT_RANGE)?.to_str().ok()?;
    let (_, total_part) = raw.rsplit_once('/')?;
    if total_part.trim() == "*" {
        return None;
    }
    total_part.trim().parse::<u64>().ok()
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::io::Write;
    use std::sync::Mutex as StdMutex;
    use sha2::{Digest, Sha256};
    use tokio::io::{AsyncReadExt, AsyncWriteExt};
    use tokio::net::TcpListener;
    use zip::write::SimpleFileOptions;

    use crate::installer::list_local_installations_sync;
    use crate::models::{CpuArchitecture, RecordingEventSink, RuntimeKind, TargetPlatform};

    fn build_valid_game_zip() -> Vec<u8> {
        let mut cursor = std::io::Cursor::new(Vec::new());
        {
            let mut zip = zip::ZipWriter::new(&mut cursor);
            // Compression `Stored` pour obtenir une archive volumineuse (~320 Kio) idéale pour le test de streaming HTTP Range
            let opts =
                SimpleFileOptions::default().compression_method(zip::CompressionMethod::Stored);
            zip.start_file("index.html", opts).unwrap();
            zip.write_all(b"<!doctype html><html><body>Nebula Vanguard</body></html>")
                .unwrap();

            let mut asset_data = Vec::with_capacity(320 * 1024);
            for i in 0..(320 * 1024u32) {
                asset_data.push(((i * 31 + 7) & 0xFF) as u8);
            }
            zip.start_file("assets/textures.pack", opts).unwrap();
            zip.write_all(&asset_data).unwrap();
            zip.finish().unwrap();
        }
        cursor.into_inner()
    }

    /// Lance un serveur HTTP/1.1 local supportant `Range: bytes=<offset>-` et `206 Partial Content`.
    async fn spawn_local_range_http_server(
        payload: Arc<Vec<u8>>,
        chunk_delay: Duration,
    ) -> (String, Arc<StdMutex<Vec<Option<String>>>>) {
        let listener = TcpListener::bind("127.0.0.1:0").await.expect("bind tcp");
        let addr = listener.local_addr().expect("local_addr");
        let recorded_ranges: Arc<StdMutex<Vec<Option<String>>>> =
            Arc::new(StdMutex::new(Vec::new()));
        let ranges_clone = Arc::clone(&recorded_ranges);

        tokio::spawn(async move {
            while let Ok((mut socket, _)) = listener.accept().await {
                let data = Arc::clone(&payload);
                let ranges = Arc::clone(&ranges_clone);
                tokio::spawn(async move {
                    let mut req_buf = vec![0u8; 4096];
                    let mut total_read = 0usize;
                    loop {
                        match socket.read(&mut req_buf[total_read..]).await {
                            Ok(0) | Err(_) => return,
                            Ok(n) => {
                                total_read += n;
                                if req_buf[..total_read]
                                    .windows(4)
                                    .any(|w| w == b"\r\n\r\n")
                                    || total_read == req_buf.len()
                                {
                                    break;
                                }
                            }
                        }
                    }

                    let req_text = String::from_utf8_lossy(&req_buf[..total_read]);
                    let mut range_header: Option<String> = None;
                    for line in req_text.lines() {
                        if let Some((k, v)) = line.split_once(':') {
                            if k.trim().eq_ignore_ascii_case("range") {
                                range_header = Some(v.trim().to_string());
                            }
                        }
                    }

                    ranges.lock().unwrap().push(range_header.clone());

                    let total_len = data.len();
                    let start_offset = range_header
                        .as_deref()
                        .and_then(|r| r.strip_prefix("bytes="))
                        .and_then(|r| r.trim_end_matches('-').parse::<usize>().ok())
                        .unwrap_or(0);

                    if start_offset > 0 && start_offset < total_len {
                        let slice = &data[start_offset..];
                        let header = format!(
                            "HTTP/1.1 206 Partial Content\r\nAccept-Ranges: bytes\r\nContent-Type: application/zip\r\nContent-Range: bytes {start_offset}-{}/{total_len}\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",
                            total_len - 1,
                            slice.len()
                        );
                        if socket.write_all(header.as_bytes()).await.is_err() {
                            return;
                        }
                        for chunk in slice.chunks(16 * 1024) {
                            if socket.write_all(chunk).await.is_err() {
                                return;
                            }
                            let _ = socket.flush().await;
                            if !chunk_delay.is_zero() {
                                tokio::time::sleep(chunk_delay).await;
                            }
                        }
                    } else {
                        let header = format!(
                            "HTTP/1.1 200 OK\r\nAccept-Ranges: bytes\r\nContent-Type: application/zip\r\nContent-Length: {total_len}\r\nConnection: close\r\n\r\n"
                        );
                        if socket.write_all(header.as_bytes()).await.is_err() {
                            return;
                        }
                        for chunk in data.chunks(16 * 1024) {
                            if socket.write_all(chunk).await.is_err() {
                                return;
                            }
                            let _ = socket.flush().await;
                            if !chunk_delay.is_zero() {
                                tokio::time::sleep(chunk_delay).await;
                            }
                        }
                    }
                });
            }
        });

        (format!("http://{addr}/nebula-vanguard.zip"), recorded_ranges)
    }

    #[tokio::test]
    async fn http_range_download_pause_resume_sha256_and_install_end_to_end() {
        let tmp = tempfile::tempdir().expect("tempdir");
        let install_root = tmp.path().join("Games");

        let zip_payload = Arc::new(build_valid_game_zip());
        let expected_sha256 = hex::encode(Sha256::digest(zip_payload.as_slice()));
        let total_bytes = zip_payload.len() as u64;

        let (url, recorded_ranges) =
            spawn_local_range_http_server(Arc::clone(&zip_payload), Duration::from_millis(25))
                .await;

        let sink = Arc::new(RecordingEventSink::new());
        let manager = DownloadManager::new(sink.clone());

        let started = manager
            .start_download(
                StartDesktopDownloadInput {
                    game_id: "nebula-vanguard".to_string(),
                    build_id: "build-100".to_string(),
                    version_number: "1.0.0".to_string(),
                    game_title: "Nebula Vanguard".to_string(),
                    cover_image_url: "/assets/covers/nebula-vanguard.png".to_string(),
                    download_url: url,
                    expected_sha256: expected_sha256.clone(),
                    total_bytes,
                    platform: TargetPlatform::Web,
                    architecture: CpuArchitecture::Any,
                    runtime: RuntimeKind::Web,
                    entry_point: "index.html".to_string(),
                    install_root: Some(install_root.to_string_lossy().into_owned()),
                },
                None,
            )
            .await
            .expect("start_download");

        // Attend qu'une partie significative (> 32 Kio mais < total) ait été téléchargée
        let wait_partial = Instant::now();
        loop {
            let part_file = install_root
                .join(".downloads")
                .join("nebula-vanguard-build-100.part");
            let current_len = tokio::fs::metadata(&part_file)
                .await
                .map(|m| m.len())
                .unwrap_or(0);
            if current_len >= 32 * 1024 && current_len < total_bytes {
                break;
            }
            assert!(
                wait_partial.elapsed() < Duration::from_secs(5),
                "Délai dépassé en attendant le téléchargement partiel initial"
            );
            tokio::time::sleep(Duration::from_millis(10)).await;
        }

        // Mise en pause
        let paused_ok = manager
            .pause_download(Some(&started.task_id), None, None)
            .await
            .expect("pause_download");
        assert!(paused_ok);

        let paused_state = manager.get_task(&started.task_id).await.unwrap();
        assert_eq!(paused_state.state, InstallationState::Paused);
        assert!(paused_state.downloaded_bytes > 0);
        assert!(paused_state.downloaded_bytes < total_bytes);
        let paused_offset = paused_state.downloaded_bytes;

        // Reprise via HTTP `Range: bytes=<paused_offset>-` (`206 Partial Content`)
        let resumed_ok = manager
            .resume_download(Some(&started.task_id), None, None)
            .await
            .expect("resume_download");
        assert!(resumed_ok);

        // Attend la vérification SHA-256 et l'installation complète
        let wait_complete = Instant::now();
        loop {
            let cur = manager.get_task(&started.task_id).await.unwrap();
            if cur.state == InstallationState::Installed {
                break;
            }
            if cur.state == InstallationState::Failed {
                panic!(
                    "Le téléchargement repris a échoué : {:?}",
                    cur.error_message
                );
            }
            assert!(
                wait_complete.elapsed() < Duration::from_secs(10),
                "Délai dépassé en attendant la fin de l'installation"
            );
            tokio::time::sleep(Duration::from_millis(20)).await;
        }

        // Vérifie que le serveur a bien reçu une requête initiale sans Range puis une requête `Range: bytes=<offset>-`
        let ranges = recorded_ranges.lock().unwrap().clone();
        assert!(
            ranges.len() >= 2,
            "Au moins 2 requêtes HTTP attendues (initiale + reprise Range), reçu : {ranges:?}"
        );
        assert_eq!(ranges[0], None);
        assert_eq!(ranges[1], Some(format!("bytes={paused_offset}-")));

        // Vérifie les états émis sur le canal d'événements `"download-progress"`
        let events = sink.download_events();
        assert!(events.iter().any(|e| e.state == InstallationState::Downloading && e.speed_bytes_per_sec > 0));
        assert!(events.iter().any(|e| e.state == InstallationState::Paused));
        assert!(events.iter().any(|e| e.state == InstallationState::Verifying));
        assert!(events.iter().any(|e| e.state == InstallationState::Extracting));
        assert!(events.iter().any(|e| e.state == InstallationState::Installed));

        // Vérifie que le jeu est bien installé sur disque et listé dans les installations locales
        let local_installs =
            list_local_installations_sync(Some(&install_root.to_string_lossy())).unwrap();
        assert_eq!(local_installs.len(), 1);
        assert_eq!(local_installs[0].game_id, "nebula-vanguard");
        assert_eq!(local_installs[0].sha256, expected_sha256);
        assert!(install_root
            .join("nebula-vanguard")
            .join("index.html")
            .exists());
    }

    #[tokio::test]
    async fn downloader_rejects_corrupted_sha256_and_cleans_part_file() {
        let tmp = tempfile::tempdir().expect("tempdir");
        let install_root = tmp.path().join("Games");

        let zip_payload = Arc::new(build_valid_game_zip());
        // Empreinte SHA-256 volontairement différente
        let wrong_sha256 = "0000000000000000000000000000000000000000000000000000000000000000".to_string();

        let (url, _) =
            spawn_local_range_http_server(Arc::clone(&zip_payload), Duration::ZERO).await;

        let sink = Arc::new(RecordingEventSink::new());
        let manager = DownloadManager::new(sink);

        let task = manager
            .start_download(
                StartDesktopDownloadInput {
                    game_id: "tampered-game".to_string(),
                    build_id: "b-bad".to_string(),
                    version_number: "1.0.0".to_string(),
                    game_title: "Tampered".to_string(),
                    cover_image_url: String::new(),
                    download_url: url,
                    expected_sha256: wrong_sha256,
                    total_bytes: zip_payload.len() as u64,
                    platform: TargetPlatform::Web,
                    architecture: CpuArchitecture::Any,
                    runtime: RuntimeKind::Web,
                    entry_point: "index.html".to_string(),
                    install_root: Some(install_root.to_string_lossy().into_owned()),
                },
                None,
            )
            .await
            .expect("start_download");

        let start = Instant::now();
        loop {
            let cur = manager.get_task(&task.task_id).await.unwrap();
            if cur.state == InstallationState::Failed {
                assert!(cur
                    .error_message
                    .as_deref()
                    .unwrap_or_default()
                    .contains("SHA-256"));
                break;
            }
            assert!(start.elapsed() < Duration::from_secs(5));
            tokio::time::sleep(Duration::from_millis(15)).await;
        }

        assert!(!install_root.join("tampered-game").exists());
        assert!(!install_root
            .join(".downloads")
            .join("tampered-game-b-bad.part")
            .exists());
    }
}
