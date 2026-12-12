# Game Launcher — launcher personnel natif, hors ligne

Application **native** (Tauri 2 + React/TypeScript) avec un cœur local **Rust/SQLite**.
Elle fonctionne sans réseau et sans serveur. Un compte local protège l’accès.
La bibliothèque, les scans, les lancements et les données de jeu restent sur l’appareil.

## Télécharger les installeurs

Dernière version publiée : **[github.com/Kenktra/Launcher/releases/latest](https://github.com/Kenktra/Launcher/releases/latest)**

| Plateforme | Fichier | Lien direct |
|---|---|---|
| Windows | Installateur NSIS | [GameLauncher-windows-x64-setup.exe](https://github.com/Kenktra/Launcher/releases/latest/download/GameLauncher-windows-x64-setup.exe) |
| Windows | Paquet MSI | [GameLauncher-windows-x64.msi](https://github.com/Kenktra/Launcher/releases/latest/download/GameLauncher-windows-x64.msi) |
| Windows | ZIP portable (sans installation) | [GameLauncher-windows-x64-portable.zip](https://github.com/Kenktra/Launcher/releases/latest/download/GameLauncher-windows-x64-portable.zip) |
| Linux | AppImage | [GameLauncher-linux-x86_64.AppImage](https://github.com/Kenktra/Launcher/releases/latest/download/GameLauncher-linux-x86_64.AppImage) |
| Linux | Debian/Ubuntu | [GameLauncher-linux-amd64.deb](https://github.com/Kenktra/Launcher/releases/latest/download/GameLauncher-linux-amd64.deb) |
| Linux | Fedora/RHEL | [GameLauncher-linux-x86_64.rpm](https://github.com/Kenktra/Launcher/releases/latest/download/GameLauncher-linux-x86_64.rpm) |
| macOS | Image disque | [GameLauncher-macos.dmg](https://github.com/Kenktra/Launcher/releases/latest/download/GameLauncher-macos.dmg) |
| Android | APK (sideload) | [GameLauncher-android.apk](https://github.com/Kenktra/Launcher/releases/latest/download/GameLauncher-android.apk) |
| iOS | Pas d’IPA signé | Voir [docs/BUILD.md](docs/BUILD.md) (AltStore/SideStore, Apple ID gratuit) |

Les fichiers `SHA256SUMS.txt` sont joints à chaque release.

> **Version test Windows 11** : une application séparée avec un host local est
> publiée en prerelease. Voir [`docs/HOST_TEST.md`](docs/HOST_TEST.md).

> La CI publie la release automatiquement (workflow `Release installers`).
> Si la page est vide, lancez ce workflow depuis l’onglet **Actions** ; les
> liens ci-dessus fonctionnent dès que la release est créée.

Les binaires Windows ne sont signés que si le certificat de signature de la CI
est configuré. Sans certificat, SmartScreen et Windows Defender peuvent
afficher un avertissement. Si le `.exe` est bloqué, utilise le `.msi` ou le ZIP
portable. Sur macOS, Gatekeeper affiche un avertissement (application non
notariée).

**Mise à jour en place** : dans l’application, ouvre **Réglages → Mises à jour**,
puis **Installer la mise à jour**. L’application télécharge la nouvelle version,
l’installe par-dessus l’ancienne et redémarre. Elle ne réinstalle pas tout et
conserve la bibliothèque, les comptes et les réglages. Cette mise à jour
demande la clé `TAURI_SIGNING_PRIVATE_KEY` dans la CI ; sans elle, télécharge
le nouvel installateur manuellement.

## Fonctionnalités

- **Bibliothèque locale** : ajout par fichier ou dossier, titres, arguments, dossier de
  travail et jaquette personnalisée.
- **Lancement natif** : Windows `.exe` et `.lnk`, macOS `.app`, Linux AppImage,
  `.desktop` et scripts avec confirmation explicite.
- **Scan de jeux installés** : dossiers Steam, applications, bundles macOS, entrées
  `.desktop`, avec progression, annulation et timeout.
- **Connus** : accepte, ignore ou bannis un résultat. Ces décisions restent sur
  l’appareil. Les installateurs, mises à jour, raccourcis, outils de
  développement et composants techniques sont masqués par défaut ; le bouton
  **Afficher** les fait réapparaître et permet de les ajouter.
- **Série de jours** : une flamme à sept paliers montre la régularité sur
  l’accueil, la page Progression et le profil.
- **Survol discret** : le masque de couleur au survol est désactivé par défaut.
  Active-le dans **Réglages → Survol des jeux**.
- **Temps de jeu** : mesuré à la fin du processus quand le lanceur peut l’attendre.
- **Compte local** : pseudo et mot de passe vérifiés sur l’ordinateur. Aucun e-mail,
aucun serveur, aucun appel réseau.
- **Super administrateur local** : compte provisoire `superadmin` / `superadmin`,
  créé sur l’appareil. Voir [`docs/LOCAL_ADMIN.md`](docs/LOCAL_ADMIN.md).
- **Studios de jeux** : équipes, recrutement, projets, messagerie, versions, bêta,
  bugs, statistiques, badges et validation par le Super Admin. Aperçu local documenté
  dans [`docs/STUDIOS.md`](docs/STUDIOS.md).
- **Neuf thèmes** Liquid Glass / neutres, favoris, recherche, tri, couvertures de secours.
- **Mise à jour en place** : installation signée par-dessus la version existante,
  avec une barre de progression puis redémarrage automatique. Aucune
  réinstallation complète, aucune donnée locale supprimée.
- **Hors ligne par défaut** : la bibliothèque, les comptes et les réglages restent sur
  l’appareil. Seule la recherche de mise à jour contacte GitHub, quand tu la lances.

## Stack

| Couche | Technologie |
|---|---|
| Interface | React 19, TypeScript, Vite, Tailwind CSS 4 |
| Hôte natif | Tauri 2 (desktop, Android, iOS) |
| Cœur local | Rust, SQLite (`crates/launcher-core`) |
| CI | GitHub Actions : tests, build desktop, APK Android, projet iOS non signé |

## Démarrage

Prérequis : Bun, Rust stable et les dépendances système Tauri de votre OS
(voir [`docs/BUILD.md`](docs/BUILD.md)).

```bash
bun install
bun run dev                 # aperçu web (sans lancement natif)
bun run desktop:dev         # fenêtre Tauri + Vite
```

Vérifications :

```bash
bun run lint
bun run test:ui
bun run build
cargo test -p launcher-core
```

Build natif local :

```bash
bun run desktop:build
# ou
cd apps/desktop
bunx @tauri-apps/cli build
```

Les installateurs desktop et l’APK Android sont produits par
`.github/workflows/release.yml` (release brouillon). Voir
[`docs/BUILD.md`](docs/BUILD.md) pour Windows/macOS/Linux/Android/iOS et les
avertissements de signature.

## Structure

| Chemin | Rôle |
|---|---|
| `src/launcher/` | Shell, pages, store, pont Tauri et composants de la bibliothèque |
| `crates/launcher-core/` | SQLite, ajout, lancement, scan, palettes |
| `apps/desktop/src-tauri/` | Commandes Tauri et configuration native |
| `.github/workflows/` | CI et release brouillon multi-plateformes |
| `docs/BUILD.md` | Prérequis et builds détaillés |

## Limites connues

- Cette VM de développement n’a pas GTK/WebKit, Xcode, Java ni Android SDK : les
  builds Tauri desktop, Android et iOS **n’ont pas été exécutés ici**. La CI est le
  chemin prévu ; un test d’installation réel reste nécessaire. La mise à jour en
  place n’a pas été testée sur Windows/macOS/Linux dans cette VM.
- Le scan et le lancement arbitraire d’applications ne sont pas autorisés par iOS.
  iOS est limité à la bibliothèque locale ; les liens profonds ne sont pas encore
  branchés. AltStore / SideStore avec un Apple ID gratuit est documenté, sans
  certificat payant.
- Android est pris en charge par Tauri, mais l’accès aux fichiers et le lancement
  dépendent des permissions et des intents du système ; les APK sont debug-signés
  pour sideload.
- Les jaquettes restent locales. Aucune image n’est envoyée sur le réseau.
- Le mot de passe local n’a pas de récupération par e-mail : sans lui, l’accès à
  l’application est bloqué. Les données restent dans la base SQLite de l’appareil.
