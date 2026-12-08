# Modèle de Base de Données PostgreSQL — GameLauncher (`DATABASE.md`)

> **Note de mise à jour (8 décembre 2026)** — Ce document décrit le prototype historique
> ASP.NET Core/PostgreSQL/Tauri. Le système actuellement exécuté est le serveur Node/Express
> `server.ts` avec un store JSON local, décrit dans `README.md`, `docs/ARCHITECTURE.md` et
> `docs/INSTALLATION.md`. Les références à PostgreSQL, MinIO/S3, Identity/PBKDF2 et aux
> installateurs desktop ne s'appliquent pas à l'application livrée.


## 1. Principes de Modélisation
- **SGBD** : PostgreSQL 17 (`Npgsql.EntityFrameworkCore.PostgreSQL`).
- **ORM & Migrations** : Entity Framework Core 10 (migrations versionnées dans `backend/GameLauncher.Infrastructure/Migrations/`).
- **Séparation stricte Métadonnées / Binaires** : aucune archive `.zip` ni image binaire n'est stockée en BYTEA dans PostgreSQL ; seules les clés d'objets S3, tailles en octets, types MIME et empreintes `SHA-256` sont persistées en base.

## 2. Diagramme Entité-Relation (23+ Entités Métier)

```mermaid
erDiagram
    Users ||--o| UserProfiles : "1:1 profile"
    Users ||--o| DeveloperProfiles : "1:0..1 studio"
    Users ||--o{ UserRoles : "possède"
    Roles ||--o{ UserRoles : "attribué à"
    Roles ||--o{ RolePermissions : "accorde"
    Permissions ||--o{ RolePermissions : "lié à"
    Users ||--o{ UserSessions : "sessions actives"
    DeveloperProfiles ||--o{ Games : "publie"
    Games ||--o{ GameCategoryLinks : "classé dans"
    GameCategories ||--o{ GameCategoryLinks : "regroupe"
    Games ||--o{ GameVersions : "versions"
    GameVersions ||--o| GameManifests : "manifeste validé"
    GameVersions ||--o{ GameBuilds : "builds par OS/Arch"
    GameBuilds ||--o{ GameFiles : "fichiers & SHA-256"
    Games ||--o{ GameReviews : "avis"
    Users ||--o{ GameReviews : "rédige"
    Users ||--o{ GameFavorites : "favoris"
    Games ||--o{ GameFavorites : "mis en favori"
    Users ||--o{ GameInstallations : "installations Desktop"
    Games ||--o{ GameInstallations : "installé"
    Users ||--o{ GameLaunchHistory : "historique de jeu"
    Games ||--o{ GameLaunchHistory : "lancé"
    Users ||--o{ Notifications : "reçoit"
    Users ||--o{ Reports : "signale"
    Users ||--o{ AuditLogs : "journalisé"
```

## 3. Catalogue des Tables

| Table | Responsabilité principale | Contraintes & Index clés |
|---|---|---|
| `Users` (`AspNetUsers`) | Comptes partagés Web & Desktop, statut actif, lockout | `UNIQUE(NormalizedUserName)`, `UNIQUE(NormalizedEmail)` |
| `Roles` (`AspNetRoles`) | Les 6 rôles (`Visitor` à `SuperAdmin`) | `UNIQUE(NormalizedName)` |
| `UserRoles` | Association N:N utilisateurs <-> rôles | `PK(UserId, RoleId)` |
| `Permissions` | Catalogue des permissions granulaires (`games.view`, `admin.*`, etc.) | `UNIQUE(Code)` |
| `RolePermissions` | Liaison N:N rôles <-> permissions | `PK(RoleId, PermissionId)` |
| `UserPermissions` | Surcharges de permissions individuelles accordées par un admin | `UNIQUE(UserId, PermissionId)` |
| `UserSessions` | Jetons de rafraîchissement hachés, appareil, IP, révocation | `INDEX(UserId, IsRevoked)`, `UNIQUE(TokenHash)` |
| `UserProfiles` | Nom affiché, biographie, avatar S3, préférences visuelles | `UNIQUE(UserId)` |
| `DeveloperProfiles` | Fiche studio développeur, vérification, site web | `UNIQUE(UserId)`, `UNIQUE(Slug)` |
| `Games` | Fiche maîtresse d'un jeu, statut, moteur, langage, compteurs | `UNIQUE(Slug)`, `INDEX(Status, PublishedAt)` |
| `GameCategories` | Catégories de jeux (Action, Stratégie, Puzzle, Sci-Fi, etc.) | `UNIQUE(Slug)` |
| `GameCategoryLinks` | Liaison N:N jeux <-> catégories | `PK(GameId, CategoryId)` |
| `GameVersions` | Versions SemVer, notes de version, statut de modération | `UNIQUE(GameId, VersionNumber)`, `INDEX(Status)` |
| `GameManifests` | Contenu JSON validé de `game.manifest.json` et version schéma | `UNIQUE(VersionId)` |
| `GameBuilds` | Archive S3 par plateforme (`windows`/`linux`/`macos`/`web`) et arch (`x64`/`arm64`) | `INDEX(VersionId, Platform, Architecture)` |
| `GameFiles` | Inventaire unitaire des fichiers extraits/vérifiés avec `SHA-256` | `INDEX(BuildId)` |
| `GameReviews` | Évaluations chiffrées (1 à 5) et critiques textuelles | `UNIQUE(GameId, UserId)`, `CHECK(Rating BETWEEN 1 AND 5)` |
| `ReviewComments` | Réponses et commentaires sous un avis communautaire | `INDEX(ReviewId, CreatedAt)` |
| `GameFavorites` | Liste des favoris synchronisée Web & Desktop | `PK(UserId, GameId)` |
| `GameInstallations` | État des installations Desktop par machine/utilisateur | `INDEX(UserId, GameId)` |
| `GameLaunchHistory` | Journal horodaté des sessions de lancement et durées | `INDEX(UserId, LaunchedAt DESC)` |
| `Reports` | Signalements communautaires (jeux, avis, commentaires, comptes) | `INDEX(Status, CreatedAt DESC)` |
| `Notifications` | Notifications persistantes et temps réel SignalR | `INDEX(UserId, IsRead, CreatedAt DESC)` |
| `Integrations` | Configuration et état d'activation des plugins externes | `UNIQUE(ProviderKey)` |
| `AuditLogs` | Traçabilité immuable des actions d'administration et de modération | `INDEX(CreatedAt DESC)`, `INDEX(ActorUserId)` |
