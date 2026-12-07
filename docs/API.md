# Documentation de l'API REST & Temps Réel SignalR — GameLauncher (`API.md`)

## 1. Conventions Générales
- **URL de base (développement)** : `http://localhost:5080`
- **Spécification OpenAPI 3** : `GET /openapi/v1.json` (interface interactive disponible en développement sur `/swagger`)
- **Authentification** : `Authorization: Bearer <accessToken>` (JWT signé HMAC-SHA256 à durée courte + rotation/révocation via `UserSessions`).
- **Format de réponse standard (`ApiEnvelope<T>`)** :
  ```json
  {
    "success": true,
    "data": {},
    "message": "Opération réussie",
    "errors": []
  }
  ```
- **Codes HTTP** : `200 OK`, `201 Created`, `206 Partial Content` (téléchargement HTTP Range), `400 Bad Request` (validation), `401 Unauthorized`, `403 Forbidden` (permission manquante), `404 Not Found`, `409 Conflict`, `429 Too Many Requests` (limitation anti-brute-force).

## 2. Synthèse des 16 Groupes de Routes par Domaine

| Domaine | Préfixe | Endpoints principaux | Protection |
|---|---|---|---|
| **Authentification** | `/api/auth` | `POST /register`, `POST /login`, `POST /refresh`, `POST /logout`, `GET /me`, `POST /confirm-email`, `POST /forgot-password`, `POST /reset-password`, `POST /change-password`, `GET /sessions`, `DELETE /sessions/{id}` | Public + Rate Limit / JWT |
| **Utilisateurs** | `/api/users` | `GET /profile/{userName}`, `PUT /me/profile`, `GET /leaderboard` | Public (lecture) / JWT |
| **Rôles** | `/api/roles` | `GET /`, `PUT /{roleName}/permissions` | Permission `admin.roles.manage` |
| **Permissions** | `/api/permissions` | `GET /`, `POST /assign-user` | Permission `admin.permissions.manage` |
| **Jeux** | `/api/games` | `GET /` (recherche, filtres, tri, pagination), `GET /featured`, `GET /recommended`, `GET /recently-launched`, `GET /{idOrSlug}`, `POST /`, `PUT /{id}`, `DELETE /{id}`, `POST /{id}/launch` | Public (catalogue publié) / Développeur / Admin |
| **Catégories** | `/api/categories` | `GET /`, `POST /`, `PUT /{id}`, `DELETE /{id}` | Public (lecture) / `admin.categories.manage` |
| **Versions** | `/api/versions` | `GET /game/{gameId}`, `POST /game/{gameId}`, `POST /{versionId}/submit`, `POST /{versionId}/publish` | Propriétaire Développeur / Admin |
| **Builds & WebPlay** | `/api/builds` | `GET /version/{versionId}`, `POST /version/{versionId}/upload`, `GET /{buildId}/download` (`Range` + `X-Checksum-Sha256`), `GET /{buildId}/manifest`, `GET /web-play/{gameSlug}/{*filePath}` | Développeur (upload) / Membre / Public |
| **Uploads S3** | `/api/uploads` | `POST /image` (magic bytes PNG/JPEG/WEBP, max 10 Mo), `GET /files/{*key}` | JWT (upload) / Public (lecture média) |
| **Développeurs** | `/api/developers` | `GET /`, `GET /{slug}`, `POST /become-developer`, `GET /me/games` | Public / JWT |
| **Avis & Signalements** | `/api/reviews` | `GET /game/{gameId}`, `POST /game/{gameId}`, `POST /{reviewId}/comments`, `DELETE /{reviewId}`, `POST /reports` | Public (lecture) / JWT |
| **Favoris** | `/api/favorites` | `GET /`, `POST /{gameId}`, `DELETE /{gameId}` | JWT |
| **Installations** | `/api/installations` | `GET /`, `POST /sync`, `DELETE /{gameId}`, `GET /check-updates` | JWT |
| **Notifications** | `/api/notifications` | `GET /`, `PUT /{id}/read`, `PUT /read-all` | JWT |
| **Intégrations** | `/api/integrations` | `GET /`, `PUT /{providerKey}/toggle`, `POST /{providerKey}/sync` | JWT / `admin.integrations.manage` |
| **Administration** | `/api/admin` | `GET /dashboard`, `GET /users`, `POST /users`, `PUT /users/{id}/status`, `PUT /users/{id}/role`, `POST /users/{id}/reset-access`, `GET /publications/pending`, `POST /publications/{versionId}/approve`, `POST /publications/{versionId}/reject`, `POST /games/quick-create`, `GET /reports`, `PUT /reports/{id}/resolve`, `GET /storage`, `GET /audit-logs`, `GET /settings`, `PUT /settings` | Modérateur / Administrateur / SuperAdmin |

## 3. Hub Temps Réel SignalR (`/hubs/launcher`)
- **Connexion** : WebSocket sécurisé avec passage du JWT (`access_token`).
- **Événements poussés aux clients** :
  - `ReceiveNotification(NotificationDto)` : alerte instantanée (publication approuvée/refusée, bienvenue, modération).
  - `PublicationStatusChanged({ gameId, versionId, status, message })` : mise à jour immédiate de l'espace développeur et admin.
  - `CatalogUpdated({ gameId, action })` : rafraîchissement temps réel de la bibliothèque lors d'une nouvelle publication.
