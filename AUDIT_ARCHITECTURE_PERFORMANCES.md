# Audit d'architecture et de performances — Game Launcher

> **Nature du document** : étude comparative et recommandation d'architecture. Aucun fichier du dépôt n'a été modifié, aucune dépendance retirée, aucun composant réécrit, aucun commit créé.
>
> **Date** : 16 décembre 2026
> **Version auditée** : Game Launcher **1.5.30** — branche `main` GitHub au commit `0058bbc` (`fix(release): skip builds cleanly when version is already tagged`, 15 décembre 2026)
> **Copie de travail locale** : HEAD `d432029` (dernier état « installateur », antérieur à la bascule vers le launcher personnel). Elle n'a pas été modifiée.
> **Méthode** : clone temporaire en lecture seule dans `/tmp/launcher-arch` (hors dépôt), lecture du code réellement exécuté, build de production, mesures de tailles et de parsing, téléchargement des artefacts publics v1.5.30, tests frontend. Les limites sont détaillées au §0.

---

## 0. Avertissement sur la méthode, les mesures et les limites

### 0.1 Ce qui a réellement été exécuté

| Élément | Statut | Détail |
|---|---|---|
| Clonage de `main` @ `0058bbc` dans `/tmp/launcher-arch` | **Fait** | Dépôt local non modifié |
| `bun install --frozen-lockfile` | **Fait** | 209 paquets, 2,98 s |
| `bun run build` (Vite 8 / Rolldown) | **Fait** | Succès en 5,06 s ; 145 fichiers dans `dist/` |
| `bun run lint` (`tsc --noEmit`) | **Fait** | Code de sortie 0 |
| `bun run test:ui` (Vitest, jsdom) | **Fait** | 9 fichiers, **68 tests réussis / 68**, 9,79 s |
| `node scripts/version.mjs check` | **Fait** | OK, 6 emplacements en 1.5.30 |
| Mesure des tailles `dist/` (brut, gzip, zstd-19) | **Fait** | Voir §3.1 |
| Téléchargement et inspection du ZIP portable Windows v1.5.30 | **Fait** | 1 seul fichier : `Game Launcher.exe` de 42 936 320 octets |
| Mesure du parsing des catalogues de jaquettes (`apps.json`, `steam-index.txt`) | **Fait** | Script Node 24 reproduisant la logique de `catalog.ts` (voir §3.1) |
| Mesure de la création du jeu de données Studios (`createStudiosSeed`) | **Fait** | Script Bun sur le module réel |
| Lecture de `Cargo.lock`, `Cargo.toml`, `tauri.conf.json`, workflows, code Rust et TS | **Fait** | Analyse statique |
| Lancement de l'application Tauri, mesure RAM/CPU/temps de démarrage réels | **Non fait** | Impossible dans cet environnement (voir §0.2) |
| `cargo test`, compilation Rust, build Tauri | **Non fait** | `cargo` et `rustc` absents ; bibliothèques GTK/WebKit absentes ; pas de WebView2 Windows |
| Validation d'une architecture alternative par prototype | **Non fait** | Aucune réécriture autorisée |

### 0.2 Limites à connaître

- **Aucune mesure d'exécution réelle** de l'application native n'a pu être faite : l'environnement est un conteneur Linux sans `cargo`/`rustc`, sans `libwebkit2gtk-4.1` ni GTK 3, sans affichage, sans navigateur installé et sans Windows/WebView2. **Toutes les valeurs de RAM, CPU, temps de démarrage et nombre de processus de l'application sont donc des estimations**, explicitement marquées comme telles.
- Les **mesures de tailles, de build, de parsing et les tests frontend sont réelles** et reproductibles (commandes en annexe C).
- Les chiffres de frameworks concurrents viennent de **benchmarks publics tiers** (sources en annexe D). Ils portent sur des applications de démonstration et ne remplacent pas une mesure sur ce launcher.
- Les notes sur 10 sont des **jugements argumentés** à partir du code et des mesures, pas des résultats de benchmark. Incertitude indicative : ±0,5 point par critère.
- Le cahier des charges fonctionnel n'est pas fourni dans cette demande ; l'analyse fonctionnelle se limite à ce que le code de `main` implémente réellement.

### 0.3 Point de périmètre important

La version `main` 1.5.30 est un **launcher personnel local et hors ligne** (Tauri 2 + React/TypeScript + cœur Rust/SQLite). Elle ne contient plus le moteur d'installation/téléchargement de jeux présent dans l'historique (`d432029` : `downloader.rs`, `installer.rs`, `integrity.rs`, `runtime_manager.rs`, supprimés par `0dc24a1`). Les fonctions « Studios » et « publication » actuelles sont un **aperçu local** (données de démonstration + stockage `localStorage`), sans serveur. L'architecture recommandée tient compte de ces deux trajectoires : conserver le launcher léger actuel et pouvoir rebrancher un vrai moteur de téléchargement/installation côté Rust si le produit revient à un installateur.

---

## 1. Synthèse exécutive

### 1.1 Réponse directe

**Architecture recommandée : Option C — hybride, qui est en réalité l'architecture actuelle durcie et dégraissée.**

Autrement dit :

1. **Conserver Tauri 2 + React/TypeScript + cœur Rust/SQLite.** Ne pas convertir l'interface en Rust natif.
2. **Déplacer les traitements lourds hors du thread principal** (commandes Tauri asynchrones, accès base de données non bloquant, traitement des images en tâche de fond).
3. **Sortir les quatre ateliers lourds du cœur** (FFmpeg WASM 30,7 Mio, Monaco + workers ≈ 13,4 Mio, esbuild WASM 13,3 Mio, images 4,3 Mio, soit ≈ 63 Mio des 80 Mio du frontend) : modules optionnels téléchargeables ou sidecars natifs signés.
4. **Alléger l'interface par défaut** : fond statique ou variante légère par défaut, animations en pause hors visibilité, fin du double réglage « mode performance / mode éco », catalogue de jaquettes traité côté Rust ou index compact.
5. **Corriger les défauts de sécurité et de finition** : compte `superadmin`/`superadmin` codé en dur, portée `assetProtocol` sur `**`, vérification réseau automatique au démarrage, code et ressources morts.

### 1.2 Pourquoi cette réponse est honnête sur Rust

- **Rust n'est pas automatiquement plus économe pour l'interface.** Sur Windows, Tauri s'appuie sur **WebView2, un moteur Chromium**. Plusieurs benchmarks publics récents mesurent un Tauri vide autour de **100–142 Mio de mémoire privée** (parfois plus que Electron), et **7 processus** dans un test d'application réelle. Le gain de Tauri face à Electron est d'abord la **taille** (installateur et mises à jour), pas la RAM.
- **Une interface native Rust (egui, iced, Slint, GPUI) consomme nettement moins** : les mêmes benchmarks tiers donnent ≈ **9–27 Mio de mémoire privée Windows** pour Slint, Qt, egui (fenêtre de démo), et ≈ **80–110 Mio contre 208–211 Mio** pour un tableau de bord vivant en natif contre webview. Mais une réécriture complète détruirait l'écosystème actuel (Monaco, Three.js, Fabric, FFmpeg web, React, tests) et rendrait très coûteuses les fonctions d'édition 3D/photo/vidéo/code déjà livrées.
- **Le cœur est déjà en Rust** (4 666 lignes, SQLite, scan, lancement, comptes, palette). Le levier réel n'est donc pas « écrire plus de Rust », mais **écrire le bon Rust au bon endroit** : I/O, hachage, téléchargement, scan, SQLite, processus, index de catalogues, sidecars médias.

### 1.3 Notes finales (sur 10, pondérées selon les critères demandés)

Méthode : poids « Très élevée » = 3, « Élevée » = 2, « Moyenne » = 1,5. Détail des notes au §4.2 et calcul au §4.3.

| Architecture | Note pondérée /10 | Verdict |
|---|---:|---|
| État actuel 1.5.30 (référence) | **6,63** | Bonne base, plusieurs gaspillages et défauts corrigeables |
| **A. Tauri + React + Rust optimisés (même stack)** | **7,87** | Recommandé comme socle, mais ne règle pas le poids des ateliers |
| B. Tout réécrire en Rust natif (egui/iced/Slint) | **7,38** | Meilleur sur les ressources seules, mauvais sur maintenance/évolution/fonctions riches |
| **C. Hybride : Tauri + React + Rust + sidecars/optionnels** | **8,17** | **Recommandé** |
| D1. Tauri + interface légère (Svelte/Solid/Preact) | 7,63 | Gain faible pour une réécriture complète de l'UI |
| D2. .NET natif (Avalonia / WinUI 3) | 7,54 | Alternative crédible côté Windows, mais réécriture complète et écosystème différent |
| D3. Flutter | 6,80 | Bonne UI, pas de gain RAM décisif, plugins desktop moins mûrs |
| D4. Electron | 6,35 | Plus lourd, plus gros, plus coûteux à maintenir et à sécuriser |

> Sensibilité : si l'on ignore la maintenance, l'évolutivité et la complexité de développement (les 8 autres critères, sécurité comprise, sont conservés), **B devance légèrement C (8,41 contre 8,23)**. Dès que l'on réintègre ces trois critères — explicites dans la demande — **C repasse devant (8,17 contre 7,38)**. C'est le compromis le plus juste pour ce projet.

### 1.4 Actions à plus fort rendement (ordre indicatif)

| # | Action | Gain principal | Effort | Risque |
|---|---|---|---|---|
| 1 | Passer les commandes bloquantes en `async` + `spawn_blocking` ; ne plus tenir le verrou SQLite pendant le scan | Disparition des gels UI (login, palette, scan) | Faible | Faible |
| 2 | Sortir les 4 ateliers du bundle de base (modules optionnels ou sidecars) | −60 à −70 % des octets compressés du frontend ; installateur Windows estimé ≈ 18–22 Mio au lieu de 33,3 | Moyen | Moyen |
| 3 | Fond par défaut statique/léger, pause des animations hors visibilité, fusion des modes perf/éco | CPU/GPU au repos nettement plus bas | Faible | Faible |
| 4 | Lazy-loader toutes les routes sauf accueil/connexion ; ne monter l'éditeur visuel et son `MutationObserver` que si nécessaire | Démarrage plus rapide, moins de travail DOM | Faible | Faible |
| 5 | Traiter le catalogue de jaquettes côté Rust (index compact) ou le réduire | −10,5 Mio d'actifs, −300 ms et −≈100 Mio de tas JS au premier affichage | Moyen | Faible |
| 6 | Supprimer `superadmin`/`superadmin`, restreindre `assetProtocol.scope`, vérifier `launcher_open_release` | Sécurité | Faible | Faible |
| 7 | Différer la recherche de mise à jour (ou la rendre opt-in) | Démarrage sans réseau, confidentialité | Faible | Faible |
| 8 | Profil release Rust : `opt-level = "s"` ou `"z"`, `panic = "abort"` ; nettoyer le code mort | Taille binaire légèrement réduite | Faible | Faible |
| 9 | APK Android en release + splits par ABI (au lieu d'un APK debug universel de 866 Mio) | Taille mobile divisée par plusieurs | Faible | Faible |
| 10 | Instrumenter (temps de démarrage, RAM, CPU) dans la CI ou un script de mesure Windows | Mesurer avant/après, éviter les régressions | Faible | Faible |

### 1.5 Trois choses à ne pas faire

1. **Ne pas réécrire l'interface en Rust natif.** Le gain de ressources est réel mais ne compense pas la perte d'écosystème, de vélocité et de parité fonctionnelle (éditeurs, 3D, photo, vidéo, animations, accessibilité, thèmes).
2. **Ne pas remplacer React par Svelte/Solid/Preact « pour la performance ».** Le bundle principal pèse ≈ 1,1 Mio brut (≈ 290 Kio gzip) ; le coût dominant est le moteur WebView2 et les ateliers WASM, pas React.
3. **Ne pas passer à Electron, Flutter ou Wails.** Aucun ne réduit la RAM sur Windows par rapport à Tauri (même moteur Chromium ou moteur plus lourd), et Electron aggrave la taille et la charge de mise à jour de sécurité.

---

## 2. Analyse de l'existant (version 1.5.30, `main` @ `0058bbc`)

### 2.1 Chiffres clés

| Indicateur | Valeur | Source |
|---|---:|---|
| Fichiers suivis dans le dépôt (hors `node_modules`, `.git`) | 258 | `find` sur le clone |
| Lignes frontend (`src/**/*.{ts,tsx,css}`) | 45 917 | `wc -l` |
| Lignes Rust (`apps/desktop/src-tauri/src`, `crates/launcher-core`) | 4 666 | `wc -l` |
| Dont `commands.rs` / `host_test.rs` | 919 / 593 | `wc -l` |
| Paquets npm installés (avec dev) | 209 | `bun install --frozen-lockfile` |
| Paquets Cargo verrouillés | 444 | `Cargo.lock` |
| Taille de `node_modules` | ≈ 470 Mio | `du -sh` |
| Taille de `public/` | ≈ 20 Mio | 10,5 Mio de catalogues, 4,3 Mio d'images d'ateliers, 4,5 Mio de jaquettes, 0,2 Mio d'échantillons |
| Taille de `dist/` après build | 145 fichiers, **80,0 Mio** bruts ; 29,2 Mio gzip ; 24,6 Mio zstd-19 | Mesures §3.1 |
| Version de l'application | 1.5.30 (6 fichiers synchronisés) | `scripts/version.mjs check` |
| Commandes Tauri exposées | 21 (hors 4 commandes `host_*` de test) | `commands.rs`, `lib.rs` |
| Dont commandes **synchrones** (thread principal) | **20 sur 21** | Voir annexe A |
| Tests Rust | 18 (3 `add.rs`, 3 `auth.rs`, 12 `core.rs`) | `grep` |
| Tests UI | 68 (9 fichiers) | `bun run test:ui` réussi |
| Plateformes publiées | Windows x64 (NSIS, MSI, ZIP), Linux (AppImage, deb, rpm), macOS (dmg), Android (APK debug), iOS (projet non signé) | `release.yml`, release v1.5.30 |

### 2.2 Architecture générale

```text
┌────────────────────────────────────────────────────────────────────────────┐
│ Windows / macOS / Linux : WebView2 (Chromium) · WebKitGTK · WKWebView      │
│ Android/iOS : WebView système                                              │
│                                                                            │
│  React 19 + TypeScript + Vite 8 + Tailwind 4 + Zustand 5 + React Router 7  │
│  ├─ Shell (AppShell, 540 l.) : navigation, thèmes, fonds, mascotte Nester   │
│  ├─ Pages launcher : accueil, bibliothèque, ajout, connus, progression,     │
│  │  réglages, centre de contrôle (8 pages « modules serveur » simulées)     │
│  ├─ Studios (aperçu local) : découverte, recrutement, classements, gestion, │
│  │  admin — store Zustand persisté + données de démo (seed 1 522 l.)        │
│  ├─ 4 ateliers créatifs lazy : 3D (Three.js), Photo (Fabric), Vidéo        │
│  │  (FFmpeg WASM 30,7 Mio), Code (Monaco + esbuild WASM 13,3 Mio)           │
│  ├─ Éditeur visuel de thèmes (VisualEditor, 1 410 l.) monté en permanence   │
│  └─ « bridge » typé : invoke() / listen() vers Rust, fallback localStorage  │
└───────────────────────────────┬────────────────────────────────────────────┘
                                │ IPC Tauri v2 (JSON) + événements « scan-progress »
┌───────────────────────────────▼────────────────────────────────────────────┐
│ Processus Rust : gamelauncher-desktop (Tauri 2.13, plugin dialog/updater/   │
│ process, feature protocol-asset)                                           │
│  └─ launcher-core (Rust) : SQLite (rusqlite bundled, WAL), comptes PBKDF2,  │
│     scan walkdir, ajout/lancement de jeux, palette d'images (image crate),  │
│     heuristiques, module sync/outbox inutilisé                              │
│  └─ Fichiers locaux : %APPDATA%/com.gamelauncher.app/launcher.db            │
└────────────────────────────────────────────────────────────────────────────┘
        │ (uniquement si l'utilisateur ouvre l'app et si autoCheck)             
        ▼
   GitHub Releases : latest.json signé (minisign) → mise à jour en place
   CDN Steam (https) : jaquettes automatiques · images d'ateliers locales
```

- **Pas de serveur, pas de backend web, pas de base distante** dans `main`.
- **Aucun processus d'arrière-plan persistant** : pas de service, pas de tray (la feature Cargo `host-test` ajoute un tray et un serveur HTTP local, désactivée par défaut), pas de démon.
- **Mises à jour** : plugin Tauri `updater` (Rust) avec manifeste `latest.json` signé, téléchargement et installation en place ; pas de téléchargement de jeux dans cette version.

### 2.3 Langages, frameworks et bibliothèques

| Couche | Technologie | Version / rôle | Poids ou remarque |
|---|---|---|---|
| UI | React + React DOM | 19.0.1 | ≈ 1,1 Mio de bundle principal avec le reste |
| Langage UI | TypeScript | 7.0.2 | `tsc --noEmit` |
| Bundler | Vite (Rolldown) | 8.3.0 | 5,06 s de build ici ; seuil d'alerte de chunk 2 400 kB |
| CSS | Tailwind CSS 4 + 5 feuilles CSS maison (3 607 lignes) | 4.3.3 | 161 Kio de CSS principal ; 27 `backdrop-filter` dans le CSS principal ; 245 déclarations d'animation/filtre dans les CSS sources |
| Routage | react-router-dom (HashRouter) | 7.18.7 | Toutes les routes principales sont importées statiquement dans `App.tsx` ; seuls les 4 ateliers sont `lazy` |
| État | Zustand (+ `persist` localStorage) | 5.1.0 | 7 stores persistés (thème, préférences, préférences de compte, studios, outils studio, file de rendu, éditeur visuel) |
| Icônes | lucide-react | 0.546.0 | Tree-shaking effectif (44 Mio dans `node_modules`, quelques dizaines de Ko dans le bundle) |
| 3D | three.js | 0.187.0 | Chunk `ModelStudioPage` ≈ 0,70 Mio (lazy) |
| Photo | fabric | 7.4.0 | Chunk `PhotoStudioPage` ≈ 0,28 Mio (lazy) |
| Vidéo | @ffmpeg/ffmpeg + @ffmpeg/core WASM | 0.12.x | 30,7 Mio de WASM + worker, chargé au premier export |
| Code | monaco-editor + esbuild-wasm | 0.58.0 / 0.28.2 | Chunk ≈ 3,97 Mio + `ts.worker` ≈ 6,6 Mio + `esbuild.wasm` 13,3 Mio |
| Hôte natif | Tauri | 2.13.0 (wry 0.58.2, tao 0.38.0) | WebView système, pas de Chromium embarqué |
| Backend | Rust (édition 2021, min 1.77.2) | 4 666 lignes | `commands.rs` + `launcher-core` |
| SQLite | rusqlite 0.32.1 (SQLite amalgamé) + WAL | 1 connexion derrière `Mutex` | Base locale unique |
| Images natives | crate `image` 0.25 (PNG, JPEG, WebP) | Palette + pixels de jaquette | Décodage complet du fichier |
| Crypto | PBKDF2-HMAC-SHA256 210 000 itérations, SHA-256 | `pbkdf2`, `sha2` | Mots de passe locaux, cache palette |
| Auth / réseau | plugins Tauri `dialog`, `updater`, `process` | 2.x | Aucun client HTTP générique dans le code applicatif |
| Outillage | Bun 1.4.5, Node 24, Vitest 5, jsdom, Testing Library | — | CI GitHub Actions |
| Packaging | Tauri bundler : NSIS, MSI/WiX, AppImage, deb, rpm, dmg, APK, projet Xcode | — | `beforeBuildCommand` = `bun run build` |

### 2.4 Frontend : chargement, routes et état

- **Bundle principal unique** : `index-*.js` = 1 159,70 kB (≈ 302 kB gzip annoncés par Vite ; 291 Kio mesurés en gzip-9) + CSS 161 Kio (26 Kio gzip). Il contient React, le routeur, les icônes, **toutes les pages du launcher**, toutes les pages Studios, le seed Studios (57,3 Kio JSON mesurés), l'éditeur visuel et les animations.
- **Seuls les 4 ateliers sont découpés** (`React.lazy` dans `App.tsx` l. 42–53) : 3D 0,70 Mio, Photo 0,28 Mio, Vidéo 16 Kio (le WASM est un fichier séparé), Code 3,97 Mio + workers + WASM. Bonne décision, mais l'essentiel du poids reste dans l'installateur (voir §3).
- **`VisualEditor` est monté en permanence** dans `App.tsx` l. 137. Même sans édition, il installe un **`MutationObserver` sur tout `#root`** (`childList`, `subtree`, `characterData`, `VisualEditor.tsx` l. 288–301) qui replanifie `applyTextOverrides(activeOverrides)` à chaque mutation du DOM. Avec zéro surcharge, la fonction boucle sur un objet vide (coût faible mais non nul) ; avec des surcharges, elle fait des `querySelectorAll` à chaque changement. Pendant l'édition, une boucle `requestAnimationFrame` fait en plus un `querySelector` par image (`VisualEditor.tsx` l. 341–362).
- **`usePreferences()`** retourne l'objet `preferences` entier (`preferences.ts` l. 520–522). Tout consommateur (AppShell, pages, guides) est donc re-rendu à chaque changement d'une préférence, même sans rapport.
- **Fonds animés** : par défaut `backgrounds: null`, résolu en `DEFAULT_BACKGROUND_ID = 'waves'` (`catalog.ts` l. 160). Sur chaque page, `PageBackground` monte donc `LiquidGlassBackground` : 3 orbes floutées à 115–130 px, 4 calques SVG animés en translation, `backdrop-filter: blur(22px)` sur les panneaux (14–30 px selon le token). Un filtre SVG `feTurbulence`/`feDisplacementMap` est **défini mais jamais utilisé** (`LiquidGlassBackground.tsx` l. 68).
- **Scènes canvas** (DedSec, Constellation, Ondes) : boucle `requestAnimationFrame` à 60 fps en plein écran, suspendue seulement si `reducedMotion`, `performanceMode` ou onglet/pause (aperçu). Elle ne s'arrête pas sur `visibilitychange` ; le navigateur applique son propre throttling.
- **Mascotte Nester** : activée par défaut (`accountPreferences.ts` l. 29 : `enabled: true, introSeen: false`). Elle reste affichée en marge après l'introduction et porte **9 animations CSS en boucle** (respiration, tête, chapeau, cravate, raquette, clignements) ; elle disparaît si désactivée dans les préférences de compte.
- **Effets** : le masque de survol (`hoverMask`) est **désactivé par défaut** (bon choix). Le moteur d'onde démarre sinon un `setInterval` de 110 ms (`theme-wave/engine.ts` l. 187) et jusqu'à 3 calques plein écran (2 canvas + 1 SVG avec flou) par carte survolée. Le mode salon (`loungeEnabled`) est désactivé par défaut.
- **Deux réglages de performance coexistent** : `settings.performanceMode` (SQLite, Réglages, l. 1804) et `preferences.performance.ecoMode` (localStorage, Centre de contrôle). `ecoMode` coupe `backdrop-filter` et les vagues CSS, mais **ne coupe pas les scènes canvas** (qui ne lisent que `settings.performanceMode`). `reducedMotion` est lui aussi présent en global (SQLite) et par compte (localStorage).
- **Fallback navigateur** : `bridge.ts` embarque tout un chemin `localStorage` + PBKDF2 WebCrypto (100 000 itérations) pour l'aperçu web `bun run dev`. Ce code n'est pas mort (mode web), mais il alourdit le bundle et double les règles métier (comptes, jeux, réglages).

### 2.5 Backend Rust, IPC et threading

- **21 commandes Tauri** dans `commands.rs` + 4 commandes `host_*` (désactivées hors feature `host-test`).
- **20 commandes sur 21 sont synchrones** (`pub fn`). D'après la documentation Tauri, une commande sans `async` s'exécute **sur le thread principal**, avec `#[tauri::command(async)]` ou une signature `async fn` elle passe sur le runtime asynchrone. Seule `launcher_scan_start` est `async` et utilise `tokio::task::spawn_blocking` (`commands.rs` l. 599).
- **Conséquences concrètes** (confirmées par le code) :
  - `launcher_login` / `launcher_login_account` / `launcher_set_profile` exécutent **PBKDF2 210 000 itérations** sur le thread principal (`auth.rs` l. 7) : gel de l'ordre de quelques dizaines à quelques centaines de millisecondes à chaque connexion/création de compte ;
  - `launcher_get_palette` lit **le fichier de jaquette entier en RAM** (`std::fs::read`, `palette.rs` l. 100), calcule son SHA-256, puis décode l'image complète pour la réduire en 128×128 (`image::open`, `palette.rs` l. 9–12) — le tout sur le thread principal, sous verrou de la base ;
  - `launcher_get_cover_pixels` décode aussi l'image complète sur le thread principal ;
  - `launcher_bootstrap` ouvre SQLite, applique les migrations, crée le compte admin au premier lancement (PBKDF2 210 000), liste les jeux, lit les réglages — sur le thread principal ;
  - `launcher_add_game` inspecte le fichier, écrit dans SQLite et éventuellement met à jour la jaquette — sur le thread principal.
- **Verrou SQLite global** : `LauncherState { db: Arc<Mutex<Database>> }` (`commands.rs` l. 31–37). `launcher_scan_start` verrouille la base pour **toute la durée du scan** (120 s par défaut, jusqu'à 600 s ; `commands.rs` l. 599–611, `timeout.clamp(10, 600)`). Toute autre commande synchrone appelée pendant le scan attend ce verrou **sur le thread principal** → gel de la fenêtre jusqu'à la fin du scan. Le scan écrit aussi chaque candidat par un `upsert_scan_candidate` unitaire (plusieurs SELECT puis INSERT/UPDATE, sans transaction englobante ; `db.rs` l. 406–460) : coûts d'écriture et de fsync répétés.
- **Lancement et temps de jeu** : `launch_game_with_child` fait `Command::new(...).spawn()` puis un thread dédié attend l'enfant et enregistre le temps (`spawn_playtime_recorder`, `commands.rs` l. 552–563). Les raccourcis `.lnk` passent par `cmd /C start "" <chemin>`. Les scripts exigent `allow_scripts`.
- **Scan** : `walkdir` sans suivre les liens, profondeur max 18, timeout borné, annulation atomique, événement `scan-progress` tous les 250 fichiers. Le callback émet via `app.emit` (une file d'événements côté WebView).
- **Palette** : cache SQLite par `sha256(fichier):nb_couleurs` (`palette.rs` l. 95–110), mais le hash impose de lire tout le fichier à chaque demande avant de consulter le cache.
- **Migrations** : une seule migration (schéma v1), `PRAGMA foreign_keys = ON`, `journal_mode = WAL` (sans `synchronous = NORMAL`).

### 2.6 Comptes et rôles

- Comptes **locaux uniquement**, stockés sous forme JSON dans la table `settings` (clé `local_accounts`), avec mot de passe PBKDF2-HMAC-SHA256 210 000 itérations et sel UUID ; profil actif dans `local_profile`. Rôles `player` et `super-admin`.
- **Compte spécial codé en dur** : `LOCAL_ADMIN_PSEUDO = "superadmin"`, `LOCAL_ADMIN_PASSWORD = "superadmin"` (`commands.rs` l. 20–22). `ensure_local_admin_account` (l. 353–376) le crée automatiquement s'il n'existe pas, lors du `bootstrap` et de toute tentative de connexion avec ce pseudo ; il est affiché sur la page de connexion. C'est un défaut de sécurité majeur (accès super-admin avec un mot de passe public).
- Préférences par compte (non-réduction d'animation, navigation compacte, guide) dans `localStorage` (`gl.launcher.account-preferences.v1`), thèmes personnalisés dans un autre store `localStorage` (clé par pseudo).
- **Studios** : rôles, permissions, studios, projets, messages, décisions, badges sont simulés dans `src/launcher/studios/` (2 001 lignes de store + 1 522 lignes de seed), persistés en `localStorage` (`gl.launcher.studios.v1`). Aucun serveur, aucune publication réelle. Le seed est construit au chargement du module (`const initialData = seedData()`), mesuré à ≈ 7 ms d'import et 57,3 Kio de JSON sous Bun.

### 2.7 Base de données

| Table | Usage réel |
|---|---|
| `schema_migrations`, `settings` | Réglages JSON (device, thème, profil, comptes, préférences applicatives) |
| `games`, `launch_targets`, `covers` | Bibliothèque, cibles de lancement, jaquettes |
| `palette_cache` | Cache de palettes par hash d'image |
| `scan_results`, `bans`, `ignored` | Résultats de scan et décisions |
| `outbox`, `sync_state` | **Non utilisées** par les commandes actuelles (héritage d'une synchronisation future) |
| Module `sync.rs` | **Non appelé** par `commands.rs` (code compilé mais inatteignable) |

- Un seul fichier SQLite (`launcher.db`), une seule connexion, sérialisée par `Mutex`.
- `list_games()` charge toute la bibliothèque en mémoire à chaque `bootstrap` / rafraîchissement ; raisonnable pour quelques centaines de jeux, à surveiller pour de très grosses bibliothèques.
- `launcher_scan_action` charge **tous** les résultats de scan pour en trouver un par `stable_key` (au lieu d'un `WHERE stable_key = ?`).
- Aucune purge des anciens résultats de scan ni du cache de palettes ; la base peut grossir avec le temps.

### 2.8 Gestion des jeux et lancement

- **Ajout** : sélecteur de fichier natif (plugin dialog), extension validée et type de cible déterminé dans `launcher-core::add` (exécutable, `.desktop`, `.lnk` Windows, `.app` macOS, script, URL). L'empreinte est un SHA-256 de `(chemin, taille, date de modification)` — **pas** du contenu du jeu : rapide et adapté aux jeux de plusieurs dizaines de Go.
- **Lancement** : `std::process::Command` natif (pas de shell), arguments et dossier de travail ; `.lnk` via `cmd /C start` ; `.app` via `open` ; URL via `explorer`/`xdg-open`/`open`. Les scripts demandent une confirmation explicite.
- **Temps de jeu** : mesuré par un thread qui attend la fin du processus enfant ; non fiable pour les lanceurs qui rendent la main immédiatement (`.lnk`, `cmd start`, jeux passant par un lanceur tiers).
- **Scan** : dossiers Steam, Program Files, Applications, `.desktop`, etc. ; classement heuristique (installateurs et outils masqués par défaut).
- **Jaquettes** : jaquette locale via protocole `asset:` (scope `**`), sinon catalogue automatique Steam/apps (voir §2.13), sinon SVG de secours généré.
- **Téléchargement/installation de jeux** : **absent de `main`**. L'ancien moteur (`d432029`) contenait `downloader.rs`, `installer.rs`, `integrity.rs`, `runtime_manager.rs`, supprimés depuis.

### 2.9 Téléchargements et mises à jour

- **Mise à jour de l'application uniquement** : plugin Tauri `updater` (`tauri.conf.json` l. 73–84), endpoint `https://github.com/Kenktra/Launcher/releases/latest/download/latest.json`, clé publique minisign intégrée, installation `passive` sous Windows. Le téléchargement et l'installation sont faits par Rust (plugin), pas par le JS ; la vérification de signature est faite par le plugin.
- **Recherche automatique au démarrage** : `preferences.updates.autoCheck` vaut `true` par défaut (`preferences.ts` l. 191) et `AppUpdateCenter` appelle `checkSelfUpdate()` au montage (`UpdateOverlay.tsx` l. 346–357), c'est-à-dire **une requête HTTPS vers GitHub à chaque lancement**, en tâche de fond. Cela contredit la documentation (« aucun appel réseau », hors recherche manuelle) : l'application contacte GitHub à chaque ouverture.
- **Pas de mise à jour différentielle** : chaque nouvelle version télécharge l'installateur complet (≈ 33 Mio sous Windows, ≈ 63 Mio sous macOS).
- **Recherche manuelle** : `checkForUpdates()` interroge l'API GitHub (`releases?per_page=100`, jusqu'à 5 pages) et garde la version la plus haute, pas la dernière publiée. Les binaires ne sont **pas signés** tant que le certificat Windows n'est pas configuré (avertissements SmartScreen possibles).
- **Android** : APK **debug** universel de **866,25 Mio** (4 ABI + symboles de débogage), non optimisé.

### 2.10 Communication entre composants

| Canal | Sens / usage | Coût |
|---|---|---|
| `invoke()` Tauri | JS → Rust, JSON, 21 commandes | Faible pour des payloads courts ; bloquant si la commande synchrone travaille |
| Événements Tauri `scan-progress` | Rust → JS, un événement tous les 250 fichiers | Faible ; bon découpage |
| Protocole `asset:` | WebView → fichiers locaux (jaquettes) | Scope `**` trop large |
| `localStorage` | Thèmes, préférences, studios, projets des ateliers, fallback web | Synchrone côté JS ; peut bloquer si gros (projets Fabric/GLB stockés en JSON/base64) |
| SQLite | Rust uniquement | Sérialisé par `Mutex` |
| HTTPS | GitHub API/updater, CDN Steam (images) | Réseau ; auto-check au démarrage + jaquettes distantes |

### 2.11 Taille, RAM, CPU, démarrage, processus

#### Tailles mesurées

| Élément | Taille mesurée |
|---|---:|
| `dist/` complet (145 fichiers) | **80,0 Mio** brut · 29,2 Mio gzip-6 · 24,6 Mio zstd-19 (proxy de compression) |
| Bundle principal JS + CSS | 1,11 Mio + 161 Kio (≈ 290 Kio + 26 Kio gzip) |
| Atelier Code (chunk + workers + WASM) | JS 3,97 Mio + `ts.worker` 6,6 Mio + autres workers ≈ 2,3 Mio + `esbuild.wasm` 13,3 Mio |
| Atelier Vidéo | `ffmpeg-core.wasm` **30,7 Mio** + chunk 16 Kio |
| Ateliers 3D + Photo | 0,70 Mio + 0,28 Mio |
| Images d'ateliers (`public/studio/*.jpg`) | 4,30 Mio (4 fichiers de 0,8 à 1,2 Mio) |
| Jaquettes + catalogues (`public/covers`, `public/assets/covers`) | 15,05 Mio (dont `apps.json` 5,3 Mio, `steam-index.txt` 5,3 Mio, 6 PNG ≈ 4,5 Mio) |
| Échantillons (`public/samples`) | 0,22 Mio — **non référencés dans `src/`** (contient un `.exe` de démo Windows) |
| **Exécutable Windows portable** (contenu du ZIP) | **42 936 320 octets ≈ 40,95 Mio** (un seul fichier, actifs embarqués) |
| **Installateur Windows NSIS** | 33,32 Mio |
| **MSI Windows** | 33,54 Mio |
| **ZIP portable Windows** | 31,46 Mio |
| **macOS dmg** (universel arm64+x86_64) | 62,95 Mio |
| **Linux AppImage** | 15,76 Mio |
| **Linux deb / rpm** | 31,07 / 31,08 Mio |
| **Android APK** (debug, universel) | **866,25 Mio** |

> Répartition compressée (zstd-19, proxy) : WASM 10,15 Mio + Monaco/workers 2,42 Mio + images ateliers 4,30 Mio + JS ateliers 0,23 Mio + langages Monaco 0,17 Mio = **17,27 Mio sur 24,57 Mio (≈ 70 %)** pour les quatre ateliers. Le cœur applicatif (JS+CSS principal) ne pèse que **0,26 Mio compressé**.

#### Estimations d'exécution (non mesurées)

Hypothèses : PC Windows 11 x64 milieu de gamme (4 cœurs, 8–16 Go, SSD, iGPU récent), WebView2 à jour, bibliothèque de 20–100 jeux, aucune jaquette distante si jaquettes locales. Fourchettes volontairement larges.

| Scénario | RAM totale (processus + WebView2) | CPU | Commentaire |
|---|---|---|---|
| Démarrage à froid → écran de connexion | — | — | **0,8–1,8 s** ; WebView2 + parse du bundle + `bootstrap` |
| Démarrage à chaud → connexion | — | — | **0,5–1,2 s** |
| Accueil, repos, fond « waves » par défaut | **120–220 Mio** de working set (privé ≈ 90–170 Mio) | 1–4 % (iGPU) ; < 1 % si fond statique | plancher observé des benchmarks tiers pour WebView2 (≈ 100–140 Mio) ; CSS/SVG animés + flou |
| Après navigation + jaquettes automatiques | **+50–100 Mio** possibles | pic ponctuel | Chargement du catalogue 10,5 Mio + Maps JS (≈ 98 Mio de tas mesurés sous Node) |
| Scène canvas plein écran (DedSec/Constellation/Ondes) | +10–30 Mio | **4–12 % d'un cœur** à 60 fps | Boucle rAF plein écran |
| Atelier Code ouvert | **300–600 Mio** (pic) | pic au démarrage | Monaco + `ts.worker` + esbuild WASM |
| Atelier Vidéo, export 1080p | **+300–800 Mio** ; risque de plafond WASM 4 Go sur longs clips | plusieurs cœurs non exploités (WASM mono-thread) | 30,7 Mio de WASM + copies des fichiers en mémoire |
| Atelier 3D / Photo | +80–250 Mio | GPU/CPU selon scène | Three.js / Fabric |
| Processus actifs | **6–8** (1 exe + 5–7 `msedgewebview2`) | — | Benchmarks tiers : 7 processus pour une app Tauri |
| Disque installé | ≈ 41 Mio (exe) + WebView2 système (déjà présent sur Windows 11 ; sinon installé par le bootstrapper) | — | Données SQLite généralement < 1 Mio |

### 2.12 Dépendances et processus d'arrière-plan

- **470 Mio de `node_modules`** : Monaco 84 Mio, FFmpeg 62 Mio, lucide-react 44 Mio, Fabric 39 Mio, Three 24 Mio, etc. Seuls les morceaux utilisés sont livrés, mais l'installation développeur est lourde.
- **444 paquets Cargo** verrouillés (dont Tauri, wry, tao, webkit2gtk, webview2-com, rusqlite/libsqlite3-sys, image, tokio, chrono, uuid, sha2, pbkdf2, walkdir, les 3 plugins Tauri).
- **Dépendances de build classées en `dependencies`** : `vite`, `@vitejs/plugin-react`, `@tailwindcss/vite` figurent dans `dependencies` (pas `devDependencies`) ; `esbuild-wasm` est bien une dépendance d'exécution de l'atelier Code.
- **Fonctions de fond dans le processus** :
  - thread « playtime » par jeu lancé (attend la fin du processus) ;
  - tâche bloquante Tokio pendant un scan ;
  - `setInterval` de 110 ms du moteur d'onde tant que le shell est monté (`theme-wave/engine.ts` l. 187) ;
  - `MutationObserver` global de l'éditeur visuel ;
  - animations CSS/SVG en continu (vagues, mascotte, orbes) ;
  - `requestAnimationFrame` plein écran pour les fonds canvas ;
  - vérification HTTPS de mise à jour au démarrage ;
  - aucun service, aucune tâche planifiée, aucune entrée de démarrage automatique, aucune télémétrie.

### 2.13 Problèmes et gaspillages constatés

Gravités : **Critique** > **Élevé** > **Moyen** > **Faible**. « Confirmé » = lu dans le code ou mesuré ; « Suspecté » = conséquence probable non mesurée à l'exécution.

| ID | Gravité | Statut | Problème | Preuve | Conséquence | Correction recommandée |
|---|---|---|---|---|---|---|
| AP-01 | Élevé | Confirmé (code) | 20 commandes Tauri sur 21 sont synchrones, donc sur le thread principal | `commands.rs` (toutes sauf `launcher_scan_start` l. 576) ; doc Tauri « Calling Rust » | Gel de l'UI pendant login (PBKDF2 210k), palette, pixels de jaquette, bootstrap, ajout | Passer en `async fn`/`#[tauri::command(async)]` + `spawn_blocking` pour I/O, PBKDF2, image, SQLite |
| AP-02 | Élevé | Confirmé (code) ; impact suspecté | Verrou `Mutex<Database>` unique tenu pendant tout le scan (120–600 s) ; upserts unitaires sans transaction | `commands.rs` l. 31–37 et 599–611 ; `db.rs` l. 406–460 ; `PRAGMA` l. 137–138 | Toute commande DB pendant un scan bloque le thread principal ; scan lent (fsync par candidat) | Ne pas garder le verrou pendant le parcours ; lots transactionnels ; connexion lecture séparée (WAL) ; `synchronous = NORMAL` |
| AP-03 | Élevé | Mesuré | Ateliers lourds embarqués dans le cœur : 44,1 Mio de WASM + 13,4 Mio de JS Monaco/workers + 4,3 Mio d'images + 1,0 Mio JS 3D/photo + 0,5 Mio langages Monaco ≈ 63,3 Mio / 80 Mio | §3.1 ; `App.tsx` l. 42–53 ; `public/studio` ; `vite.config.ts` | Exe Windows 41 Mio, installateur 33 Mio ; APK 866 Mio ; RAM ponctuelle élevée | Modules optionnels téléchargeables (signés) ou sidecars natifs ; APK release + splits ABI |
| AP-04 | Moyen-Élevé | Confirmé (code) ; impact suspecté | Animations par défaut coûteuses et non mises en pause hors visibilité : vagues SVG + orbes floutés 115–130 px + `backdrop-filter`, mascotte à 9 animations, canvas rAF | `catalog.ts` l. 160 ; `LiquidGlassBackground.tsx` l. 38–52 ; `nester.css` ; `CanvasScene.tsx` l. 927–970 | CPU/GPU au repos, autonomie portable, fluidité sur iGPU ancien | Fond statique/léger par défaut ; `visibilitychange` + pause ; réduire les flous ; supprimer les animations de la mascotte en veille ; un seul réglage éco |
| AP-05 | Moyen | Mesuré (Node) | Catalogue de jaquettes chargé en entier : 5,27 Mio texte + 5,3 Mio JSON, 213 187 jeux + 53 063 apps ; parsing JS ≈ 323 ms et ≈ 98 Mio de tas | `covers/catalog.ts` l. 259–276 ; mesures §3.1 | Latence et mémoire au premier affichage d'une jaquette automatique | Index compact (top N ou binaire) lu côté Rust, ou téléchargement à la demande ; ne pas parser en JS |
| AP-06 | Moyen | Confirmé (code) | Bundle principal monolithique (toutes pages + Studios + éditeur visuel) ; `VisualEditor` et son `MutationObserver` montés en permanence ; `usePreferences()` non sélectif | `App.tsx` importe statiquement les pages ; `VisualEditor.tsx` l. 288–301 ; `preferences.ts` l. 520 | Démarrage et renders plus lourds que nécessaire | Lazy routes ; ne monter l'éditeur/observer que si surcharges ou édition ; sélecteurs Zustand ciblés |
| AP-07 | Moyen | Confirmé (code) | Recherche de mise à jour réseau automatique à chaque lancement | `preferences.ts` l. 191 (`autoCheck: true`) ; `UpdateOverlay.tsx` l. 346–357 | Appel HTTPS au démarrage, dépendance réseau, contradiction avec la doc | Opt-in ou différée ; documenter l'appel |
| AP-08 | Critique (sécurité) | Confirmé (code) | Compte `superadmin` / `superadmin` codé en dur, créé automatiquement avec le rôle super-admin | `commands.rs` l. 20–22, 353–376 ; `src/launcher/pages/local.tsx` l. 443 | Élévation de privilèges triviale pour toute personne ayant accès au PC | Configuration au premier lancement ou mot de passe aléatoire à changer obligatoirement ; ne plus l'afficher |
| AP-09 | Moyen (sécurité) | Confirmé (config) | `assetProtocol.scope: ["**"]` ; CSP `img-src`/`media-src` larges ; `wasm-unsafe-eval` nécessaire à cause des WASM | `tauri.conf.json` l. 28–32 | Lecture de n'importe quelle image/fichier local par la WebView en cas de faille ; surface WASM inutile dans le cœur | Scope limité au dossier de données ; copier les jaquettes choisies dans ce dossier ; retirer les WASM du cœur pour retirer `wasm-unsafe-eval` |
| AP-10 | Faible-Moyen | Confirmé | Code et actifs morts : `public/samples` (dont un `.exe`) non référencés, module `sync.rs`, tables `outbox`/`sync_state`, filtre SVG inutilisé, code `host_test` compilé, double jeu de réglages perf | §2.4, §2.7 ; grep `samples/` vide | Poids, surface d'attaque, confusion de maintenance | Nettoyage périodique ; retirer les échantillons du paquet de production |
| AP-11 | Moyen | Confirmé (code) | Extraction de palette : lecture complète du fichier + SHA-256 + décodage complet de l'image, sur le thread principal | `palette.rs` l. 9–12, 95–110 ; `commands.rs` l. 712 | Gel UI et pic mémoire sur une grande jaquette si le masque de survol est activé | Limiter la taille décodée, calculer le hash en flux, exécuter en tâche bloquante, plafonner les dimensions |
| AP-12 | Faible | Confirmé (code) | Pas de verrou d'instance unique ; pas de mise à jour différentielle ; `launcher_scan_action` charge tous les résultats ; `get_cover_pixels` et palette se recouvrent ; pas de purge des scans/palettes | `lib.rs` (pas de plugin single-instance) ; `commands.rs` l. 652–670 ; `db.rs` | Deux instances = deux WebView2 et écritures concurrentes ; base qui grossit | Plugin `single-instance` ; requête SQL ciblée ; purge/TTL |
| AP-13 | Faible | Confirmé (config) | CI de release lourde (`targets: "all"` construit NSIS + MSI ; Android debug ; iOS best-effort) ; binaires non signés sans certificat ; WebView2 via bootstrapper réseau si absent | `tauri.conf.json` l. 37, 53–64 ; `release.yml` l. 342–347 | Temps CI, taille, avertissements SmartScreen, postes hors ligne | Signer les binaires ; `--release` + splits Android ; documenter l'installation hors ligne de WebView2 |
| AP-14 | Faible | Suspecté | `launcher_open_release` Windows utilise `cmd /C start` avec une liste blanche de préfixe qui rejette les espaces/contrôles mais pas les guillemets | `commands.rs` l. 796–846 | Injection d'arguments à vérifier selon le parseur de `cmd` | Utiliser le plugin `opener`/`ShellExecuteW` directement, sans shell |
| AP-15 | Faible | Confirmé (code) | `usePreferences()` renvoie l'objet entier ; stores `localStorage` synchrones (gros projets GLB/Fabric en JSON) | `preferences.ts` l. 520 ; `ModelStudioPage.tsx` l. 531 ; `PhotoStudioPage.tsx` l. 285 | Re-renders inutiles ; pic mémoire/blocage sur gros projets | Sélecteurs ciblés ; IndexedDB pour les projets volumineux |

### 2.14 Ce qui est déjà bien conçu (à conserver)

- **Tauri 2 sans Chromium embarqué** : installateur Windows 33 Mio pour une app React + outils, là où Electron dépasse souvent 100 Mio ; mises à jour plus petites et moteur système maintenu par Microsoft.
- **Permissions Tauri minimales** : `core:default`, `dialog:default`, `updater:default`, `process:allow-restart` uniquement ; `withGlobalTauri: false` ; pas de plugin shell/fs générique. Bonne base de sécurité.
- **CSP restrictive** (hors `style-src 'unsafe-inline'` nécessaire aux styles inline et `wasm-unsafe-eval` nécessaire aux WASM).
- **Mises à jour signées minisign** avec clé publique dans la config, manifeste `latest.json` généré par la CI, checksums SHA-256 par release.
- **Cœur Rust modulaire** (`launcher-core` séparé de Tauri, testable sans UI), 18 tests ; SQLite WAL + clés étrangères ; PBKDF2 210 000 ; pas de hachage des gros exécutables de jeux pour l'empreinte.
- **Pipeline CI complet** : typecheck, 68 tests UI, build frontend, tests `launcher-core`, compilation Tauri Linux debug ; contrôle de cohérence de version sur 6 fichiers.
- **Lazy-loading des 4 ateliers** et chargement de FFmpeg uniquement au premier export (`VideoStudioPage.tsx` l. 141–150).
- **Profil release Rust** déjà réglé sur `lto = "thin"`, `codegen-units = 1`, `strip = true`.
- **Choix de rendu sobres par défaut** : masque de survol et mode salon désactivés par défaut ; `prefers-reduced-motion`, `reducedMotion` et mode éco existants.
- **Pas de télémétrie, pas de service, pas de démarrage automatique**.

---

## 3. Benchmarks et mesures

### 3.1 Mesures réelles exécutées (16 décembre 2026)

**Environnement** : conteneur Linux x86_64, 2 vCPU, 3,8 Gio de RAM, Bun 1.4.5, Node 24.22.1, Python 3, `zstd`, `unzip`. Aucun compilateur Rust, aucune bibliothèque GTK/WebKit, aucun navigateur, aucun Windows.

#### Build et vérifications frontend

| Vérification | Résultat | Durée |
|---|---|---|
| `bun install --frozen-lockfile` | 209 paquets installés | 2,98 s |
| `bun run build` | Succès — 145 fichiers, chunk principal 1 159,70 kB (gzip 302,41 kB), CodeStudio 4 165,85 kB (gzip 1 066,46 kB), Model 733,25 kB, Photo 294,83 kB | 5,06 s |
| `bun run lint` (`tsc --noEmit`) | Code 0 | — |
| `bun run test:ui` | **68/68 test réussis** (9 fichiers) | 9,79 s |
| `node scripts/version.mjs check` | OK (1.5.30 sur 6 fichiers) | — |

#### Tailles du frontend de production

| Catégorie | Fichiers | Brut | zstd-19 (proxy) | gzip-6 |
|---|---:|---:|---:|---:|
| WASM FFmpeg + esbuild | 2 | 44,07 Mio | 10,15 Mio | 13,36 Mio |
| Jaquettes + catalogues | 8 | 15,05 Mio | 6,89 Mio | 7,51 Mio |
| JS ateliers Code (Monaco + workers) | 8 | 13,39 Mio | 2,42 Mio | 3,12 Mio |
| Images d'ateliers | 4 | 4,30 Mio | 4,30 Mio | 4,30 Mio |
| JS/CSS app principale | 2 | 1,26 Mio | 0,26 Mio | 0,31 Mio |
| JS ateliers 3D/Photo/Vidéo | 3 | 1,00 Mio | 0,23 Mio | 0,26 Mio |
| JS/CSS divers (langages Monaco) | 95 | 0,52 Mio | 0,17 Mio | 0,18 Mio |
| Échantillons (`samples`) | 22 | 0,22 Mio | 0,09 Mio | 0,09 Mio |
| Police d'icônes Monaco | 1 | 0,15 Mio | 0,07 Mio | 0,07 Mio |
| **Total** | **145** | **79,96 Mio** | **24,57 Mio** | **29,21 Mio** |

Détail des plus gros fichiers : `ffmpeg-core-*.wasm` 30,7 Mio ; `esbuild-*.wasm` 13,3 Mio ; `ts.worker-*.js` 6,6 Mio ; `covers/apps.json` 5,3 Mio ; `covers/steam-index.txt` 5,3 Mio ; `CodeStudioPage-*.js` 4,0 Mio ; images d'ateliers 0,8–1,2 Mio chacune ; `index-*.js` 1,1 Mio ; `css.worker` 1,1 Mio ; `ModelStudioPage` 0,7 Mio ; `html.worker` 0,7 Mio ; `PhotoStudioPage` 0,3 Mio.

#### Artefacts publiés v1.5.30 (release GitHub du 15 décembre 2026)

| Fichier | Taille |
|---|---:|
| `GameLauncher-windows-x64-portable.zip` | 31,46 Mio (contient uniquement `Game Launcher.exe` de **42 936 320 octets ≈ 40,95 Mio**) |
| `GameLauncher-windows-x64-setup.exe` | 33,32 Mio |
| `GameLauncher-windows-x64.msi` | 33,54 Mio |
| `GameLauncher-macos.dmg` | 62,95 Mio |
| `GameLauncher-linux-x86_64.AppImage` | 15,76 Mio |
| `GameLauncher-linux-amd64.deb` / `.rpm` | 31,07 / 31,08 Mio |
| `GameLauncher-android.apk` | 866,25 Mio |

#### Parsing du catalogue de jaquettes (script Node 24, logique identique à `catalog.ts`)

| Mesure | Valeur |
|---|---:|
| Entrées jeux (`steam-index.txt`) | 213 187 |
| Entrées applications (`apps.json`) | 53 063 |
| Parsing de l'index texte | 215,6 ms |
| Parsing du JSON applications (hors `JSON.parse`) | 107,3 ms |
| **Temps de parsing cumulé** | **≈ 323 ms** |
| Tas mémoire après parsing | 97,7 Mio (RSS 195,9 Mio) |

#### Jeu de données Studios

| Mesure | Valeur |
|---|---:|
| Import du module `seed.ts` | 6,9 ms |
| Création du seed (`createStudiosSeed`) | 0,7 ms |
| Taille JSON du seed | 57,3 Kio |
| Contenu | 5 studios, 7 jeux, 6 soumissions, 7 canaux, 7 messages, etc. |

### 3.2 Estimations du projet (clairement séparées des mesures)

Le détail par scénario est au §2.11 (tableau « Estimations d'exécution »). Points clés, tous estimés sauf la base mesurée : RAM au repos 120–220 Mio → 100–160 Mio ; CPU au repos 1–4 % → < 1 % ; démarrage à froid 0,8–1,8 s → 0,5–1,1 s ; processus 6–8 ; installateur Windows **33,3 Mio (mesuré) → ≈ 18–22 Mio** ; exécutable Windows **41,0 Mio (mesuré) → ≈ 23–27 Mio**.

Hypothèses de calcul de l'installateur : les ateliers représentent 63,3 Mio bruts sur 80,0 et 17,27 Mio compressés (zstd-19) sur 24,57 ; retirer leur embarquement libère donc ≈ 17 Mio compressés, mais le binaire Rust et le bootstrapper WebView2 restent dans l'exe. Les fourchettes restent indicatives tant qu'un build Tauri réel n'est pas rejoué et pesé.

### 3.3 Benchmarks publics tiers utilisés comme garde-fous

| Source (date) | Ce qui a été mesuré | Chiffres utiles | Enseignement pour ce projet |
|---|---|---|---|
| [lleg.dev, 8 nov. 2026](https://lleg.dev/posts/electron-vs-tauri-empty-window-memory/) | Fenêtre vide Electron 45 vs Tauri 2 (WebView2), Windows 11 | Privé : 103,3 vs 108,0 Mio ; working set : 331,9 vs 387,6 Mio ; exe 5,5 Mio vs dossier 357 Mio | Tauri n'est pas plus léger en RAM qu'Electron sur Windows ; son avantage est la taille |
| [Dawloom, oct. 2026](https://dawloom.com/blog/tauri-vs-electron-vs-wpf-benchmark) | Même petite app en plusieurs frameworks, Windows 11 | Tauri 2.12 : installateur 1,07 Mo, repos 141,6 Mo ; Electron : 115,6 Mo, 143,3 Mo ; Avalonia AOT : 10,48 Mo, 86,2 Mo ; WPF framework-dependent 61,5 Mo | La RAM d'une WebView (~100–140 Mo) est le plancher réaliste de Tauri |
| [adarSonmez, nov. 2026](https://github.com/adarSonmez/desktop-framework-benchmark) | 6 frameworks, app réelle, 7 processus comptés pour Tauri | Tauri : démarrage à froid 1 162 ms, chaud 614 ms, repos 407 Mo working set / 212 Mo privé, 7 processus | Le nombre de processus WebView2 et le coût du premier rendu sont réels |
| [HeyVasily, rust-desktop-comparison](https://github.com/HeyVasily/rust-desktop-comparison) | Fenêtres natives Rust vs Tauri | Working set privé Windows : Tauri ≈ 116 Mio ; egui ≈ 27 ; Slint ≈ 9 ; Qt ≈ 15 ; GTK4 ≈ 33 | Une UI native Rust divise la RAM par 4 à 12 ; c'est le seul argument fort pour B |
| [goldstrikearch, écosystème GUI Rust mesuré](https://goldstrikearch.github.io/rust-gui-desktop-ecosystem-state) | Même tableau de bord vivant en 10 frameworks | Webview 208–211 Mio vs natifs 79–109 Mio ; binaires strippés : Tauri 6,4 Mio, iced 8,5, egui 10,5, Slint 13,2 | Même un dashboard « natif » dépasse 79 Mio ; le gain réel est de 100–130 Mio |
| [Zenn, 15 frameworks UI, août 2026](https://zenn.dev/mizugeeks/articles/1019cf2353d343) | Galerie et éditeur, mémoire après GC | Éditeur : Slint 93, iced 93, egui 114, Qt 120, Flutter 172, Avalonia 183, Tauri 292, Wails 338, Electron 444 (Mio) | Classement cohérent : natif < Flutter/Avalonia < webview < Electron |
| [Haikotek, oct. 2026](https://haikotek.com/en/insights/tauri-or-electron) | Synthèse de plusieurs benchmarks Tauri/Electron | Tauri 2 : installateur 1–7 Mio, repos 60–142 Mio ; Electron : 86–149 Mio | Les chiffres varient fortement selon la machine et la version de WebView2 |
| [Tauri docs — Calling Rust](https://tauri.app/develop/calling-rust) | Threading des commandes | `fn` sans `async` = thread principal ; `async` = runtime asynchrone ; `#[tauri::command(async)]` pour forcer | Confirme AP-01 et AP-02 |

### 3.4 Ce qui n'a pas pu être mesuré, et protocole pour le faire

À exécuter sur un PC Windows 11 x64 réel (et idéalement une machine bas de gamme) :

1. **Temps de démarrage** : `Measure-Command { Start-Process "Game Launcher.exe" -PassThru | Wait-Process }` ou Windows Performance Recorder / ETW ; répéter 10 fois à froid (redémarrage ou purge du cache de fichiers) et à chaud ; mesurer jusqu'à la fin de `launcher_bootstrap` et jusqu'à la première image peinte (ajouter des marqueurs `performance.mark` en dev).
2. **RAM et CPU** : Task Manager / `Get-Counter '\Process(*)\Working Set - Private'` sur l'arbre de processus (`Game Launcher.exe` + `msedgewebview2.exe`), au repos 1 min, après 5 min de navigation, atelier Code ouvert, export vidéo 30 s. Mesurer le CPU au repos (fond `waves` vs fond `none` vs éco).
3. **Processus** : compter les descendants de l'exe.
4. **Tailles** : `bun run desktop:build` puis peser `target/release/bundle` (NSIS, MSI) et l'exe ; comparer avant/après retrait des ateliers.
5. **Batterie/GPU** : LatencyMon ou GPUView pour le coût réel des flous et des animations SVG.
6. **Tests Rust** : `cargo test -p launcher-core` et `cargo test --manifest-path apps/desktop/src-tauri/Cargo.toml` sur une machine avec Rust stable et dépendances Tauri.
7. **Scan** : mesurer un scan de 10 000 fichiers avec et sans transaction par lot.

---

## 4. Comparaison des architectures

### 4.1 Définition des options

| Option | UI | Backend / système | Rendu | Packaging |
|---|---|---|---|---|
| **A. Actuel optimisé** | React 19 + TS + Vite (inchangé) | Rust/Tauri 2 + SQLite (inchangé) | WebView2/WebKit système | Tauri : NSIS/MSI, AppImage/deb/rpm, dmg, APK (inchangé, optimisé) |
| **B. Tout Rust natif** | UI native Rust : egui, iced, Slint ou GPUI | Rust (réécriture de `launcher-core` réutilisable) | GPU natif (wgpu/GPUI/Skia) | Binaire natif + installeur par OS |
| **C. Hybride recommandé** | React/TS conservé et allégé | Rust/Tauri + sidecars natifs signés (FFmpeg, esbuild/compilateur) + index Rust | WebView2 pour l'UI, natif pour les médias | Tauri + modules optionnels téléchargeables signés |
| **D1. Tauri + UI légère** | Svelte 5, SolidJS ou Preact | Rust/Tauri 2 | WebView système | Tauri |
| **D2. .NET natif** | Avalonia 12 (C#/XAML) ou WinUI 3 | C#/.NET 10 (+ bibliothèques natives) | Natif Direct2D/Direct3D | Installeur Windows, self-contained ou NativeAOT |
| **D3. Flutter** | Dart/Flutter | Dart + plugins natifs | Moteur Flutter (Skia/Impeller) | Installeur Windows + moteur embarqué |
| **D4. Electron** | React/TS conservé (même code frontend) | Node.js (réécriture du backend Rust) | Chromium embarqué | electron-builder (100–200 Mo) |

Autres pistes examinées et écartées sans notation détaillée :

- **Wails (Go + WebView2)** : même modèle que Tauri avec WebView2 ; binaire plus gros (runtime Go), pas de gain RAM, écosystème Rust déjà en place → aucun intérêt pour ce projet.
- **Qt / QML (C++)** : très performant et mature, mais réécriture C++/QML complète, courbe d'apprentissage, gestion des licences (LGPL/commercial) et intégration des ateliers web à refaire.
- **GTK4 (Rust/C)** : bon sur Linux, rendu et intégration médiocres sous Windows → contraire à l'objectif Windows.
- **Neutralino / Ultralight / Fyne / Compose Multiplatform** : moins matures sur Windows, écosystème plus petit, aucun avantage décisif ici.
- **Rust + WebView maison (sans Tauri)** : réinvente Tauri sans bénéfice.

### 4.2 Matrice de notation (0–10, 10 = meilleur)

Poids : T = 3 (très élevée), É = 2 (élevée), M = 1,5 (moyenne). Pour « Complexité de développement », la note mesure la **faible complexité** (10 = simple à développer et maintenir). La colonne **Réf. 1.5.30** note l'état actuel non optimisé, ce qui rend vérifiable sa note globale de 6,63.

| Critère | Poids | Réf. 1.5.30 | A. Actuel optimisé | B. Tout Rust natif | C. Hybride recommandé | D1. Tauri + UI légère | D2. .NET Avalonia/WinUI | D3. Flutter | D4. Electron |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Consommation de RAM | T (3) | 5,5 | 6,5 | **8,5** | 7,0 | 7,0 | 7,5 | 6,0 | 4,0 |
| Utilisation du CPU | T (3) | 6,0 | 8,0 | **8,5** | 8,5 | 8,0 | 8,5 | 8,0 | 7,0 |
| Rapidité de démarrage | T (3) | 7,0 | 8,0 | **9,0** | 8,5 | 8,5 | 8,0 | 7,0 | 6,0 |
| Fluidité de l'interface | T (3) | 7,0 | 8,5 | 7,0 | 8,5 | 8,0 | 8,5 | 8,5 | 8,5 |
| Taille de l'application | É (2) | 4,0 | 5,5 | **8,5** | 7,0 | 6,0 | 7,5 | 6,0 | 2,5 |
| Temps de chargement | É (2) | 6,5 | 8,0 | **9,0** | 8,5 | 8,5 | 8,5 | 8,0 | 7,0 |
| Facilité de maintenance | É (2) | 7,0 | **8,5** | 3,0 | 8,0 | 6,0 | 4,0 | 4,5 | 5,5 |
| Sécurité | T (3) | 6,0 | 8,0 | **8,5** | **8,5** | 8,5 | 8,0 | 7,0 | 6,5 |
| Compatibilité Windows | T (3) | 8,5 | 9,0 | 8,5 | 9,0 | 9,0 | **9,5** | 8,0 | 8,5 |
| Facilité d'évolution | É (2) | 8,0 | **9,0** | 4,5 | **9,0** | 7,5 | 6,0 | 6,0 | 7,0 |
| Faible complexité de développement | M (1,5) | 7,5 | 7,0 | 2,0 | 6,5 | 4,5 | 3,5 | 3,0 | 6,0 |

Justifications des écarts les plus discutés :

- **RAM B** : 9–27 Mio de mémoire privée pour une fenêtre native simple, 79–110 Mio pour un tableau de bord vivant, contre 100–140 Mio minimum pour une WebView et 208–211 Mio pour le même tableau de bord en webview. Tauri 2 + React réel : probablement 120–220 Mio. C garde la WebView (plancher ≈ 100 Mio) mais réduit les surcoûts (WASM, catalogue).
- **Fluidité B** : une UI immédiate (egui) redessine en continu et gère moins bien les grandes listes, le texte riche et les animations complexes ; iced/Slint sont meilleurs mais demandent de réécrire tous les composants. Les ateliers (Monaco, 3D, photo, vidéo) n'ont pas d'équivalent natif Rust mature → soit on perd des fonctions, soit on ré-embarque une WebView (B devient C).
- **Taille B** : binaire natif de 8–25 Mio selon le framework et les polices/icônes/assets.
- **Taille C** : le cœur Tauri reste ≈ 41 Mio d'exe aujourd'hui ; le retrait des ateliers et la compression des images le ramènent estimativement à ≈ 23–27 Mio d'exe (installateur ≈ 18–22 Mio), et les modules optionnels ne sont téléchargés que par les utilisateurs intéressés.
- **Maintenance B** : 45 917 lignes de TS/CSS et 4 ateliers riches à réécrire, perte des tests UI (68) et de l'écosystème React/Monaco/Three/Fabric ; équipe et contributeurs actuels sont TS/Rust, pas Rust-GUI.
- **Sécurité C** : garde les capacités Tauri minimales, la mise à jour signée et permet de retirer `wasm-unsafe-eval` de la fenêtre principale ; les sidecars ajoutent une surface à signer et à valider.
- **Sécurité D4** : Chromium embarqué = patchs de sécurité à suivre dans l'app (même si le frontend est le même) ; Node.js dans le processus principal élargit la surface.
- **Compatibilité Windows B/D2** : excellent sur Windows ; B doit gérer lui-même le rendu, l'accessibilité, l'IME et les thèmes Windows ; D2 WinUI est le plus intégré mais Windows-only ; Avalonia reste multiplateforme.

### 4.3 Notes pondérées finales

Calcul : moyenne pondérée des notes du §4.2 (somme des poids = 27,5), arrondie au centième.

| Rang | Option | Note pondérée /10 | Moyenne simple /10 | Effort de migration | Verdict |
|---:|---|---:|---:|---|---|
| 1 | **C. Hybride recommandé** | **8,17** | 8,09 | Moyen (incrémental, aucune réécriture massive) | **À adopter** |
| 2 | A. Actuel optimisé | 7,87 | 7,82 | Faible | À faire d'abord, c'est la phase 1 de C |
| 3 | D1. Tauri + UI légère | 7,63 | 7,41 | Très élevé (réécriture UI) | Non justifié |
| 4 | D2. .NET Avalonia/WinUI | 7,54 | 7,23 | Très élevé (réécriture complète) | Alternative crédible si l'équipe était .NET |
| 5 | B. Tout Rust natif | 7,38 | 7,00 | Très élevé (années-homme) | Non recommandé pour ce périmètre |
| 6 | D3. Flutter | 6,80 | 6,55 | Très élevé | Non |
| 7 | D4. Electron | 6,35 | 6,23 | Élevé (backend à réécrire) | Non |
| — | État actuel 1.5.30 (référence) | 6,63 | 6,64 | — | Base de départ |

### 4.4 Analyse détaillée par option

#### A. Conserver la stack et optimiser le code

**Avantages** : zéro risque de rupture technologique ; les 68 tests UI et les 18 tests Rust restent valables ; l'équipe et les contributeurs connaissent React/TS/Rust ; toutes les fonctions riches restent disponibles ; corrections rapides possibles.

**Inconvénients** : le plancher RAM de la WebView reste ; les 63 Mio d'ateliers restent dans l'installateur de base ; le scan et les commandes bloquantes doivent être corrigés ; l'APK de 866 Mio reste si rien n'est fait côté mobile ; le catalogue de jaquettes continue de coûter ≈ 100 Mio de tas JS.

**Verdict** : à faire, mais insuffisant seul. C'est le socle de C.

#### B. Convertir l'intégralité en Rust (UI native)

**Avantages** : meilleures notes RAM, CPU, démarrage, taille et temps de chargement ; surface d'attaque WebView supprimée ; binaire autonome sans WebView2 ; très bon pour un launcher minimal (liste de jeux, lancement, réglages).

**Inconvénients** :
- réécriture de 45 917 lignes d'interface, des 68 tests UI et des 4 ateliers (Monaco, Three.js, Fabric, FFmpeg) ;
- les éditeurs de code/photo/3D/vidéo n'ont pas d'équivalents natifs Rust mûrs : il faudrait soit les abandonner, soit embarquer une WebView (et l'option B retombe alors dans C) ;
- accessibilité, IME, copier-coller riche, sélection de texte, animations, thèmes personnalisables par l'utilisateur : tout est à refaire ;
- recrutement de contributeurs plus difficile (Rust GUI vs React/TS) ; écosystème de composants UI beaucoup plus petit ;
- même les benchmarks natifs montrent 79–110 Mio pour un dashboard vivant : le gain réel est de 100–130 Mio, pas de 200 Mio.

**Verdict** : non recommandé pour ce launcher communautaire riche. **En revanche**, un petit « lanceur rapide » Rust natif (palette de lancement, tray, lancement direct) pourrait être ajouté plus tard comme complément léger si un besoin d'usage (démarrage en < 200 ms, RAM < 30 Mio) est confirmé. Ce n'est pas demandé aujourd'hui ; ne pas le construire sans ce besoin.

#### C. Hybride : Tauri 2 + React/TS + Rust + sidecars/modules optionnels

**Description** : garder l'architecture actuelle ; corriger le threading et SQLite ; rendre les ateliers lourds optionnels (téléchargement signé à la demande) ou les déporter vers des binaires natifs signés (FFmpeg, esbuild) ; déplacer le catalogue de jaquettes et les index en Rust ; alléger le rendu par défaut ; conserver des modules optionnels installables depuis l'application.

**Avantages** : tous les gains de A, plus la réduction du poids et de la RAM ; conserve l'écosystème et les fonctions ; le cœur léger peut être installé seul ; les fonctions lourdes restent disponibles pour ceux qui les utilisent ; prépare proprement le retour éventuel d'un vrai moteur de téléchargement/installation en Rust (tokio, flux, SHA-256, reprise) et d'un vrai backend Studios.

**Inconvénients** : plusieurs binaires à signer et à tenir à jour (sidecars) ; gestion des versions modules/application ; un peu plus de complexité d'empaquetage ; la RAM plancher de WebView2 demeure.

**Verdict** : **recommandée**.

#### D1. Tauri + interface légère (Svelte 5, SolidJS, Preact)

**Avantages** : bundle JS plus petit (quelques dizaines de Kio gzip gagnés), démarrage un peu plus rapide, moins de re-renders si l'architecture est bien choisie.

**Inconvénients** : réécriture complète de l'UI et des 68 tests pour un gain marginal, car le poids vient des WASM/ateliers et le coût mémoire du moteur WebView ; écosystème de composants/test moins riche que React pour cet usage ; risque de régressions élevé.

**Verdict** : non. Si l'on veut réduire le JS, commencer par les chargements différés et les sélecteurs Zustand (dans A/C).

#### D2. .NET natif (Avalonia 12 ou WinUI 3)

**Avantages** : très bonnes performances natives, empreinte 60–120 Mio (WinUI/WPF) ou 86–200 Mio (Avalonia selon mode), NativeAOT ≈ 10–35 Mio, excellent support Windows (WinUI) et outillage Visual Studio.

**Inconvénients** : réécriture complète C#/XAML (45 917 lignes TS + backend Rust), nouvelle stack pour l'équipe et la communauté, les ateliers riches exigeraient encore une WebView ou des bibliothèques tierces, WinUI est Windows-only (contraire au support Linux/macOS/Android actuel), Avalonia n'égale pas la maturité web pour les éditeurs.

**Verdict** : alternative sérieuse uniquement si le projet devenait Windows-only et si l'équipe était .NET. Ce n'est pas le cas aujourd'hui.

#### D3. Flutter

**Avantages** : UI 60 fps homogène, bonne productivité UI, écosystème mobile solide, un seul langage (Dart).

**Inconvénients** : benchmarks tiers : ≈ 180–200 Mio au repos pour une galerie/éditeur, démarrage desktop parfois lent (2–3 s dans un test), plugins desktop Windows moins mûrs pour les intégrations système (updater signé, WebView, accès fichiers), réécriture totale, éditeurs de code/photo/3D/vidéo à repenser.

**Verdict** : non.

#### D4. Electron

**Avantages** : même code React réutilisable, Chromium identique partout, écosystème Node très large.

**Inconvénients** : empreinte 140–350 Mio, installateur 100–200 Mio, mises à jour énormes, Chromium à patcher via l'app, backend Rust à réécrire en Node, sécurité plus délicate ; aucun critère n'y gagne face à Tauri.

**Verdict** : non.

### 4.5 Sensibilité et cas où une autre option gagnerait

| Si la priorité devient… | Alors… |
|---|---|
| Uniquement RAM/CPU/taille, avec abandon des ateliers riches et de la communauté TS | **B (Rust natif, egui/iced/Slint)** devient le meilleur choix (8,41 contre 8,23 pour C si l'on ignore maintenance, évolutivité et complexité ; sécurité comprise) |
| Windows-only et équipe .NET | **D2 (WinUI 3/Avalonia)** devient crédible, avec réécriture complète |
| La vitesse de développement prime absolument | **A** suffit ; C reste préférable dès que le poids de l'installateur compte |
| Le mobile Android/iOS devient prioritaire | **Tauri 2 (A/C)** reste bon ; corriger d'abord l'APK debug de 866 Mio |
| Un mode « lancement instantané » doit exister | Ajouter un **petit lanceur Rust natif** (egui/Slint) en complément de C, pas réécrire le launcher |

---

## 5. Recommandation finale

### 5.1 Architecture recommandée

**Option C — hybride maîtrisée : Tauri 2 + React/TypeScript + cœur Rust + outils lourds en modules optionnels ou sidecars natifs.** L'application de base doit rester un launcher léger et réactif ; les ateliers 3D/photo/vidéo/code et les futurs téléchargements de jeux sont des capacités additionnelles chargées à la demande, signées et mises à jour séparément.

### 5.2 Pourquoi elle est meilleure que les autres

1. **Elle traite les vrais postes de dépense mesurés** : 70 % des octets compressés du frontend viennent de quatre ateliers que la majorité des utilisateurs n'ouvriront pas ; la RAM et le CPU au repos viennent du moteur WebView, du fond animé par défaut et des animations permanentes ; les gels viennent de 20 commandes synchrones et d'un verrou SQLite tenu pendant le scan.
2. **Elle obtient le meilleur score pondéré (8,17/10)** parce qu'elle combine les gains de ressources de B sur les parties qui comptent (I/O, médias, index, scan) avec la maintenabilité et l'évolutivité de la stack actuelle.
3. **Elle préserve toutes les fonctionnalités** (comptes/rôles, bibliothèque, lancement multi-langages, interface moderne, studios, Windows installable, évolution) sans réécriture hasardeuse.
4. **Elle est honnête sur les limites** : la WebView2 restera un plancher de ≈ 100–140 Mio sur Windows ; si l'objectif absolu devenait une consommation mémoire native, il faudrait accepter de perdre les ateliers ou de réécrire l'interface — ce n'est pas le bon compromis pour ce projet.
5. **Elle prépare l'avenir** : remettre un vrai moteur de téléchargement/installation de jeux en Rust asynchrone (comme dans `d432029` mais sans les stubs simulés) ou un vrai backend de publication Studios devient une extension propre du cœur, pas une refonte.

### 5.3 Technologies que je conserverais

| Domaine | Conservé | Raison |
|---|---|---|
| Hôte natif | Tauri 2 (wry/tao), plugins dialog/updater/process, feature protocol-asset | Léger, WebView système, permissions minimales, mobile possible |
| Backend | Rust, `launcher-core` (SQLite rusqlite bundled, PBKDF2, SHA-256, walkdir, image, chrono, uuid) | Déjà adapté ; à durcir et compléter |
| UI | React 19, TypeScript, Vite 8, Tailwind CSS 4, Zustand 5, react-router-dom (HashRouter), lucide-react | Écosystème, productivité, tests existants |
| Ateliers (comme modules optionnels) | Three.js (3D), Fabric (Photo) | Poids raisonnable (0,7 + 0,3 Mio), rendu web mature |
| Empaquetage | NSIS currentUser + MSI + ZIP portable, AppImage/deb/rpm, dmg, APK (à passer en release + splits ABI) | Déjà en place, tailles desktop correctes |
| Outillage | Bun, Vitest + Testing Library, `cargo test`, GitHub Actions, minisign/latest.json, SHA256SUMS | Qualité et chaîne de release existantes |

### 5.4 Technologies / composants que je remplacerais ou sortirais du cœur

Les preuves et les identifiants AP-xx correspondants sont au §2.13.

| Actuel | Proposé | Pourquoi | Statut dans ce rapport |
|---|---|---|---|
| `@ffmpeg/core` WASM 30,7 Mio dans l'installateur | **FFmpeg natif en sidecar signé** (optionnel) pour l'atelier Vidéo ; ou WebCodecs/Media Foundation pour les coupes simples | 30,7 Mio d'actifs, mono-thread, plafond WASM 4 Go, RAM élevée ; natif 2–5× plus rapide (estimation), accès aux encodeurs matériels | Recommandation, non implémentée |
| Monaco 3,97 Mio + `ts.worker` 6,6 Mio + autres workers + `esbuild.wasm` 13,3 Mio | **CodeMirror 6** (édition légère) + transpileur TS léger (Sucrase/SWC WASM) ou Monaco conservé dans un module optionnel, esbuild natif en sidecar | Réduit le cœur de ≈ 26,7 Mio brut (3,97 + 6,6 + ≈ 2,8 de workers + 13,3) ; la fenêtre principale n'a plus besoin de `wasm-unsafe-eval` | Recommandation |
| Catalogue `apps.json` + `steam-index.txt` 10,5 Mio + parsing JS ≈ 323 ms / ≈ 98 Mio de tas | **Index binaire compact côté Rust** (ou top N populaire, chargé/parsé en Rust) | Mémoire et latence au premier affichage ; catalogue complet inutile pour la plupart des utilisateurs | Recommandation |
| Fond `waves` par défaut (3 orbes floutés, 4 SVG animés, flous 14–30 px) | **Fond statique ou « waves allégé » par défaut**, flous réduits, pause sur `visibilitychange` | CPU/GPU au repos, autonomie, iGPU anciens | Recommandation |
| Mascotte toujours animée (9 animations CSS) | Animation uniquement lors d'un message/visite, sinon icône fixe ; respect du mode éco | CPU/GPU et bruit visuel | Recommandation |
| `performanceMode` + `ecoMode` + `reducedMotion` doublés | **Un seul réglage « économie de ressources »** + `prefers-reduced-motion` | Cohérence, moins de bugs, un seul chemin de code | Recommandation |
| 20 commandes Tauri synchrones | **`async fn` + `spawn_blocking`** pour tout ce qui touche disque, crypto, image, SQLite | Supprime les gels du thread principal | Recommandation |
| `Mutex<Database>` tenu pendant tout le scan + upserts unitaires | Verrou court par écriture, transactions par lot, connexion lecture séparée en WAL, `synchronous = NORMAL` | Scan plus rapide, UI jamais bloquée, base moins sollicitée | Recommandation |
| Images `public/studio/*.jpg` 4,3 Mio + PNG de jaquettes 4,5 Mio | **WebP/AVIF** redimensionnés (Objectif < 500 Kio au total) | Poids et décodage | Recommandation |
| `public/samples` 0,22 Mio (dont `.exe`) | Retirer du paquet de production | Actifs morts, surface d'attaque | Recommandation |
| APK debug universel 866,25 Mio | Build **release** + `--split-per-abi` + signature (ou AAB) | Taille mobile | Recommandation |
| `superadmin`/`superadmin` codé en dur | Création initiale sécurisée (mot de passe aléatoire à changer, ou configuration au premier lancement) | Sécurité critique | Recommandation |
| `assetProtocol.scope: ["**"]` | Scope limité au dossier de données ; copier les jaquettes choisies dans ce dossier | Sécurité | Recommandation |
| Vérification de mise à jour automatique au démarrage | Recherche **différée** (après 30–60 s) ou **opt-in** ; documenter l'appel réseau | Confidentialité, démarrage sans réseau | Recommandation |
| Modules `sync.rs`, tables `outbox`/`sync_state`, code web fallback dans le bundle prod | Nettoyer ou isoler derrière un mode « preview web » explicite | Maintenance, poids | Recommandation |
| `targets: "all"` et build Android debug en CI | Cibler NSIS+MSI utile, Android release par ABI, signer les binaires | Temps CI et tailles | Recommandation |

### 5.5 Composants qui bénéficient réellement de Rust

1. **Tout I/O disque et système** : scan `walkdir`, lecture/écriture SQLite, inspection des cibles de lancement, lancement et suivi du temps de jeu (déjà en Rust — à passer en asynchrone).
2. **Cryptographie** : PBKDF2 (210 000 itérations), SHA-256, vérification d'intégrité et de signatures des modules/sidecars — jamais en JS.
3. **Téléchargements et mises à jour** : client HTTP en flux (tokio/reqwest), reprise, hachage incrémental pendant le téléchargement, file de tâches persistée en SQLite, événements de progression throttlés. Le plugin updater Tauri couvre déjà l'application ; un futur moteur de jeux doit être un module Rust dédié (comme l'ébauche de `d432029`, mais avec de vraies requêtes et une vraie vérification, pas les stubs web).
4. **Index et catalogues** : lecture en Rust d'un index compact de jaquettes (recherche binaire/FST), sans charger 10 Mio dans le tas JS.
5. **Images** : miniatures, palettes, lecture bornée des dimensions et calcul de hash en flux (déjà Rust, à déplacer hors thread principal et à borner).
6. **Sidecars médias/compilation** : FFmpeg natif, esbuild/compilateur natif, appelés par Rust avec chemins validés, arguments contrôlés, signatures vérifiées, processus tué à la fermeture.
7. **Instance unique, tray, lanceur rapide** : plugin single-instance ; éventuel petit lanceur natif Rust complémentaire.
8. **Comptes et rôles locaux** : vérification PBKDF2, gestion des rôles et des permissions côté Rust (pas seulement UI), journal d'audit local si nécessaire.
9. **Backend futur des Studios** : si la publication réelle revient, un service Rust (Axum) ou un service existant, indépendant de l'UI ; le WebView ne fait que parler à une API.

### 5.6 Composants qu'il est inutile de réécrire en Rust

- **Toutes les pages et composants React/CSS** : accueil, bibliothèque, formulaires, réglages, centre de contrôle, pages Studios, accessibilité, thèmes, animations.
- **L'éditeur visuel de thèmes** (1 410 lignes) et la personnalisation CSS/DOM.
- **Les ateliers** : Monaco/CodeMirror, Three.js, Fabric, lecture vidéo, canvas, timelines, calques, glisser-déposer.
- **La logique d'état UI** : Zustand, routeur, préférences, toasts, palettes de commandes.
- **Le pont Tauri** : `invoke`/`listen`, bridge typé, sérialisation JSON (coût négligeable pour les payloads actuels).
- **Le cœur Rust existant** : `launcher-core` est déjà dans le bon langage ; il faut le corriger et l'étendre, pas le réécrire.
- **Tout le rendu de jeux** : le launcher ne doit pas embarquer les jeux ni leurs moteurs ; il lance des processus natifs, ce qu'il fait déjà correctement.

### 5.7 Gains potentiels (estimations, sauf mention « mesuré »)

| Indicateur | Gain attendu | Base | Confiance |
|---|---|---|---|
| Installateur Windows | **33,3 Mio → ≈ 18–22 Mio** (≈ −35 à −45 %) | Mesuré 33,3 Mio ; 70 % du frontend compressé est dans les ateliers | Moyenne (estimation, à valider par un build Tauri) |
| Poids frontend embarqué | **80,0 Mio → ≈ 16,7 Mio** brut si les 4 ateliers sont retirés (≈ −79 %) ; ≈ 24,6 → 7,3 Mio compressés (zstd-19) | Mesuré 80,0 Mio ; ateliers ≈ 63,3 Mio (WASM, Monaco/workers, JS 3D/photo/vidéo, images, langages Monaco) | Élevée (mesuré) |
| RAM au repos | **120–220 Mio → 100–170 Mio** (≈ −15 à −25 %) ; pas de division par 3 sans quitter la WebView | Benchmarks tiers + code | Moyenne |
| RAM après jaquettes automatiques | **−50 à −100 Mio** | Mesure Node 98 Mio de tas | Moyenne-élevée |
| CPU/GPU au repos | **1–4 % → < 1 %** (fond statique, pause, mascotte) | Code + absence de mesure | Moyenne |
| Démarrage à froid | **0,8–1,8 s → 0,5–1,1 s** (≈ −30 à −40 %) | WebView2 + bundle plus petit | Faible-Moyenne |
| Export vidéo | **2–5× plus rapide** et pic RAM divisé environ par 2 avec FFmpeg natif | Wasm mono-thread vs natif multi-thread | Faible-Moyenne |
| Gels UI | **Suppression** des gels login/palette/scan | Code + doc Tauri | Élevée |
| Sécurité | Suppression du mot de passe admin public, scope `asset` réduit, plus de WASM dans le cœur, binaires signés | Config + code | Élevée (conception) |
| Taille APK | 866 Mio → quelques dizaines de Mio par ABI en release | Mesuré 866 Mio | Élevée |

### 5.8 Risques et difficultés

| Risque | Probabilité | Impact | Atténuation |
|---|---|---|---|
| Régression fonctionnelle en déplaçant les ateliers en modules optionnels | Moyenne | Élevé | Garder les ateliers dans le cœur pendant la phase 1 ; extraire derrière des routes existantes ; tests 68 + tests d'intégration ; feature flag |
| Complexité de packaging/signature des sidecars (Windows/macOS/Linux) | Moyenne | Moyen | Commencer par un seul OS (Windows) ; signature et checksums ; versionnement séparé ; fallback WASM si sidecar absent |
| Sidecar = nouvelle surface d'attaque (exécution de binaire, chemins, arguments) | Faible-Moyenne | Élevé | Chemins fixes, arguments validés côté Rust, pas de shell, signature SHA-256/minisign, téléchargement HTTPS, permissions minimales |
| Migration SQLite/scan introduisant des corruptions ou pertes de données | Faible | Élevé | WAL déjà là ; sauvegarde avant migration ; transactions ; tests `cargo test` ; garder la compatibilité de schéma |
| Temps de mise en œuvre supérieur aux attentes | Élevée | Moyen | Découper en phases livrables ; chaque phase apporte un gain mesurable ; pas de big-bang |
| WebView2 absent sur un poste hors ligne / Windows Server / LTSC | Faible | Moyen | Documenter l'installation de WebView2 ; proposer l'installateur hors ligne WebView2 en option ; le bootstrapper embarqué nécessite un réseau sinon |
| Attentes de la communauté : « tout en Rust » promet une baisse de RAM non garantie | Moyenne | Faible | Communiquer les mesures réelles (WebView ≈ 100–140 Mio) et les gains effectivement mesurés |
| Perte de vitesse si l'on remplace Monaco par CodeMirror | Moyenne | Moyen | Ne le faire que si le module Code est vraiment sorti du cœur ; sinon garder Monaco en module optionnel |
| WebView2 se met à jour et change les performances | Faible | Faible | Tests de non-régression de démarrage/RAM dans la CI Windows (à ajouter) |
| Clés/certificats de signature non disponibles | Moyenne | Moyen | Prévoir la signature dans la CI avec secrets ; à défaut, documenter SmartScreen et fournir SHA256SUMS |

### 5.9 Plan de migration progressif (résumé)

Le détail (contenu, durées, critères go/no-go) est au §6. En résumé : **Phase 0** instrumenter (1–2 semaines) ; **Phase 1** assainir sans changer d'architecture — threading, SQLite, rendu, lazy routes, sécurité, nettoyage (2–4 semaines) ; **Phase 2** dégraisser l'installateur — ateliers en modules optionnels, sidecars, images, APK, single-instance (4–8 semaines) ; **Phase 3** industrialiser — gestionnaire de modules signés, tests de performance en CI, signature (8–16 semaines) ; **Phase 4** extensions produit si besoin — moteur Rust de téléchargement/installation, backend Studios, lanceur natif léger.

Chaque phase est indépendante, réversible (feature flags, ancien chemin conservé une version) et doit être validée par les mesures de la phase 0.

---

## 6. Plan de migration détaillé et critères go/no-go

### Phase 0 — Mesurer (aucun changement fonctionnel)

- Ajouter un script `scripts/measure-windows.ps1` (hors périmètre actuel, à créer plus tard) qui lance l'exe, attend la fenêtre, échantillonne pendant 60 s la RAM privée et le CPU de l'arbre `Game Launcher.exe` + `msedgewebview2.exe`, compte les processus, répète 5 fois à froid et 5 fois à chaud.
- Ajouter des marqueurs de performance : début JS, fin de `bootstrap`, premier rendu de l'accueil.
- Budgets cibles proposés pour la v1.6 : installateur cœur < 25 Mio ; démarrage à froid < 1,2 s sur machine de référence ; RAM repos < 170 Mio ; CPU repos < 1 % (iGPU) ; 0 gel > 100 ms sur login/scan.
- **Go/no-go** : disposer d'une référence reproductible sur Windows 11.

### Phase 1 — Assainissement (gain immédiat, risque faible)

1. **Backend** :
   - Passer en `async fn` + `spawn_blocking` : `launcher_login`, `launcher_login_account`, `launcher_set_profile`, `launcher_get_palette`, `launcher_get_cover_pixels`, `launcher_add_game`, `launcher_bootstrap`, `launcher_scan_action`, `launcher_set_game_cover`.
   - Scan : ne plus prendre le verrou global pour toute la durée ; parcourir les dossiers hors verrou, écrire par lots de 100–500 candidats dans une transaction, rafraîchir la progression ; `PRAGMA synchronous = NORMAL` ; `list_scan_results` par statut ; `launcher_scan_action` par requête ciblée.
   - Palette : borner les dimensions décodées (`imageops::thumbnail` après vérification d'en-tête), calculer le SHA-256 en flux, cache par `(taille, mtime)` ou hash rapide.
2. **Frontend** :
   - `React.lazy` pour toutes les routes sauf accueil/connexion/accueil ; découper les pages Studios et Réglages ; garder les 4 ateliers lazy.
   - Ne monter `VisualEditor` que si `hasCustomization` ou édition ; supprimer le `MutationObserver` global inconditionnel ; sélecteurs Zustand ciblés (`usePreferences(s => s.appearance)`…).
   - Fond par défaut `none` ou « waves statique » ; ajouter `visibilitychange` pour suspendre canvas et `themeWaveEngine.configure({ reducedMotion: true })` hors focus ; réduire les orbes floutées et les `backdrop-filter` ; animations de la mascotte seulement lors d'une interaction ; fusionner `performanceMode` et `ecoMode`.
   - Catalogue de jaquettes : soit déplacer la recherche dans Rust avec un index compact (par exemple 20 000 jeux populaires + apps, ou recherche binaire sur fichier trié), soit télécharger les index seulement à la première jaquette automatique et les parser dans un Worker.
   - Différer `AppUpdateCenter` de 30–60 s et hors connexion mesurée, ou opt-in ; mettre la doc à jour.
3. **Sécurité** :
   - Supprimer `superadmin`/`superadmin` (création d'un compte admin au premier lancement avec mot de passe choisi, ou mot de passe aléatoire affiché une seule fois et changement forcé).
   - Restreindre `assetProtocol.scope` à `$APPDATA/**` (et copier les jaquettes sélectionnées dans un dossier d'app) ; réduire `connect-src`/`img-src` au strict nécessaire.
   - Remplacer `cmd /C start` par une ouverture directe (plugin opener / ShellExecute) pour `launcher_open_release`.
4. **Nettoyage** : retirer `public/samples` du build, marquer `sync.rs`/tables inutilisées, supprimer le filtre SVG mort, déplacer les deps de build en `devDependencies`, retirer `host_test` du handler normal si possible.
5. **Rust taille** : évaluer `opt-level = "s"`, `panic = "abort"`, `strip = true`, éventuellement `lto = "fat"` (en mesurant temps de build et taille).

**Go/no-go** : tests 68 + 18 OK ; aucune régression fonctionnelle ; mesures phase 0 améliorées d'au moins 15 % sur CPU repos et 25 % sur démarrage.

### Phase 2 — Dégraissage de l'installateur

1. Créer un **gestionnaire de modules** minimal : manifeste signé (liste des ateliers, version, URL, SHA-256, minisign), téléchargement par le plugin updater/HTTP Rust, vérification, extraction dans le dossier de données, activation d'une route. Les ateliers ne sont plus dans le bundle initial.
2. **Vidéo** : soit FFmpeg natif en sidecar signé (Windows d'abord, puis macOS/Linux), soit pour les opérations simples (couper/concaténer sans ré-encodage) utiliser WebCodecs/Media Foundation et réserver FFmpeg au ré-encodage. Supprimer `@ffmpeg/core` du bundle de base.
3. **Code** : évaluer CodeMirror 6 + transpileur léger ; ou garder Monaco dans le module « Code » optionnel et sortir `esbuild.wasm` vers un sidecar ou un service de compilation distant optionnel. Objectif : fenêtre principale sans `wasm-unsafe-eval`.
4. **Images** : convertir les 4 JPG d'ateliers et les 6 PNG de jaquettes en WebP/AVIF (≈ 8,8 Mio → < 1 Mio) ; garder les originaux dans le dépôt uniquement si nécessaire.
5. **Android** : build release, splits par ABI, signature ; ne plus publier un APK debug universel.
6. **Single-instance** : plugin Tauri `single-instance` (focus de la fenêtre existante).
7. **Options de build Windows** : ne construire que NSIS + MSI ; tester `compression: lzma` si supporté par Tauri, sinon garder bzip2.

**Go/no-go** : installateur cœur mesuré ≤ 25 Mio ; ateliers installables/téléchargeables et supprimables ; tests des 4 ateliers toujours verts (au moins smoke tests).

### Phase 3 — Industrialisation

- Versionnement indépendant des modules, mise à jour signée, rollback.
- Test de performance automatisé sur runner Windows (GitHub Actions) : taille de l'exe, temps de démarrage approximatif, RAM après 10 s, nombre de processus ; échec si dépassement de budget.
- Signature des binaires Windows quand le certificat est disponible ; macOS notarisation optionnelle.
- Journalisation locale (opt-in) des événements de performance et d'erreur, sans télémétrie cachée.

### Phase 4 — Extensions produit (uniquement si le besoin est confirmé)

- **Retour d'un vrai moteur de téléchargement/installation de jeux** en Rust : `reqwest`/`tokio` en flux, SHA-256 incrémental, reprise par plages, vérification de signatures, file de téléchargements persistée en SQLite, événements de progression throttlés, commandes async, pas de logique réseau en JS. L'historique `d432029` fournit le découpage (`downloader.rs`, `integrity.rs`, `installer.rs`, `runtime_manager.rs`) mais pas les garanties de concurrence nécessaires : ne pas copier tel quel, reprendre les idées et ajouter les transactions, les bornes et les tests.
- **Backend Studios** : si la publication, les comptes communautaires et la messagerie deviennent réels, concevoir une API (Rust Axum ou service existant) et ne plus stocker l'état dans `localStorage`. L'UI React n'aura qu'à remplacer le store par des appels API ; le choix Tauri/React reste valable.
- **Lanceur natif léger** : uniquement si un besoin utilisateur clair (palette de lancement < 200 ms et < 30 Mio de RAM) le justifie ; un binaire Rust egui/Slint séparé, branché sur la même base SQLite, suffit — sans réécrire le launcher.

---

## 7. Risques et difficultés d'une migration (synthèse)

Le tableau complet des risques et de leurs parades est au §5.8. Les trois risques les plus structurants sont :

1. **Régression fonctionnelle** si les ateliers sortent du cœur → feature flag, modules visibles et installables en un clic, tests 68 + smoke tests des 4 ateliers, télémétrie produit opt-in.
2. **Packaging et surface d'attaque des sidecars** → signature minisign + SHA-256, chemins fixes, arguments validés, pas de shell, un seul OS d'abord, fallback WASM.
3. **Tentation du « tout Rust »** ou d'un big-bang → décision fondée sur les mesures de la phase 0 et sur ce rapport ; phases livrables et réversibles.

Risques secondaires : abus de blocking Tokio (toujours `spawn_blocking`), migration SQLite (WAL, sauvegarde, transactions), WebView2 absent hors ligne (documenter / installateur hors ligne), licences Slint/Qt/FFmpeg (choisir des builds compatibles), binaires non signés (certificat CI ou SHA256SUMS + documentation SmartScreen).

---

## 8. Conformité aux contraintes de l'audit

| Contrainte | Respect |
|---|---|
| Ne modifier aucun fichier du projet | ✅ Aucun fichier suivi modifié : `git status --short` n'affiche que des fichiers non suivis (ce rapport, le rapport d'audit précédent et `branding/`, déjà présent avant cet audit). Le clone d'analyse est dans `/tmp/launcher-arch`. |
| Ne supprimer aucune dépendance | ✅ Aucune dépendance modifiée |
| Ne réécrire aucun composant | ✅ Aucun code applicatif touché |
| Ne pas modifier le dépôt GitHub | ✅ Aucun commit, aucune branche, aucun push |
| Ne créer aucun commit | ✅ |
| Ne lancer aucune migration | ✅ |
| Ne prendre aucune décision irréversible | ✅ Rapport uniquement |

Le présent rapport est le seul livrable créé dans le workspace. Il ne remplace pas le rapport d'audit fonctionnel `GAME_INSTALLER_AUDIT_REPORT.md` déjà présent.

---

## Annexe A — Inventaire des commandes Tauri (1.5.30)

| # | Commande | Sync/Async | Travail effectué | Risque de gel UI |
|---:|---|---|---|---|
| 1 | `launcher_bootstrap` | Sync | Ouvre DB, migrations, crée admin si absent (PBKDF2), lit jeux/comptes/réglages | Moyen (faible si admin déjà créé) |
| 2 | `launcher_add_game` | Sync | Inspecte la cible, écrit DB, jaquette | Faible-Moyen |
| 3 | `launcher_list_games` | Sync | Liste SQLite | Faible |
| 4 | `launcher_remove_game` | Sync | Supprime en DB | Faible |
| 5 | `launcher_set_favorite` | Sync | Met à jour en DB | Faible |
| 6 | `launcher_set_game_cover` | Sync | Met à jour en DB | Faible |
| 7 | `launcher_launch_game` | Sync | Lit la cible, `spawn` du processus, `.lnk` via `cmd /C start` | Faible |
| 8 | `launcher_record_playtime` | Sync | Écrit le temps de jeu | Faible |
| 9 | `launcher_scan_start` | **Async** | `spawn_blocking` + `walkdir` + DB (verrou long) | **Élevé** pour les autres commandes DB |
| 10 | `launcher_scan_cancel` | Sync | Met un drapeau atomique | Faible |
| 11 | `launcher_scan_list` | Sync | Liste les résultats | Faible |
| 12 | `launcher_scan_action` | Sync | Charge tous les résultats, accepte/ignore/bannit | Moyen |
| 13 | `launcher_get_cover_pixels` | Sync | Décode l'image complète en 56×32 RGBA | Moyen-Élevé (grosse image) |
| 14 | `launcher_get_palette` | Sync | Lit tout le fichier, SHA-256, décode l'image, cache DB | Élevé (grosse image) |
| 15 | `launcher_set_profile` | Sync | Crée un compte : PBKDF2 210 000 itérations + DB | Moyen-Élevé |
| 16 | `launcher_list_accounts` | Sync | Lit les comptes | Faible |
| 17 | `launcher_login` | Sync | Vérifie PBKDF2 210 000 | Moyen-Élevé |
| 18 | `launcher_login_account` | Sync | Vérifie PBKDF2 210 000 | Moyen-Élevé |
| 19 | `launcher_open_release` | Sync | Ouvre une URL GitHub autorisée (`cmd /C start` sous Windows) | Faible (sécurité à revoir) |
| 20 | `launcher_get_settings` | Sync | Lit un réglage | Faible |
| 21 | `launcher_set_settings` | Sync | Écrit un réglage | Faible |
| — | `host_start`, `host_stop`, `host_status`, `host_open` | Sync | Désactivées hors feature `host-test` (retournent une erreur) | Nul en production |

Total : **21 commandes métier, 20 synchrones, 1 asynchrone**.

## Annexe B — Détail des plus gros fichiers de `dist/`

| Fichier | Taille brute |
|---|---:|
| `assets/ffmpeg-core-*.wasm` | 30,7 Mio |
| `assets/esbuild-*.wasm` | 13,3 Mio |
| `assets/ts.worker-*.js` | 6,6 Mio |
| `covers/apps.json` | 5,3 Mio |
| `covers/steam-index.txt` | 5,3 Mio |
| `assets/CodeStudioPage-*.js` | 4,0 Mio |
| `public/studio/atelier-video.jpg` | 1,2 Mio |
| `public/studio/atelier-3d.jpg` | 1,15 Mio |
| `public/studio/atelier-code.jpg` | 1,14 Mio |
| `public/assets/covers/void-drift-3d.png` | 1,1 Mio |
| `assets/index-*.js` | 1,11 Mio |
| `assets/css.worker-*.js` | 1,1 Mio |
| `public/studio/atelier-photo.jpg` | 0,8 Mio |
| `assets/ModelStudioPage-*.js` | 0,7 Mio |
| `assets/html.worker-*.js` | 0,7 Mio |
| `assets/PhotoStudioPage-*.js` | 0,3 Mio |
| `assets/index-*.css` | 161 Kio |

## Annexe C — Commandes reproductibles

```bash
# Clone d'analyse (hors dépôt)
git clone --depth 40 https://github.com/Kenktra/Launcher.git /tmp/launcher-arch
cd /tmp/launcher-arch
git rev-parse HEAD   # 0058bbc...

# Build et vérifications (aucune modification du dépôt)
bun install --frozen-lockfile
bun run build
bun run lint
bun run test:ui
node scripts/version.mjs check

# Mesures de tailles
du -sh dist ; find dist -type f | wc -l
find dist -type f -printf '%s\t%p\n' | sort -nr | head -25

# Agrégation brute / gzip-6 / zstd-19 par catégorie (§3.1)
python3 - <<'PY'
import os, gzip, subprocess, collections
R = 'dist'; raw = collections.Counter(); gz = collections.Counter(); zs = collections.Counter()
cnt = collections.Counter()
def cat(rel):
    name = os.path.basename(rel)
    if name.startswith(('ffmpeg-core-', 'esbuild-')) and name.endswith('.wasm'): return 'WASM'
    if rel.startswith('dist/samples/'): return 'échantillons'
    if rel.startswith(('dist/covers/', 'dist/assets/covers/')): return 'jaquettes'
    if rel.startswith('dist/studio/'): return 'images ateliers'
    if name.startswith('codicon-'): return 'police'
    if name.startswith('index-'): return 'app principale'
    if name.startswith(('ModelStudioPage', 'PhotoStudioPage', 'VideoStudioPage')): return 'js 3D/photo/vidéo'
    if name.startswith(('CodeStudioPage', 'ts.worker', 'css.worker', 'html.worker', 'json.worker', 'editor.worker', 'lspLanguageFeatures')): return 'code'
    return 'divers'
for dp, _, fs in os.walk(R):
    for f in fs:
        p = os.path.join(dp, f); rel = p.replace('\\', '/'); d = open(p, 'rb').read(); c = cat(rel)
        cnt[c] += 1; raw[c] += len(d); gz[c] += len(gzip.compress(d, 6))
        zs[c] += len(subprocess.run(['zstd', '-19', '-q', '-c'], input=d, stdout=subprocess.PIPE).stdout)
for k in sorted(raw, key=lambda k: -raw[k]):
    print(f'{k:18} {cnt[k]:4} {raw[k]/1048576:7.2f} {zs[k]/1048576:7.2f} {gz[k]/1048576:7.2f}')
print('TOTAL', sum(cnt.values()), round(sum(raw.values())/1048576, 2), round(sum(zs.values())/1048576, 2), round(sum(gz.values())/1048576, 2))
PY

# Parsing du catalogue (Node 24) : logique de covers/catalog.ts
cat > /tmp/measure-catalog.mjs <<'EOF'
import fs from 'node:fs';
const text = fs.readFileSync('public/covers/steam-index.txt', 'utf8');
const json = JSON.parse(fs.readFileSync('public/covers/apps.json', 'utf8'));
function loadGames() {
  const games = new Map();
  for (const line of text.split('\n')) {
    if (!line || line.startsWith('#')) continue;
    const s = line.indexOf('\t'); if (s <= 0) continue;
    const k = line.slice(0, s).trim(); const id = Number(line.slice(s + 1).trim());
    if (k && Number.isInteger(id) && id > 0) games.set(k, id);
  }
  return games;
}
function loadApps() {
  const apps = new Map();
  for (const [key, raw] of Object.entries(json.apps)) {
    if (!Array.isArray(raw)) continue;
    const [url, style, color] = raw;
    if (typeof url !== 'string' || !/^https:\/\//i.test(url)) continue;
    if (style !== 'color' && style !== 'mono') continue;
    const entry = { url, style };
    if (typeof color === 'string' && /^[0-9a-f]{6}$/i.test(color)) entry.color = color;
    apps.set(key, entry);
  }
  return apps;
}
loadGames(); loadApps(); // échauffement
let t = performance.now(); const games = loadGames(); const t1 = performance.now();
const apps = loadApps(); const t2 = performance.now();
console.log({ games: games.size, apps: apps.size, parseGamesMs: +(t1 - t).toFixed(1),
  parseAppsMs: +(t2 - t1).toFixed(1), heapMiB: +(process.memoryUsage().heapUsed / 1048576).toFixed(1) });
EOF
node /tmp/measure-catalog.mjs

# Seed Studios (Bun) : coût d'import et de création
bun -e "const t = performance.now(); const m = await import('./src/launcher/studios/seed.ts'); const s = m.createStudiosSeed(); console.log({ importMs: +(performance.now() - t).toFixed(1), jsonKB: +(Buffer.byteLength(JSON.stringify(s)) / 1024).toFixed(1) })"

# Artefact Windows portable
curl -sL -o /tmp/portable.zip \
  https://github.com/Kenktra/Launcher/releases/download/v1.5.30/GameLauncher-windows-x64-portable.zip
unzip -l /tmp/portable.zip
```

## Annexe D — Sources externes citées

1. Tauri, *Calling Rust from the Frontend* — threading des commandes : https://tauri.app/develop/calling-rust
2. lleg.dev, *Swapping Electron for Tauri Saved No Memory* (8 nov. 2026) : https://lleg.dev/posts/electron-vs-tauri-empty-window-memory/
3. Dawloom, *Desktop framework benchmark: Tauri, Electron, WPF, MAUI, Avalonia* (oct. 2026) : https://dawloom.com/blog/tauri-vs-electron-vs-wpf-benchmark
4. adarSonmez, *desktop-framework-benchmark* (nov. 2026) : https://github.com/adarSonmez/desktop-framework-benchmark
5. HeyVasily, *rust-desktop-comparison* : https://github.com/HeyVasily/rust-desktop-comparison
6. goldstrikearch, *The Rust desktop GUI ecosystem, measured* : https://goldstrikearch.github.io/rust-gui-desktop-ecosystem-state
7. MizuGeeks (Zenn), *15 UI frameworks memory measurement* (août 2026) : https://zenn.dev/mizugeeks/articles/1019cf2353d343
8. Haikotek, *Tauri vs Electron: benchmarks and a checklist* (oct. 2026) : https://haikotek.com/en/insights/tauri-or-electron

*Fin du rapport.*
