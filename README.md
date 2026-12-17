# Onyx Boot — le launcher communautaire de jeux par Onyx

**Onyx Boot** est le launcher de jeux d’**Onyx** : application **native** (Tauri 2 + React/TypeScript)
avec un cœur local **Rust/SQLite**. Le joueur découvre, installe, organise et lance ses jeux ; le
développeur publie facilement ses créations (Alpha, Bêta, Accès anticipé, version stable), gère
leurs DLC et consulte leurs statistiques publiques. La mascotte **Onyx** accompagne l’utilisateur,
qu’il appelle **« Boss »**.

Tout fonctionne sans réseau et sans serveur obligatoire. Un compte local protège l’accès. La
bibliothèque, les scans, les lancements et les données de jeu restent sur l’appareil.

> **Compatibilité des installations existantes** : les identifiants techniques (`com.gamelauncher.app`,
> dossier de données, base `launcher.db`, clés locales `gl.launcher.*`) et le dépôt GitHub sont
> conservés. Une installation de l’ancienne version est mise à jour sur place et retrouve sa
> bibliothèque, ses comptes, ses réglages et ses profils communautaires.

## Télécharger les installeurs

Dernière version publiée : **[github.com/Kenktra/Launcher/releases/latest](https://github.com/Kenktra/Launcher/releases/latest)**

| Plateforme | Fichier | Lien direct |
|---|---|---|
| Windows | Installateur NSIS | [OnyxBoot-windows-x64-setup.exe](https://github.com/Kenktra/Launcher/releases/latest/download/OnyxBoot-windows-x64-setup.exe) |
| Windows | Paquet MSI | [OnyxBoot-windows-x64.msi](https://github.com/Kenktra/Launcher/releases/latest/download/OnyxBoot-windows-x64.msi) |
| Windows | ZIP portable (sans installation) | [OnyxBoot-windows-x64-portable.zip](https://github.com/Kenktra/Launcher/releases/latest/download/OnyxBoot-windows-x64-portable.zip) |
| Linux | AppImage | [OnyxBoot-linux-x86_64.AppImage](https://github.com/Kenktra/Launcher/releases/latest/download/OnyxBoot-linux-x86_64.AppImage) |
| Linux | Debian/Ubuntu | [OnyxBoot-linux-amd64.deb](https://github.com/Kenktra/Launcher/releases/latest/download/OnyxBoot-linux-amd64.deb) |
| Linux | Fedora/RHEL | [OnyxBoot-linux-x86_64.rpm](https://github.com/Kenktra/Launcher/releases/latest/download/OnyxBoot-linux-x86_64.rpm) |
| macOS | Image disque | [OnyxBoot-macos.dmg](https://github.com/Kenktra/Launcher/releases/latest/download/OnyxBoot-macos.dmg) |
| Android | APK (sideload) | [OnyxBoot-android.apk](https://github.com/Kenktra/Launcher/releases/latest/download/OnyxBoot-android.apk) |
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

- **Identité Onyx Boot** : logo officiel (hexagone d’onyx facetté et découpe play),
  icônes de l’application et de l’installateur, écran de démarrage, connexion, barre
  latérale, notifications, métadonnées et documentation.
- **Mascotte Onyx** : silhouette noire fidèle à la référence (costume, fedora, chemise
  blanche, cravate noire, pince grise) qui appelle l’utilisateur « Boss ». Bibliothèque
  de 10 expressions, 9 poses et 8 animations (SVG transparents, planches PNG 256 × 352,
  manifeste `public/mascot/manifest.json`) et messages contextuels discrets (accueil,
  connexion, chargement, téléchargements, scanner, publication, notifications, presets,
  widgets, thèmes, visite guidée et profil actif). Les contextes de messages `launch`, `error`,
  `success` et `update` sont définis dans `onyxMessages.ts` pour les prochains écrans
  dédiés. Voir [`docs/MASCOT.md`](docs/MASCOT.md).
- **Accueil allégé** : point de départ avec reprise de session, jeux récents, favoris,
  activité communautaire concise et accès rapides. Le reste vit sur les pages dédiées.
- **Bibliothèque horizontale et personnalisable** : cartes de jeux horizontales
  (pochette, titre, plateforme, temps de jeu, actions), rangées défilantes sur l’accueil,
  grille compacte de pochettes dans la bibliothèque et le catalogue. Dispositions
  enregistrées (grille, rangées, liste), taille des cartes, informations affichées,
  collections, épinglage, réorganisation, masquage et catégories ; compatibles avec la
  recherche et les actions existantes.
- **Presets exportables et import sécurisé** : format JSON versionné (`onyx.preset`),
  export avec nom, description et image de présentation, aperçu et comparaison avant
  application, choix des sections, détection des composants manquants, retour à la
  configuration précédente. Aucun code exécuté ; les widgets communautaires exigent des
  permissions explicites. Voir [`docs/WIDGETS.md`](docs/WIDGETS.md).
- **Widgets et menus contextuels** : horloge, calendrier, notes rapides, météo, minuteur,
  chronomètre, statistiques de jeu, téléchargements, amis, système, raccourcis avec
  dossiers (logo de l’application principale et minuscule indicateur de coin, liste au
  clic), widgets communautaires exécutés dans un cadre isolé avec permissions, limites
  de ressources et gestion d’erreurs. Menus contextuels sur les bords, la bibliothèque,
  les widgets, les raccourcis et les notifications, avec actions réordonnables.
- **Mobile à une main** : navigation inférieure dans la zone du pouce, panneaux qui
  s’ouvrent depuis le bas, cibles tactiles agrandies, zones de sécurité, raccourcis
  personnalisables (accueil, bibliothèque, catalogue, widgets, notifications, réglages…)
  et adaptation aux orientations et tailles d’écran.
- **Centre de notifications** : 16 catégories (les 14 demandées — téléchargements,
  mises à jour, jeux, erreurs, amis, messages, publication, launcher, événements,
  système — plus lancement de jeu et minuteur terminé), préférences par compte (son,
  visuel, priorité, pause, horaires silencieux, desktop/mobile séparés), épinglage sur
  l’accueil (déplaçable, réductible, fermable, expiration, action rapide).
- **Animations à ressort et retour haptique** : transitions discrètes (fenêtres, menus,
  panneaux, cartes, notifications, boutons), retour haptique réel uniquement si
  l’appareil le prend en charge et s’il est activé, alternatives visuelles et respect de
  « réduire les animations ».
- **Mode Lite « zéro latence »** : activation manuelle ou automatique (seuil de batterie
  modifiable, 15 % par défaut), réduction des fonds animés, flous, ombres et animations,
  suspension des widgets secondaires, badge discret ; téléchargements, notifications
  importantes, sauvegarde, sécurité, synchronisation et bibliothèque restent actifs.
- **Thèmes personnalisés et boutique locale** : éditeur complet (couleurs principales et
  secondaires, fonds, typographie, formes, boutons, transparence, flous, ombres, bordures,
  animations, icônes, widgets, notifications) avec aperçu en temps réel, contrôle de
  contraste WCAG et correction automatique. Boutique locale (`/shop`) avec 9 catégories,
  publication réelle depuis « Publier une création » ou depuis l’éditeur de thèmes,
  Presets & configurations, Widgets installés et Profils d’usage ; validation par
  catégorie, aperçu réel, favoris, notes, signalements (2 comptes → attente de modération,
  statut conservé si l’auteur met à jour), modération Super Admin, consentement explicite
  pour les widgets et installateurs réels. **Gratuit uniquement** : aucun paiement ni
  fausse publication ; les contenus sont stockés sur l’appareil, sans serveur
  communautaire central.
- **Profils d’usage et pilule de mode** : pilule discrète en haut de l’écran, changement
  en un clic (Travail, Gaming, Minimal, Performance, Création, Personnalisé), profils
  personnels (créer, capturer, dupliquer, renommer, supprimer, exporter/importer),
  application immédiate des widgets, raccourcis, bibliothèque, notifications, animations,
  fonds, applications favorites, affichage, performance et mode Lite.
- **Recherche intelligente** : carte de résultat instantané avant les résultats classiques
  (calculs sans `eval`, minuteurs, commandes internes), applications, jeux, paramètres,
  widgets, raccourcis et fichiers autorisés de la bibliothèque, avec action rapide et
  confirmation pour les actions sensibles.
- **Scanner intelligent** : classification multi-indices (jeux, applications, logiciels,
  outils de développement, launchers, émulateurs, système, éléments potentiellement
  inutiles, inconnus « À identifier ») avec niveau de confiance, reconnaissance de
  logiciels connus, détection des doublons, actions de correction, exclusions de
  dossiers et base locale d’apprentissage. Le scanner ne modifie, ne supprime et
  n’exécute jamais les fichiers analysés ; rien n’est ajouté sans accord.
- **Publication accessible** : assistant en 5 étapes (informations, présentation,
  version stable/alpha/bêta/accès anticipé, fichiers et lancement, vérification),
  validation d’intégrité SHA-256, récapitulatif public et envoi à la validation
  administrative existante (Super Admin). **Limite** : les fichiers sont déclarés
  (nom, taille, contenu/empreinte) ; aucun build binaire n’est téléversé ni servi
  tant qu’il n’y a pas de serveur central.
- **Statistiques publiques** : téléchargements, téléchargements réussis, installations,
  lancements, joueurs en ligne (sessions avec expiration), évolution sur 30 jours
  et historique des versions. **Limite** : implémentation locale ; les compteurs de
  démonstration du seed studios sont encore additionnés, les actions réelles
  (téléchargement/installation/lancement) ne sont pas encore branchées aux API
  d’événements et la présence en ligne reflète l’ouverture de la fiche, pas une
  session de jeu réelle.
- **DLC et contenus additionnels** : création par le développeur (personnages, extensions,
  packs, autres ou type personnalisé), versions indépendantes, compatibilité avec le jeu
  parent, dépendances et incompatibilités vérifiées avant installation, validation et
  modération administrative, installation/mise à jour/désinstallation. **Limite** :
  l’installation enregistre localement l’activation après contrôle de compatibilité ;
  aucun fichier DLC n’est téléchargé ni activé au lancement sans backend.
- **Profils communautaires** : identité stable, pseudo unique, avatars et bannières,
  badges réels, confidentialité, amis, activité, comparaison par identifiants.
- **Bibliothèque locale** : ajout par fichier ou dossier, titres, arguments, dossier de
  travail et jaquette personnalisée.
- **Lancement natif** : Windows `.exe` et `.lnk`, macOS `.app`, Linux AppImage,
  `.desktop` et scripts avec confirmation explicite.
- **Série de jours, progression, thèmes Liquid Glass, mises à jour en place** : conservés.
- **Compte local** : pseudo et mot de passe vérifiés sur l’ordinateur. Aucun e-mail,
  aucun serveur, aucun appel réseau. Super administrateur local provisoire
  `superadmin` / `superadmin` (voir [`docs/LOCAL_ADMIN.md`](docs/LOCAL_ADMIN.md)).
- **Studios de jeux** : équipes, recrutement, projets, messagerie, versions, bêta,
  bugs, statistiques, badges et validation par le Super Admin. Voir
  [`docs/STUDIOS.md`](docs/STUDIOS.md).

## Stack

| Couche | Technologie |
|---|---|
| Interface | React 19, TypeScript, Vite, Tailwind CSS 4 |
| Hôte natif | Tauri 2 (desktop, Android, iOS) |
| Cœur local | Rust, SQLite (`crates/launcher-core`) |
| CI | GitHub Actions : build desktop, APK Android, projet iOS non signé, release |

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
`.github/workflows/release.yml`. Voir [`docs/BUILD.md`](docs/BUILD.md) pour
Windows/macOS/Linux/Android/iOS et les avertissements de signature.

## Structure

| Chemin | Rôle |
|---|---|
| `src/launcher/` | Shell, pages, store, pont Tauri et composants de la bibliothèque |
| `src/launcher/scanner/` | Moteur de classification, reconnaissance, règles locales du scanner |
| `src/launcher/platform/` | Publication, statistiques publiques et DLC |
| `src/launcher/mascot/` | Mascotte Onyx et messages contextuels |
| `src/launcher/brand/` | Composants de marque Onyx Boot |
| `public/brand/` | Logo et actifs Onyx Boot (SVG/PNG) |
| `scripts/onyx-brand/` | Générateur des actifs de marque et des icônes |
| `crates/launcher-core/` | SQLite, ajout, lancement, scan, palettes |
| `apps/desktop/src-tauri/` | Commandes Tauri et configuration native |
| `.github/workflows/` | CI et release multi-plateformes |
| `RAPPORT_TRANSFORMATION_ONYX_BOOT.md` | Rapport de la transformation précédente (v1.7.0) |
| `RAPPORT_EVOLUTION_ONYX_BOOT.md` | Rapport de l’évolution complète (v1.8.0) |
| `docs/MASCOT.md` | Bibliothèque d’assets et intégration de la mascotte |
| `docs/WIDGETS.md` | Widgets, menus contextuels et extensions communautaires |

## Limites connues

- Les builds Tauri desktop, Android et iOS sont exécutés par la CI ; un test
  d’installation réel sur Windows reste nécessaire avant de garantir l’installateur.
- Le scan de disque et le lancement natif nécessitent l’application native ; l’aperçu
  navigateur classe uniquement les résultats fournis par le store.
- Les builds des jeux studio ne sont pas hébergés par un serveur central : la fiche
  publique et les statistiques fonctionnent, le téléchargement distant et les fichiers
  de publication/DLC restent à brancher sur le futur serveur. Les statistiques publiques
  restent locales, additionnent encore les compteurs de démonstration des studios et ne
  comptent que les lecteurs de fiche comme « en ligne ».
- Le hub DLC est accessible par la navigation et les fiches jeu ; il n'est pas encore
  relié depuis la page de gestion d'un studio.
- La boutique de personnalisation et les presets sont locaux : il n'existe pas encore de
  serveur communautaire central ni de paiement. Les widgets communautaires s'exécutent
  dans une iframe isolée avec un pont de permissions limité ; aucune extension ne reçoit
  d'accès système illimité. Les dossiers d'applications concernent les raccourcis du
  widget Raccourcis (pas les pochettes de jeux).
- Le retour haptique et l'état de batterie dépendent des API disponibles sur l'appareil
  (navigateur ou Tauri) ; en leur absence, aucune vibration n'est simulée.
- Le mode Lite suspend les widgets secondaires et réduit les effets ; les fonctions
  essentielles restent actives.
- Code résiduel : l'ancienne page `KnownPage` reste définie dans `src/launcher/pages/local.tsx`
  (route redirigée vers `/scanner`) et des classes CSS `.nester-*` subsistent dans
  `src/launcher/launcher.css`.
- Les jaquettes restent locales. Aucune image n’est envoyée sur le réseau.
- Le mot de passe local n’a pas de récupération par e-mail : sans lui, l’accès à
  l’application est bloqué. Les données restent dans la base SQLite de l’appareil.
