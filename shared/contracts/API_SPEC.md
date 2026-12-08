# GameLauncher — Contrat d'Interface API & SignalR Verrouillé (`API_SPEC.md`)

> **Document historique (prototype C#/PostgreSQL).** L'API réellement servie est décrite dans
> `docs/ARCHITECTURE.md` et implémentée dans `src/server/platformRouter.ts` (Express, port 3000).
> Les ports 5080 et le hub SignalR ci-dessous ne concernent pas l'application actuelle.

Ce contrat fait foi entre `backend/` (ASP.NET Core 10), `apps/web/` (React + TypeScript) et `apps/desktop/` (Tauri 2 + Rust).

## 1. Configuration Réseau & Enveloppe JSON
- **Base URL API (dev)** : `http://localhost:5080`
- **Hub SignalR** : `http://localhost:5080/hubs/launcher` (authentification JWT via `?access_token=<jwt>` ou header `Authorization: Bearer <jwt>`)
- **OpenAPI** : `http://localhost:5080/openapi/v1.json` (et interface interactive sur `/swagger` ou `/scalar/v1`)
- **Enveloppe standard pour toutes les routes JSON** :
  ```json
  {
    "success": true,
    "data": { ... },
    "message": "Optionnel",
    "errors": []
  }
  ```
- **Routes binaires / fichiers statiques** (hors enveloppe JSON, streaming direct avec `Accept-Ranges: bytes`) :
  - `GET /api/builds/{buildId}/download` (en-tête `X-Checksum-Sha256` exposé via CORS)
  - `GET /api/builds/web-play/{gameSlug}/{*filePath}` (sert `index.html`, `.js`, `.css`, assets des jeux `WebRuntime`)
  - `GET /api/uploads/files/{*key}`

## 2. Comptes de Démonstration Pré-initialisés (Seeder Développement)
*(Clairements identifiés comme comptes de développement conformément à la Règle 3)*
- **Superadministrateur** : `superadmin` / `superadmin@gamelauncher.local` / `Admin!Game2026#`
- **Administrateur** : `admin` / `admin@gamelauncher.local` / `Admin!Game2026#`
- **Modérateur** : `moderator` / `mod@gamelauncher.local` / `Mod!Game2026#`
- **Développeur** : `studio_nova` / `dev@gamelauncher.local` / `Dev!Game2026#`
- **Membre** : `player_one` / `player@gamelauncher.local` / `Player!Game2026#`

## 3. Illustrations de Couverture Générées (`apps/web/public/assets/covers/`)
- `/assets/covers/nebula-vanguard.png` — *Nebula Vanguard [DÉMO]* (HTML5 Canvas Space Shooter, jouable Web & Desktop)
- `/assets/covers/cybergrid-protocol.png` — *CyberGrid Protocol [DÉMO]* (TypeScript/Canvas Tactical Arcade Puzzle, jouable Web & Desktop)
- `/assets/covers/void-drift-3d.png` — *Void Drift 3D [DÉMO]* (WebGL/3D Tunnel Runner, jouable Web & Desktop)
- `/assets/covers/iron-citadel.png` — *Iron Citadel Tactics [DÉMO]* (Build Desktop Windows x64 `.NET` + Web, démonstration téléchargement/installation/vérification SHA-256/lancement natif)
- `/assets/covers/hero-banner.png` — Bannière héroïque de l'accueil
- `/assets/covers/logo-mark.png` — Emblème GameLauncher

## 4. Routes REST Obligatoires (16 groupes)

### 4.1 `/api/auth`
- `POST /api/auth/register` (`RegisterRequestDto` -> `AuthResponseDto`)
- `POST /api/auth/login` (`LoginRequestDto` -> `AuthResponseDto`)
- `POST /api/auth/refresh` (`{ refreshToken }` -> `AuthResponseDto`)
- `POST /api/auth/logout` (`{ sessionId? }` -> `boolean`)
- `GET /api/auth/me` (-> `AuthUserDto`)
- `POST /api/auth/confirm-email` (`{ userId, token }` -> `boolean`)
- `POST /api/auth/forgot-password` (`{ email }` -> `{ resetTokenPreview?: string }`)
- `POST /api/auth/reset-password` (`{ email, token, newPassword }` -> `boolean`)
- `POST /api/auth/change-password` (`{ currentPassword, newPassword }` -> `boolean`)
- `GET /api/auth/sessions` (-> `UserSessionDto[]`)
- `DELETE /api/auth/sessions/{sessionId}` (-> `boolean`)

### 4.2 `/api/users`
- `GET /api/users/profile/{userName}` (-> `PublicProfileDto`)
- `PUT /api/users/me/profile` (`{ displayName, bio?, avatarUrl? }` -> `AuthUserDto`)
- `GET /api/users/leaderboard` (-> classement communautaire dynamique)

### 4.3 `/api/roles` & `/api/permissions`
- `GET /api/roles`
- `PUT /api/roles/{roleName}/permissions` (`{ permissions: string[] }`)
- `GET /api/permissions`
- `POST /api/permissions/assign-user` (`{ userId, permissions: string[] }`)

### 4.4 `/api/categories`
- `GET /api/categories` (-> `CategoryDto[]`)
- `POST /api/categories` (`{ name, description, iconName }` -> `CategoryDto`)
- `PUT /api/categories/{id}` (`{ name, description, iconName }` -> `CategoryDto`)
- `DELETE /api/categories/{id}` (-> `boolean`)

### 4.5 `/api/games`
- `GET /api/games?search=&category=&platform=&runtime=&language=&sort=popular|newest|rating|title&page=1&pageSize=12` (-> `PagedResult<GameSummaryDto>`)
- `GET /api/games/featured` (-> `GameSummaryDto[]`)
- `GET /api/games/recommended` (-> `GameSummaryDto[]`)
- `GET /api/games/recently-launched` (-> `GameSummaryDto[]`)
- `GET /api/games/{idOrSlug}` (-> `GameDetailDto`)
- `POST /api/games` (Création fiche développeur/admin -> `GameDetailDto`)
- `PUT /api/games/{id}` (-> `GameDetailDto`)
- `DELETE /api/games/{id}` (-> `boolean`)
- `POST /api/games/{id}/launch` (`{ platform, runtime, environment: 'web' | 'desktop', durationSeconds? }` -> `{ launchId, allowed, webLaunchUrl?, buildId?, message? }`)

### 4.6 `/api/versions` & `/api/builds`
- `GET /api/versions/game/{gameId}` (-> `GameVersionDto[]`)
- `POST /api/versions/game/{gameId}` (`{ versionNumber, changelog, manifestJson? }` -> `GameVersionDto`)
- `POST /api/versions/{versionId}/submit` (Validation manifeste + sécurité -> passage à `PendingReview` -> `GameVersionDto`)
- `POST /api/versions/{versionId}/publish` (Admin ou version `Approved` -> passage à `Published` -> `GameVersionDto`)
- `GET /api/builds/version/{versionId}` (-> `GameBuildDto[]`)
- `POST /api/builds/version/{versionId}/upload` (`multipart/form-data`: `file`, `platform`, `architecture`, `runtime`, `entryPoint` -> scan anti-Zip-Slip, calcul SHA-256, stockage S3 -> `GameBuildDto`)
- `GET /api/builds/{buildId}/download` (Flux binaire S3 avec support HTTP `Range` + header `X-Checksum-Sha256`)
- `GET /api/builds/{buildId}/manifest` (-> `GameManifest`)
- `GET /api/builds/web-play/{gameSlug}/{*filePath}` (Exécution `WebRuntime` isolée)

### 4.7 `/api/uploads`
- `POST /api/uploads/image` (`multipart/form-data`: `file`, `folder` -> vérification magic bytes PNG/JPEG/WEBP, taille max 10 Mo, envoi S3 -> `{ url, key, sha256, sizeBytes }`)
- `GET /api/uploads/files/{*key}`

### 4.8 `/api/developers`
- `GET /api/developers` (-> `DeveloperProfileDto[]`)
- `GET /api/developers/{slug}` (-> `{ profile: DeveloperProfileDto, games: GameSummaryDto[] }`)
- `POST /api/developers/become-developer` (`{ studioName, bio, websiteUrl? }` -> `DeveloperProfileDto`)
- `GET /api/developers/me/games` (-> `GameDetailDto[]`)

### 4.9 `/api/favorites`, `/api/reviews`, `/api/installations`, `/api/notifications`, `/api/integrations`
- `GET /api/favorites`, `POST /api/favorites/{gameId}`, `DELETE /api/favorites/{gameId}`
- `GET /api/reviews/game/{gameId}`, `POST /api/reviews/game/{gameId}`, `POST /api/reviews/{reviewId}/comments`, `DELETE /api/reviews/{reviewId}`, `POST /api/reviews/reports`
- `GET /api/installations`, `POST /api/installations/sync`, `DELETE /api/installations/{gameId}`, `GET /api/installations/check-updates`
- `GET /api/notifications`, `PUT /api/notifications/{id}/read`, `PUT /api/notifications/read-all`
- `GET /api/integrations`, `PUT /api/integrations/{providerKey}/toggle`, `POST /api/integrations/{providerKey}/sync`

### 4.10 `/api/admin`
- `GET /api/admin/dashboard` (-> `AdminDashboardStatsDto`)
- `GET /api/admin/users` (-> `AuthUserDto[]`)
- `POST /api/admin/users` (`{ userName, email, temporaryPassword?, role, allowedGameIds?, isActive? }` -> `{ user, generatedTemporaryPassword }`)
- `PUT /api/admin/users/{id}/status` (`{ isActive }`)
- `PUT /api/admin/users/{id}/role` (`{ role, permissions? }`)
- `POST /api/admin/users/{id}/reset-access` (-> `{ temporaryPassword }`)
- `GET /api/admin/publications/pending`
- `POST /api/admin/publications/{versionId}/approve` (`{ notes?, publishImmediately? }`)
- `POST /api/admin/publications/{versionId}/reject` (`{ reason }`)
- `POST /api/admin/games/quick-create` (Ajout d'un jeu en quelques clics par l'admin !)
- `GET /api/admin/reports`, `PUT /api/admin/reports/{id}/resolve`
- `GET /api/admin/storage`
- `GET /api/admin/audit-logs`
- `GET /api/admin/settings`, `PUT /api/admin/settings`

## 5. Événements Temps Réel SignalR (`/hubs/launcher`)
- `ReceiveNotification` (`NotificationDto`)
- `PublicationStatusChanged` (`{ gameId, versionId, status, message }`)
- `CatalogUpdated` (`{ gameId, action }`)
