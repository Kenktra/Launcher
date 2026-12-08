# Build et distribution — GameLauncher

Ce document décrit les builds locaux et la CI. Les workflows ont été ajoutés
mais **n'ont pas été exécutés sur cette VM** : aucun build Windows, macOS ou
iOS n'a été vérifié ici. Ne considérez pas un artefact comme validé avant de
l'avoir installé et lancé sur sa plateforme.

## Prérequis

### Toutes plateformes

- **Bun 1.4+** (`https://bun.sh`) ;
- **Rust stable** via `rustup` (`https://rustup.rs`) ;
- le CLI Tauri est invoqué avec `bunx @tauri-apps/cli` ; il doit être déclaré
  dans `package.json` (`@tauri-apps/cli` en `devDependencies`) pour un build
  reproductible ;
- Node.js est présent sur les runners GitHub, mais Bun reste le gestionnaire
  de dépendances du dépôt (`bun.lock`).

### Linux (Ubuntu 22.04+)

Paquets système nécessaires au WebView et au bundling :

```bash
sudo apt-get update
sudo apt-get install -y \
  libwebkit2gtk-4.1-dev \
  libayatana-appindicator3-dev \
  librsvg2-dev \
  patchelf \
  libssl-dev \
  build-essential \
  rpm \
  libfuse2
```

Sans `sudo`, le build Tauri Linux ne peut pas aboutir. C'est le cas de la VM
de développement de ce chat : elle ne peut donc pas produire ni tester
l'installeur Linux Tauri, même si le frontend et le crate Rust compilent.

### Windows

- WebView2 (présent sur Windows 10/11 récents) ;
- Rust MSVC et Visual Studio Build Tools ;
- Bun.

### macOS

- Xcode et les Command Line Tools ;
- Rust stable avec la cible macOS ;
- Bun.

### Android

- JDK 17 ;
- Android SDK : `platforms;android-34`, `build-tools;34.0.0` ;
- NDK `26.1.10909125` (ou version compatible déclarée dans le projet généré) ;
- cibles Rust : `aarch64-linux-android`, `armv7-linux-androideabi`,
  `i686-linux-android`, `x86_64-linux-android` ;
- variables `ANDROID_HOME`, `NDK_HOME`, `ANDROID_NDK_HOME`, `JAVA_HOME`.

### iOS

- macOS + Xcode ;
- Rust stable et cibles Apple ;
- un Apple ID gratuit pour AltStore/SideStore. Aucun certificat payant n'est
  requis, mais l'installation expire après 7 jours et doit être renouvelée.

### iOS avec AltStore/SideStore (sans certificat payant)

1. Générer le projet iOS : `cd apps/desktop && bunx @tauri-apps/cli ios init`.
2. Ouvrir `apps/desktop/src-tauri/gen/apple` dans Xcode et choisir son Apple ID
   gratuit comme *Team* de signature.
3. Construire l'archive/IPA depuis Xcode (`Product > Archive`) ou avec
   `bunx @tauri-apps/cli ios build` si la signature est configurée.
4. Installer l'IPA avec AltStore ou SideStore ; l'app doit être re-signée avec
   le même Apple ID tous les 7 jours. Aucun compte développeur payant n'est
   nécessaire. La CI ne produit pas d'IPA signé : elle génère seulement le
   projet Xcode (job `ios-scaffold`, non bloquant).

## Build local

```bash
bun install --frozen-lockfile
bun run build
cd apps/desktop
bunx @tauri-apps/cli build
```

Ou avec le script fourni :

```bash
bash scripts/build-local.sh
bash scripts/build-local.sh --debug
bash scripts/build-local.sh --no-bundle
```

Les bundles sont cherchés dans :

- `target/release/bundle/` (workspace Cargo à la racine) ;
- `apps/desktop/src-tauri/target/release/bundle/` (cible locale du crate Tauri).

Pour les empreintes :

```bash
bash scripts/checksums.sh target/release/bundle SHA256SUMS.txt
```

## CI — `.github/workflows/release.yml`

Déclencheurs : tag `v*` ou `workflow_dispatch`. La release créée est un
**brouillon** ; elle doit être relue avant publication. Le CLI est invoqué de
façon cohérente avec `bunx @tauri-apps/cli` (dont le binaire est `tauri`)
plutôt qu'avec `tauri-action`, afin que le chemin local et le chemin CI soient
identiques.

| Job | Runner | Sortie |
|---|---|---|
| `desktop` | Ubuntu 22.04, Windows, macOS | NSIS/MSI, AppImage/deb/rpm, dmg |
| `android` | Ubuntu | APK debug-signé (sideload) |
| `ios-scaffold` | macOS | projet Xcode généré, best effort, non bloquant |
| `release` | Ubuntu | noms stables + `SHA256SUMS.txt` + draft release |

Les artefacts desktop sont collectés dans `target/release/bundle` ou
`apps/desktop/src-tauri/target/release/bundle`, y compris la cible macOS
universelle `target/universal-apple-darwin/release/bundle`. Le job de release
normalise les noms et échoue si un format attendu manque :

```text
GameLauncher-<version>-windows-x64-setup.exe
GameLauncher-<version>-windows-x64.msi
GameLauncher-<version>-linux-x86_64.AppImage
GameLauncher-<version>-linux-amd64.deb
GameLauncher-<version>-linux-x86_64.rpm
GameLauncher-<version>-macos.dmg
GameLauncher-<version>-android.apk
```

Le fichier `SHA256SUMS.txt` accompagne la release. Aucun secret n'est écrit
dans le dépôt.

### Points à vérifier avant de faire confiance à la CI

- `package.json` doit contenir `@tauri-apps/cli` et les scripts utilisés par la
  CI (`build`, `lint`, `test:ui`).
- `tsconfig.json` ne doit plus inclure `server.ts` ni les modules Express
  supprimés, sinon `tsc --noEmit` échouera après le pivot.
- `apps/desktop/src-tauri/tauri.conf.json` doit lancer **Vite** et non
  l'ancien serveur Express :
  - `beforeDevCommand` doit démarrer Vite (port 5173) ;
  - `devUrl` doit pointer sur `http://localhost:5173` ;
  - `beforeBuildCommand` doit fonctionner avec Bun (`bun --cwd ../.. run build`
    ou équivalent) ;
  - `frontendDist` doit rester `../../../dist`.
- Les projets mobiles `apps/desktop/src-tauri/gen/android` et
  `apps/desktop/src-tauri/gen/apple` doivent exister ou être générés par
  `tauri android init` / `tauri ios init`.
- Le crate `crates/launcher-core` et le workspace Cargo racine doivent exister
  pour `cargo test -p launcher-core`.
- Le job `tauri-linux` vérifie la compilation ; il peut échouer si les
  dépendances système ou le CLI Tauri ne sont pas à jour.
- `bunx @tauri-apps/cli build` doit trouver `src-tauri` depuis
  `apps/desktop`. Si le CLI change de convention, ajuster le `working-directory`.
- Le job Android utilise `--debug` : l'APK est signé avec la clé debug, pas avec
  une clé de release. Pour une distribution Android pérenne, générer un
  keystore et le stocker dans les secrets, puis adapter la configuration de
  signature dans le projet généré. Ne jamais committer le keystore.
- Le job iOS ne produit **pas** d'IPA signé : sans certificat Apple payant,
  Xcode/AltStore/SideStore restent nécessaires. Le job est non bloquant et ne
  doit pas être présenté comme un installeur iOS.

## CI — `.github/workflows/ci.yml`

Sur push (`main`, `freebuff/**`) et pull request :

- `frontend` : `bun install --frozen-lockfile`, `bun run lint`,
  `bun run test:ui`, `bun run build` ;
- `rust-core` : `cargo test -p launcher-core` (ou `cargo test` dans le crate) ;
- `tauri-linux` : compilation Tauri `--debug --no-bundle` sur Ubuntu avec les
  dépendances système.

Ces jobs ne remplacent pas un test d'installation sur Windows/macOS/iOS.

## Keepalive Supabase — `.github/workflows/supabase-keepalive.yml`

Le plan Supabase Free met un projet en pause après environ sept jours sans
activité. Le workflow planifié quotidien appelle l'Edge Function `health` en **GET** avec
la clé anonyme ; cette fonction doit donc répondre sans service_role et sans
authentification utilisateur. Secrets attendus (Settings → Secrets and
variables → Actions) :

- `SUPABASE_URL` ;
- `SUPABASE_ANON_KEY`.

La clé anonyme est publique par conception, mais elle reste dans les secrets
pour éviter de la disperser dans les logs. Si les secrets sont absents, le job
affiche un avertissement et s'arrête sans échouer. Si le projet est déjà en
pause, le ping échouera : il faut le restaurer depuis le dashboard Supabase.

La clé `service_role` ne doit **jamais** être ajoutée au client, au dépôt ou à
un workflow de build. Elle reste dans les secrets des Edge Functions Supabase.

Un workflow planifié GitHub Actions ne s'exécute que depuis la branche par
défaut du dépôt. Tant que le travail reste sur `freebuff/…`, le keepalive
quotidien ne tournera pas. Le workflow prendra le relais après fusion sur la
branche par défaut ; en attendant, lancer l'application ne suffit pas à le
remplacer. Si le projet est déjà en pause, le ping échoue et une restauration
manuelle depuis le dashboard Supabase est nécessaire.

## Distribution et avertissements

- **Windows** : les binaires ne sont pas signés. SmartScreen peut afficher
  « Windows a protégé votre PC ». Il faut expliquer comment poursuivre ;
  aucun certificat payant n'est utilisé.
- **macOS** : l'app n'est pas notariée. Gatekeeper peut bloquer le premier
  lancement ; l'utilisateur doit ouvrir via clic droit → Ouvrir ou
  Réglages → Confidentialité et sécurité. Aucun compte développeur payant.
- **Linux** : AppImage peut nécessiter `chmod +x` et `libfuse2` ; `.deb`/`.rpm`
  s'installent via le gestionnaire de paquets.
- **Android** : APK debug-signé pour sideload. Pas de Play Store dans ce lot.
  Les mises à jour installées par-dessus un APK signé avec une autre clé
  échouent ; conserver la même clé pour les versions ultérieures.
- **iOS** : pas d'IPA autonome. AltStore/SideStore avec un Apple ID gratuit,
  expiration après 7 jours. L'app reste limitée à la bibliothèque synchronisée ;
  les deep links ne sont pas encore branchés et il n'y a ni énumération ni
  lancement arbitraire d'apps.
- **SmartScreen/Gatekeeper** : ne pas promettre une installation silencieuse
  sans certificat payant.

## Limites de cette VM

La VM de ce chat :

- n'a pas `sudo` : impossible d'installer GTK/WebKit pour un build Tauri Linux ;
- n'a pas Xcode : impossible de compiler iOS/macOS ;
- n'a pas Android SDK/JDK : le job Android doit passer par la CI ou une
  installation locale dédiée ;
- ne peut pas compiler Windows depuis Linux.

Les commandes `bun run lint`, `bun run test:ui`, `bun run build` et
`cargo test -p launcher-core` restent vérifiables localement. Les builds
Tauri/Windows/macOS/iOS doivent être vérifiés par la CI et par une installation
réelle sur chaque plateforme.
