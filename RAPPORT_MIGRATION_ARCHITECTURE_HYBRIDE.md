# Rapport de migration — Architecture hybride (Option C)

Date : 16 décembre 2026
Projet : Game Launcher (Kenktra/Launcher), version 1.5.30
Référence : `AUDIT_ARCHITECTURE_PERFORMANCES.md`

## A. Résumé

### Ce qui a été migré

- **Cœur Rust (`launcher-core`)** : scan des bibliothèques par lots, écritures SQLite transactionnelles par lot, `busy_timeout` et `synchronous=NORMAL`, lecture ciblée d'un résultat de scan, décodage d'images borné et hachage SHA-256 en flux.
- **Commandes Tauri** : les 25 commandes uniques (32 déclarations avec les variantes par plateforme et la feature `host-test`) sont asynchrones et exécutent les opérations bloquantes dans `tokio::task::spawn_blocking`. Le scan ne garde plus le mutex de la base pendant tout le parcours.
- **Catalogue de jaquettes** : parsing déplacé dans un Web Worker démarré après le premier rendu, cache persistant `localStorage` (500 entrées, LRU), arrêt du worker après 20 s d'inactivité et repli intégré si les workers sont indisponibles. Un échec réseau n'est jamais mémorisé comme une absence de jaquette ; seules les correspondances positives sont persistées.
- **Chargement différé** : routes lourdes (Studio, Host Test, Progression, centre de contrôle, pages des studios, `PreferencesHub`) chargées à la demande ; le `Suspense` entoure l'`Outlet` dans la coque pour garder la barre latérale et l'en-tête pendant le chargement.
- **Animations et CPU** : boucles canvas et animations CSS mises en pause quand la fenêtre est masquée ; mode éco et mode performance pilotent le même chemin `low-power-glass` ; observateur de texte du customizer installé uniquement en présence de surcharges ; filtre SVG de réfraction inutilisé supprimé.
- **Mise à jour** : vérification automatique différée de 45 s, limitée à une fois par 24 h, uniquement fenêtre visible ; la tentative n'est mémorisée qu'après un contrôle réussi et la vérification est replanifiée au retour de visibilité si la fenêtre était masquée.
- **Persistance** : les sept stores persistés ont une version, une migration et une fusion sûre avec les valeurs par défaut ; les données invalides sont filtrées sans perdre les données valides.
- **Ressources** : images des quatre ateliers converties en WebP (4,4 Mio → 221 Kio) ; dossiers `public/samples` et `public/assets/covers`, non référencés, retirés.

### Ce qui a été conservé

- Toute l'interface React/TypeScript, les thèmes, les animations, les couleurs et les parcours existants.
- Toutes les fonctionnalités : comptes, rôles, bibliothèques, installation/lancement, téléchargements, mises à jour, studios, publication, statistiques, paramètres, administration.
- Les quatre ateliers restent embarqués dans l'application (Monaco, FFmpeg, esbuild WASM) mais ne sont chargés que lorsque leur route est ouverte. Aucun sidecar externe n'a été ajouté : aucun runtime Tauri/Windows n'était disponible pour vérifier un binaire séparé, et un sidecar aurait ajouté des processus et un risque de régression. La cible de taille de l'audit (~16,7 Mio brut) n'est donc pas atteinte : le paquet reste à 71,19 Mio brut, dont 44 Mio de WASM différés.

### Ce qui a été optimisé

- Travail du thread principal au démarrage (catalogue différé, routes différées).
- Durée de détention du verrou SQLite pendant le scan.
- Coût CPU des fonds animés hors écran et en mode éco.
- Taille du paquet frontend (brut, zstd et gzip).
- Robustesse des migrations de données locales.

## B. Architecture finale

### Technologies utilisées

- **Frontend** : React 19, TypeScript 7, Vite 8, React Router 7, Zustand 5, Tailwind CSS 4, Monaco Editor, FFmpeg WASM, esbuild WASM, Three.js, Fabric.
- **Cœur natif** : Rust, crate `launcher-core` (SQLite via `rusqlite` avec SQLite embarqué, `walkdir`, `image`, `sha2`, `serde`).
- **Enveloppe desktop** : Tauri 2 (`tauri`, plugins `dialog`, `process`, `updater`), commandes asynchrones et `spawn_blocking`.
- **Tests** : Vitest + Testing Library (frontend), `cargo test` (cœur Rust).

### Répartition TypeScript / Rust

- TypeScript/TSX (`src/`) : environ 43 300 lignes.
- Rust (`crates/launcher-core` + `apps/desktop/src-tauri/src`) : environ 4 900 lignes.
- Ratio approximatif : **90 % TypeScript / 10 % Rust** (8,8:1).

Le Rust porte les opérations qui gagnent réellement à être natives : scan de fichiers, accès SQLite, lecture d'images, hachage, lancement de processus et opérations système. Le frontend conserve l'interface, l'état applicatif, les ateliers et les interactions.

### Fonctionnement des sidecars

Aucun sidecar n'a été introduit dans cette migration. Les ateliers lourds restent des modules frontend chargés à la demande (routes `lazy` et `Suspense`) ; leurs gros actifs (WASM, workers Monaco) ne sont téléchargés et initialisés qu'à l'ouverture de l'atelier concerné. Cette solution évite de multiplier les processus et ne dépend pas d'un runtime externe non vérifiable dans cet environnement.

### Organisation des composants

- `crates/launcher-core/src/` : `db.rs` (schéma, transactions, requêtes), `scan.rs` (parcours par lots), `palette.rs` (couleurs et hachage), `heuristics.rs`, `models.rs`, `error.rs`.
- `apps/desktop/src-tauri/src/commands.rs` : façade Tauri asynchrone, verrouillage de la base par opération, événements de progression du scan.
- `src/launcher/` : coquille applicative, pages, préférences, fonds, customizer, catalogue de jaquettes (`covers/`), studios.
- `src/studio/` : ateliers 3D, photo, vidéo et code, file de rendu, visuels.
- `src/stores/` : thème global et stores transverses.
- `src/__tests__/` : tests UI, catalogue, mise à jour et persistance.

## C. Modifications réalisées

| # | Modification | Fichiers concernés | Ancien fonctionnement | Nouveau fonctionnement | Justification technique |
|---|---|---|---|---|---|
| 1 | Commandes Tauri asynchrones | `apps/desktop/src-tauri/src/commands.rs`, `host_test.rs` | 20 commandes sur 21 étaient synchrones, ainsi que les 8 déclarations `host-test` (dont `host_stop` qui joint un thread) ; elles bloquaient le thread principal. | Les 25 commandes uniques (32 déclarations) sont `async` et délèguent le travail bloquant à `spawn_blocking` ; le verrou de base est pris dans la tâche bloquante. | Une commande synchrone Tauri s'exécute sur le thread principal et gèle l'interface. Le passage en asynchrone garde l'UI réactive sans changer les noms de commandes ni le contrat frontend. |
| 2 | Scan par lots et verrou SQLite borné | `crates/launcher-core/src/scan.rs`, `db.rs`, `models.rs`, `tests/core.rs`, `apps/desktop/src-tauri/src/commands.rs` | Le scan parcourait les dossiers en tenant le mutex de la base pendant toute la durée et insérait les candidats un par un. | `scan_batched` parcourt sans verrou et remet les candidats par lots (200 par défaut) ; `upsert_scan_candidates` écrit chaque lot dans une transaction ; `scan()` délègue à `scan_batched`. | Réduit fortement la contention et la durée de verrouillage, tout en conservant la progression, l'annulation et le délai maximal. |
| 3 | Accès SQLite plus robustes | `crates/launcher-core/src/db.rs` | Pas de `busy_timeout` explicite, mode de synchronisation par défaut, lecture complète des résultats de scan pour une action. | `busy_timeout(5 s)`, `PRAGMA synchronous=NORMAL`, helper transactionnel `upsert_scan_candidate_conn`, lecture ciblée `get_scan_result(stable_key)`. | Limite les erreurs de base occupée et les écritures disque inutiles ; l'action de scan ne charge plus toute la liste. |
| 4 | Images et hachage bornés | `crates/launcher-core/src/palette.rs` | Décodage d'image sans limite de dimensions ni de mémoire ; SHA-256 lisait le fichier entier en mémoire. | `ImageReader` avec limites (16 384 px, 256 Mio), lecture des pixels bornée, SHA-256 en flux par blocs de 64 Kio. | Protège contre les images géantes ou corrompues et évite les pics mémoire sur les gros fichiers. |
| 5 | Catalogue de jaquettes hors thread principal | `src/launcher/covers/catalog.ts`, `catalogData.ts`, `catalog.worker.ts`, `src/__tests__/coverCatalog.test.tsx` | Les 10,5 Mo de catalogue étaient chargés et parsés au démarrage sur le thread principal. | Parsing dans un Web Worker démarré après le premier rendu (`requestIdleCallback`, délai max 1200 ms), cache `localStorage` `gl.launcher.cover-matches.v1` (LRU 500, correspondances positives uniquement), arrêt du worker après 20 s d'inactivité, repli inline si `Worker` est absent. Le chargement est partagé entre worker et repli ; un échec réseau renvoie « indisponible » sans empoisonner le cache et pourra être retenté. | Supprime le blocage du démarrage et évite de relire/parser le catalogue à chaque lancement, sans fausses absences persistantes hors ligne. |
| 6 | Chargement différé des pages | `src/App.tsx`, `src/launcher/AppShell.tsx`, `src/launcher/pages/local.tsx` | Toutes les pages et le centre de contrôle étaient importés statiquement dans le bundle principal. | Routes `lazy` pour Studio, Host Test, Progression, centre de contrôle, pages des studios et `PreferencesHub` ; le `Suspense` entoure l'`Outlet` dans `AppShell` pour conserver la coque pendant le chargement. | Le bundle initial ne contient plus le code des pages non visitées ; les ateliers et leurs WASM restent hors du démarrage et la navigation ne remplace plus toute l'interface par un écran plein écran. |
| 7 | Animations et CPU au repos | `src/launcher/backgrounds/CanvasScene.tsx`, `BackgroundScene.tsx`, `src/launcher/AppShell.tsx`, `src/launcher/launcher.css`, `src/components/ui/LiquidGlassBackground.tsx`, `src/launcher/customizer/VisualEditor.tsx` | Les boucles canvas et animations CSS continuaient fenêtre masquée ; le mode éco du centre de contrôle n'avait pas d'effet CSS ; l'observateur DOM du customizer tournait en permanence ; un filtre SVG `feTurbulence`/`feDisplacementMap` n'était pas utilisé. | Pause des animations CSS via `html.app-hidden` et `visibilitychange`, arrêt/reprise des boucles canvas, mode éco + mode performance unifiés sous `low-power-glass`, `BackgroundScene` inactif en éco, observateur du customizer installé seulement si des surcharges existent, filtre SVG mort supprimé. | Réduit le travail CPU et GPU lorsque la fenêtre n'est pas visible ou que l'utilisateur demande un mode économe, sans modifier le rendu visible. |
| 8 | Mise à jour automatique intelligente | `src/launcher/updater.ts`, `UpdateOverlay.tsx`, `src/launcher/pages/settings/PreferencesHub.tsx`, `src/__tests__/updater.test.tsx` | Vérification aléatoire à chaque lancement. | Délai de 45 s après le lancement, intervalle minimal de 24 h, vérification uniquement si la fenêtre est visible ; la tentative (`gl.launcher.update-auto-check.v1`) n'est mémorisée qu'après un contrôle réussi et la vérification est replanifiée au retour de visibilité. | Évite les appels réseau inutiles au démarrage et les contrôles répétés, sans bloquer 24 h après un simple échec réseau ni oublier la vérification si la fenêtre démarre masquée. |
| 9 | Persistance des sept stores | `src/launcher/preferences.ts`, `accountPreferences.ts`, `customizer/store.ts`, `studios/store.ts`, `src/studio/store.ts`, `renderQueue.ts`, `src/stores/themeStore.ts`, `src/__tests__/persistence.test.tsx` | Plusieurs stores n'avaient ni version ni fusion sûre ; une donnée partielle ou ancienne pouvait être écrasée ou jetée. | `version` + `migrate` + `merge` pour chaque store ; fusion des préférences par type, assainissement des comptes/thèmes/travaux, conservation des tableaux des studios même si la liste des studios est vide, `partialize` sur les préférences de compte. | Garantit la continuité des données locales lors des mises à jour et face à un stockage partiellement corrompu. |
| 10 | Ressources des ateliers | `public/studio/atelier-*.webp`, `src/studio/covers.ts`, suppression de `public/samples` et `public/assets/covers` | Quatre images PNG déguisées en `.jpg` (4,4 Mio) et deux dossiers d'actifs non référencés (4,8 Mio). | Images converties en WebP qualité 82 à résolution identique (221 Kio au total), chemins mis à jour, dossiers inutilisés supprimés. | Réduit le paquet sans changer le rendu ni les fonctionnalités ; les fichiers supprimés n'étaient référencés nulle part dans le code. |
| 11 | Ouverture des releases Windows | `apps/desktop/src-tauri/src/commands.rs`, `host_test.rs` | `cmd /C start` sous Windows. | `explorer.exe` avec l'URL en argument direct (releases et host test). | Évite l'intermédiaire `cmd` et les risques d'interprétation de la ligne de commande. |
| 12 | Tests ajoutés/adaptés | `crates/launcher-core/tests/core.rs`, `src/__tests__/coverCatalog.test.tsx`, `updater.test.tsx`, `persistence.test.tsx` | Couverture limitée du scan par lots, du cache de catalogue, de l'updater et de la migration des stores. | Test Rust de flush par lots bornés, tests de cache persistant et d'échec réseau non mémorisé, tests de la vérification différée, 8 tests de persistance des sept stores. | Vérifie les nouveaux comportements sans dépendre d'un runtime Tauri. |

## D. Performances

### Indicateurs d'exécution (demandés)

| Indicateur | Avant | Après | Différence |
|---|---|---|---|
| RAM au repos | Non mesuré | Non mesuré | Non mesuré |
| CPU au repos | Non mesuré | Non mesuré | Non mesuré |
| Temps de démarrage | Non mesuré | Non mesuré | Non mesuré |
| Taille installateur | Non mesuré | Non mesuré | Non mesuré |
| Taille exécutable | Non mesuré | Non mesuré | Non mesuré |
| Nombre de processus | Non mesuré | Non mesuré | Non mesuré |

Ces indicateurs n'ont pas pu être mesurés : l'environnement ne dispose ni de runtime Tauri/GTK/WebKit pour lancer l'application, ni de Windows/WebView2 pour l'installateur. Aucune valeur n'est inventée.

### Mesures réelles du paquet frontend (`bun run build`)

| Indicateur | Avant | Après | Différence |
|---|---|---|---|
| Taille de `dist/` (brut) | 79,96 Mio | 71,19 Mio | −8,77 Mio (−11,0 %) |
| Taille de `dist/` (zstd -19) | 24,57 Mio | 15,46 Mio | −9,11 Mio (−37,1 %) |
| Taille de `dist/` (gzip -6) | 29,21 Mio | 20,60 Mio | −8,61 Mio (−29,5 %) |
| Bundle JS principal | 1,11 Mio | 670,37 Ko | −41,0 % |
| Feuille CSS principale | 161 Ko | 165,15 Ko | +4,15 Ko |
| Images des ateliers | 4,30 Mio | 0,21 Mio | −4,09 Mio (−95,1 %) |
| Nombre de fichiers dans `dist/` | 145 | 157 | +12 (chunks différés) |

La légère hausse du CSS principal (+4 Ko) vient des règles ajoutées pour la pause hors écran et du découpage des feuilles de style. Les gros actifs WASM (FFmpeg 30,74 Mio, esbuild 13,33 Mio) et Monaco restent dans `dist/` mais sont désormais dans des chunks différés, non chargés au démarrage.

### Estimations non mesurées

- Le démarrage devrait être plus léger (catalogue hors thread principal, pages différées), mais aucun temps de démarrage réel n'a été mesuré.
- Le CPU au repos devrait baisser fenêtre masquée ou en mode éco, mais aucune mesure CPU n'a été faite.
- Les tests automatisés ne mesurent pas les performances ; aucune campagne de benchmark runtime n'a été exécutée.

## E. Tests

### Tests exécutés et résultats

| Commande | Résultat |
|---|---|
| `bun run lint` (`tsc --noEmit`) | Réussi — 0 erreur |
| `bun run test:ui` (Vitest) | Réussi — 10 fichiers, 79 tests passés, 0 échec |
| `bun run build` | Réussi — build Vite complet |
| `cargo test -p launcher-core` | Réussi — 19 tests passés (6 unitaires + 13 d'intégration), 0 échec |
| `cargo check -p gamelauncher-desktop` | Réussi — cible Linux, avec sysroot local pour les bibliothèques système ; pas d'édition de liens ni de bundle |
| `cargo check -p gamelauncher-desktop --features host-test` | Réussi — cible Linux, feature `host-test` compilée |
| `node scripts/version.mjs check` | Réussi — tous les fichiers de version indiquent 1.5.30 |

### Échecs éventuels

- Aucun échec sur les vérifications finales ci-dessus.
- Pendant le développement, deux erreurs de compilation Tauri (conversion d'erreur dans la closure de flush du scan) ont été corrigées avant la validation finale.

### Fonctionnalités non vérifiées

- Lancement réel de l'application Tauri (interface, WebView, événements, navigation) : non exécuté, pas de runtime graphique.
- Compilation et exécution des branches Windows (`explorer.exe` pour les releases et `host_open`) : non compilées, les vérifications `cargo check` ont été faites sur Linux uniquement.
- Build de l'installateur Windows et test d'installation : non exécuté.
- Lancement de jeux et gestion réelle des processus : non exécuté.
- Fonctionnalités administratives et pages serveur en conditions réelles : non exécutées (seuls les tests UI existants couvrent les routes et états).
- Vérification réseau réelle de la mise à jour automatique : non exécutée (test unitaire avec horloge simulée).
- Mesures RAM, CPU, temps de démarrage, taille d'installateur/exécutable et nombre de processus : non mesurées.
- Rendu visuel des fonds, des animations et des ateliers : non inspecté dans un navigateur/Tauri.

## F. GitHub

- **Dépôt** : `Kenktra/Launcher`
- **Branche utilisée** : `main`
- **Commit de départ** : `0058bbc` (`fix(release): skip builds cleanly when version is already tagged`)
- **Commits de la migration** :

| Commit | Message |
|---|---|
| `acb73ed` | `perf(core): scanner par lots et accès SQLite bornés` |
| `a05abba` | `perf(desktop): commandes Tauri asynchrones et scan non bloquant` |
| `197e0e7` | `fix(stores): migration et fusion sûres des sept stores persistés` |
| `bbd223e` | `perf(covers): catalogue en Web Worker avec cache persistant` |
| `ca06455` | `feat(updater): vérification automatique différée et limitée` |
| `abd4040` | `perf(ui): routes différées et animations en pause hors écran` |
| `6a1fe0e` | `perf(assets): images des ateliers en WebP et retrait des ressources inutilisées` |
| `1912cdb` | `docs: rapport de migration vers l'architecture hybride` |
| `6395522` | `fix: corriger les écarts relevés par l'audit` |

- **Push** : réussi — `0058bbc..1912cdb  HEAD -> main`, puis `5c8b969..6395522  HEAD -> main` (fast-forward), puis push du commit de mise à jour de ce rapport.
- **Documentation ajoutée** : `RAPPORT_MIGRATION_ARCHITECTURE_HYBRIDE.md` et `AUDIT_ARCHITECTURE_PERFORMANCES.md`.
- **État final du dépôt** : branche `main` locale et distante alignées après le push ; les fichiers non suivis sans rapport avec la mission (`GAME_INSTALLER_AUDIT_REPORT.md`, `branding/`) n'ont pas été commités.

## G. Code

- **Lignes ajoutées** : 2 543 (hors documentation, fichiers texte suivis)
- **Lignes supprimées** : 2 665 (hors documentation, fichiers texte suivis)
- **Fichiers modifiés** : 69 (30 modifiés, 7 ajoutés, 32 supprimés — dont 28 fichiers d'actifs inutilisés et 4 images remplacées)
- **Dépendances ajoutées** : 0
- **Dépendances supprimées** : 0
- **Ratio approximatif TypeScript / Rust** : 90 % / 10 % (≈ 43 300 lignes TS/TSX contre ≈ 4 900 lignes Rust)
- **Remarque** : `Cargo.lock` a été complété (542 ajouts, 16 suppressions correspondant à des listes de dépendances de paquets existants) avec des dépendances manquantes pour la compilation Linux ; aucune version de crate n'a été modifiée ou supprimée, et aucun `Cargo.toml` ni `package.json` n'a été modifié.
