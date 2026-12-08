# Architecture — GameLauncher

## Vue d'ensemble

GameLauncher est une application **React 19 + TypeScript + Vite** servie par un serveur
**Node.js/Express** (`server.ts`). L'API et le frontend partagent le même processus et le même
origin, ce qui simplifie l'authentification par jeton et le téléchargement des builds.

```mermaid
flowchart TD
    Browser["Navigateur (React 19, Tailwind 4, Zustand)"] -->|HTTPS / JSON| Express["server.ts — Express"]
    Express --> Legacy["Surface legacy (démo, développement uniquement)"]
    Express --> Platform["platformRouter.ts — auth, RBAC, studios, publication"]
    Platform --> Store["platformStore.ts — source de vérité"]
    Store --> JSON[("platform-store.json (écriture atomique)")]
    Store --> Uploads[("uploads/<projectId>/ (builds)")]
    Platform --> Public["/api/public/games — catalogue publié uniquement"]
    Legacy --> Public
```

## Organisation réelle du dépôt

| Chemin | Rôle |
|---|---|
| `server.ts` | Serveur Express, middleware Vite, API catalogue historique, montage de la plateforme |
| `src/server/platformRouter.ts` | Routes `/api/auth`, `/api/admin`, `/api/studios`, `/api/studio`, publication, uploads, téléchargements, routes publiques |
| `src/server/platformStore.ts` | Modèle persistant, rôles/permissions, sessions, hachage scrypt, audit, rate limiting, transitions |
| `src/pages`, `src/components` | Interface Liquid Glass : landing, auth, profil, studios, DISCOVER, assistant de publication, console Super Admin |
| `src/api` | Client HTTP, rafraîchissement de session, téléchargements authentifiés |
| `src/stores` | État client (auth, thèmes, notifications, écosystème) |
| `shared/contracts`, `shared/types` | Types partagés frontend/backend |
| `tests/platform-api.test.ts` | Tests HTTP des comptes, rôles, studios et du workflow de publication |
| `tests/legacy-admin-guards.test.ts` | Vérifie que les anciennes routes admin exigent une authentification |
| `apps/desktop` | Prototype Tauri historique, non utilisé par le serveur |
| `backend/` | Prototype C# historique, non utilisé par le serveur |

## Modèle de sécurité

1. **Authentification** : login par nom d'utilisateur, mot de passe haché avec `scrypt` et sel
   aléatoire ; jetons d'accès courts et refresh tokens stockés hachés côté serveur ; révocation de
   toutes les sessions d'un compte lors d'un changement de rôle ou d'un reset d'accès.
2. **Autorisation** : chaque route sensible appelle `requireAuth`, `requirePermission` ou
   `requireSuperAdmin` côté serveur. L'interface ne fait que refléter ces règles ; masquer un bouton
   n'est jamais la protection.
3. **Super Admin unique** : compte réservé `Kenktra_7003`, protégé contre suppression, désactivation,
   rétrogradation, reset par un tiers et création d'un second Super Admin. Bootstrap par jeton à
   usage unique consommé après initialisation.
4. **Rôles globaux vs rôles de studio** : les rôles globaux (Super Admin, Administrator, Moderator,
   Publication Manager, Developer, Member) sont gérés par le Super Admin. Les rôles internes
   (Owner, Manager, Developer, Designer, Tester, Collaborator) ne donnent aucun pouvoir global.
5. **Décisions de publication** : seul le Super Admin peut approuver, refuser, demander des
   modifications, publier, suspendre ou archiver. Le Gestionnaire de publication peut consulter la
   file et télécharger les dossiers en revue, sans décider.
6. **Intégrité du dossier examiné** : une version n'est modifiable qu'à l'état `Draft`. À
   l'approbation, une empreinte du dossier (métadonnées + fichiers + SHA-256) est figée ; la
   publication refuse tout dossier qui aurait changé depuis. Les métadonnées publiques sont
   snapshotées à la publication, donc un brouillon de mise à jour ne fuit pas avant validation.
7. **Builds publics** : seuls les fichiers de la version `publishedVersionId` sont téléchargeables
   sans session. Les fichiers en revue exigent un jeton et un droit de revue ou d'appartenance au
   studio.
8. **Fichiers** : taille limitée, extensions autorisées/bloquées, lecture des magic bytes, SHA-256
   calculé côté serveur, nom stocké aléatoire, aucun exécutable lancé, antivirus indisponible signalé
   comme tel.
9. **Audit** : actions sensibles (bootstrap, rôles, studios, décisions, publication, suspensions)
   journalisées avec acteur, cible, états avant/après, date et IP.

## Workflow de publication

```text
Draft → Preparing → PendingReview → Approved → Scheduled → Published
                         │             │
                         ├→ ChangesRequested → Draft (resoumission)
                         └→ Rejected → Draft (correction)
Published → Suspended / Archived
```

- `POST /api/studio/projects/:id/versions` crée une nouvelle version sans toucher à la version
  publique.
- La version publique reste visible pendant la revue d'une mise à jour.
- `POST /api/admin/publications/:id/approve|reject|request-changes` : décision Super Admin.
- `POST /api/admin/publications/:id/publish` : revalide checklist et empreinte, puis publie et fige
  le snapshot public.
- Le catalogue public n'expose que les projets avec `publishedVersionId` et un statut non suspendu
  ou archivé.

## Thèmes

Le moteur Liquid Glass expose huit palettes (Silver Mist clair, Arctic Cyan, Crimson, Turquoise
Abyss, Champagne Gold, Amethyst, Obsidian, Emerald) via des variables CSS appliquées sur
`document.documentElement`. Silver Mist est la direction de référence : canvas argenté clair,
surfaces blanches translucides, bordures spéculaires et ombres naturelles. Les autres palettes
conservent leur identité sombre ou colorée.
