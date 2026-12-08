# Guide Utilisateur, Développeur & Administrateur — GameLauncher (`USER_GUIDE.md`)

> **Note de mise à jour (8 décembre 2026)** — Ce document décrit le prototype historique
> ASP.NET Core/PostgreSQL/Tauri. Le système actuellement exécuté est le serveur Node/Express
> `server.ts` avec un store JSON local, décrit dans `README.md`, `docs/ARCHITECTURE.md` et
> `docs/INSTALLATION.md`. Les références à PostgreSQL, MinIO/S3, Identity/PBKDF2 et aux
> installateurs desktop ne s'appliquent pas à l'application livrée.


## 1. Parcours Joueur (Web & Desktop)
1. **Créer un compte partagé** : rendez-vous sur **Inscription** (`/register`), choisissez votre nom d'utilisateur, votre e-mail et votre mot de passe. Ce même compte fonctionne instantanément sur l'application **Web** et sur l'application **Desktop**.
2. **Explorer la bibliothèque** : utilisez la recherche, les filtres (catégorie, plateforme, runtime, langage) et le tri dans **Bibliothèque** (`/library`). Ajoutez vos titres préférés en **Favoris**.
3. **Jouer sur le Web (`WebRuntime`)** : ouvrez la fiche d'un jeu compatible Web et cliquez sur **Lancer dans le navigateur**. Le jeu démarre immédiatement dans le lecteur isolé plein écran et votre historique est enregistré.
4. **Télécharger, Installer et Jouer sur Desktop** :
   - Sur l'application Desktop, cliquez sur **Installer** depuis la fiche d'un jeu.
   - Suivez la progression dans **Téléchargements** (`/downloads`) : vous pouvez **Mettre en pause**, **Reprendre** ou **Annuler** à tout moment.
   - Une fois l'empreinte `SHA-256` vérifiée et les fichiers extraits, retrouvez le jeu dans **Jeux installés** (`/installed`).
   - Au tout premier lancement d'un binaire tiers, confirmez l'invite de sécurité affichant l'empreinte vérifiée. Vous pouvez également **Vérifier / Réparer** ou **Désinstaller** le jeu en un clic.
5. **Communauté & Sécurité du compte** : publiez des avis notés, commentez, consultez les classements dans **Communauté** (`/community`), personnalisez le thème visuel et révoquez vos sessions ouvertes dans **Paramètres** (`/settings`).

## 2. Parcours Développeur (Publier un Jeu)
1. Activez votre studio depuis **Profil** ou **Espace Développeur** (`/developer`).
2. Créez la fiche du jeu (titre, description, catégorie, langage, moteur) et importez sa couverture et ses captures.
3. Créez une nouvelle version SemVer (`1.0.0`) et importez votre archive `.zip` accompagnée de son `game.manifest.json` (ou configurée via l'assistant).
4. Le serveur valide automatiquement le manifeste, contrôle l'absence de chemins malveillants et calcule l'empreinte `SHA-256` dans le stockage objet S3.
5. Cliquez sur **Soumettre en modération** (`PendingReview`). Vous recevez une notification en temps réel dès qu'un modérateur approuve ou commente votre soumission.

## 3. Parcours Administrateur (`/admin`)
- **Ajout rapide d'un jeu en quelques clics** : section **Jeux** -> **Ajout rapide**, renseignez les informations essentielles pour publier immédiatement un jeu officiel.
- **Création rapide d'utilisateur** : section **Utilisateurs** -> **Nouvel utilisateur**, définissez le rôle (`Membre`, `Développeur`, `Modérateur`, `Administrateur`), générez un mot de passe temporaire et restreignez/autorisez les accès si souhaité.
- **Modération & Exploitation** : approuvez ou refusez avec motif les **Publications en attente**, traitez les **Signalements**, inspectez l'état du **Stockage S3**, activez/désactivez les **Intégrations** externes et consultez le **Journal d'activité** complet.
