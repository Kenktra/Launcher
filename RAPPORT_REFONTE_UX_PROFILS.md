# Rapport — Refonte UX/UI du launcher et système de profils communautaires

**Dépôt :** `Kenktra/Launcher` — branche `main` — commit de départ `92587b1` (v1.5.31)
**Version publiée :** 1.6.0 — release GitHub `v1.6.0` créée et publiée le 16 décembre 2026 : https://github.com/Kenktra/Launcher/releases/tag/v1.6.0 (les six fichiers de version sont alignés)
**Date :** 16 décembre 2026

---

## 1. L'ancienne organisation et ses problèmes

### 1.1 Navigation

- La barre latérale mélangeait quatre familles sans hiérarchie claire : **Bibliothèque** (Accueil, Ma bibliothèque, Ajouter un jeu, Connus), **Social** (Amis, Activité des amis, Messagerie, Classements, Communauté, Mon profil, Badges et succès), **Plateforme** (Ma progression, Centre de contrôle), **Système** (Réglages), puis **Studios de jeux** et **Studio** (les quatre éditeurs : Photo, Code, Vidéo, Modèle 3D) insérés entre la plateforme et le système.
- Les entrées « sociales » pointaient presque toutes vers le **Centre de contrôle** (`/control-center/modules/...`) : l'utilisateur quittait le launcher pour des pages d'administration pour consulter ses amis, son profil ou la communauté. Les libellés « Connus », « Badges et succès », « Activité des amis » n'indiquaient pas clairement l'action attendue.
- Le sélecteur de thème, le sélecteur de compte et les badges étaient empilés sans hiérarchie en pied de barre ; les demandes d'amis n'étaient pas signalées.

### 1.2 Accueil et pages

- L'accueil était une très longue page dans `src/launcher/pages/local.tsx` (plus de 2 000 lignes dans ce fichier) : elle cumulait ajout, scan, bibliothèque, historique, progression et raccourcis, avec des informations de même poids visuel et des sections répétées (les jeux ajoutés apparaissaient à la fois dans l'accueil, la bibliothèque et les « Connus »).
- Il n'existait pas de **catalogue de jeux** ni de **fiche de jeu** : les jeux de l'appareil et les jeux publiés par les studios étaient consultés à des endroits différents, dans des formats différents.
- Il n'existait pas de page **Téléchargements** distincte ni de page **Communauté** lisible.
- Les pages de profil (personnel et public), d'amis, de recherche d'utilisateurs et de comparaison de bibliothèques n'existaient pas.
- Les badges se limitaient à un module local (`src/launcher/profileBadges.tsx`, 346 lignes) calculé uniquement côté interface, sans stockage, sans badges manuels, sans date ni visibilité.

### 1.3 Fonctionnalités hors sujet

- Quatre éditeurs complets (photo, code, vidéo, 3D) occupaient une part importante du menu, du bundle et des dépendances (`monaco-editor`, `three`, `fabric`, `@ffmpeg/*`, `esbuild-wasm`), avec leurs pages, leurs préférences et leurs ressources.

### 1.4 Responsivité

- La barre latérale et les grilles de l'accueil ne proposaient pas de repli mobile structuré (tiroir) ni de hiérarchie « titre → actions → contenu → secondaire » homogène d'une page à l'autre.

---

## 2. La nouvelle organisation

### 2.1 Barre latérale par sections

La barre latérale est désormais structurée en sections courtes et lisibles :

| Section | Entrées |
|---|---|
| **Jouer** | Accueil, Bibliothèque, Catalogue, Téléchargements |
| **Communauté** | Communauté, Amis, Mon profil |
| **Progression** | Ma progression |
| **Studios de jeux** (groupe repliable) | Découvrir, Recrutement, Classements studios, Mon studio, Admin studios (selon rôle) |
| **Administration** | Centre de contrôle, Admin badges (super-administrateur uniquement), Réglages (+ Host test en build de test) |

- **Haut de barre** : identité « Game Launcher — Bibliothèque locale » et accès à la recherche/palette (`Ctrl K`).
- **Bas de barre** : sélecteur de thème, **carte de profil** compacte (avatar, pseudo affiché, `@pseudo unique`, rôle, bouton « Changer de compte », bouton « Amis », badges mis en avant avec compteur `+N`), version.
- **Signalements** : compteur de demandes d'amis en attente sur l'entrée « Amis », badge de rôle sur la carte de profil.
- **Mobile et petites fenêtres** : barre supérieure compacte (menu, titre, recherche, mode « Local ») et tiroir latéral ; la même arborescence est conservée.
- **Palette de commandes**, **fonds personnalisés** (`backgrounds/catalog.ts`) et **centre de contrôle** (`controlCenter/model.ts`) reprennent les nouveaux chemins.

### 2.2 Hiérarchie commune à toutes les pages

1. En-tête : titre + phrase d'objectif.
2. Actions principales à droite (ou sous le titre sur mobile).
3. Indicateurs ou informations principales.
4. Contenu principal (onglets, filtres, listes paginées).
5. Paramètres ou informations secondaires (colonne latérale ou pied de page).

Les pages qui mélangeaient plusieurs sujets ont été séparées : **Catalogue** (découverte et fiches), **Téléchargements** (jeux installés sur l'appareil et état honnête de la file), **Communauté** (flux d'activité et suggestions), **Amis** (relations et découverte), **Profils** (identité, bibliothèque, badges, activité, personnalisation), **Admin badges** (attribution manuelle).

---

## 3. Les changements effectués sur chaque page

| Page / route | Avant | Après |
|---|---|---|
| **Accueil** `/` | Longue page fourre-tout dans `pages/local.tsx` | `HomePage.tsx` : tableau de bord hiérarchisé — en-tête et actions (Trouver des amis, Ajouter un jeu), 3 indicateurs (Jeux, Temps de jeu, Niveau), **Reprendre** (4 derniers jeux lancés), **Nouveautés ce mois** (jeux ajoutés, badges obtenus, temps cumulé, jeux lancés), **Tes favoris**, **Accès rapides**, puis carte de profil, demandes d'amis, activité des amis et amis. Grille 2 colonnes dès `xl`, 1 colonne en dessous. |
| **Bibliothèque** `/library` | Mélangée avec l'accueil | Conservée telle quelle (grille/liste, filtres, favoris, lancement, changement de jaquette) ; l'ancien accueil a été retiré de `pages/local.tsx`. |
| **Catalogue** `/catalog` et `/catalog/:gameId` | Inexistant | Nouveau `CatalogPage.tsx` + `catalog/lookup.ts` : catalogue unifié des jeux de l'appareil et des jeux publiés par les studios (résolus par identifiant unique), filtres Tous / Appareil / Studios, recherche, état « Profil » et favori, fiche détaillée (jaquette, badges, actions Lancer / Favori appareil / Ouvrir la bibliothèque / Favori de profil, métadonnées, autres jeux). |
| **Téléchargements** `/downloads` | Inexistant | Nouveau `DownloadsPage.tsx` : liste des jeux installés sur l'appareil (recherche, temps de jeu, dernier lancement, lien vers la fiche), état explicite de la file (aucun téléchargement distant n'est simulé), liens vers le catalogue et la bibliothèque. |
| **Communauté** `/community` | Page serveur du centre de contrôle | Nouveau `CommunityPage.tsx` : flux d'activité réel (soi + amis + profils publics dont l'activité est visible), pagination « Afficher plus », colonne latérale (ma carte de profil, suggestions d'amis, périmètre de visibilité). |
| **Amis** `/friends` | Module serveur du centre de contrôle | Nouveau `FriendsPage.tsx` : 3 indicateurs (amis, demandes reçues, à découvrir), onglets **Mes amis / Demandes reçues / Demandes envoyées / Découvrir**, filtre de recherche, actions Accepter / Refuser / Annuler / Retirer / Ajouter, nombre de **jeux en commun** par identifiant, présence en ligne. |
| **Mon profil** `/profile` | Aucune page dédiée | Nouveau `OwnProfilePage` (onglets **Aperçu, Bibliothèque, Badges, Activité, Personnalisation** au choix via `?tab=`) : édition du pseudo affiché, du pseudo unique, de la bio, de la couleur d'accent, des liens sociaux (4 max), des 5 réglages de confidentialité, du statut masqué, de l'avatar (ajout, recadrage, retrait, forme), de la bannière (ajout, recadrage 1200×450, retrait), des favoris (12 max) et des badges mis en avant (6 max, avec réordonnancement). |
| **Profil public** `/profile/:username` | Inexistant | Nouveau `PublicProfilePage` avec onglets **Aperçu, Jeux en commun, Bibliothèque, Badges, Activité** : bannière, avatar, pseudo affiché, `@pseudo unique`, rôle, présence, date d'inscription, bio, liens sociaux, badges mis en avant, statistiques, actions d'amitié (demande, annulation, acceptation, retrait), comparaison des bibliothèques et accès aux fiches de jeux. |
| **Ma progression** `/progress` (alias `/stats` → `/progress`) | Badges locaux statiques | Conservée ; la carte de badges réels (`BadgesSummary`) et le texte d'activité des amis remplacent l'ancien module. |
| **Admin badges** `/admin/badges` | Inexistant | Nouveau `BadgesAdminPage.tsx` : réservé au super-administrateur vérifié côté backend, choix du profil à gérer, attribution et révocation des 7 badges manuels avec note facultative, règles de fonctionnement. Un compte non autorisé voit un écran « Accès refusé ». |
| **Studios de jeux** `/studios/*` | Section parmi d'autres | Conservés (découverte, recrutement, classements, gestion, administration, page publique) et regroupés dans une section **repliable** ; la publication et la gestion des jeux ne sont pas touchées. |
| **Ajouter un jeu** `/add`, **Connus** `/known` | Parties de l'accueil | Conservées telles quelles, accessibles depuis Accès rapides et la section Jouer. |
| **Réglages** `/settings` | Incluait une section Studio | Section Studio et champs de préférences associés supprimés ; les autres réglages (thème, interface, lancement, scan, progression, mises à jour, performances, sauvegarde) sont conservés. |
| **Centre de contrôle** `/control-center/*` | Liens vers modules serveur | Conservé ; les raccourcis profil, amis, activité des amis, communauté et téléchargements pointent vers les nouvelles pages locales. |
| **Studio** `/studio`, `/studio/model`, `/studio/photo`, `/studio/video`, `/studio/code` | Quatre éditeurs | **Supprimés** (routes, pages, palette, fonds, préférences, ressources, dépendances). |

Autres changements transverses : `App.tsx` (routes et import différé de `HomePage`), `AppShell.tsx` (navigation, carte profil, synchronisation communauté, compteur d'amis), `CommandPalette.tsx`, `backgrounds/catalog.ts`, `controlCenter/model.ts`, `pages/controlCenter/{ModulePage,AccountsPage}.tsx` (remplacement de `ProfileBadgeGrid` par `BadgesSummary`).

---

## 4. Le fonctionnement du nouveau système de profils

### 4.1 Identité

- Chaque profil possède un **identifiant interne stable** `profiles.id` (UUID de type `profil-<uuid>`). Toutes les relations (amitiés, badges, bibliothèque, favoris, activité) référencent cet identifiant : modifier le pseudo unique ou le pseudo affiché ne casse aucune relation.
- `account_pseudo` relie le profil au **compte local** (authentification de l'appareil). Le pseudo du compte local reste l'identité de connexion ; le profil communautaire y est rattaché automatiquement au premier chargement (`ensureAccount`).
- **Pseudo unique (`username`)** : 2 à 24 caractères `[a-z0-9_.-]`, normalisé en minuscules, **unique** (contrôle côté interface et côté backend, y compris en mode local). C'est lui qui sert à la recherche, à l'ajout d'amis et aux URL `/profile/:username`.
- **Pseudo d'affichage (`displayName`)** : 1 à 48 caractères, librement modifiable, peut être identique à celui d'un autre joueur. Les deux champs sont stockés dans des colonnes distinctes (`username`, `display_name`) et ne sont jamais fusionnés.

### 4.2 Avatar et bannière

- **Ajout, modification, suppression** de l'avatar et de la bannière depuis l'onglet Personnalisation.
- **Validation des images** (partagée interface/backend) : formats PNG, JPEG et WebP uniquement ; fichier source ≤ 6 Mo ; avatar final ≤ 512 Ko (sortie recadrée 512×512) ; bannière finale ≤ 1 Mo (sortie recadrée 1200×450) ; contrôle des dimensions minimales et du type MIME.
- **Recadrage** : `ImageCropper` (zoom, déplacement, cadre de sélection, aperçu) calcule un rectangle de découpe (`computeCropRect`) puis produit une image redimensionnée avant stockage.
- **Trois formes d'affichage** de l'avatar : cercle, arrondi, carré ; le choix est mémorisé (`gl.launcher.community.avatarShape.v1`) et appliqué partout (barre latérale, accueil, amis, communauté, profils, activité, administration).
- L'avatar et la bannière sont visibles dans toutes les pages qui présentent le joueur ; par défaut, initiales colorées et dégradé d'accent.

### 4.3 Personnalisation et présentation

- Champs du profil : pseudo affiché, pseudo unique, bio (300 caractères max), couleur d'accent (préréglages ou couleur personnalisée), jusqu'à 4 liens sociaux (URL http/https validées), bannière, avatar, badge de rôle.
- **Jeux favoris** : jusqu'à 12, choisis parmi la bibliothèque du profil ; affichés en pochettes sur les profils et l'accueil.
- **Jeux récemment joués et temps de jeu** : dérivés des données réelles de l'appareil (bibliothèque fusionnée dans le profil actif à chaque chargement).
- **Statistiques** : nombre de jeux, favoris, amis, temps de jeu total, jeux lancés au moins une fois, niveau et XP (1 XP par minute jouée, 10 XP par jeu, 500 XP par niveau), ancienneté (date d'inscription au profil), succès locaux conservés dans Ma progression.
- **Présentation** : bannière pleine largeur, avatar superposé, identité et présence, bio et liens, badges mis en avant, grille de statistiques, onglets. Le profil public masque automatiquement ce que la confidentialité interdit.

### 4.4 Recherche, amis et présence

- **Recherche d'utilisateurs** par pseudo unique ou pseudo affiché (page Amis, onglet Découvrir, et palette).
- **Demandes d'amis** : envoi par pseudo unique, acceptation/refus, annulation, retrait ; états `none`, `outgoing`, `incoming`, `friends` calculés par le backend ; un lien d'amitié unique par paire de profils.
- **Présence** : en ligne si `lastSeenAt` date de moins de 5 minutes et que le joueur n'a pas masqué son statut (`hideStatus`) ; sinon « Hors ligne » ou « Statut masqué ».
- **Activité** : événements réels horodatés (amitié, badge obtenu, badge manuel, ajout de jeux, mise à jour de profil), filtrés selon la confidentialité de l'activité et affichés avec pagination.

---

## 5. Le fonctionnement des badges

- **12 badges automatiques** recalculés côté backend à partir de conditions réelles (bibliothèque, temps de jeu, favoris, amis, profil, ancienneté) :

| Badge | Catégorie | Rareté | Condition |
|---|---|---|---|
| Un mois ensemble | Ancienneté | Commun | Profil créé depuis au moins 30 jours |
| Vétéran du launcher | Ancienneté | Rare | Profil créé depuis au moins 365 jours |
| Première case | Succès de jeu | Commun | Au moins 1 jeu dans la bibliothèque |
| Collectionneur | Succès de jeu | Commun | Au moins 10 jeux |
| Bibliothèque légendaire | Succès de jeu | Épique | Au moins 50 jeux |
| Premier lancement | Succès de jeu | Commun | Au moins 1 jeu lancé |
| Dix heures de jeu | Succès de jeu | Commun | Au moins 10 heures cumulées |
| Cent heures de jeu | Succès de jeu | Rare | Au moins 100 heures cumulées |
| Cinq coups de cœur | Succès de jeu | Rare | Au moins 5 favoris |
| Premier compagnon | Participation communautaire | Commun | Au moins 1 ami accepté |
| Cercle d'amis | Participation communautaire | Rare | Au moins 5 amis acceptés |
| Profil soigné | Participation communautaire | Commun | Description, avatar et bannière renseignés |

- **7 badges manuels** attribuables uniquement par un **super-administrateur** : Fondateur (Légendaire), Développeur (Épique), Créateur de studio (Rare), Bêta-testeur (Rare), Participant événement (Rare, Événements), Récompense spéciale (Légendaire), Distinction de l'administration (Épique, Distinctions).
- Chaque badge possède un nom, une description, une icône, une catégorie, une rareté, une condition, et pour chaque obtention une **date**, une **origine** (automatique ou pseudo de l'administrateur), une **note facultative** (200 caractères) et un **statut masqué/visible**.
- Les badges automatiques ne peuvent pas être retirés manuellement ; leur attribution est datée et conservée. Les badges manuels peuvent être attribués et révoqués ; l'action est refusée si l'appelant n'est pas super-administrateur (vérification Rust via le compte local actif, et équivalent dans le moteur local).
- Le joueur choisit jusqu'à **6 badges mis en avant** (affichés en priorité sur son profil et sa carte) et peut **masquer** un badge ; un badge masqué disparaît des vues publiques. Les événements « badge obtenu » d'un badge masqué, privé ou révoqué sont retirés du flux d'activité, et la révocation supprime aussi l'événement stocké en base.
- L'ancien module `profileBadges.tsx` a été supprimé et remplacé par `BadgesSummary.tsx`, qui lit les badges réels du store communautaire et s'affiche dans le profil, la barre latérale, Ma progression, le centre de contrôle et les pages de comptes.

---

## 6. Le fonctionnement de la comparaison des jeux

- La comparaison est calculée par `compareLibraries` (`src/launcher/community/compare.ts`) et par le backend à partir des **identifiants uniques** (`libraryGameIds`) des bibliothèques de profils ; les noms ne servent jamais à apparier les jeux.
- Sur le profil d'un autre joueur, l'onglet **Jeux en commun** (et le bloc de synthèse de l'Aperçu) affiche :
  - le **nombre de jeux en commun** ;
  - la liste des **jeux en commun** ;
  - les jeux possédés **uniquement par l'utilisateur actuel** ;
  - les jeux possédés **uniquement par l'autre joueur** ;
  - des filtres (En commun / Uniquement chez moi / Uniquement chez l'autre) et une recherche ;
  - pour chaque jeu : la pochette, le nom, la plateforme ou l'origine, et un lien direct vers la fiche `/catalog/:gameId` ;
  - un lien vers la bibliothèque.
- Exemple vérifié en test : deux bibliothèques de 8 et 6 identifiants partageant 6 identifiants donnent 6 jeux en commun, 2 uniques au premier, 0 unique au second.
- **Confidentialité** : si la bibliothèque de l'autre joueur n'est pas visible (privée, ou amis uniquement sans amitié acceptée), le backend ne transmet pas la liste (`libraryGameIds: null`) et la page affiche un message de bibliothèque non partagée ; aucun jeu privé n'est révélé. La comparaison n'est possible que si les deux bibliothèques sont visibles pour le lecteur. De même, les événements d'activité « jeu ajouté » ne sont jamais transmis à un lecteur qui ne peut pas voir la bibliothèque concernée.

---

## 7. Les paramètres de confidentialité

Cinq axes indépendants, chacun à trois niveaux (`public`, `friends`, `private`) :

| Axe | Contenu protégé | Défaut |
|---|---|---|
| `library` | Liste des jeux, favoris, nombre de jeux, jeux en commun | Public |
| `activity` | Événements d'activité dans le flux Communauté | Amis uniquement |
| `badges` | Badges obtenus et mis en avant | Public |
| `playtime` | Temps de jeu, jeux lancés, niveau et XP | Public |
| `friends` | Nombre d'amis | Public |

- **`hideStatus`** : masque la présence en ligne (`online: null`) même pour les amis.
- **Application côté serveur** : le backend Rust (et le moteur local avec les mêmes règles) calcule la relation d'amitié, puis projette le profil public en remplaçant les données interdites par `null` (statistiques, listes, badges) ; les événements d'activité sont filtrés à la source. L'interface ne reçoit jamais les données masquées.
- **Activité dérivée** : même quand `activity` est public, un événement « jeu ajouté » n'est projeté que si `library` est visible pour le lecteur ; un événement « badge obtenu » exige `badges` visible et un badge actuellement obtenu et non masqué. La révocation d'un badge manuel supprime l'événement « badge obtenu » correspondant dans la base. Règle identique dans le backend Rust et le moteur local.
- **Validation** : seules les valeurs `public`, `friends`, `private` sont acceptées par `validatePrivacyPatch` et par le backend ; toute autre valeur est rejetée.
- Les réglages sont modifiables dans **Mon profil → Personnalisation** et enregistrés avec le profil.

---

## 8. Les quatre éditeurs supprimés

| Éditeur | Fichiers et ressources supprimés | Dépendances retirées | Préférences / configuration |
|---|---|---|---|
| **Photo** | `src/studio/photo/PhotoStudioPage.tsx`, `public/studio/atelier-photo.webp` | `fabric` | Section Studio du hub, clés `preferences.studio` |
| **Code** | `src/studio/code/CodeStudioPage.tsx`, `public/studio/atelier-code.webp` | `monaco-editor`, `esbuild-wasm` | idem + exclusion `optimizeDeps` dans `vite.config.ts` |
| **Vidéo** | `src/studio/video/VideoStudioPage.tsx`, `public/studio/atelier-video.webp` | `@ffmpeg/core`, `@ffmpeg/ffmpeg` | idem |
| **Modèle 3D** | `src/studio/model/ModelStudioPage.tsx`, `public/studio/atelier-3d.webp` | `three`, `@types/three` | idem |

- Suppressions complémentaires : composants et logique partagés des ateliers (`StudioPage.tsx`, `StudioShell.tsx`, `StudioLibrarySection.tsx`, `store.ts`, `renderQueue.ts`, `covers.ts`, `icons.ts`), routes `/studio*`, entrées de la palette, de la barre latérale, des fonds et du centre de contrôle, champs `studio` et `StudioPreset` des préférences, section « Studio » de `PreferencesHub.tsx`, blocs `optimizeDeps` de `vite.config.ts`.
- Bilan : **7 dépendances retirées** de `package.json` (6 dépendances + 1 paquet de types) et de `bun.lock`, **15 fichiers supprimés** (11 dans `src/studio`, 4 dans `public/studio`), **2 fichiers de préférences** nettoyés, tests de persistance adaptés de 7 à 5 stores.
- **Conservé** : les studios de jeux (`src/launcher/studios/*`, pages `/studios/*`, gestion et publication), la gestion des jeux, la bibliothèque, les jaquettes, la progression, les comptes locaux, les thèmes, les animations, le Liquid Glass et le compagnon de visite. Aucun bouton mort ni référence résiduelle : vérifié par recherche et par test automatisé.

---

## 9. Les modifications backend et base de données

### 9.1 Base SQLite locale (`crates/launcher-core`)

- Migration **v2** (`SCHEMA_VERSION = 2`) appliquée par le mécanisme versionné existant (`schema_migrations`), sans modifier ni supprimer les tables existantes (`games`, `launch_targets`, `covers`, `scan_results`, `bans`, `ignored`, `outbox`, `sync_state`, `palette_cache`, `settings`).
- **7 nouvelles tables** :
  - `community_profiles` (id, account_pseudo, username unique, display_name, bio, avatar_url, banner_url, accent, socials_json, privacy_json, hide_status, role, created_at, updated_at, last_seen_at) ;
  - `community_games` (bibliothèque par `profile_id` + `game_id`) ;
  - `community_favorites` ;
  - `community_badges` (badge_id, awarded_at, awarded_by, note, hidden) ;
  - `community_featured` (badges mis en avant, ordre) ;
  - `community_friendships` (requester_id, addressee_id, status, dates) ;
  - `community_activity` (événements horodatés).
- Toutes les relations utilisent `profile_id` (UUID stable), jamais le pseudo unique ni le pseudo affiché.

### 9.2 Commandes Tauri (12)

`launcher_community_load`, `launcher_community_update_profile`, `launcher_community_set_library`, `launcher_community_set_favorites`, `launcher_community_set_featured_badges`, `launcher_community_set_badge_hidden`, `launcher_community_friend_request`, `launcher_community_friend_respond`, `launcher_community_friend_cancel`, `launcher_community_friend_remove`, `launcher_community_award_badge`, `launcher_community_revoke_badge`.

- Enregistrées dans `apps/desktop/src-tauri/src/lib.rs` et implémentées dans `commands.rs` (175 lignes ajoutées).
- **Frontière de confiance** : le backend identifie l'acteur à partir du compte local actif (réglages `local_accounts` / `local_profile` de la base), ignore tout rôle fourni par l'interface et revérifie l'autorisation `super-admin` pour l'attribution et la révocation manuelles.
- Validations côté Rust : format et unicité du pseudo, longueurs, URL sociales, données d'image (type MIME, taille décodée, limites), appartenance des favoris à la bibliothèque, nombre maximal de favoris et de badges mis en avant, transitions d'amitié valides, protection contre l'auto-demande et les doublons.
- Projection de l'activité côté Rust : un événement `game_added` est exclu si la bibliothèque de l'acteur n'est pas visible pour le lecteur ; un événement `badge_earned` est exclu si les badges ne sont pas visibles ou si le badge est masqué ou absent (révoqué). `revoke_badge` supprime l'événement correspondant dans la même transaction.
- Le pont `src/launcher/bridge.ts` expose les mêmes 12 opérations ; en navigateur (et pour les tests jsdom), il bascule sur `localBackend.ts` (clé `gl.launcher.community.v2`) qui applique les mêmes règles de validation, de confidentialité et de permissions. Sur bureau, les commandes Tauri sont la seule voie d'accès aux données.

### 9.3 Portée et limites vérifiées

- `cargo test -p launcher-core` compile et exécute la bibliothèque `launcher-core` (y compris le module `community`, la migration v2 et les tests d'intégration) : **33 tests réussis** (6 unitaires, 14 dans `tests/community.rs`, 13 dans `tests/core.rs`).
- La compilation de l'application Tauri complète (`cargo check -p gamelauncher-desktop --features host-test`) n'a pas pu être exécutée dans cet environnement : le sysroot de développement (`/tmp/sysroot`, `glib-2.0` via pkg-config) est absent. Les signatures des 12 commandes et leur enregistrement ont été vérifiés par lecture croisée avec `bridge.ts` et par les tests du crate. La compilation de l'application desktop a ensuite été validée par le workflow « Release installers » lors de la publication 1.6.0 : les bundles Tauri ont été construits avec succès sur Linux, Windows et macOS, ainsi que l'APK Android (run `49873270116`, 8 jobs réussis).

---

## 10. Les tests effectués et leurs résultats

### 10.1 Tests automatisés

| Commande | Résultat |
|---|---|
| `bun run lint` (`tsc --noEmit`) | Réussi (0 erreur) |
| `bun run test:ui` (`vitest run`) | **11 fichiers, 107 tests réussis**, 0 échec |
| `cargo test -p launcher-core` | **33 tests réussis**, 0 échec (6 unitaires, 14 `tests/community.rs`, 13 `tests/core.rs`) |
| `bun run build` (Vite) | Réussi — 1 780 modules, bundle principal 713,21 Ko (gzip 207,85 Ko) |
| `node scripts/version.mjs check` | OK — 1.6.0 dans les 6 fichiers de version |

**Nouveaux tests UI (`src/__tests__/community.test.tsx`, 29 tests)** couvrant la section 11 :

- création et modification d'un profil (pseudo affiché, pseudo unique, bio, confidentialité, liens) ; unicité du pseudo (y compris casse et normalisation) ; modification du pseudo unique sans perte des relations ni de l'identité interne ;
- ajout, modification, recadrage simulé et suppression d'avatar ; validation des formats, dimensions et tailles ; ajout et retrait de bannière ; formes d'affichage ;
- badges automatiques (conditions réelles) et manuels, attribution/révocation réservée au super administrateur, badge masqué, badge mis en avant ;
- confidentialité : bibliothèque publique / amis / privée, activité, badges, temps de jeu, amis, statut masqué ; absence de fuite de jeux privés dans la comparaison et dans le flux d'activité (jeu ajouté masqué avec bibliothèque privée ou amis uniquement, badge masqué, privé ou révoqué) ;
- recherche d'utilisateurs, demande d'ami, acceptation, refus, annulation, retrait ; présence en ligne ;
- comparaison des bibliothèques par identifiants : jeux en commun, uniquement chez moi, uniquement chez l'autre, filtres et liens vers les fiches ;
- suppression des quatre éditeurs : routes absentes, pages et modules supprimés, paquets absents de `package.json`, `BACKGROUND_PAGE_KEYS.has('studio')` faux ;
- conservation des anciennes fonctionnalités et des anciennes données (comptes locaux, jeux, préférences, studios) ; adaptation aux petites et grandes largeurs de fenêtre.

**Fichiers de tests adaptés** : `controlCenter.test.tsx` (19 tests : modules Amis et Communauté locaux, modules serveur conservés), `persistence.test.tsx` (6 tests : persistance des cinq stores restants et migration des préférences sans perte). D'autres fichiers existants ont été réexécutés avec succès : `coverCatalog` (12), `studios` (10), `updater` (10), `features` (8), `themeWaveEngine` (7), `elementAnimations` (3), `hoverTheme` (2), `launcher` (1).

### 10.2 Vérification visuelle dans le navigateur

- Serveur de développement Vite lancé et consulté via le navigateur d'aperçu, en **1440×900** et en **390×844**, sans erreur console.
- Pages parcourues : accueil (desktop et mobile), profil personnel (Aperçu, Badges, Personnalisation), profil public avec onglet Jeux en commun, Amis (desktop et mobile), Communauté, Catalogue, fiche de jeu, Téléchargements, Ma progression, Administration des badges (accès autorisé et accès refusé).
- Jeu de données de contrôle : 8 jeux de l'appareil, 2 comptes locaux (`buffy`, `alex`) amis, bibliothèques de 8 et 6 jeux (6 en commun), demande d'amis entrante, badge manuel Fondateur, profils public/privé.
- Un léger débordement de libellé dans l'accueil (« Toutes les demandes » tronqué en colonne étroite) et des libellés d'Accès rapides trop longs ont été corrigés à la suite de cette vérification.
- **Corrections issues de l'audit unique** : le filtrage de confidentialité de l'activité (Rust et moteur local, 2 tests ajoutés) et la conversion de 157 tailles de texte en rem pour les nouveaux écrans ont été validés par `bun run lint`, `bun run test:ui` (107 tests), `cargo test -p launcher-core` (33 tests) et `bun run build` ; ils n'ont pas fait l'objet d'une nouvelle capture visuelle.
- **Limites** : le rendu natif Tauri n'a pas pu être lancé dans cet environnement ; les binaires desktop ont toutefois été compilés et empaquetés par la CI de release sur Linux, Windows et macOS (voir §13). Le recadrage canvas réel de `ImageCropper` n'est couvert que par les fonctions de calcul et la validation, pas par une capture automatisée. Un avertissement React `act(...)` sans conséquence émis par le compagnon de visite subsiste dans le test de largeur.
- Le compte `superadmin` local conserve son mot de passe par défaut documenté dans `docs/LOCAL_ADMIN.md` (authentification existante sur l'appareil, hors périmètre de cette mission). Les anciens écrans conservent leurs classes de taille en pixels préexistantes ; les nouveaux écrans (accueil, catalogue, téléchargements, communauté, profils) suivent désormais le réglage `textScale`.

---

## 11. Nombre de fichiers ajoutés, modifiés et supprimés

Sur l'ensemble des commits de code (de `92587b1` à `433dc5e`, hors fichier de documentation) :

| Catégorie | Nombre |
|---|---|
| Fichiers **ajoutés** | **21** |
| Fichiers **modifiés** | **21** |
| Fichiers **supprimés** | **16** |
| **Total** | **58** |

Détail des suppressions : 11 fichiers `src/studio/*`, 4 ressources `public/studio/*.webp`, `src/launcher/profileBadges.tsx`.

Détail des ajouts : 8 fichiers `src/launcher/community/*`, 9 pages (`home`, `catalog`, `downloads`, `community`), `src/launcher/catalog/lookup.ts`, `src/__tests__/community.test.tsx`, `crates/launcher-core/src/community.rs`, `crates/launcher-core/tests/community.rs`.

Les deux commits de correction d'audit (`4d666c5`, `433dc5e`) ne créent ni ne suppriment aucun fichier : ils modifient des fichiers déjà comptés ci-dessus. S'ajoute le présent rapport (`RAPPORT_REFONTE_UX_PROFILS.md`), soit **59 fichiers** au total avec la documentation. Les fichiers non suivis sans rapport avec la mission (`GAME_INSTALLER_AUDIT_REPORT.md`, `branding/`) n'ont pas été commités.

---

## 12. Nombre de lignes ajoutées et supprimées

Sur les commits de code (`92587b1..433dc5e`, hors documentation) :

| Mesure | Nombre |
|---|---|
| Lignes **ajoutées** (fichiers texte, diff net) | **12 506** |
| Lignes **supprimées** (fichiers texte, diff net) | **4 623** |
| Images binaires supprimées | 4 (WebP, non comptées en lignes) |

Répartition par commit (chiffres bruts de chaque commit) :

| Commit | Ajouts | Suppressions |
|---|---|---|
| `bbb3f62` | 1 589 | 0 |
| `81a1461` | 2 833 | 2 |
| `c57a8aa` | 1 380 | 0 |
| `8452ed1` | 5 144 | 0 |
| `05d1c1e` | 338 | 836 |
| `8bcaa63` | 3 | 3 785 |
| `1e63353` | 935 | 0 |
| `4d666c5` | 287 | 3 |
| `433dc5e` | 157 | 157 |
| **Somme brute des commits** | **12 666** | **4 783** |
| **Diff net `92587b1..433dc5e` (référence)** | **12 506** | **4 623** |

> La somme brute des commits dépasse le diff net de 160 lignes : des lignes ajoutées par les premiers commits ont été réécrites par les commits de correction et sont donc comptées dans les deux. Le diff net est la mesure de référence ; le fichier de rapport n'est pas inclus dans ces chiffres.

---

## 13. Les commits et la confirmation du push GitHub

- **Dépôt** : `Kenktra/Launcher` — **branche** : `main` — **commit de départ** : `92587b1`.
- **Identité Git** : `Codebuff <noreply@codebuff.com>` (configuration existante de l'environnement, non modifiée).
- Tous les commits ont été poussés en avance rapide (fast-forward) sur `origin/main` immédiatement après leur validation.

| Commit | Fonctionnalité | Message | Auteur | Push |
|---|---|---|---|---|
| `bbb3f62` | Domaine communautaire, badges, validation, comparaison, moteur localStorage | `feat(community): ajouter le domaine, les badges, la validation, la comparaison et le moteur local` | Codebuff `<noreply@codebuff.com>` | Poussé — `92587b1..bbb3f62` |
| `81a1461` | Backend Rust, migration SQLite v2, 12 commandes Tauri | `feat(community): ajouter le backend Rust, la migration SQLite v2 et les commandes Tauri` | Codebuff `<noreply@codebuff.com>` | Poussé — `bbb3f62..81a1461` |
| `c57a8aa` | Pont Tauri/localStorage, store Zustand, composants UI partagés | `feat(community): relier le pont Tauri/localStorage, le store et les composants UI` | Codebuff `<noreply@codebuff.com>` | Poussé — `81a1461..c57a8aa` |
| `8452ed1` | Pages Accueil, Catalogue, Téléchargements, Profils, Amis, Communauté, Admin badges | `feat(ui): créer les pages accueil, catalogue, téléchargements, profils, amis, communauté et badges` | Codebuff `<noreply@codebuff.com>` | Poussé — `c57a8aa..8452ed1` |
| `05d1c1e` | Nouvelle navigation par sections, routes, palette, fonds, centre de contrôle | `refactor(ui): réorganiser la navigation par sections et brancher les nouvelles pages` | Codebuff `<noreply@codebuff.com>` | Poussé — `8452ed1..05d1c1e` |
| `8bcaa63` | Suppression complète des quatre éditeurs et de leurs dépendances | `refactor(editors)!: supprimer les éditeurs photo, code, vidéo et 3D` | Codebuff `<noreply@codebuff.com>` | Poussé — `05d1c1e..8bcaa63` |
| `1e63353` | Tests UI profils, confidentialité, comparaison, éditeurs supprimés | `test(community): couvrir profils, confidentialité, comparaison et suppression des éditeurs` | Codebuff `<noreply@codebuff.com>` | Poussé — `8bcaa63..1e63353` |
| `6cba90e` | Rapport de refonte UX et profils | `docs: ajouter le rapport de refonte UX et des profils` | Codebuff `<noreply@codebuff.com>` | Poussé — `1e63353..6cba90e` |
| `55a67ef` | Rapport : hash et statut de push du commit de documentation | `docs: compléter le rapport avec le commit de documentation et le push` | Codebuff `<noreply@codebuff.com>` | Poussé — `6cba90e..55a67ef` |
| `4d666c5` | Correction d'audit : activité filtrée selon la confidentialité de la bibliothèque et des badges (Rust + moteur local + tests) | `fix(community): masquer l'activité liée à une bibliothèque ou des badges non visibles` | Codebuff `<noreply@codebuff.com>` | Poussé — `55a67ef..4d666c5` |
| `433dc5e` | Correction d'audit : tailles de texte des nouveaux écrans en rem (prise en compte de `textScale`) | `fix(ui): exprimer en rem les tailles de texte des nouveaux écrans` | Codebuff `<noreply@codebuff.com>` | Poussé — `4d666c5..433dc5e` |
| `f086e91` | Rapport : résultats d'audit, chiffres et commits de correction | `docs: mettre à jour le rapport après l'audit et les corrections` | Codebuff `<noreply@codebuff.com>` | Poussé — `433dc5e..f086e91` |
| `e24c164` | Rapport : tableau complet des commits (ajout de `55a67ef` et `f086e91`) | `docs: lister tous les commits dans le rapport` | Codebuff `<noreply@codebuff.com>` | Poussé — `f086e91..e24c164` |
| `e092582` | Rapport : décompte des tests Rust (33) et hash de `e24c164` | `docs: corriger le décompte des tests et lister le dernier commit` | Codebuff `<noreply@codebuff.com>` | Poussé — `e24c164..e092582` |
| `974b937` | Montée de version 1.6.0 (6 fichiers) et déclenchement de la publication | `chore(release): publish 1.6.0 from main` | Codebuff `<noreply@codebuff.com>` | Poussé — `e092582..974b937` |
| `a35f5cb` | Rapport : version publiée 1.6.0, commit de release et détail de la release | `docs: mentionner la release 1.6.0 et son commit` | Codebuff `<noreply@codebuff.com>` | Poussé — `974b937..a35f5cb` |

- **Push final** : chaque commit a été poussé en avance rapide sur `origin/main` ; les publications ont été confirmées de `92587b1..bbb3f62` jusqu'à `974b937..a35f5cb  HEAD -> main`, en passant par `1e63353..6cba90e`, `6cba90e..55a67ef`, `55a67ef..4d666c5`, `4d666c5..433dc5e`, `433dc5e..f086e91`, `f086e91..e24c164`, `e24c164..e092582` et `e092582..974b937`. Le commit de documentation final (`docs: corriger le rapport de release`) corrige l'identifiant du run, rétablit la ligne `e24c164`, ajoute la ligne `a35f5cb` et signale la compilation desktop validée par la CI, puis est poussé à son tour ; la branche `main` locale et `origin/main` sont alors alignées.
- **Release GitHub `v1.6.0`** : publiée le 16 décembre 2026 (horodatage `latest.json` : `2026-12-16T18:48:59Z`) par le workflow « Release installers » (run `49873270116`) déclenché par le push de `974b937` ; les 8 jobs du workflow (préparation, desktop Linux/Windows/macOS, APK Android, projet iOS et GitHub Release) ont réussi. Le tag `v1.6.0` pointe sur `974b937`. `https://github.com/Kenktra/Launcher/releases/latest` redirige vers `v1.6.0`.
  - **Assets publiés** : `GameLauncher-1.6.0-windows-x64-setup.exe` (+ `.sig`), `GameLauncher-1.6.0-windows-x64.msi`, `GameLauncher-1.6.0-windows-x64-portable.zip`, `GameLauncher-1.6.0-linux-x86_64.AppImage` (+ `.sig`), `GameLauncher-1.6.0-linux-amd64.deb`, `GameLauncher-1.6.0-linux-x86_64.rpm`, `GameLauncher-1.6.0-macos.dmg`, `GameLauncher-1.6.0-macos.app.tar.gz` (+ `.sig`), `GameLauncher-1.6.0-android.apk`, `latest.json`, `SHA256SUMS.txt`, ainsi que les copies stables sans numéro de version (`GameLauncher-windows-x64-setup.exe`, etc.).
  - **Mises à jour** : `latest.json` publié avec la version `1.6.0` et les signatures Tauri pour `windows-x86_64`, `linux-x86_64`, `darwin-aarch64` et `darwin-x86_64`.
