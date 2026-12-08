use crate::db::Database;
use crate::error::CoreResult;
use crate::heuristics::{classify_dir, classify_file, is_app_bundle, is_excluded};
use crate::models::{ScanOptions, ScanProgress, ScanSummary};
use std::sync::atomic::Ordering;
use std::time::Instant;
use walkdir::WalkDir;

pub fn scan(
    db: &mut Database,
    options: &ScanOptions,
    mut progress: impl FnMut(&ScanProgress),
) -> CoreResult<ScanSummary> {
    let started = Instant::now();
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
                        db.upsert_scan_candidate(&candidate)?;
                        candidates += 1;
                        last_path = Some(path.to_string_lossy().to_string());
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
                db.upsert_scan_candidate(&candidate)?;
                candidates += 1;
                last_path = Some(path.to_string_lossy().to_string());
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
