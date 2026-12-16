use crate::db::Database;
use crate::error::CoreResult;
use crate::heuristics::{classify_dir, classify_file, is_app_bundle, is_excluded};
use crate::models::{ScanCandidate, ScanOptions, ScanProgress, ScanSummary};
use std::sync::atomic::Ordering;
use std::time::Instant;
use walkdir::WalkDir;

/// Parcours les racines demandées sans toucher à la base : les candidats sont
/// regroupés puis remis à `flush` par lots. L'appelant peut ainsi verrouiller
/// SQLite le temps d'une transaction par lot au lieu de tout le scan.
pub fn scan_batched<P, F>(
    options: &ScanOptions,
    mut progress: P,
    mut flush: F,
) -> CoreResult<ScanSummary>
where
    P: FnMut(&ScanProgress),
    F: FnMut(Vec<ScanCandidate>) -> CoreResult<()>,
{
    let started = Instant::now();
    let batch_size = options.batch_size.max(1);
    let mut batch: Vec<ScanCandidate> = Vec::with_capacity(batch_size);
    let mut scanned = 0u64;
    let mut candidates = 0u64;
    let mut errors = 0u64;
    let mut cancelled = false;
    let mut timed_out = false;
    let mut last_path: Option<String> = None;

    'roots: for root in &options.roots {
        if !root.exists() {
            errors += 1;
            continue;
        }

        let mut iterator = WalkDir::new(root)
            .max_depth(options.max_depth.unwrap_or(usize::MAX))
            .follow_links(false)
            .into_iter();

        while let Some(next) = iterator.next() {
            if options.cancel.load(Ordering::Relaxed) {
                cancelled = true;
                break 'roots;
            }
            if started.elapsed() >= options.timeout {
                timed_out = true;
                break 'roots;
            }

            let entry = match next {
                Ok(entry) => entry,
                Err(_) => {
                    errors += 1;
                    continue;
                }
            };
            let path = entry.path();
            if is_excluded(path, &options.exclusions) {
                if entry.file_type().is_dir() {
                    iterator.skip_current_dir();
                }
                continue;
            }

            if entry.file_type().is_dir() {
                if is_app_bundle(path) {
                    if let Some(candidate) = classify_dir(path) {
                        last_path = Some(candidate.path.to_string_lossy().to_string());
                        batch.push(candidate);
                        candidates += 1;
                        if batch.len() >= batch_size {
                            flush(std::mem::replace(&mut batch, Vec::with_capacity(batch_size)))?;
                        }
                    }
                    iterator.skip_current_dir();
                }
                continue;
            }

            if !entry.file_type().is_file() {
                continue;
            }

            scanned += 1;
            let metadata = match entry.metadata() {
                Ok(metadata) => metadata,
                Err(_) => {
                    errors += 1;
                    continue;
                }
            };
            if metadata.len() < options.min_size || metadata.len() > options.max_size {
                continue;
            }

            if let Some(candidate) = classify_file(path, &metadata) {
                last_path = Some(candidate.path.to_string_lossy().to_string());
                batch.push(candidate);
                candidates += 1;
                if batch.len() >= batch_size {
                    flush(std::mem::replace(&mut batch, Vec::with_capacity(batch_size)))?;
                }
            }

            if options.progress_every > 0 && scanned % options.progress_every == 0 {
                progress(&ScanProgress {
                    scanned,
                    candidates,
                    errors,
                    current_path: last_path.clone(),
                    elapsed_ms: started.elapsed().as_millis() as u64,
                });
            }
        }
    }

    if !batch.is_empty() {
        flush(std::mem::replace(&mut batch, Vec::with_capacity(batch_size)))?;
    }

    let summary = ScanSummary {
        scanned,
        candidates,
        errors,
        cancelled,
        timed_out,
        duration_ms: started.elapsed().as_millis() as u64,
    };
    progress(&ScanProgress {
        scanned,
        candidates,
        errors,
        current_path: last_path,
        elapsed_ms: summary.duration_ms,
    });
    Ok(summary)
}

/// Variante historique : le scan écrit directement dans la base fournie.
/// Les écritures restent groupées en transactions par lot.
pub fn scan(
    db: &mut Database,
    options: &ScanOptions,
    progress: impl FnMut(&ScanProgress),
) -> CoreResult<ScanSummary> {
    scan_batched(options, progress, |batch| db.upsert_scan_candidates(&batch))
}
