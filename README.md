# GameLauncher — plateforme gaming & launcher

Plateforme communautaire **Web** (et conteneur Desktop Tauri optionnel) pour découvrir des jeux,
suivre sa progression, créer un studio et publier ses créations. Chaque jeu passe par une
vérification humaine du Super Admin avant d'apparaître dans le catalogue public.

Direction artistique : **Liquid Glass** (surfaces vitrées, reflets, bordures lumineuses, profondeur)
avec 8 palettes premium : Silver Mist, Arctic Cyan, Crimson, Turquoise Abyss, Champagne Gold,
Amethyst, Obsidian, Emerald.

## Ce qui est réellement opérationnel dans ce dépôt

Le serveur exécutable de la plateforme est **`server.ts` (Node.js + Express + Vite middleware)**.
Il héberge l'API et sert l'application React. Le projet C# `backend/` et le conteneur Tauri
`apps/desktop/` restent des prototypes/legacy : ils ne sont **pas** le backend utilisé par
l'application en développement et ne sont pas requis pour lancer la plateforme.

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

### Studios

Création, fiche publique (`/studios`, `/studios/:slug`), espace de gestion (`/studio`) :
informations, logo/bannière, membres, rôles internes (Propriétaire, Responsable, Développeur,
Designer, Testeur, Collaborateur), projets et brouillons.

### Publication de jeux

Assistant en 7 étapes (`/studio/projects/:id/publish`) : informations, fichiers, configuration,
présentation, vérification, soumission, suivi. Sauvegarde automatique du brouillon, adaptation
web/desktop, empreinte **SHA-256** calculée côté serveur, extensions dangereuses bloquées,
lecture des magic bytes, aucun exécution de fichier soumis.

Workflow serveur : `Draft → Preparing → PendingReview → Approved → Published`, avec
`ChangesRequested`, `Rejected`, `Scheduled`, `Suspended`, `Archived`. La file
**Publication Review** du tableau de bord Super Admin permet approuver, refuser, demander des
modifications, publier et suspendre. Une mise à jour crée une nouvelle version : la version
publique reste en ligne pendant la vérification.

### Catalogue

`DISCOVER` et `/api/games` lisent uniquement les projets de studios ayant une version publiée.
Les brouillons, soumissions et refus restent privés ; le catalogue de démonstration legacy n'est
exposé qu'en développement et la création rapide legacy est retirée. Pagination, recherche,
filtres catégorie/plateforme/runtime/tri.

### Profil joueur

Profil personnalisable (nom, bio, avatar par URL), statistiques globales et par jeu, temps de jeu,
historique de sessions, favoris, jeux récents, badges, XP/niveaux, Easter Eggs, collections et
récompenses. **MY UNIVERSE 3D a été supprimé** (monde, caméra, paysages et structures 3D) ;
les données statistiques existantes sont conservées.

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
| `PLATFORM_DATA_DIR` | Répertoire de persistance (défaut `backend/data`) |
| `SEED_DEMO_ACCOUNTS` | `false` pour désactiver les comptes de démonstration hors production |
| `NODE_ENV` | `production` désactive les seeds de démonstration |

Première utilisation : ouvrir **`/superadmin-bootstrap`** avec le jeton affiché dans les logs
(ou fourni par le déploiement), puis choisir un mot de passe de 12 caractères minimum avec
majuscules, minuscules et chiffres. La page `/welcome` est le point d'entrée public du launcher.

> Les comptes de démonstration (`admin`, `moderator`, `publication`, `studio_nova`, `player_one`)
> ne sont créés qu'en développement et uniquement si `SEED_DEMO_ACCOUNTS` n'est pas `false`.

## Vérifications

```bash
npx tsc --noEmit                              # typage strict
bunx vite build                               # build de production
bunx tsx --test tests/platform-api.test.ts tests/legacy-admin-guards.test.ts
npx vitest run                                # 11 tests UI (stores, RBAC, formulaires, cartes)
```

Les tests d'intégration couvrent le bootstrap unique, l'interdiction d'un second Super Admin,
la protection du compte réservé, les rôles personnalisés, les studios et membres, le cycle complet
de publication, la mise à jour d'un jeu publié, le verrouillage d'une version approuvée, le périmètre
du Gestionnaire de publication, les signalements réels, les accès non autorisés et le journal d'audit.

## Structure

| Dossier | Contenu |
|---|---|
| `server.ts` | Serveur Express + Vite, API legacy et montage des routes plateforme |
| `src/server/` | Store persistant, routeur plateforme, routeur écosystème |
| `src/pages/`, `src/components/` | Application React et composants Liquid Glass |
| `shared/contracts/` | Contrats TypeScript partagés |
| `tests/` | Tests d'intégration HTTP (`node:test`) |
| `.agents/skills/` | 14 Skills vérifiés issus de la bibliothèque Google Drive |
| `docs/` | Architecture, API, sécurité, installation, audit des Skills |
| `backend/`, `apps/desktop/`, `runtimes/` | Prototypes C# / Tauri / runtimes legacy |

## Documentation

- [Audit de la bibliothèque de Skills](docs/SKILLS_LIBRARY_AUDIT.md)
- [Rapport des Skills installés et utilisés](docs/SKILLS_REPORT.md)
- [Installation & démarrage](docs/INSTALLATION.md)
- [Architecture](docs/ARCHITECTURE.md) · [Sécurité](docs/SECURITY.md) · [API](docs/API.md)
- [Guide utilisateur / studio / admin](docs/USER_GUIDE.md)
