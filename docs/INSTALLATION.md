# Guide d'Installation et de Déploiement — GameLauncher (`INSTALLATION.md`)

## 1. Prérequis Techniques
- **Node.js** 20+ LTS (vérifié avec `v26.13.1`) et `npm` (`11.20.0`)
- **.NET SDK** 10.0 (`10.0.401`) + `dotnet-ef`
- **Rust & Cargo** (`stable-x86_64-pc-windows-msvc` sur Windows + Visual Studio C++ Build Tools + WebView2)
- **PostgreSQL** 17 (local dans `.local-services/pgsql` ou via Docker Compose)
- **Stockage Objet S3** : **MinIO** (local dans `.local-services/minio` ou via Docker Compose) ou tout bucket compatible AWS S3

## 2. Démarrage Rapide en Développement Local (Windows PowerShell)

### Étape 1 — Démarrer PostgreSQL 17 et MinIO S3 locaux
```powershell
powershell -ExecutionPolicy Bypass -File .\infrastructure\deployment\start-local-services.ps1
```
*(Ou via Docker si Docker Desktop est actif : `docker compose -f infrastructure/docker/docker-compose.yml up -d postgres minio`)*

### Étape 2 — Compiler et démarrer l'API Backend ASP.NET Core (`http://localhost:5080`)
Au démarrage en environnement `Development`, l'API applique automatiquement les migrations EF Core sur `gamelauncher_db`, initialise le bucket S3 `gamelauncher-assets` et prépare les rôles, permissions et jeux de démonstration jouables :
```powershell
dotnet run --project .\backend\GameLauncher.Api\GameLauncher.Api.csproj
```

### Étape 3 — Démarrer l'Application Web (`http://localhost:5173`)
```powershell
cd .\apps\web
npm.cmd install
npm.cmd run dev
```

### Étape 4 — Démarrer ou Compiler l'Application Desktop Tauri 2
```powershell
cd .\apps\desktop
npm.cmd install
npm.cmd run tauri dev
```
Pour générer les installateurs **1.1.0** du système d'exploitation courant :
```powershell
npm.cmd run tauri -- build
```
- **Windows** : `.exe` (NSIS, installation par utilisateur, sélecteur Français/Anglais) et `.msi` (WiX, fr-FR/en-US) dans `apps/desktop/src-tauri/target/release/bundle/`.
- **Linux** *(sur hôte/CI Linux)* : génère `.AppImage`, `.deb`, `.rpm`.
- **macOS** *(sur hôte/CI macOS)* : génère `.dmg` et `.app`.

Les binaires des trois systèmes sont aussi produits par le workflow GitHub Actions `.github/workflows/ci.yml` (Windows, Ubuntu 22.04, macOS). Les artefacts sont téléchargeables depuis l'exécution du workflow.

## 3. Exécution des Suites de Tests
```powershell
# 1. Tests unitaires & d'intégration Backend + Runtimes (xUnit)
dotnet test .\GameLauncher.sln

# 2. Tests composants, stores & formulaires Frontend (Vitest)
cd .\apps\web ; npm.cmd run test -- --run

# 3. Tests unitaires Rust du moteur Desktop (Cargo)
cd .\apps\desktop\src-tauri ; cargo test

# 4. Tests End-to-End (Playwright)
cd .\apps\web ; npx.cmd playwright test
```
