# Architecture Générale — GameLauncher (`ARCHITECTURE.md`)

## 1. Vue d'Ensemble du Système

**GameLauncher** est une plateforme communautaire multiplateforme unifiant une **Application Web** et une **Application Desktop native (Windows, Linux, macOS via Tauri 2 + Rust)** autour d'un même plan de contrôle backend (**ASP.NET Core 10**, **PostgreSQL 17**, **SignalR**, **Stockage objet S3**).

```mermaid
flowchart TD
    subgraph Clients["Environnements Clients Unifiés"]
        Web["Application Web (React 19 + Vite + Tailwind + Zustand)"]
        Desktop["Application Desktop (Tauri 2 + Rust + WebView2/WebKit)"]
        WebPlayer["Lecteur WebRuntime Sandboxé (HTML5 / Phaser / Three.js / WebGL)"]
        NativeEngine["Moteur Natif Rust (HTTP Range Downloader + SHA-256 + Anti-Zip-Slip + Process Manager)"]
        Web --> WebPlayer
        Desktop --> NativeEngine
    end

    subgraph ControlPlane["Backend Control Plane (.NET 10 — Clean Architecture)"]
        Api["GameLauncher.Api (16 domaines REST + SignalR Hub + OpenAPI + Rate Limiting)"]
        App["GameLauncher.Application (Services, Contrats, Plugins d'Intégrations)"]
        Domain["GameLauncher.Domain (23+ Entités Métier & RBAC)"]
        Infra["GameLauncher.Infrastructure (EF Core Npgsql, Identity, JWT Sessions, AWSSDK.S3)"]
        Runtimes["Universal Game Runtime Manager (7 Runtimes Modulaires)"]
        Api --> App
        App --> Domain
        App --> Runtimes
        Infra --> App
    end

    subgraph Storage["Persistance & Stockage"]
        PG[("PostgreSQL 17 (Métadonnées, Comptes, Rôles, Versions, Avis, Audit)")]
        S3[("Stockage Objet Compatible S3 / MinIO (Archives .zip, Manifestes, Couvertures)")]
    end

    Web <-->|"HTTPS REST + WSS SignalR"| Api
    Desktop <-->|"HTTPS REST + WSS SignalR"| Api
    NativeEngine <-->|"Flux Binaire HTTP Range + SHA-256"| Api
    Infra <--> PG
    Infra <--> S3
```

## 2. Organisation du Monorepo

```text
The_Launcher/
├── .agents/
│   ├── project-context/          # Mémoire persistante (décisions, fonctionnalités, journal)
│   └── skills/                   # 28 Skills techniques sélectionnés depuis Skillia (format 1-niveau Antigravity)
├── apps/
│   ├── web/                      # Application React + TypeScript + Vite + Tailwind + Framer Motion + Zustand
│   └── desktop/                  # Application Desktop Tauri 2
│       └── src-tauri/            # Couche système Rust (téléchargement Range, SHA-256, extraction sûre, processus)
├── backend/
│   ├── GameLauncher.Domain/      # Entités relationnelles, énumérations, règles métier pures
│   ├── GameLauncher.Application/ # Cas d'usage, DTOs, interfaces, plugins externes
│   ├── GameLauncher.Infrastructure/ # DbContext PostgreSQL, migrations EF Core, S3 Storage, Identity & Seeder
│   ├── GameLauncher.Api/         # Contrôleurs/Endpoints REST, Hub SignalR, RBAC Policies, OpenAPI
│   └── GameLauncher.Tests/       # Tests unitaires et d'intégration xUnit
├── runtimes/
│   ├── Runtime.Abstractions/     # IGameRuntime, UniversalGameRuntimeManager (12 étapes), ManifestSecurityValidator
│   ├── Runtime.Web/              # Exécution HTML5 / JS / React / Phaser / Three.js / Unity WebGL
│   ├── Runtime.Native/           # Exécutables natifs par OS (Windows/Linux/macOS) et architecture (x64/ARM64)
│   ├── Runtime.DotNet/           # Applications C# / .NET
│   ├── Runtime.Java/             # Archives JVM (.jar)
│   ├── Runtime.Python/           # Jeux et scripts Python isolés
│   ├── Runtime.Unity/            # Exports standalone Unity (exécutable + *_Data)
│   └── Runtime.Godot/            # Exports standalone Godot (exécutable + .pck)
├── shared/
│   ├── contracts/                # Contrats TypeScript & spécification API_SPEC.md partagés
│   ├── manifests/                # JSON Schema officiel game.manifest.schema.json + jeux jouables de démonstration
│   └── types/                    # Types transversaux (rôles, runtimes, plateformes, états)
├── infrastructure/
│   ├── docker/                   # docker-compose.yml (PostgreSQL 17, MinIO S3, API, Web) + Dockerfiles
│   ├── database/                 # Scripts d'initialisation et de sauvegarde/restauration PostgreSQL
│   └── deployment/               # Scripts PowerShell de démarrage/arrêt des services locaux
└── docs/                         # Documentation technique, sécurité, API, BDD, installation, guide utilisateur
```

## 3. Game Runtime Manager Universel (Cycle en 12 Étapes)

Chaque runtime implémente l'interface commune `IGameRuntime`. Aucun jeu n'est codé en dur dans le launcher :
1. **Récupération des informations** du jeu et de sa version active.
2. **Vérification de disponibilité** (statut `Published` ou propriétaire/modérateur autorisé).
3. **Vérification de la plateforme** (`windows`, `linux`, `macos`, `web` — aucune fausse compatibilité croisée).
4. **Vérification de l'architecture** (`x64`, `arm64`, `any`).
5. **Vérification cryptographique des fichiers** (taille + empreinte `SHA-256` conforme au manifeste).
6. **Contrôle des dépendances** (runtime `.NET`, `JRE`, `Python`, `.pck` Godot, `*_Data` Unity).
7. **Préparation de l'environnement** (répertoire de travail isolé, séparation des sauvegardes utilisateur).
8. **Lancement confiné** (`iframe sandbox` en Web ; processus enfant sans privilège administrateur en Desktop après confirmation de premier lancement).
9. **Suivi temps réel de l'état** (PID actif, état `Running`).
10. **Détection de fermeture** et code de sortie.
11. **Enregistrement de l'historique** (`GameLaunchHistory` en PostgreSQL + compteur de lancements).
12. **Remontée structurée des erreurs** (interface claire sans masquage silencieux).

## 4. Extensibilité (Runtimes & Plugins d'Intégrations)
- **Ajouter un nouveau Runtime** : créer une bibliothèque implémentant `IGameRuntime` et l'enregistrer dans le conteneur DI ASP.NET Core + table de dispatch Rust Tauri sans modifier les routes existantes.
- **Ajouter une Intégration externe** : implémenter `IIntegrationPlugin` (`Steam`, `Discord`, `TelemetryStats`, `EngineRegistry`) ; chaque plugin est isolé, activable/désactivable dynamiquement depuis `/admin` et conserve ses secrets exclusivement côté serveur.
