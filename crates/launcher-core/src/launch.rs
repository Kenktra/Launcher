use crate::add::parse_desktop_entry;
use crate::db::Database;
use crate::error::{CoreError, CoreResult};
use crate::models::{LaunchKind, LaunchResult};
use std::path::Path;
use std::process::{Child, Command};

pub fn launch_game(
    db: &mut Database,
    game_id: &str,
    first_launch_confirmed: bool,
    allow_scripts: bool,
) -> CoreResult<LaunchResult> {
    let (result, child) = launch_game_inner(db, game_id, first_launch_confirmed, allow_scripts)?;
    drop(child);
    Ok(result)
}

/// Variante utilisée par la couche Tauri pour mesurer le temps de jeu quand
/// le processus se termine. Le launcher desktop peut attendre l'enfant dans un
/// thread sans bloquer l'interface.
pub fn launch_game_with_child(
    db: &mut Database,
    game_id: &str,
    first_launch_confirmed: bool,
    allow_scripts: bool,
) -> CoreResult<(LaunchResult, Child)> {
    launch_game_inner(db, game_id, first_launch_confirmed, allow_scripts)
}

fn launch_game_inner(
    db: &mut Database,
    game_id: &str,
    first_launch_confirmed: bool,
    allow_scripts: bool,
) -> CoreResult<(LaunchResult, Child)> {
    if !first_launch_confirmed {
        return Err(CoreError::FirstLaunchNotConfirmed);
    }

    let game = db.get_active_game(game_id)?;
    let target = db.get_launch_target(game_id)?;
    let path = Path::new(&target.path);

    if !path.exists() {
        return Err(CoreError::InvalidTarget(format!(
            "la cible n'existe plus : {}",
            path.display()
        )));
    }

    let specs = match target.kind {
        LaunchKind::Executable => CommandSpec {
            program: target.path.clone(),
            args: target.args.clone(),
            workdir: target.workdir.clone(),
        },
        LaunchKind::DesktopEntry => {
            let entry = parse_desktop_entry(path)?;
            if entry.terminal {
                return Err(CoreError::InvalidTarget(
                    "les applications Terminal=true ne sont pas lancées par le launcher".into(),
                ));
            }
            CommandSpec {
                program: entry.exec.program,
                args: entry.exec.args,
                workdir: target
                    .workdir
                    .clone()
                    .or_else(|| entry.path.map(|value| value.to_string_lossy().to_string())),
            }
        }
        LaunchKind::Script => {
            if !allow_scripts {
                return Err(CoreError::InvalidTarget(
                    "le lancement d'un script .sh exige une confirmation explicite".into(),
                ));
            }
            CommandSpec {
                program: target.path.clone(),
                args: target.args.clone(),
                workdir: target.workdir.clone(),
            }
        }
        LaunchKind::MacApp => {
            #[cfg(target_os = "macos")]
            {
                CommandSpec {
                    program: "open".to_string(),
                    args: vec![target.path.clone()],
                    workdir: None,
                }
            }
            #[cfg(not(target_os = "macos"))]
            {
                return Err(CoreError::UnsupportedPlatform(
                    "les bundles .app ne se lancent que sur macOS".into(),
                ));
            }
        }
        LaunchKind::WindowsShortcut => {
            #[cfg(windows)]
            {
                return Err(CoreError::UnsupportedPlatform(
                    "le lancement .lnk doit passer par ShellExecute dans la couche Tauri Windows"
                        .into(),
                ));
            }
            #[cfg(not(windows))]
            {
                return Err(CoreError::UnsupportedPlatform(
                    "les raccourcis .lnk ne se lancent que sur Windows".into(),
                ));
            }
        }
        LaunchKind::Url => CommandSpec {
            program: opener_program().to_string(),
            args: vec![target.path.clone()],
            workdir: None,
        },
        LaunchKind::Unknown => {
            return Err(CoreError::InvalidTarget(
                "type de cible de lancement inconnu".into(),
            ))
        }
    };

    if let Some(workdir) = &specs.workdir {
        let dir = Path::new(workdir);
        if !dir.is_dir() {
            return Err(CoreError::InvalidTarget(format!(
                "dossier de travail introuvable : {workdir}"
            )));
        }
    }

    let mut command = Command::new(&specs.program);
    command.args(&specs.args);
    if let Some(workdir) = &specs.workdir {
        command.current_dir(workdir);
    }

    let display = format!("{} {}", specs.program, specs.args.join(" "));
    let child = command.spawn().map_err(|error| {
        CoreError::InvalidTarget(format!("échec du lancement de {display} : {error}"))
    })?;
    let pid = child.id();
    db.mark_launched(&game.id)?;
    Ok((
        LaunchResult {
            pid,
            command: display,
        },
        child,
    ))
}

struct CommandSpec {
    program: String,
    args: Vec<String>,
    workdir: Option<String>,
}

fn opener_program() -> &'static str {
    if cfg!(target_os = "macos") {
        "open"
    } else if cfg!(windows) {
        "explorer"
    } else {
        "xdg-open"
    }
}
