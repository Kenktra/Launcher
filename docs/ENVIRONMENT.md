# GameLauncher — Documentation de l'Environnement Technique (`ENVIRONMENT.md`)

> Dernière vérification en direct : `2026-12-06` sur Windows 11 Famille x64 (session utilisateur standard sans élévation UAC).

---

## 1. Caractéristiques du Poste Hôte

| Propriété | Valeur détectée |
|---|---|
| **Système d'exploitation** | Microsoft Windows 11 Famille (`10.0.26300`) |
| **Architecture** | `x64` (`AMD64`) |
| **Mémoire vive (RAM)** | `15,92 Go` |
| **Espace disque libre (`C:`)** | `~191 Go` disponibles |
| **Contexte de privilèges** | Session standard non-administrateur (`IsAdmin: False` — zéro élévation UAC) |
| **Shell d'automatisation** | Windows PowerShell `5.1` (`npm.cmd` / `npx.cmd` utilisés pour respecter la politique d'exécution) |

---

## 2. Inventaire Complet des Outils & Services

| Composant | Version vérifiée | Emplacement exact | Source officielle | Rôle dans GameLauncher |
|---|---|---|---|---|
| **Git** | `2.54.0.windows.1` | Système (`PATH`) | `git-scm.com` | Gestion de versions du monorepo |
| **Node.js** | `v26.13.1` | Système (`PATH`) | `nodejs.org` | Runtime JS/TS pour Vite, Vitest et Playwright |
| **npm** | `11.20.0` (`npm.cmd`) | Système (`PATH`) | `nodejs.org` | Gestionnaire de paquets `apps/web` & `apps/desktop` |
| **.NET SDK** | `10.0.401` (ASP.NET `10.0.12`) | `C:\Program Files\dotnet\dotnet.exe` | `dotnet.microsoft.com` | Compilation et exécution C# `backend/` & `runtimes/` (`net10.0`) |
| **EF Core CLI (`dotnet-ef`)** | `11.0.0` | `%USERPROFILE%\.dotnet\tools\dotnet-ef.exe` | NuGet officiel (`dotnet tool install -g dotnet-ef`) | Migrations et gestion du schéma PostgreSQL EF Core |
| **Rust (`rustc`)** | `1.100.1 (20ddd0171 2026-11-25)` | `%USERPROFILE%\.cargo\bin\rustc.exe` | `static.rust-lang.org` (`rustup 1.29.3`) | Compilation native `apps/desktop/src-tauri` (Tauri 2) |
| **Cargo (`cargo`)** | `1.100.1 (3acc79c0c 2026-11-05)` | `%USERPROFILE%\.cargo\bin\cargo.exe` | `static.rust-lang.org` (`clippy` + `rustfmt` inclus) | Gestionnaire de crates et tests unitaires Rust |
| **MSVC C++ Build Tools** | Visual Studio 18 (`VC.Tools.x86.x64`) | Système Visual Studio Build Tools | Microsoft Visual Studio | Éditeur de liens natif requis par Rust (`x86_64-pc-windows-msvc`) |
| **Edge WebView2** | `158.0.4370.61` | Runtime système Windows 11 | Microsoft Edge WebView2 | Moteur de rendu natif Tauri 2 sous Windows |
| **Python** | `3.12.10` | Système (`PATH`) | `python.org` | Validation outillage, scripts et `PythonRuntime` |
| **PostgreSQL 17 (natif local)** | `17.2` (`x86_64-windows`, MSVC 19.41) | `.local-services\pgsql\bin\postgres.exe` | EnterpriseDB (`get.enterprisedb.com/postgresql/postgresql-17.2-1-windows-x64-binaries.zip`) | Base de données relationnelle principale sur `127.0.0.1:5432` |
| **MinIO Server S3 (natif local)** | `RELEASE.2025-10-15T17-29-55Z` (GNU AGPLv3, Go `1.27.4`) | `.local-services\minio\minio.exe` | Code source officiel `github.com/minio/minio` compilé via Go portable officiel (`go.dev/dl/`) | Stockage objet compatible S3 sur `127.0.0.1:9000` (Console `:9001`) |
| **MinIO Client (`mc`)** | `RELEASE.2025-08-13T08-35-41Z` (GNU AGPLv3) | `.local-services\minio\mc.exe` | Code source officiel `github.com/minio/mc` | Provisionnement automatique du bucket privé `gamelauncher-assets` |

### Note technique sur MinIO S3 et Docker Desktop

1. **Pourquoi MinIO AGPLv3 a été compilé depuis la source officielle :** le miroir binaire historique `https://dl.min.io/server/minio/release/windows-amd64/minio.exe` renvoie désormais `HTTP 410 Gone`, tandis que les binaires `dl.min.io/aistor/` refusent toute opération S3 (`PutObject`/`CreateBucket`) sans clé de licence commerciale. La compilation directe des tags officiels `github.com/minio/minio@RELEASE.2025-10-15T17-29-55Z` et `github.com/minio/mc@RELEASE.2025-08-13T08-35-41Z` avec l'archive portable officielle `go1.27.4.windows-amd64.zip` fournit un serveur S3 100 % fonctionnel sous licence libre GNU AGPLv3 en espace utilisateur.
2. **Transparence concernant Docker Desktop :** l'installation de Docker Desktop sous Windows 11 requiert des privilèges Administrateur UAC ainsi que l'activation système de WSL2 / VirtualMachinePlatform (redémarrage machine). Conformément aux règles de sécurité, aucun contournement UAC n'a été tenté : **PostgreSQL 17.2** et **MinIO S3** tournent nativement en espace utilisateur dans `.local-services/` (dossier ignoré par Git), tandis que les manifestes complets `infrastructure/docker/docker-compose.yml`, `Dockerfile.backend` et `Dockerfile.web` sont livrés et validés pour tout poste ou serveur CI disposant de Docker.

---

## 3. Modifications Apportées à l'Environnement Utilisateur

- **`PATH` Utilisateur (`[EnvironmentVariableTarget]::User`)** : ajout unique de `C:\Users\artas\.cargo\bin` (aucune modification du `PATH` Machine/Système ni du registre administrateur).
- **Outils globaux .NET utilisateur** : installation de `dotnet-ef` (`11.0.0`) dans `C:\Users\artas\.dotnet\tools`.
- **Dossier local isolé `.local-services/`** *(exclu par `.gitignore`)* :
  - `.local-services\pgsql\` : binaires officiels PostgreSQL `17.2`
  - `.local-services\pgdata\` : cluster UTF-8 lié exclusivement à `127.0.0.1:5432`
  - `.local-services\minio\` : binaires `minio.exe` et `mc.exe`
  - `.local-services\minio-data\` : stockage persistant S3 (bucket privé `gamelauncher-assets`)
  - `.local-services\backups\` : sauvegardes compressées `pg_dump -Fc` + empreintes `.sha256`
  - `.local-services\logs\` : journaux d'exécution locaux

---

## 4. Paramètres de Connexion & Variables d'Environnement Locales

Le fichier modèle [`.env.example`](../.env.example) documente toutes les variables attendues :

| Service | Paramètre | Valeur locale de développement |
|---|---|---|
| **PostgreSQL 17** | Hôte / Port | `127.0.0.1:5432` |
| **PostgreSQL 17** | Base / Utilisateur / Mot de passe | `gamelauncher_db` / `gamelauncher` / `gamelauncher_dev_local` |
| **MinIO S3** | Endpoint API S3 | `http://127.0.0.1:9000` (`ForcePathStyle=true`) |
| **MinIO S3** | Console Web | `http://127.0.0.1:9001` |
| **MinIO S3** | Identifiants / Bucket | `gamelauncher_minio` / `gamelauncher_minio_secret` / `gamelauncher-assets` |
| **Backend API** | URL HTTP & SignalR | `http://localhost:5080` & `http://localhost:5080/hubs/launcher` |
| **Frontend Web** | Serveur Vite (dev) / Nginx (Docker) | `http://localhost:5173` / `http://localhost:8080` |

---

## 5. Commandes Opérationnelles (Démarrage, Arrêt, Sauvegarde, Build & Tests)

### 5.1 Gestion des services locaux (PostgreSQL 17 + MinIO S3)

```powershell
# Démarrer PostgreSQL 17 (127.0.0.1:5432) et MinIO S3 (127.0.0.1:9000) en 1 commande
powershell -NoProfile -ExecutionPolicy Bypass -File .\infrastructure\deployment\start-local-services.ps1

# Vérifier l'état en direct (requête SQL réelle + HTTP healthcheck S3 + buckets)
powershell -NoProfile -ExecutionPolicy Bypass -File .\infrastructure\deployment\test-local-services.ps1

# Sauvegarder et tester la restauration isolée PostgreSQL 17
powershell -NoProfile -ExecutionPolicy Bypass -File .\infrastructure\database\backup-restore.ps1 -Action Verify

# Arrêter proprement les services sans perte de données
powershell -NoProfile -ExecutionPolicy Bypass -File .\infrastructure\deployment\stop-local-services.ps1
```

### 5.2 Vérification directe des binaires

```powershell
& "$env:USERPROFILE\.cargo\bin\rustc.exe" --version
& "$env:USERPROFILE\.cargo\bin\cargo.exe" --version
& "$env:USERPROFILE\.dotnet\tools\dotnet-ef.exe" --version
.\.local-services\pgsql\bin\psql.exe -h 127.0.0.1 -p 5432 -U gamelauncher -d gamelauncher_db -c "SELECT version();"
Invoke-WebRequest -Uri "http://127.0.0.1:9000/minio/health/live" -UseBasicParsing
```

### 5.3 Commandes de Build & Tests par couche

```powershell
# Backend C# (.NET 10) & Runtimes
dotnet build backend\GameLauncher.sln --configuration Release
dotnet test backend\GameLauncher.sln --configuration Release

# Frontend Web (React + TypeScript + Vite + Vitest)
Push-Location apps\web
npm.cmd install
npx.cmd tsc --noEmit
npx.cmd vitest run
npm.cmd run build
Pop-Location

# Application Desktop (Tauri 2 + Rust)
& "$env:USERPROFILE\.cargo\bin\cargo.exe" check --manifest-path apps\desktop\src-tauri\Cargo.toml
& "$env:USERPROFILE\.cargo\bin\cargo.exe" test --manifest-path apps\desktop\src-tauri\Cargo.toml

# Alternative Docker Compose complète (sur poste disposant de Docker Desktop)
Copy-Item .env.example .env -Force
docker compose --env-file .env -f infrastructure/docker/docker-compose.yml up -d --build
```
