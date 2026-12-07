# GameLauncher

Plateforme communautaire multiplateforme (**Web** & **Desktop Windows / Linux / macOS**) permettant de découvrir, publier, modérer, télécharger, installer, vérifier et lancer des jeux vidéo et mini-jeux multi-langages et multi-moteurs.

## Stack Technique

- **Frontend Web & UI Partagée** : React 19, TypeScript, Vite, Tailwind CSS, Framer Motion, Zustand, React Router, SignalR Client
- **Application Desktop** : Tauri 2, Rust (`tokio`, `reqwest` HTTP Range, vérification `SHA-256`, extraction protégée contre Zip Slip, gestion sécurisée des processus enfants)
- **Backend** : C# (.NET 10), ASP.NET Core REST API, SignalR, Entity Framework Core, ASP.NET Core Identity, OpenAPI
- **Base de Données & Stockage** : PostgreSQL 17 + Stockage objet compatible S3 (MinIO / AWS S3 via `AWSSDK.S3`)
- **Game Runtime Manager** : Architecture modulaire commune prenant en charge `WebRuntime`, `NativeRuntime`, `DotNetRuntime`, `JavaRuntime`, `PythonRuntime`, `UnityRuntime` et `GodotRuntime` autour du format standard `game.manifest.json`
- **Qualité & Tests** : xUnit (Backend & Runtimes), Vitest (Frontend), Cargo Test (Rust Desktop), Playwright (E2E)

## Structure du Monorepo

| Dossier | Contenu |
|---|---|
| `apps/web/` | Application Web React/TypeScript et interface unifiée du launcher |
| `apps/desktop/` | Conteneur Desktop multiplateforme **Tauri 2** et moteur système **Rust** (`src-tauri/`) |
| `backend/` | Clean Architecture ASP.NET Core (`Domain`, `Application`, `Infrastructure`, `Api`, `Tests`) |
| `runtimes/` | Interfaces communes (`Runtime.Abstractions`) et les 7 runtimes spécialisés |
| `shared/` | Contrats TypeScript, spécification `API_SPEC.md`, schéma JSON `game.manifest.schema.json` et jeux démo jouables |
| `infrastructure/` | Docker Compose, Dockerfiles, scripts PostgreSQL et démarrage des services locaux |
| `.agents/skills/` | Sélection dédiée et vérifiée de 28 Skills techniques issus de `skillia/` |
| `docs/` | Documentation complète d'architecture, BDD, API, sécurité, environnement, statut et guide utilisateur |

## Documentation

- [État d'avancement du projet](docs/PROJECT_STATUS.md)
- [Environnement de développement](docs/ENVIRONMENT.md) · [Statut des outils](docs/ENVIRONMENT_STATUS.md)
- [Rapport de sélection des Skills](docs/SKILLS_REPORT.md)
- [Architecture générale](docs/ARCHITECTURE.md)
- [Modèle de base de données PostgreSQL](docs/DATABASE.md)
- [Documentation API REST & SignalR](docs/API.md)
- [Sécurité & Isolation des jeux](docs/SECURITY.md)
- [Installation & Démarrage rapide](docs/INSTALLATION.md)
- [Guide Utilisateur, Développeur & Admin](docs/USER_GUIDE.md)
