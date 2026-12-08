# Installation & exploitation — GameLauncher

Ce document décrit le serveur exécuté par ce dépôt : `server.ts` (Node.js + Express + middleware
Vite), qui héberge l'API et l'application React. Le prototype C# a été retiré ; le client Tauri de
`apps/desktop/` est optionnel.

## Prérequis

- Node.js 20 ou supérieur.
- Bun (recommandé, fichier `bun.lock`) ou npm.
- Aucun service PostgreSQL/MinIO n'est requis : la persistance est un fichier JSON atomique local.

## Démarrage local

```bash
bun install --frozen-lockfile
bunx tsx server.ts
```

L'application écoute sur `http://localhost:3000` (ou `PORT`). En développement, Vite est monté en
middleware : les modifications frontend sont rechargées à chaud. En production
(`NODE_ENV=production`), le serveur sert le dossier `dist/` généré par `bunx vite build`.

Sous Windows, `LANCER.bat` vérifie Node.js, installe les dépendances si nécessaire, démarre le
serveur et ouvre `/launcher`.

### Variables d'environnement utiles

| Variable | Rôle |
|---|---|
| `PORT` | Port HTTP (défaut `3000`) |
| `PLATFORM_DATA_DIR` | Répertoire de persistance (défaut `data/`) |
| `LAUNCHER_RELEASES_DIR` | Dossier des installateurs (défaut `public/releases/`) |
| `SUPER_ADMIN_BOOTSTRAP_TOKEN` | Jeton d'initialisation du Super Admin (sinon généré au démarrage) |
| `SEED_DEMO_ACCOUNTS` | `false` pour désactiver les comptes de démonstration |
| `NODE_ENV` | `production` désactive les seeds de démonstration |

`.env` est chargé au démarrage par `dotenv`. Aucun secret ne doit être commité. Le jeton de bootstrap
généré est écrit dans `data/superadmin-bootstrap-token.txt` avec des permissions restreintes et
affiché une seule fois dans les logs.

## Initialisation du Super Admin

1. Démarrer le serveur et récupérer le jeton de bootstrap (variable `SUPER_ADMIN_BOOTSTRAP_TOKEN`
   ou fichier `data/superadmin-bootstrap-token.txt`).
2. Ouvrir `/superadmin-bootstrap`.
3. Saisir le jeton, puis le mot de passe définitif de `Kenktra_7003` (12 caractères minimum avec
   majuscule, minuscule, chiffre et symbole).
4. Le jeton est consommé et l'initialisation ne peut plus être rejouée. Aucun mot de passe par défaut
   n'existe dans le code.

Le compte `Kenktra_7003` est l'unique Super Admin : il ne peut être ni supprimé, ni désactivé, ni
rétrogradé, et aucun second Super Admin ne peut être créé.

## Comptes de démonstration

Ils ne sont créés que hors production et si `SEED_DEMO_ACCOUNTS` n'est pas `false` :

| Compte | Mot de passe | Rôle |
|---|---|---|
| `admin` | `Admin!Game2026#` | Administrator |
| `moderator` | `Mod!Game2026#` | Moderator |
| `publication` | `Pub!Game2026#` | Publication Manager |
| `studio_nova` | `Dev!Game2026#` | Developer |
| `player_one` | `Player!Game2026#` | Member |

Ces identifiants sont publics et réservés au développement local. Ils ne doivent jamais être activés
sur une instance exposée.

## Accès au launcher et installateurs

La page `/launcher` est le point d'entrée public : elle détecte l'appareil et propose l'ouverture
web, mobile ou le téléchargement d'un installateur réellement publié.

Pour publier un client de bureau :

1. Compiler le client Tauri (`cd apps/desktop && npm install && npm run build`).
2. Signer les paquets produits.
3. Les déposer dans `public/releases/` avec la convention :
   `GameLauncher-<version>-<windows|macos|linux>-<x64|arm64|universal>.<ext>`.
4. Vérifier `/api/public/launcher` : le serveur calcule taille et SHA-256 et expose les liens.

Le dossier `public/releases/` est ignoré par Git, sauf son `.gitkeep`. Si aucun installateur n'est
présent, la page l'indique et renvoie vers le guide de compilation : aucun binaire fictif n'est
proposé.

## Vérifications

```bash
npx tsc --noEmit
bunx vite build
npm run test:api
npm run test:ui
```

Les tests créent leurs propres données temporaires (`PLATFORM_DATA_DIR`, `LAUNCHER_RELEASES_DIR`),
désactivent les seeds et utilisent un jeton de bootstrap de test. Ils ne touchent pas la base locale
de développement.

## Persistance & sauvegarde

Toutes les données de plateforme (utilisateurs, studios, projets, versions, audit, notifications)
sont dans `${PLATFORM_DATA_DIR}/platform-store.json`, écrit atomiquement. Les fichiers de builds sont
dans `${PLATFORM_DATA_DIR}/uploads/<projectId>/`. Pour sauvegarder, arrêter le serveur puis copier
ces deux emplacements ; pour restaurer, les remettre en place avant le redémarrage. `data/` est
ignoré par Git.

## Limites connues

- Pas d'antivirus : les fichiers soumis sont contrôlés (taille, extension, magic bytes, SHA-256) mais
  aucun moteur antivirus n'est disponible dans cet environnement. L'interface l'indique comme
  « non disponible » et ne prétend jamais qu'un fichier est sûr.
- Aucun exécutable soumis n'est lancé par le serveur ni par le tableau de bord.
- Aucun installateur de bureau n'est livré dans le dépôt : le parcours web est toujours disponible.
- Le catalogue de démonstration et les comptes de démonstration ne doivent pas être exposés en
  production (`NODE_ENV=production`, `SEED_DEMO_ACCOUNTS=false`).
