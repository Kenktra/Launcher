# GameLauncher — plateforme gaming & launcher

Plateforme communautaire **Web** (et client **Desktop Tauri optionnel**) pour découvrir des jeux,
suivre sa progression, créer un studio et publier ses créations. Chaque jeu passe par une
vérification humaine du Super Admin avant d'apparaître dans le catalogue public.

Direction artistique : **Liquid Glass** (surfaces vitrées, reflets, bordures lumineuses, profondeur)
avec 8 palettes premium : Silver Mist, Arctic Cyan, Crimson, Turquoise Abyss, Champagne Gold,
Amethyst, Obsidian, Emerald.

## Ce qui est réellement opérationnel

Le serveur exécutable est **`server.ts` (Node.js + Express + Vite middleware)**. Il héberge l'API,
sert l'application React et l'inventaire des installateurs du client de bureau.

Le prototype C# (`backend/`, `runtimes/`, `infrastructure/`, solution Visual Studio) a été retiré :
il n'était pas exécuté par la plateforme. Le client Tauri de `apps/desktop/` reste optionnel ; aucun
installateur publié n'est versionné dans le dépôt.

### Accès au launcher selon l'appareil

La page publique **`/launcher`** détecte l'appareil et propose le bon point d'entrée :

- **Navigateur d'ordinateur** : ouverture immédiate du launcher web ; si un installateur publié est
  publié pour Windows, macOS ou Linux, il devient l'action principale.
- **Mobile / tablette** : ouverture de la version web, sans installateur natif, avec les instructions
  pour ajouter un raccourci à l'écran d'accueil.
- **Client Tauri déjà ouvert** : entrée directe dans la bibliothèque.

Les installateurs ne sont jamais inventés : le serveur scanne `public/releases/`, vérifie le nom,
la plateforme et le format, puis renvoie la taille et l'empreinte **SHA-256** calculées localement.
Le dossier est vide par défaut ; la page l'indique honnêtement et renvoie vers le guide de
compilation du client. Convention de fichier :

```
GameLauncher-<version>-<windows|macos|linux>-<x64|arm64|universal>.<exe|msi|dmg|pkg|AppImage|deb|rpm|zip>
```

### Comptes & sécurité

- Un seul Super Admin réservé : **`Kenktra_7003`**, jamais deux.
- Initialisation par **jeton de bootstrap à usage unique** (`SUPER_ADMIN_BOOTSTRAP_TOKEN` ou jeton
  généré au premier démarrage, fichier `0600` + log console).
- Aucun mot de passe par défaut pour ce compte ; hachage **scrypt**, jetons stockés hachés.
- Sessions révocables, refresh tokens, rate limiting (connexion, inscription, bootstrap),
  comptes désactivés refusés, récupération de compte par jeton.
- Rôles globaux + permissions contrôlés **côté serveur** à chaque route ; les rôles internes de
  studio sont un système distinct et ne donnent aucun pouvoir administratif global.
- Journal d'audit persistant des actions sensibles.

### Studios & publication

Création, fiche publique (`/studios`, `/studios/:slug`), espace de gestion (`/studio`) : informations,
logo/bannière, membres, rôles internes et projets. L'assistant de publication en 7 étapes
(`/studio/projects/:id/publish`) couvre informations, fichiers, configuration, présentation,
vérification, soumission et suivi. Sauvegarde automatique du brouillon, empreinte **SHA-256**
calculée côté serveur, extensions dangereuses bloquées, lecture des magic bytes, aucun exécution
de fichier soumis.

Workflow serveur : `Draft → Preparing → PendingReview → Approved → Published`, avec
`ChangesRequested`, `Rejected`, `Scheduled`, `Suspended`, `Archived`. La file **Publication Review**
du tableau de bord Super Admin permet approuver, refuser, demander des modifications, publier et
suspendre. Une mise à jour crée une nouvelle version : la version publique reste en ligne pendant
la vérification.

### Catalogue & profil

`DISCOVER` et `/api/games` lisent uniquement les projets de studios ayant une version publiée. Les
brouillons, soumissions et refus restent privés. Pagination, recherche, filtres
catégorie/plateforme/runtime/tri. Le profil joueur conserve statistiques, temps de jeu, sessions,
favoris, badges, XP, Easter Eggs et collections ; **MY UNIVERSE 3D a été supprimé**.

## Démarrage rapide

Prérequis : **Node.js 20+** et **Bun** (recommandé pour l'installation des dépendances).

```bash
bun install --frozen-lockfile
bunx tsx server.ts        # http://localhost:3000
```

Variables utiles :

| Variable | Rôle |
|---|---|
| `PORT` | Port HTTP (défaut `3000`) |
| `SUPER_ADMIN_BOOTSTRAP_TOKEN` | Jeton d'initialisation du Super Admin (sinon généré au démarrage) |
| `PLATFORM_DATA_DIR` | Répertoire de persistance (défaut `data/`) |
| `LAUNCHER_RELEASES_DIR` | Dossier des installateurs (défaut `public/releases/`) |
| `SEED_DEMO_ACCOUNTS` | `false` pour désactiver les comptes de démonstration hors production |
| `NODE_ENV` | `production` désactive les seeds de démonstration |

Première utilisation : ouvrir **`/superadmin-bootstrap`** avec le jeton affiché dans les logs
(ou fourni par le déploiement), puis choisir un mot de passe de 12 caractères minimum avec
majuscules, minuscules et chiffres. **`/welcome`** présente la plateforme et **`/launcher`** choisit
le mode d'accès adapté à l'appareil.

> Les comptes de démonstration (`admin`, `moderator`, `publication`, `studio_nova`, `player_one`)
> ne sont créés qu'en développement et uniquement si `SEED_DEMO_ACCOUNTS` n'est pas `false`.

## Vérifications

```bash
npx tsc --noEmit                 # typage strict
bunx vite build                  # build de production
npm run test:api                 # API, gardes legacy et inventaire des installateurs
npm run test:ui                  # navigation, recherche, publication, accès launcher, stores
```

Les tests d'intégration couvrent le bootstrap unique, l'interdiction d'un second Super Admin, la
protection du compte réservé, les rôles personnalisés, les studios et membres, le cycle complet de
publication, la mise à jour d'un jeu publié, le verrouillage d'une version approuvée, le périmètre du
Gestionnaire de publication, les signalements réels, les accès non autorisés, le journal d'audit,
l'inventaire des installateurs et le refus des traversées de dossier.

## Client de bureau

Le client Tauri 2 se trouve dans `apps/desktop/`. Il charge la même application que le serveur web.

```bash
cd apps/desktop
npm install
npm run dev          # démarre server.ts puis la fenêtre Tauri
npm run build        # produit les paquets natifs de la plateforme courante
```

Une fois les paquets vérifiés, déposez-les dans `public/releases/` avec la convention ci-dessus : la
page `/launcher` les détecte sans redéploiement du code. Le dossier et ses binaires sont ignorés par
Git.

## Structure

| Dossier | Contenu |
|---|---|
| `server.ts` | Serveur Express + Vite, API publique, installateurs, montage des routeurs |
| `src/server/launcherReleases.ts` | Inventaire et empreintes des installateurs de bureau |
| `src/server/` | Store persistant, routeur plateforme, routeur écosystème |
| `src/pages/LauncherAccessPage.tsx` | Parcours public d'ouverture / téléchargement selon l'appareil |
| `src/lib/device.ts` | Détection d'appareil partagée (desktop, mobile, tablette) |
| `src/pages/`, `src/components/` | Application React et composants Liquid Glass |
| `shared/contracts/` | Contrats TypeScript partagés |
| `tests/` | Tests d'intégration HTTP (`node:test`) |
| `src/__tests__/` | Tests UI (Vitest + Testing Library) |
| `apps/desktop/` | Client Tauri optionnel |
| `public/releases/` | Installateurs publiés (non versionnés) |
| `.agents/skills/` | 14 Skills vérifiés issus de la bibliothèque Google Drive |
| `docs/` | Architecture, sécurité, installation, guide utilisateur, audit des Skills |

## Documentation

- [Installation & démarrage](docs/INSTALLATION.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Sécurité](docs/SECURITY.md)
- [Guide utilisateur / studio / admin](docs/USER_GUIDE.md)
- [Audit de la bibliothèque de Skills](docs/SKILLS_LIBRARY_AUDIT.md)
- [Rapport des Skills installés et utilisés](docs/SKILLS_REPORT.md)
