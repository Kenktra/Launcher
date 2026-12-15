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

## Mises à jour en place

Le launcher se met à jour sans réinstallation : il télécharge le paquet signé,
l'installe par-dessus la version existante, puis redémarre. La bibliothèque
SQLite, les comptes et les réglages restent sur l'appareil.

La vérification se fait dans **Réglages → Mises à jour**. Windows utilise
l'installeur NSIS en mode passif ; macOS et Linux remplacent l'application.
Android et iOS gardent le téléchargement de l'installeur système.

### Clé de signature (une seule fois)

`bundle.createUpdaterArtifacts` est activé dans `tauri.conf.json`. Le build de
release a donc besoin de la clé privée :

1. générer la paire une seule fois (la clé privée reste hors du dépôt) :
   ```bash
   bunx @tauri-apps/cli signer generate -w .updater-signing.key
   ```
2. copier le contenu de `.updater-signing.key` dans le secret GitHub
   `TAURI_SIGNING_PRIVATE_KEY` (Settings → Secrets and variables → Actions) ;
3. si la clé a un mot de passe, ajouter
   `TAURI_SIGNING_PRIVATE_KEY_PASSWORD` ;
4. garder la clé en lieu sûr : sans elle, aucune mise à jour ne peut être
   signée ;
5. la clé publique est déjà dans
   `apps/desktop/src-tauri/tauri.conf.json` (`plugins.updater.pubkey`).

Ne régénère pas la paire si l'application est déjà distribuée : les anciennes
versions refuseraient la nouvelle signature. La clé privée ne doit jamais
être commitée.

### Signature Authenticode Windows (optionnelle)

Pour éviter le faux positif Defender sur l'installateur NSIS, ajoute deux
secrets dans **Settings → Secrets and variables → Actions** :

- `WINDOWS_CERTIFICATE` : le fichier PFX encodé en base64 ;
- `WINDOWS_CERTIFICATE_PASSWORD` : son mot de passe.

La CI importe le certificat, puis passe `certificateThumbprint`, SHA-256 et un
timestamp DigiCert à Tauri. Le certificat Authenticode signe l'application et
l'installateur. Il est distinct de la clé minisign `TAURI_SIGNING_PRIVATE_KEY`,
qui signe le manifeste de mise à jour.

Sans certificat, le build continue, mais Defender peut signaler le fichier.
Dans ce cas, utilise le MSI ou le ZIP portable, et signale le faux positif à
Microsoft : <https://www.microsoft.com/en-us/wdsi/filesubmission>.
Pour un projet open source, SignPath Foundation peut fournir un certificat
gratuit : <https://signpath.org/>.

### Publication

La CI publie `latest.json` avec la release. Il référence :

```text
GameLauncher-<version>-windows-x64-setup.exe   (NSIS)
GameLauncher-<version>-linux-x86_64.AppImage
GameLauncher-<version>-macos.app.tar.gz
```

Chaque paquet est accompagné de sa signature `.sig`. L'endpoint de
l'application est :

```text
https://github.com/Kenktra/Launcher/releases/latest/download/latest.json
```

Si `TAURI_SIGNING_PRIVATE_KEY` manque, la CI construit des installeurs normaux
sans mise à jour en place et affiche un avertissement. Dans ce cas,
`latest.json` est absent et l'application propose le téléchargement manuel.

### Build local signé

```bash
export TAURI_SIGNING_PRIVATE_KEY="$(cat .updater-signing.key)"
export TAURI_SIGNING_PRIVATE_KEY_PASSWORD=""   # si la clé n'a pas de mot de passe
cd apps/desktop
bunx @tauri-apps/cli build
```

Sans ces variables, un build local qui crée les artefacts de mise à jour
échoue. Pour un build local sans mise à jour en place :

```bash
bunx @tauri-apps/cli build --config '{"bundle":{"createUpdaterArtifacts":false}}'
```

## CI — `.github/workflows/release.yml`

Déclencheurs : chaque push sur `main` ou `freebuff/**`, tag `v*`, ou
`workflow_dispatch`. Seuls les pushes sur `main` et les tags `v*` publient une
release. Les branches `freebuff/**` construisent les installeurs sans toucher à
`latest` : une version plus basse ne doit pas masquer la dernière version.
La release est **publiée automatiquement** pour que les
liens stables du `README.md` fonctionnent. Le `.exe` NSIS et le ZIP portable
Windows sont requis ; un MSI, une APK ou un format Linux/macOS manquant
produit un avertissement sans bloquer les autres installeurs. Le CLI est invoqué de
façon cohérente avec `bunx @tauri-apps/cli` (dont le binaire est `tauri`)
plutôt qu'avec `tauri-action`, afin que le chemin local et le chemin CI soient
identiques.

### Version des installeurs

La version de base est lue dans `package.json`. Un push sur `main` publie
cette version : incrémente-la avec `bun run version:set X.Y.Z` avant de
fusionner, et la CI crée le tag `vX.Y.Z` avec la release. Un tag `v*` poussé
manuellement doit correspondre à `package.json`. Un push sur `main` refuse de
construire la release si le tag `vX.Y.Z` existe déjà : incrémente la version
avant chaque fusion. Les branches `freebuff/**` ne publient pas : elles
construisent une version de test `MAJOR.MINOR.<numéro du run>`.

Avant de changer de version majeure ou mineure :

```bash
bun run version:set 1.2.0
bun run version:check
```

La commande met à jour les six emplacements : `package.json`,
`apps/desktop/package.json`, `tauri.conf.json`, `Cargo.toml`, `Cargo.lock` et
`APP_VERSION` dans `src/config/env.ts`. La CI et le job `prepare` de la
release refusent un dépôt incohérent. Le numéro affiché par l'application est
celui du build CI, pas seulement la version de base.

| Job | Runner | Sortie |
|---|---|---|
| `desktop` | Ubuntu 22.04, Windows, macOS | NSIS/MSI, AppImage/deb/rpm, dmg |
| `android` | Ubuntu | APK debug-signé (sideload) |
| `ios-scaffold` | macOS | projet Xcode généré, best effort, non bloquant |
| `release` | Ubuntu | noms stables + `latest.json` + `SHA256SUMS.txt` + release publiée |

Les artefacts desktop sont collectés dans `target/release/bundle` ou
`apps/desktop/src-tauri/target/release/bundle`, y compris la cible macOS
universelle `target/universal-apple-darwin/release/bundle`. Le job de release
normalise les noms et publie les formats disponibles ; un format manquant
produit un avertissement, sans bloquer les autres :

```text
GameLauncher-<version>-windows-x64-setup.exe
GameLauncher-<version>-windows-x64.msi
GameLauncher-<version>-windows-x64-portable.zip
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
- `tsconfig.json` doit inclure les sources de `src/` et non d'anciens modules
  serveur supprimés, sinon `tsc --noEmit` échouera.
- `apps/desktop/src-tauri/tauri.conf.json` doit lancer **Vite** :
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
- `bun run version:check` doit passer : les six emplacements de version
  doivent être identiques avant le build.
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

Le job `release` publie aussi des copies sans numéro de version
(`GameLauncher-windows-x64-setup.exe`, `GameLauncher-android.apk`, etc.) pour
les liens stables du `README.md`. Ces liens ne fonctionnent qu'après la
publication de la release.

### Installateurs Windows

- **NSIS** : installation par utilisateur (`currentUser`), langues
  français/anglais avec sélecteur au lancement, icône de l'application,
  raccourcis groupés dans le dossier « GameLauncher » du menu Démarrer.
  Le bootstrapper WebView2 est embarqué (`embedBootstrapper`) : le runtime est
  téléchargé seulement s'il manque sur l'appareil. Compression `bzip2`.
- **MSI** : localisé en français (`bundle.windows.wix.language = "fr-FR"`).
  Un seul MSI est publié ; le job `release` normalise tous les `*.msi` vers
  `GameLauncher-<version>-windows-x64.msi`.
- **ZIP portable** : l'exécutable release est aussi publié dans
  `GameLauncher-<version>-windows-x64-portable.zip`, sans installation.
- Sans `WINDOWS_CERTIFICATE`, les deux installateurs ne sont pas signés :
  SmartScreen et Defender peuvent afficher un avertissement (voir ci-dessous).

## Distribution et avertissements

- **Windows** : sans certificat Authenticode, SmartScreen peut afficher
  « Windows a protégé votre PC » et Defender peut signaler un faux positif.
  Le MSI ou le ZIP portable servent de secours. Avec `WINDOWS_CERTIFICATE`,
  les binaires sont signés. Signaler un faux positif :
  <https://www.microsoft.com/en-us/wdsi/filesubmission>.
- **macOS** : l'app n'est pas notariée. Gatekeeper peut bloquer le premier
  lancement ; l'utilisateur doit ouvrir via clic droit → Ouvrir ou
  Réglages → Confidentialité et sécurité. Aucun compte développeur payant.
- **Linux** : AppImage peut nécessiter `chmod +x` et `libfuse2` ; `.deb`/`.rpm`
  s'installent via le gestionnaire de paquets.
- **Android** : APK debug-signé pour sideload. Pas de Play Store dans ce lot.
  Les mises à jour installées par-dessus un APK signé avec une autre clé
  échouent ; conserver la même clé pour les versions ultérieures.
- **iOS** : pas d'IPA autonome. AltStore/SideStore avec un Apple ID gratuit,
  expiration après 7 jours. L'app reste limitée à la bibliothèque locale ;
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
