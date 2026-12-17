# Rapport — Évolution complète d’Onyx Boot (v1.8.0)

Date : 17 décembre 2026 · Dépôt : `Kenktra/Launcher` · Branche : `main`

## A. Résumé

### Objectifs réalisés

Les 12 fonctionnalités demandées ont été implémentées, testées et livrées chacune dans un commit indépendant poussé sur `main` (voir section G) :

1. **Mascotte Onyx** : collection complète d’assets (10 expressions, 9 poses, 8 animations) fidèle à la silhouette noire fournie, intégrée de façon contextuelle et discrète, appelant l’utilisateur « Boss ».
2. **Organisation des jeux** : bibliothèque compacte de pochettes avec dispositions multiples, collections, catégories, épinglage, réorganisation, masquage et taille de cartes réglable.
3. **Profils et presets** : export/import JSON versionné et sécurisé, aperçu, comparaison, choix des sections, retour arrière, détection des composants manquants.
4. **Widgets et pop-ups** : 11 widgets intégrés, menus contextuels configurables, architecture de widgets communautaires isolés avec permissions et limites.
5. **Mobile à une main** : navigation inférieure, panneaux depuis le bas, cibles tactiles, zones de sécurité, raccourcis personnalisables.
6. **Centre de notifications** : 16 catégories (les 14 demandées + lancement de jeu et minuteur terminé), préférences par compte, horaires silencieux, pause, priorité, desktop/mobile séparés, épinglés sur l’accueil.
7. **Animations physiques et haptique** : animations à ressort discrètes, retour haptique réel si pris en charge, alternatives visuelles, respect de « réduire les animations ».
8. **Mode Lite** : activation manuelle ou automatique selon la batterie (seuil réglable, 15 % par défaut), réduction des effets, suspension des widgets secondaires, badge discret.
9. **Thèmes et boutique** : éditeur de thèmes complet avec aperçu temps réel et contrôle de contraste WCAG, boutique locale (`/shop`) avec modération, favoris, notes, signalements et installateurs réels.
10. **Profils d’usage** : 6 modes intégrés + profils personnels, pilule de mode active en haut de l’écran, changement immédiat sans redémarrage.
11. **Recherche intelligente** : carte de résultat instantané (calculs sans `eval`, minuteurs, commandes), résultats classiques enrichis et actions rapides avec confirmation des actions sensibles.
12. **Icônes de dossiers** : dossier du widget Raccourcis affichant le logo de l’application principale, minuscule indicateur de coin, info au survol et menu au clic.

### Fonctionnalités améliorées

- Direction artistique Onyx Boot et Liquid Glass conservées ; identifiants `com.gamelauncher.app`, base `launcher.db` et clés `gl.launcher.*` inchangés.
- Accueil allégé avec widgets, notifications épinglées et recherche instantanée.
- Navigation (barre latérale desktop, navigation inférieure mobile, barre de recherche/commandes).
- Bibliothèque et catalogue compatibles avec les filtres, la recherche, les actions et le lancement existants.
- Pages de personnalisation, de profils, de boutique, de notifications et de réglages reliées entre elles.
- README, `docs/MASCOT.md` et `docs/WIDGETS.md` mis à jour.

### Fonctionnalités non terminées ou limitées

Aucune fonctionnalité demandée n’est laissée sous forme de bouton fictif. Limites réelles, documentées :

- La boutique de personnalisation, les presets et les widgets communautaires sont **locaux** : pas de serveur communautaire central ni de paiement (contenus gratuits uniquement, aucune fausse publication).
- Les widgets communautaires s’exécutent dans une iframe isolée avec un pont de permissions limité ; aucune extension ne reçoit d’accès système illimité.
- L’haptique et la batterie dépendent des API disponibles sur l’appareil ; aucune vibration n’est simulée si l’appareil ne la prend pas en charge.
- Les dossiers d’applications concernent les raccourcis d’applications du launcher dans le widget Raccourcis (pas les pochettes de jeux de la bibliothèque).
- Les builds natifs Tauri (desktop/Android/iOS) sont produits par la CI GitHub ; ils n’ont pas été exécutés dans cet environnement.

## B. Mascotte

### Assets créés (`public/mascot/`)

- `manifest.json` : version 1, référence, dimensions de cellule 256 × 352, ordre des planches, animations.
- 10 SVG d’expressions (fond transparent) et planche PNG `sprites/expressions.png` (5 × 2 cellules, RGBA).
- 9 SVG de poses et planche PNG `sprites/poses.png` (3 × 3 cellules, RGBA).
- 8 posters SVG animés (`svg/animations/`) et 8 planches PNG horizontales (`sprites/*.png`).
- Générateur reproductible : `scripts/onyx-mascot/generate_mascot.py` (Pillow), même géométrie que le composant React.
- Documentation : `docs/MASCOT.md`.

### Expressions

Neutre (`neutral`), content (`content`), surpris (`surprised`), concentré (`focused`), confus (`confused`), fatigué (`tired`), fier (`proud`), curieux (`curious`), déçu (`disappointed`), en réflexion (`thinking`). Les anciens noms (`happy`, `success`, `alert`, `sleepy`, `wink`) restent acceptés comme alias.

### Poses

Debout (`standing`), assise (`sitting`), salue (`waving`), pointe une information (`pointing`), accompagne un téléchargement (`download`), présente un nouveau jeu (`presenting`), indique une erreur (`error`), célèbre une réussite (`celebrate`), accompagne un chargement (`loading`).

### Animations

`idle` (6 images, 6 i/s, boucle), `blink` (4 images, 8 i/s, boucle), `interact` (4 images, 10 i/s), `appear` (4 images, 12 i/s), `transition` (4 images, 10 i/s), `welcome` (6 images, 10 i/s, boucle), `success` (6 images, 10 i/s, boucle), `waiting` (6 images, 8 i/s, boucle).

### Emplacements d’intégration

Accueil (hero), bienvenue et connexion (`OnyxBubble`), chargements, téléchargements (`OnyxHint`), scanner (`OnyxHint`), assistant de publication (`OnyxHint`, pose `download`), visite guidée (`GuideMascot`), centre de notifications (`OnyxHint` + bannière), profil actif, mode Lite, presets, widgets, thèmes, recherche instantanée et états vides (`OnyxMascot`). La mascotte reste discrète : `OnyxHint` tient sur une ligne, `OnyxBubble` n’apparaît qu’à l’accueil et à la connexion, les messages évitent les répétitions immédiates et les animations respectent `prefers-reduced-motion`, `html.reduce-motion` et le mode Lite. Les contextes de messages `launch`, `error`, `success` et `update` sont définis dans `onyxMessages.ts` mais ne sont pas encore affichés par un écran dédié ; les poses/assets `error`, `celebrate` et `loading` sont disponibles dans la bibliothèque sans être toutes branchées à un état runtime.

## C. UX/UI

### Bibliothèque et organisation des jeux

- Grille compacte de pochettes inspirée de la référence (couvertures dominantes, informations secondaires discrètes), rangées horizontales sur l’accueil, dispositions **Grille**, **Rangées** et **Liste** enregistrées.
- Taille des cartes, informations affichées configurables, collections et catégories personnelles, épinglage des favoris, réorganisation, masquage, recherche et filtres existants conservés.
- Actions de lancement, fiche, favoris et menus contextuels compatibles avec la bibliothèque existante.

### Navigation mobile

- Navigation inférieure dans le tiers inférieur, panneaux qui s’ouvrent depuis le bas, cibles tactiles agrandies, prise en compte des zones de sécurité et des orientations.
- Raccourcis mobiles personnalisables ; éléments secondaires déplacés dans les menus.

### Recherche

- Carte « Résultat instantané » clairement séparée en tête de liste : calculs récursifs sans `eval`, minuteurs (`timer|minuteur|chrono`), commandes internes, apps, jeux, paramètres, widgets, raccourcis et fichiers autorisés de la bibliothèque.
- Actions rapides contextuelles (copier, démarrer, ouvrir, exécuter) et confirmation `ConfirmDialog` pour les commandes sensibles.

### Widgets

- Horloge, calendrier, notes rapides, météo, minuteur, chronomètre, statistiques de jeu, téléchargements, amis, système et raccourcis avec dossiers.
- Ajout, suppression, déplacement, redimensionnement, réduction et configuration ; respect du thème actif et suspension des widgets secondaires en mode Lite.
- Menus contextuels sur les bords, la bibliothèque, les widgets, les raccourcis et les notifications, avec actions activables et réordonnables.

### Notifications

- Centre dédié (`/notifications`), 16 catégories (14 demandées + lancement de jeu et minuteur terminé), préférences par compte (son, visuel, priorité, pause, horaires silencieux, desktop/mobile séparés).
- Épinglés sur l’accueil : déplaçables, réductibles, fermables, expiration facultative, action rapide, sans affichage de contenu sensible sans autorisation.

## D. Personnalisation

### Presets

- Format JSON versionné `onyx.preset`, sections typées, aucune exécution de code.
- Export avec nom, description et image de présentation ; import avec aperçu, comparaison, sélection des sections, détection des composants manquants et retour à la configuration précédente.
- Sections couvrant accueil, widgets, raccourcis, collections, dispositions, thème/couleurs, animations, affichage, menus contextuels, profils et options compatibles.

### Profils

- 6 modes intégrés : Travail, Gaming, Minimal, Performance, Création, Personnalisé.
- Profils personnels : créer depuis l’état réel, capturer, dupliquer, renommer, supprimer, exporter `.onyx-profile.json`, importer.
- Application immédiate : widgets, raccourcis mobiles, bibliothèque (disposition + préférences), notifications, animations, fonds, applications favorites, affichage, performance et mode Lite.
- Pilule de mode active en haut de l’écran avec changement en un clic ; installateur de boutique `work-profiles`.

### Thèmes

- Éditeur complet (`/themes`) : couleurs principales/secondaires, fonds, typographie, formes des cartes, boutons, transparence, flous, ombres, bordures, animations, icônes, widgets, notifications.
- Aperçu en temps réel, magasin `gl.launcher.themes.v1`, contrôle de contraste WCAG (texte principal ≥ 4,5:1 ; secondaire/accent ≥ 3:1) et correction automatique.
- Un thème personnel actif n’est pas écrasé par la synchronisation de compte au démarrage.

### Boutique communautaire

- Boutique locale (`/shop`) avec 9 catégories : thèmes, presets complets, widgets, fonds d’écran, packs d’icônes, animations, personnalisation mobile, profils de travail, packs communautaires.
- Publication réelle depuis l’interface pour les 9 catégories : bouton « Publier une création » dans la boutique (brouillon JSON valide construit depuis l’état réel de l’app), bouton « Publier dans la boutique » dans l’éditeur de thèmes, Presets & configurations, Widgets installés et Profils d’usage.
- Publications créées par l’utilisateur (nom, auteur, description, aperçu réel généré depuis le contenu, version, date, catégorie, dépendances, compatibilité), validation par catégorie, favoris, notes, signalements (2 signalements distincts → statut `pending`), modération `published|rejected|hidden` réservée au Super Admin local. Une mise à jour par l’auteur conserve le statut de modération et les signalements (aucun contournement possible).
- Installateurs réels via registre (`registerShopInstaller`) ; **gratuit uniquement**, aucun faux achat, aucune donnée fictive. L’installation d’un widget (ou d’un pack contenant un widget) depuis la boutique exige une case de consentement explicite après affichage des permissions.

## E. Technique

### Architecture

- Modules indépendants par domaine : `mascot/`, `library/`, `presets/`, `widgets/`, `mobile/`, `notifications/`, `motion/`, `lite/`, `themes/`, `shop/`, `profiles/`, `search/`.
- Stores Zustand persistés par clés namespacées (`gl.launcher.widgets.v1`, `gl.launcher.themes.v1`, `gl.launcher.shop.v1`, `gl.launcher.profiles.v1`, etc.) ; aucune clé existante supprimée.
- Moteur de recherche pur (`search/engine.ts`) sans React ni DOM.
- Widgets communautaires isolés dans une iframe avec pont de permissions contrôlé, limites de ressources et gestion d’erreurs.
- Aucun changement de dépendances (`package.json`, lockfiles, Cargo inchangés).

### Fichiers créés (114, dont le présent rapport)

- **Assets mascotte** : `public/mascot/manifest.json`, 10 SVG `svg/expressions/`, 9 SVG `svg/poses/`, 8 SVG `svg/animations/`, 10 PNG `sprites/`, `scripts/onyx-mascot/generate_mascot.py`, `docs/MASCOT.md`, `docs/WIDGETS.md`.
- **Bibliothèque** : `src/launcher/library/LibraryViews.tsx`, `src/launcher/library/layoutStore.ts`.
- **Presets** : `src/launcher/presets/{builtinSections,registry,schema,store}.ts`, `src/launcher/pages/presets/PresetsPage.tsx`.
- **Widgets** : `src/launcher/widgets/{AppFolderIcon,CommunityWidgetFrame,ContextMenu,WidgetView,catalog,contextMenus,presetSection,store,types}.tsx|ts`, `src/launcher/pages/widgets/WidgetsPage.tsx`.
- **Mobile** : `src/launcher/mobile/{MobileNav.tsx,mobile.css,mobileStore.ts,presetSection.ts}`.
- **Notifications** : `src/launcher/notifications/{NotificationCenter.tsx,categories.ts,presetSection.ts,service.ts,store.ts}`, `src/launcher/pages/notifications/NotificationsPage.tsx`.
- **Motion** : `src/launcher/motion/{HapticFeedbackHost.tsx,haptics.ts,motion.css,presetSection.ts,spring.ts,store.ts}`.
- **Lite** : `src/launcher/lite/{LiteBadge.tsx,battery.ts,lite.css,presetSection.ts,store.ts}`.
- **Thèmes** : `src/launcher/themes/{color.ts,contrast.ts,store.ts,themes.css,types.ts}`, `src/launcher/pages/themes/ThemeEditorPage.tsx`.
- **Boutique** : `src/launcher/shop/{installers.ts,preview.ts,store.ts,types.ts,validation.ts}`, `src/launcher/pages/shop/ShopPage.tsx`.
- **Profils** : `src/launcher/profiles/{ModePill.tsx,presetSection.ts,shopInstaller.ts,store.ts,types.ts}`, `src/launcher/pages/profiles/ProfilesPage.tsx`.
- **Recherche** : `src/launcher/search/engine.ts`.
- **Boutique (publication générique)** : `src/launcher/shop/ShopPublishDialog.tsx`.
- **Tests** : `src/__tests__/nextgen-{mascot,library,presets,widgets,mobile,notifications,motion,lite,themes,shop,profiles,search,folders,shop-publish}.test.tsx`.

### Fichiers modifiés

Fichiers existants avant l’évolution : `README.md`, `RAPPORT_TRANSFORMATION_ONYX_BOOT.md`, `apps/desktop/src-tauri/tauri.conf.json` (CSP Open-Meteo pour la météo native), `src/App.tsx`, `src/__tests__/community.test.tsx`, `src/components/ui/ModalDialog.tsx`, `src/components/ui/ToastViewport.tsx`, `src/launcher/AppShell.tsx`, `src/launcher/CommandPalette.tsx`, `src/launcher/UpdateOverlay.tsx`, `src/launcher/backgrounds/BackgroundScene.tsx`, `src/launcher/community/store.ts`, `src/launcher/customizer/store.ts`, `src/launcher/mascot/OnyxMascot.tsx`, `src/launcher/mascot/onyx-mascot.css`, `src/launcher/mascot/onyxMessages.ts`, `src/launcher/pages/home/HomePage.tsx`, `src/launcher/pages/local.tsx`, `src/launcher/pages/platform/PublishWizardPage.tsx`, `src/launcher/pages/scanner/ScannerPage.tsx`, `src/launcher/store.ts`.

Fichiers créés pendant l’évolution puis ajustés après l’audit : `src/launcher/shop/store.ts` (modération conservée lors d’une mise à jour par l’auteur), `src/launcher/pages/shop/ShopPage.tsx` (publication + consentement widget), `src/launcher/pages/presets/PresetsPage.tsx`, `src/launcher/pages/widgets/WidgetsPage.tsx`, `src/launcher/pages/profiles/ProfilesPage.tsx`, `src/launcher/profiles/types.ts` (payload publiable, identifiants valides du mode Gaming), `src/launcher/widgets/presetSection.ts` (taille minimale des widgets respectée), `docs/MASCOT.md`, `docs/WIDGETS.md` (API réelle, consentement).

### Fichiers supprimés

Aucun.

### Dépendances

Aucune dépendance ajoutée ni retirée. Le générateur d’assets mascotte utilise Pillow uniquement côté script de génération (hors application).

### Migrations

- Nouvelles données stockées sous de nouvelles clés namespacées, sans modification destructive des données existantes.
- Les signatures et anciens noms de mascotte sont acceptés comme alias.
- Les thèmes personnels actifs priment sur la synchronisation de compte sans effacer les réglages existants.
- Mode Lite, profils et notifications ajoutent des valeurs par défaut sûres si aucune configuration n’existe.

## F. Tests

### Tests exécutés

- `bun run lint` (`tsc --noEmit`) : **succès** (exit 0).
- `bun run test:ui` (`vitest run`) : **28 fichiers, 244 tests réussis** (exit 0), dont 14 nouveaux fichiers et 103 nouveaux tests :
  - `nextgen-mascot` 6, `nextgen-library` 5, `nextgen-presets` 7, `nextgen-widgets` 11, `nextgen-mobile` 5, `nextgen-notifications` 11, `nextgen-motion` 9, `nextgen-lite` 9, `nextgen-themes` 8, `nextgen-shop` 7, `nextgen-profiles` 4, `nextgen-search` 8, `nextgen-folders` 5, `nextgen-shop-publish` 8.
- Tests ciblés exécutés avant chaque commit de fonctionnalité (tous passés).
- `bun run build` (Vite production) : **succès** (exit 0, construit en ~0,8 s).
- `cargo test -p launcher-core` : **non exécutable dans cet environnement** (`cargo: command not found`). Aucun fichier Rust n’a été modifié ; les tests Rust existants restent couverts par la CI.

### Builds

- Build frontend de production réussi (`dist/`).
- Builds natifs desktop/Android/iOS non lancés localement (pas de chaîne Rust/Android dans la VM) ; le workflow GitHub `Release installers` les produit pour la release.

### Problèmes corrigés pendant le développement

- Écrasement du thème personnel au démarrage par la synchronisation de compte (corrigé dans `customizer/store.ts#applyAccountTheme`).
- Ordre des hooks dans le panneau de configuration des widgets lors de l’ajout des dossiers.
- Ajustements de tests liés au remplacement du contenu par le panneau de configuration et aux libellés réels des raccourcis.
- Carte instantanée de recherche et confirmation des commandes sensibles.

### Corrections après l’audit final

- **Boutique utilisable de bout en bout** : ajout de `ShopPublishDialog` et de boutons de publication réels dans la boutique (« Publier une création », 9 catégories avec brouillon valide construit depuis l’état courant), Presets & configurations, Widgets installés et Profils d’usage. Tests dédiés sur les 9 catégories et les parcours UI.
- **Modération non contournable** : dans `shop/store.ts#publish`, une mise à jour par l’auteur conserve désormais le statut `pending`/`rejected`/`hidden` et les signalements (avant correction, elle repassait en `published` et effaçait les signalements).
- **Météo native** : ajout des hôtes `geocoding-api.open-meteo.com` et `api.open-meteo.com` dans la CSP `connect-src` de `tauri.conf.json`.
- **Mode Gaming** : remplacement des identifiants de raccourcis inexistants (`friends`, `community`) par des identifiants valides (`shop`, `widgets`) dans `profiles/types.ts`.
- **Widgets** : le sanitizer de la section preset `widgets` respecte à nouveau `minSize` (un calendrier ne peut plus être réduit à 1 × 1 par un preset).
- **API des widgets et consentement** : `docs/WIDGETS.md` décrit la forme réelle des réponses `getTheme`/`getTime`/`storage`/`notify` ; l’aperçu de la boutique exige une case de consentement explicite avant d’installer un widget ou un pack contenant un widget.
- **Exactitude du rapport et du README** : 16 catégories de notifications, emplacements réels de la mascotte, limites explicites (contextes `launch/error/success/update` définis mais non affichés, dossiers limités au widget Raccourcis, API/boutique locales).

### Problèmes encore présents

- Pas de backend central pour la boutique, les presets ou les widgets communautaires : fonctionnement local uniquement.
- Pas de paiement (volontairement, aucune fausse boutique payante).
- Les contextes de messages mascotte `launch`, `error`, `success` et `update` sont définis mais pas encore déclenchés par un écran dédié ; les poses/assets correspondants restent disponibles.
- Les dossiers d’applications ne s’appliquent qu’aux raccourcis du widget Raccourcis, pas aux pochettes de jeux ni aux autres grilles.
- Vérification visuelle réelle sur appareils mobiles et installateurs natifs laissée à la CI et aux tests manuels sur appareil.
- `cargo test -p launcher-core` n’a pas pu être exécuté dans cette VM (cargo absent) ; aucun code Rust modifié.

## G. GitHub

### Commits (nouveaux, poussés sur `main`)

| # | Commit | Message |
|---|---|---|
| 1 | `f7ddd96` | feat: bibliothèque d'assets et mascotte Onyx en silhouette |
| 2 | `5ba21c0` | feat: organisation personnalisable de la bibliothèque |
| 3 | `07c6788` | feat: presets exportables, import sécurisé et retour arrière |
| 4 | `30a24f3` | feat: widgets personnalisables, menus contextuels et widgets communautaires |
| 5 | `a86d77a` | feat: navigation mobile à une main, panneaux bas et raccourcis personnalisables |
| 6 | `7a05b24` | feat: centre de notifications, épinglés sur l’accueil et préférences par compte |
| 7 | `045b801` | feat: animations à ressort, retour haptique réel et alternative visuelle |
| 8 | `ab2030b` | feat: mode Lite zéro latence avec activation auto sur batterie faible |
| 9 | `73f3da4` | feat: éditeur de thèmes personnalisés avec contrôle de contraste |
| 10 | `48fbfa2` | feat: boutique de personnalisation locale avec modération et installateurs réels |
| 11 | `dac104f` | feat: profils d’usage, pilule de mode actif et application immédiate |
| 12 | `339add9` | feat: recherche intelligente avec carte de résultat instantané |
| 13 | `d72dd3e` | feat: icônes de dossiers avec logo principal et indicateur discret |
| 14 | `9c2617b` | fix: publication de toutes les catégories, modération conservée et corrections d’audit |
| 15 | `192071c` | chore(release): publier Onyx Boot 1.8.0 |

### Branche et push

- Branche : `main`.
- Push : tous les commits (fonctionnalités, corrections d’audit et release) ont été poussés sur `origin/main` via le connecteur GitHub. Dernier push vérifié : `192071c2c75fb8cb510262c0f7e3d60e9237e720` (`git ls-remote origin refs/heads/main`).

### Versions

- Ancienne version publiée : **1.7.0** (tag `v1.7.0`, commit `2d26e95`).
- Nouvelle version : **1.8.0** (commit de release `192071c`, tous les fichiers de version à `1.8.0` validés par `node scripts/version.mjs check`).

### Tag et release

- Tag : `v1.8.0`, créé par le workflow sur le commit `192071c2c75fb8cb510262c0f7e3d60e9237e720` (vérifié avec `git ls-remote origin refs/tags/v1.8.0`).
- Release GitHub : **Onyx Boot v1.8.0**, publiée le 17 décembre 2026 à 19:15:08 UTC, non brouillon, non prérelease, marquée **latest**.
- Lien : https://github.com/Kenktra/Launcher/releases/tag/v1.8.0
- Workflow `Release installers` (run `50133068642`, https://github.com/Kenktra/Launcher/actions/runs/50133068642) : **succès** pour `Prepare release version`, `Android APK (debug-signed)`, `iOS project (unsigned, best effort)`, `Desktop macos-latest`, `Desktop windows-latest`, `Desktop ubuntu-22.04` et `GitHub Release`.
- Vérification effectuée via l’API GitHub : `releases/tags/v1.8.0` et `releases/latest` renvoient bien `v1.8.0`, et `SHA256SUMS.txt` est téléchargeable.

### Fichiers distribués (joints à la release)

Tous les fichiers ci-dessous sont à l’état `uploaded` sur la release :

- **Windows** : `OnyxBoot-1.8.0-windows-x64-setup.exe` (+ `.exe.sig`), `OnyxBoot-1.8.0-windows-x64.msi`, `OnyxBoot-1.8.0-windows-x64-portable.zip`.
- **Linux** : `OnyxBoot-1.8.0-linux-x86_64.AppImage` (+ `.AppImage.sig`), `OnyxBoot-1.8.0-linux-amd64.deb`, `OnyxBoot-1.8.0-linux-x86_64.rpm`.
- **macOS** : `OnyxBoot-1.8.0-macos.dmg`, `OnyxBoot-1.8.0-macos.app.tar.gz` (+ `.app.tar.gz.sig`).
- **Android** : `OnyxBoot-1.8.0-android.apk` (debug-signé, sideload).
- **iOS** : pas d’IPA signé (projet iOS généré par le job best-effort, non distribué).
- **Mise à jour et intégrité** : `latest.json`, `SHA256SUMS.txt`.
- **Liens stables sans numéro de version** : copies `OnyxBoot-windows-x64-setup.exe` (+ `.sig`), `OnyxBoot-windows-x64.msi`, `OnyxBoot-windows-x64-portable.zip`, `OnyxBoot-linux-x86_64.AppImage` (+ `.sig`), `OnyxBoot-linux-amd64.deb`, `OnyxBoot-linux-x86_64.rpm`, `OnyxBoot-macos.app.tar.gz` (+ `.sig`), `OnyxBoot-macos.dmg`, `OnyxBoot-android.apk`.

Les binaires n’ont pas été re-testés localement dans cette VM ; ils ont été générés et publiés par la CI GitHub. Sans certificat Authenticode configuré, Windows peut afficher un avertissement SmartScreen/Defender ; macOS Gatekeeper affiche un avertissement (application non notariée).
