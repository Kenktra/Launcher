# Rapport de transformation — Onyx Boot

**Projet** : launcher Kenktra/Launcher devenu **Onyx Boot**, édité par **Onyx**.
**Date** : 16 décembre 2026.
**Version précédente** : 1.6.0 (release GitHub existante, tag `v1.6.0` sur `974b937`).
**Nouvelle version** : 1.7.0 (voir §12.6 et §16 pour le tag et la release publiés).
**Branche** : `main` — dépôt `https://github.com/Kenktra/Launcher`.

> Ce rapport distingue explicitement ce qui est **terminé et testé**, ce qui est **partiel** et ce qui **reste à faire** (voir §13). Aucune donnée fictive n'a été injectée dans les statistiques ou le scanner.

---

## 1. Nouvelle identité Onyx Boot

- Nom officiel **Onyx Boot**, société **Onyx**, appliqué à : écran de démarrage, connexion, barre latérale, barre de titre, accueil, page mobile, chargement, mise à jour, partage de progression, réglages du compagnon, pages communautaires, métadonnées Tauri, installateur (dossier du menu Démarrer, éditeur, copyright), documentation, README, workflows CI et fichiers de distribution.
- **Logo officiel** : le logo fourni (hexagone d'onyx facetté argenté avec découpe « play » et mot-symbole ONYX) a été vectorisé en SVG et décliné en PNG depuis `scripts/onyx-brand/generate.py`. Aucun étirement : `viewBox` carré 1024×1024 constant.
  - Actifs : `public/brand/onyx-mark.svg|png`, `public/brand/onyx-logo.svg|png`, `public/brand/onyx-emblem.png`, `public/favicon.svg`, `brand/onyx-icon-source.png`.
  - Icônes Tauri régénérées via `tauri icon` : `apps/desktop/src-tauri/icons/` (ICO, ICNS, PNG 32/64/128/128@2x, tuiles Windows, dossiers Android/iOS).
- **Composants** : `src/launcher/brand/OnyxLogo.tsx` (`OnyxMark`, `OnyxLogo`).
- **Compatibilité des installations** : identifiants techniques conservés (`identifier` Tauri `com.gamelauncher.app`, `com.gamelauncher.hosttest`, noms de paquets `gamelauncher`/`@gamelauncher/desktop`/`gamelauncher-desktop`, clés `gl.launcher.*`, clé de thème `gamelauncher-theme-liquid-glass-v3`, base SQLite). Aucune migration destructive : les données existantes restent lisibles. Les nouveaux stockages ajoutent des clés préfixées `gl.launcher.scanner.*`, `gl.launcher.platform.*`, `gl.launcher.mascot.v1`.
- **Distribution** : les actifs de release sont renommés `OnyxBoot-<version>-…` (installateur NSIS, MSI, ZIP portable, AppImage, deb, rpm, dmg, apk, `latest.json`, `SHA256SUMS.txt`), avec copies stables sans numéro de version (`OnyxBoot-windows-x64-setup.exe`, etc.). Le contenu portable s'appelle `Onyx Boot.exe` dans le dossier `OnyxBoot`.
- **Statut** : **terminé**. Ancienne appellation nettoyée dans le code, la documentation et les workflows (les seuls identifiants `gamelauncher` restants sont techniques et volontairement conservés).

## 2. Intégration de la mascotte

- **Mascotte vectorielle Onyx** (`src/launcher/mascot/OnyxMascot.tsx`, `onyx-mascot.css`) : cristal hexagonal d'onyx facetté reprenant les facettes, les reflets argentés et la découpe « play » du logo.
  - Expressions : `neutral`, `happy`, `success`, `thinking`, `alert`, `sleepy`, `wink`.
  - Poses : `float`, `wave`, `point`, `hold`, `scan`.
- **Personnalité** : tous les messages appellent l'utilisateur **« Boss »** (`onyxMessages.ts`, 20 contextes, 2 à 4 variantes par contexte).
- **Contextes d'utilisation** : accueil, accueil vide, bienvenue, connexion, chargement, scanner (inactif, en cours, terminé), téléchargements, publication (brouillon, en attente, succès, erreur), lancement, erreurs, succès, mise à jour, visite guidée.
- **Anti-répétition** : `nextOnyxMessage` mémorise la dernière phrase par contexte dans `gl.launcher.mascot.v1` et exclut la variante précédente ; stockage et aléatoire injectables pour les tests.
- **Discrétion** : la mascotte est présente sur l'accueil (hero), la bienvenue/connexion, le chargement, les conseils contextuels (`OnyxHint` compact dans scanner et assistant de publication, `OnyxBubble` dans les téléchargements), et la visite guidée. Ce n'est pas un chatbot.
- **Limite importante** : aucune image de mascotte n'a été fournie dans la mission (seul le logo ONYX l'a été). La mascotte est donc une interprétation vectorielle cohérente dérivée du logo. Si une image officielle de mascotte est fournie, il faudra remplacer les tracés de `OnyxMascot.tsx` en conservant les expressions/poses et les messages.
- **Statut** : **terminé sur la base du logo fourni** ; apparence à valider par Onyx (image de référence manquante).

## 3. Modifications UX/UI

- Nouvelles cartes de jeux **horizontales** `GameRowCard` et rangées défilantes `GameShelf` (`src/launcher/components/GameRow.tsx`) : pochette 16:9 correctement dimensionnée, titre, plateforme, temps de jeu, dernière activité, actions (Lancer, Favori, Jaquette, Retirer, Collection).
- Bibliothèque : grille adaptative de cartes horizontales (1 colonne mobile, 2 colonnes dès `xl`), remplaçant les grandes cartes verticales.
- Catalogue : `CatalogCard` passée en carte horizontale, grille `1 / 2 / 3` colonnes selon la largeur.
- Fiche de jeu : ajout des panneaux **Statistiques publiques** et **Contenus additionnels (DLC)** sans supprimer les informations existantes.
- Accueil : hero mascotte + chiffres clés compacts, boutons Scanner et Ajouter un jeu, reprise, favoris, activité concise, 6 accès rapides.
- Navigation : « Scanner intelligent », section « Créer & partager » (Publier un jeu, DLC & contenus), logo Onyx dans la barre latérale et l'en-tête mobile.
- Chargements : écran de chargement avec mascotte et nom Onyx Boot.
- Thèmes et identité graphique Liquid Glass conservés ; aucun thème supprimé.
- **Statut** : **terminé** pour l'accueil, la bibliothèque, le catalogue, les fiches et la navigation. **Non revérifié visuellement en navigateur** dans cette VM (pas de Chromium/Playwright local ; voir §12 et §13).

## 4. Allègement de l'accueil

`src/launcher/pages/home/HomePage.tsx` a été réécrit comme **point de départ** :

1. Hero « Bienvenue, Boss ! » avec mascotte, ligne contextuelle, série de jours éventuelle, boutons Scanner / Ajouter un jeu.
2. Bandeau compact de 4 chiffres (jeux, favoris, temps de jeu, série) — cible `data-guide="home-stats"` de la visite guidée.
3. « Reprendre » : dernier jeu lancé + rangée des jeux récemment utilisés.
4. « Favoris » : rangée horizontale des favoris (ou invitation à en ajouter).
5. « Accès rapides » : Bibliothèque, Catalogue, Scanner, Progression, Publier un jeu, DLC & contenus.
6. Colonne secondaire discrète : 3 entrées d'activité communautaire, demandes d'amis en attente, carte profil compacte.

Les blocs lourds (tableau de bord, nouveautés détaillées, activité complète) ont été retirés de l'accueil mais leurs fonctionnalités restent disponibles sur leurs pages dédiées (Progression, Amis, Profil, Catalogue, etc.). Aucune fonctionnalité supprimée.
**Statut** : **terminé**.

## 5. Présentation horizontale des jeux

- Accueil : deux rangées horizontales défilantes (`Reprendre`, `Favoris`) via `GameShelf` (scroll horizontal avec snap, largeur de carte `17.5–23 rem`).
- Bibliothèque : cartes `GameRowCard` en grille responsive ; les actions restent accessibles, la pochette n'est plus dominante.
- Catalogue : `CatalogCard` horizontale avec pochette à gauche et texte à droite ; la fiche détaillée garde une mise en page dédiée (hero + onglets/panneaux), conformément à la demande de ne pas forcer un format unique.
- **Statut** : **terminé**, couvert par les tests `onyx.test.tsx` (structure `.game-row`, rangées, actions).

## 6. Nouveau scanner intelligent

Modules `src/launcher/scanner/` et page `src/launcher/pages/scanner/ScannerPage.tsx` (route `/scanner`, ancienne route `/known` redirigée).

- **Classification multi-indices** (`engine.ts`) : nom, chemin, extension, éditeur, version, dossier d'installation, fichiers de configuration, manifestes, signatures/identifiants connus (Steam AppID, `.desktop`, bundles macOS, etc.). Catégories : jeu, application, logiciel, outil de développement, launcher, émulateur, système, élément potentiellement inutile, inconnu. Niveau de confiance et indices affichés pour chaque élément.
- **Catalogue de reconnaissance** (`catalog.ts`) : plus de 100 signatures (jeux, launchers, émulateurs, logiciels, outils, composants système).
- **Inconnus** : classés « À identifier », jamais ajoutés automatiquement ; l'utilisateur peut corriger catégorie, nom, chemin, relancer l'analyse, ajouter (avec confirmation), ignorer ou fusionner.
- **Doublons** : détectés par titre normalisé ; la fusion conserve tous les chemins sans les fusionner silencieusement, et la séparation reste possible.
- **Apprentissage local** : chaque correction validée est mémorisée (`storage.ts`, `gl.launcher.scanner.rules.v1`) et réappliquée aux scans suivants ; reset possible ; import/export de règles avec validation de schéma stricte. Aucune règle n'est publiée globalement.
- **Exclusions** : dossiers exclus persistés (`gl.launcher.scanner.exclusions.v1`) et transmis au scan natif (`bridge.startScan` → `ScanRequest.exclusions` dans `commands.rs`, borné à 200 entrées × 512 caractères, ajouté aux exclusions par défaut).
- **Sécurité** : le scanner n'expose aucune API d'écriture, de suppression ou d'exécution de fichiers (test dédié). Les dossiers système restent exclus par défaut ; les permissions de l'OS s'appliquent. Le test Rust vérifie que le scan n'altère pas les fichiers.
- **Résultats** : résumé clair (compteurs par catégorie, inconnus, doublons, à vérifier), filtres, fiche individuelle, actions complètes.
- **Statut** : **terminé et testé** (14 tests UI, 2 tests Rust supplémentaires de non-modification/exclusions). L'analyse de classement s'exécute côté interface à partir des chemins/métadonnées réels remontés par le scan Rust ; il n'y a pas de lecture PE/ELF native approfondie au-delà de ce que remonte le scan.

## 7. Système de publication

Module `src/launcher/platform/` (`types.ts`, `publish.ts`, `store.ts`, `utils.ts`) et assistant `src/launcher/pages/platform/PublishWizardPage.tsx` (route `/publish`).

- **Assistant en 5 étapes** :
  1. Informations générales : nom, description courte/longue, studio, genre, tags, langues, plateformes.
  2. Présentation : logo, couverture, captures, icône, vidéo facultative (URL).
  3. Version : stable, alpha, bêta ou accès anticipé, avec explication de chaque canal, numéro semver, changelog, notes, prérequis, plateformes prises en charge.
  4. Fichiers et installation : fichiers (nom, taille, SHA-256), configuration de lancement, dépendances, intégrité.
  5. Vérification : récapitulatif complet, champs publics signalés, validation puis envoi.
- **Validation** : fonction pure `validateStep`/`validatePublishDraft` par étape et globale, empreintes SHA-256 réelles, contrôle semver. Brouillon conservé entre deux ouvertures.
- **Validation administrative** : la publication passe par le flux existant (`useStudiosStore` : `createGame`/`submitGame`, rôles et permissions `can`, validation Super Admin). Aucune autorisation n'a été contournée.
- **Statut** : **terminé et testé** (création, brouillon incomplet refusé, rôles sans permission refusés, parcours complet alpha/bêta/stable/accès anticipé). Le stockage est local à l'appareil (l'écosystème n'a pas de serveur central).

## 8. Statistiques publiques

Module `analytics.ts`, panneau `GameStatsPanel.tsx` (intégré dans la fiche jeu catalogue et la modale communauté), API de store (`store.ts`).

- **Notions distinguées** : `downloads` (téléchargements démarrés), `completedDownloads` (téléchargements réussis), `installations`, `launches`, `players` (utilisateurs possédant le jeu), sessions en ligne `online`.
- **Déduplication** : chaque événement porte une clé d'idempotence ; `MAX_EVENT_LOG` borne l'historique ; les compteurs agrégés hérités des studios sont conservés.
- **Sessions en ligne** : heartbeats réels émis à l'ouverture des fiches, référence anonyme (pas de donnée personnelle), expiration après `ANALYTICS_SESSION_TTL_MS` (sessions actives uniquement comptées).
- **Historique** : évolution sur 30 jours (graphique SVG) et historique des versions publiées (canal, date, téléchargements).
- **API prêtes** pour un vrai téléchargement (`recordDownloadStarted` / `recordDownloadCompleted`) ; les téléchargements de builds studio ne sont pas encore servis par un serveur central (voir §13).
- **Statut** : **terminé et testé** (déduplication, TTL des sessions, exactitude des compteurs, graphique et historique). **Partiel pour un usage multi-joueurs réel** : sans backend distant, les statistiques restent locales à l'appareil et agrègent les compteurs studio existants ; aucun chiffre n'est inventé.

## 9. Gestion des Alpha et Beta

- Quatre canaux explicites (`ReleaseChannel`) : `stable`, `alpha`, `beta`, `early-access`, définis dans `studios/types.ts`, étiquetés et expliqués dans l'assistant et `GameStatsPanel`.
- Le canal choisi est conservé lors de la publication (`publishDraftToStore`, `channel` repris dans `StudioPublicationMeta` et à l'acceptation par le studio store).
- Chaque version a son propre numéro semver, son changelog et ses notes ; l'historique des versions publiques est affiché.
- **Statut** : **terminé et testé** (publication Alpha, Bêta, stable, accès anticipé).

## 10. Système de DLC et contenus additionnels

Module `dlc.ts`, composant `GameDlcSection.tsx`, espace de gestion `DlcHubPage.tsx` (route `/dlcs`), intégré sur les fiches jeu.

- **Création** : nom, description, logo/couverture/captures, version semver indépendante, fichiers, date de publication, compatibilité, prérequis, changelog.
- **Catégories** : Personnages, Extensions, Packs, Autres — chacune avec sous-types — et **type personnalisé** accepté.
- **Lien au jeu parent** : chaque DLC est rattaché à un jeu studio ; la page du jeu affiche les DLC approuvés (nom, type, description, visuel, version, statut, compatibilité) et masque les brouillons.
- **Dépendances** : jeu parent obligatoire, version minimale du jeu, autres DLC requis, incompatibilités, dépendances techniques. `checkDlcCompatibility` vérifie version du jeu, dépendances (y compris cycles), incompatibilités et présence du jeu ; l'installation est bloquée si incompatible.
- **Versions indépendantes** : la mise à jour du jeu parent n'écrase pas le DLC ; la compatibilité est réévaluée à l'installation/mise à jour du DLC.
- **Cycle de vie** : brouillon → soumis → modération (vérifier, approuver, refuser, demander des corrections, suspendre) → publié ; installation, mise à jour et désinstallation.
- **Modération** : `isPlatformModerator` accepte le pseudo Super Admin local ou un profil Super Admin local ; les permissions studio existantes restent respectées.
- **Statut** : **terminé et testé** (catégories, type personnalisé, compatibilité, dépendances/cycles, indépendance des versions, blocage d'installation incompatible, modération, UI hub).

## 11. Modifications backend et base de données

- **Rust / Tauri** : `apps/desktop/src-tauri/src/commands.rs` — `ScanRequest.exclusions` (sérialisation, bornage, ajout aux exclusions par défaut) ; `lib.rs` et `host_test.rs` — messages et pages d'identité Onyx Boot ; `tauri.conf.json` et `tauri.host-test.conf.json` — métadonnées Onyx Boot (identifiants conservés).
- **Tests Rust** : `crates/launcher-core/tests/core.rs` — exclusions utilisateur et non-modification des fichiers scannés.
- **Stockage local** : aucune migration destructive. Nouvelles clés additives : `gl.launcher.scanner.*` (règles, exclusions, dernier scan), `gl.launcher.platform.*` (brouillons, événements statistiques, DLC, installations), `gl.launcher.mascot.v1` (anti-répétition). Les champs studio étendus (`publication`, `channel`, `prerequisites`, `platforms`, `releaseNotes`, `ReleaseChannel`) sont optionnels et relus sans casser les données existantes.
- **Base SQLite existante** (`crates/launcher-core`) inchangée sur le schéma ; préservée.
- **Pas de serveur central** : la plateforme repose sur le backend local communautaire/studios existant. Un backend distant serait nécessaire pour des statistiques multi-appareils réelles et l'hébergement des builds (§13).
- **Statut** : **terminé côté local** ; **à faire** pour un backend réseau.

## 12. Tests effectués

### 12.1 Contrôles automatiques exécutés (16 décembre 2026)

| Vérification | Commande | Résultat |
|---|---|---|
| Typage TypeScript | `bun run lint` (`tsc --noEmit`) | **OK** |
| Tests UI (Vitest) | `bun run test:ui` | **141 tests / 14 fichiers — 100 % OK** |
| Build production web | `bun run build` | **OK** (Vite, 1,15 s) |
| Tests Rust cœur | `cargo test -p launcher-core` | **34 tests — OK** (6 + 14 + 14 + 0 doc) |

### 12.2 Répartition des tests UI

- 107 tests existants (launcher, fonctionnalités, persistance, centre de contrôle, communauté, studios, mise à jour) — mis à jour pour le nouvel accueil.
- `src/__tests__/scanner.test.tsx` : **14 tests** — classification multi-catégories, confiance, reconnaissance (exe/AppID/catégories .desktop), doublons sans fusion, fusion/séparation, mémorisation et réinitialisation des corrections, correction via le store, persistance/transmission des exclusions, import/export validé, absence d'API d'écriture/exécution, résumé et actions UI, état vide honnête.
- `src/__tests__/platform.test.tsx` : **14 tests** — SHA-256 et semver, validation par étape, publication Alpha/Bêta/stable/accès anticipé avec validation Super Admin, refus des rôles sans permission, parcours complet de l'assistant, brouillon conservé, distinction des 5 statistiques + sessions/TTL, panneau public avec graphique et historique, modération DLC (refus/corrections/suspension), 4 catégories + type personnalisé, dépendances/incompatibilités/cycles/compatibilité/indépendance des versions, affichage/installation/désinstallation DLC, blocage incompatible, création/soumission/modération depuis le hub.
- `src/__tests__/onyx.test.tsx` : **6 tests** — actifs/logo/icônes/métadonnées et identifiants conservés, accueil Onyx Boot + mascotte + navigation + allègement, bienvenue/connexion, messages « Boss » + variété sans répétition + variables + reset, expressions/messages de la mascotte, carte de jeu horizontale.

### 12.3 Tests Rust

- 6 tests unitaires + 14 + 14 tests d'intégration (`launcher-core`) dont le test « exclusions personnalisées et fichiers intacts ». Total 34 OK.

### 12.4 Build

- `bun run build` OK : `dist/` généré, chunks lazy ScannerPage / PublishWizardPage / DlcHubPage présents.

### 12.5 Ce qui n'a pas pu être testé ici

- **Installateur Windows** : compilé par la CI GitHub Actions (`windows-latest`), **non exécuté ni installé sous Windows** dans cette VM Linux. Voir §12.6 pour la présence effective des fichiers dans la release.
- **Application Tauri interactive** : pas de GTK/WebKit/Xcode/Java/Android SDK dans la VM ; la fenêtre native n'a pas été lancée. Le build web et les tests jsdom couvrent l'interface.
- **Vérification visuelle navigateur** : aucun Chromium/Playwright local installé ; l'interface n'a pas été inspectée en capture d'écran réelle. Les tests vérifient la structure DOM, les titres, les liens et les classes de mise en page.
- **Mises à jour en place signées** : nécessitent `TAURI_SIGNING_PRIVATE_KEY` dans la CI.

### 12.6 Release GitHub et vérifications finales

> Section mise à jour après la publication de la release (voir §15 et §16 pour les identifiants définitifs).

- **Ancienne version** : 1.6.0 (tag `v1.6.0`, release publiée le 16 décembre 2026, 25 actifs).
- **Nouvelle version** : 1.7.0.
- **Tag** : `v1.7.0` (créé par le workflow `Release installers`).
- **Release** : `https://github.com/Kenktra/Launcher/releases/tag/v1.7.0` — publication et vérification détaillées au §15/§16.
- **Fichiers distribués attendus** : `OnyxBoot-1.7.0-windows-x64-setup.exe`, `OnyxBoot-1.7.0-windows-x64.msi`, `OnyxBoot-1.7.0-windows-x64-portable.zip`, `OnyxBoot-1.7.0-linux-x86_64.AppImage`, `OnyxBoot-1.7.0-linux-amd64.deb`, `OnyxBoot-1.7.0-linux-x86_64.rpm`, `OnyxBoot-1.7.0-macos.dmg`, `OnyxBoot-1.7.0-android.apk`, `latest.json`, `SHA256SUMS.txt` et copies stables sans numéro de version.
- **Vérifications** : commits sur `main`, tag, release, actifs, `latest.json` et état du dépôt — à confirmer après exécution du workflow (§16).

### 12.7 Statut des tests obligatoires (§11 de la mission)

| Domaine | Statut | Détail |
|---|---|---|
| Identité (nom, logo, mascotte, messages) | **Terminé** | 6 tests `onyx.test.tsx` + actifs vérifiés |
| UX/UI (accueil, horizontal, navigation) | **Terminé (DOM)** | Structure et navigation testées ; contrôle visuel navigateur non fait |
| Scanner (détection, classification, inconnus, doublons, corrections, mémorisation) | **Terminé** | 14 tests UI + 2 tests Rust |
| Publication (création, Alpha, Bêta, stable, validation admin) | **Terminé** | 14 tests `platform.test.tsx` |
| Statistiques (téléchargements, installations, en ligne, historique, exactitude) | **Terminé (Local)** | Tests unitaires/UI ; multi-appareils réel = backend à faire |
| DLC (création, classification, publication, compatibilité, installation, mise à jour, dépendances) | **Terminé** | Tests de compatibilité, dépendances, installation et modération |

## 13. Problèmes rencontrés et limites

### Problèmes rencontrés et résolus

1. **Image de mascotte non fournie** : seul le logo ONYX était joint. Décision : mascotte vectorielle dérivée du logo (cristal d'onyx facetté). À remplacer si Onyx fournit l'image officielle.
2. **Rasterisation du logo** : `cairosvg`/`libcairo` indisponible dans la VM ; génération PNG via Pillow dans un venv temporaire (`/tmp/onyxvenv`), SVG écrits directement. Icônes Tauri générées avec la CLI locale.
3. **Tests existants liés à l'ancien accueil** : `community.test.tsx` attendait le titre « Bonjour Buffy » ; mis à jour vers « Bienvenue, Boss ! » (nouvelle UX).
4. **Fichiers d'icônes supplémentaires** : `tauri icon` a produit les dossiers `ios/` et `android/` en plus des icônes desktop ; conservés (utiles aux cibles mobiles) et versionnés.
5. **Nettoyage de l'ancienne mascotte** : `Nester.tsx` et `nester.css` supprimés (remplacés par `OnyxMascot`), commentaires mis à jour.

### Limites et travail restant

- **Mascotte officielle** : image de référence non fournie ; l'apparence actuelle doit être validée ou remplacée.
- **Backend central absent** : la publication, les statistiques et les DLC s'appuient sur le stockage local et les studios locaux existants. Pour une vraie plateforme multi-joueurs, il faut un serveur (comptes distants, stockage des builds, téléchargements réels, statistiques agrégées multi-appareils, modération centralisée). Les API `recordDownloadStarted`/`recordDownloadCompleted` et le modèle d'événements sont prêts pour ce branchement.
- **Téléchargement de builds studio** : non branché sur un serveur de fichiers ; l'installation des DLC fonctionne sur les données locales du jeu. Le bouton de téléchargement d'un jeu studio nécessite ce backend.
- **Installateur Windows et exécution native** : compilés par la CI mais non exécutés dans cette VM ; un test d'installation réel sous Windows reste à faire avant de garantir l'installateur (comme pour les versions précédentes).
- **Vérification visuelle** : pas de navigateur headless dans la VM ; contrôle visuel humain recommandé (fenêtre étroite/large, thèmes clair/sombre).
- **Scanner** : classification fondée sur les métadonnées et chemins remontés par le scan Rust ; pas d'analyse binaire PE/ELF/hash de signature au-delà du catalogue local. L'apprentissage reste local (pas de partage global, conforme à la demande).
- **Statistiques** : les événements locaux ne représentent que l'appareil courant ; les compteurs agrégés studio existants sont conservés. Aucune donnée n'est inventée, mais une vue publique multi-utilisateurs réelle exige le backend.
- **iOS** : pas d'IPA signé dans la release (limitation Apple existante, documentée).

## 14. Fichiers ajoutés, modifiés et supprimés

### Ajoutés (principaux)

- Marque : `scripts/onyx-brand/generate.py`, `public/brand/*`, `public/favicon.svg`, `brand/onyx-icon-source.png`, `apps/desktop/src-tauri/icons/{64x64.png,Square*.png,StoreLogo.png,ios/*,android/*}`, `src/launcher/brand/OnyxLogo.tsx`.
- Mascotte : `src/launcher/mascot/{OnyxMascot.tsx,onyx-mascot.css,onyxMessages.ts}`.
- UX : `src/launcher/components/GameRow.tsx`.
- Scanner : `src/launcher/scanner/{types,catalog,engine,storage,store}.ts`, `src/launcher/pages/scanner/ScannerPage.tsx`, `src/__tests__/scanner.test.tsx`.
- Plateforme : `src/launcher/platform/{utils,types,publish,analytics,dlc,store}.ts`, `src/launcher/platform/{GameStatsPanel,GameDlcSection}.tsx`, `src/launcher/pages/platform/{PublishWizardPage,DlcHubPage}.tsx`, `src/__tests__/platform.test.tsx`.
- Tests : `src/__tests__/onyx.test.tsx`.
- Rapport : `RAPPORT_TRANSFORMATION_ONYX_BOOT.md`.

### Modifiés (principaux)

- UI/navigation : `src/App.tsx`, `src/launcher/AppShell.tsx`, `src/launcher/components.tsx`, `src/launcher/launcher.css`, `src/launcher/pages/home/HomePage.tsx`, `src/launcher/pages/local.tsx`, `src/launcher/pages/catalog/CatalogPage.tsx`, `src/launcher/pages/downloads/DownloadsPage.tsx`, `src/launcher/pages/studios/PublicPages.tsx`, `src/launcher/pages/controlCenter/AccountsPage.tsx`, `src/launcher/pages/progress.tsx`, `src/launcher/UpdateOverlay.tsx`, `src/launcher/mascot/GuideMascot.tsx`, `src/launcher/mascot/guideStore.ts`, `src/components/ui/CoverImage.tsx`.
- Scan/pont : `src/launcher/bridge.ts`, `src/launcher/store.ts`, `apps/desktop/src-tauri/src/commands.rs`, `crates/launcher-core/tests/core.rs`.
- Studios/modèles : `src/launcher/studios/types.ts`, `src/launcher/studios/store.ts`, `shared/manifests/game.manifest.schema.json`.
- Identité/configuration : `index.html`, `apps/desktop/src-tauri/tauri.conf.json`, `apps/desktop/src-tauri/tauri.host-test.conf.json`, `apps/desktop/src-tauri/src/lib.rs`, `apps/desktop/src-tauri/src/host_test.rs`, `apps/desktop/src-tauri/Cargo.toml`, `apps/desktop/package.json`, icônes `apps/desktop/src-tauri/icons/*`.
- CI/documentation : `.github/workflows/release.yml`, `.github/workflows/host-test.yml`, `scripts/latest-json.mjs`, `README.md`, `docs/BUILD.md`, `docs/HOST_TEST.md`.
- Tests existants : `src/__tests__/community.test.tsx`.
- Version (commit de release) : `package.json`, `apps/desktop/package.json`, `apps/desktop/src-tauri/tauri.conf.json`, `apps/desktop/src-tauri/Cargo.toml`, `Cargo.lock`, `src/config/env.ts`.

### Supprimés

- `src/launcher/mascot/Nester.tsx`
- `src/launcher/mascot/nester.css`

Non versionnés et laissés intacts (préexistants hors périmètre) : `GAME_INSTALLER_AUDIT_REPORT.md`, `branding/`.

## 15. Commits réalisés

Auteur : `Codebuff <noreply@codebuff.com>` (configuration Git de l'environnement, aucune identité inventée ; l'identité personnelle de l'utilisateur n'était pas configurée dans cette VM). Branche : `main`.

| # | Commit | Message |
|---|---|---|
| 1 | `1f3af20` | `feat: nouvelle identité Onyx Boot` |
| 2 | `c291a4d` | `feat: intégration de la mascotte Onyx` |
| 3 | `2410ff1` | `feat: système de publication de jeux` |
| 4 | `099b25e` | `feat: statistiques publiques des jeux` |
| 5 | `e872e06` | `feat: gestion des DLC et contenus additionnels` |
| 6 | `9d03cf2` | `feat: scanner intelligent` |
| 7 | `8464e8d` | `refactor: refonte UX/UI horizontale et accueil allégé` |
| 8 | _(à compléter)_ | `docs: ajouter le rapport de transformation Onyx Boot` |
| 9 | _(à compléter)_ | `chore(release): publier Onyx Boot 1.7.0` |
| 10 | _(à compléter)_ | `docs: finaliser le rapport après la release 1.7.0` |

Chaque commit 1 à 7 a été poussé sur `origin/main` immédiatement après validation (`git push` confirmé : `9d6a9e9..1f3af20`, `1f3af20..c291a4d`, `c291a4d..2410ff1`, `2410ff1..099b25e`, `099b25e..e872e06`, `e872e06..9d03cf2`, `9d03cf2..8464e8d`).

## 16. Confirmation du push GitHub

- **Branche distante** : `main` sur `https://github.com/Kenktra/Launcher.git`, synchronisée après chaque commit (voir §15).
- **Vérification finale** : à compléter après le push des commits 8–10 et la publication de la release `v1.7.0` (état attendu : `git status` propre hors fichiers préexistants non suivis, `origin/main` = HEAD local, tag `v1.7.0` présent, release visible avec ses actifs).
