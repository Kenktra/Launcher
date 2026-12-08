# Guide utilisateur, studio & administrateur — GameLauncher

## 1. Accéder au launcher

1. Ouvrir **`/welcome`** pour la présentation publique, ou directement **`/launcher`**.
2. La page `/launcher` détecte l'appareil :
   - **Ordinateur** : « Ouvrir le launcher web » immédiatement ; si un installateur publié existe pour
     Windows, macOS ou Linux, le téléchargement devient l'action principale.
   - **Mobile / tablette** : ouverture de la version web et instructions pour ajouter un raccourci à
     l'écran d'accueil.
   - **Client Tauri déjà ouvert** : entrée directe dans la bibliothèque.
3. Créer un compte (`/register`) ou se connecter (`/login`). Le même compte sert au web et au client
   de bureau.
4. Avant d'exécuter un installateur, vérifier la taille et l'empreinte SHA-256 affichées sur la page.

Si aucun installateur n'est publié, la page l'indique clairement et renvoie vers le guide de
compilation : aucun binaire fictif n'est proposé.

## 2. Parcours joueur

- **Découvrir** (`/discover`) : catalogue public, recherche par titre/studio/moteur, filtres
  catégorie/plateforme/runtime et tri. Seuls les jeux réellement publiés apparaissent.
- **Bibliothèque** (`/library`) : catégories intelligentes, collections personnelles et modes
  d'affichage.
- **Fiche jeu** (`/games/:slug`) : description, captures, versions et lancement web si disponible.
- **Profil** (`/profile`, `/u/:username`) : nom, bio, avatar par URL, statistiques, temps de jeu,
  sessions, favoris, badges, XP, Easter Eggs et collections.
- **Centre de téléchargements** (`/downloads`) et **Jeux installés** (`/installed`) : suivi des
  téléchargements de démonstration, vérification SHA-256 et lancement.
- **Paramètres** (`/settings`) : thème Liquid Glass, sessions et intégrations.

## 3. Créer un studio et publier un jeu

1. Se connecter puis ouvrir **`/studio`**.
2. Créer le studio (nom, description, logo, bannière, liens) et inviter les membres.
3. Attribuer les rôles internes : Propriétaire, Responsable, Développeur, Designer, Testeur,
   Collaborateur. Ces rôles ne donnent aucun pouvoir administratif global.
4. Créer un projet puis ouvrir l'assistant **`/studio/projects/:id/publish`** :
   - **1. Informations** : titre, descriptions, genre, catégorie, visuels.
   - **2. Fichiers** : bundle web ou archive, plateforme, runtime, point d'entrée.
   - **3. Configuration** : plateformes compatibles, prérequis, URL de lancement web, version.
   - **4. Présentation** : captures, bande-annonce.
   - **5. Vérification** : checklist serveur (aucun fichier exécuté).
   - **6. Soumission** : message facultatif au vérificateur.
   - **7. Suivi** : statut, version publique et historique de la revue.
5. La sauvegarde du brouillon est automatique. Une fois publié, créer une **nouvelle version** pour
   toute mise à jour : la version publique reste en ligne pendant la vérification.

Aucun jeu ne devient public sans décision explicite du Super Admin. Un refus ou une demande de
modifications laisse le dossier privé et permet de le corriger.

## 4. Administration

- **`/superadmin-bootstrap`** : initialisation unique du compte `Kenktra_7003` avec le jeton de
  bootstrap.
- **`/admin`** : tableau de bord, utilisateurs, sessions, rôles/permissions, studios, signalements,
  stockage, audit et file **Publication Review**.
- Seul le Super Admin attribue les rôles privilégiés et prend les décisions de publication.
- Le Gestionnaire de publication peut consulter la file et les dossiers autorisés, sans décider.
- Les paramètres de plateforme sont persistants et réservés à la permission `platform.settings`.

## 5. Règles à connaître

- Un seul Super Admin : `Kenktra_7003`, non supprimable, non désactivable, non rétrogradable.
- Les brouillons et fichiers en revue ne sont jamais publics, même pour un administrateur global.
- Les fichiers sont contrôlés structurellement et par SHA-256 ; aucun antivirus n'est disponible.
- Le serveur n'exécute jamais un fichier soumis ni un installateur téléchargé.
