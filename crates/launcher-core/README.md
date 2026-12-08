# launcher-core

Cœur local Rust de GameLauncher, indépendant de Tauri et de GTK.

## Modules

- `db` : SQLite (rusqlite bundled), migrations, jeux, cibles de lancement, résultats de scan, bannis/ignorés, outbox, état de sync, cache de palettes.
- `add` : inspection d’exécutables et de `.desktop`, résolution `Exec`, empreinte, détection de doublons, insertion locale.
- `launch` : lancement natif sans shell arbitraire ; refuse les interpréteurs shell et exige la confirmation du premier lancement.
- `scan` : scan annulable avec timeout, exclusions, progression et écriture SQLite.
- `heuristics` : Steam manifests, `.desktop`, `.lnk`, `.app`, `.exe`, AppImage, Unity/Godot/Unreal, entrées de désinstallation, clés de bannissement stables.
- `palette` : extraction median cut + cache SQLite.
- `sync` : payloads qui excluent chemins, exécutables, arguments et dossiers de travail.

## Tests

Depuis ce dossier :

```bash
cargo fmt
cargo test -p launcher-core
```

Le crate n’a pas de workspace racine dans son périmètre ; `cargo test -p launcher-core` fonctionnera dès que la racine du dépôt ajoutera un workspace incluant ce crate.

## Plateformes

- Linux : `.desktop`, exécutables, AppImage, scan fichiers, palettes, SQLite. Testé ici.
- Windows : `.exe` reconnu, `.lnk` volontairement non lancé par ce crate (nécessite `ShellExecute` dans la couche Tauri Windows).
- macOS : `.app` reconnu et lancé via `open` ; le parsing de bundle lit `Info.plist`. Non compilé/testé ici.
- Android/iOS : le scan natif et le lancement passent par les plugins Tauri/Kotlin/Swift, pas par ce crate.

Le scan ne lance jamais un fichier : il lit uniquement les métadonnées et les manifestes.
