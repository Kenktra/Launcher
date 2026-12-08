# GameLauncher — Statut de l'Environnement (`ENVIRONMENT_STATUS.md`)

> **Note de mise à jour (8 décembre 2026)** — Ce document décrit le prototype historique
> ASP.NET Core/PostgreSQL/Tauri. Le système actuellement exécuté est le serveur Node/Express
> `server.ts` avec un store JSON local, décrit dans `README.md`, `docs/ARCHITECTURE.md` et
> `docs/INSTALLATION.md`. Les références à PostgreSQL, MinIO/S3, Identity/PBKDF2 et aux
> installateurs desktop ne s'appliquent pas à l'application livrée.


> Dernière mise à jour : `2026-12-06`
> Taxonomie officielle appliquée : `DETECTED` · `ALREADY_INSTALLED` · `INSTALLING` · `INSTALLED` · `VERIFIED` · `BLOCKED` · `NOT_REQUIRED`

---

## 1. Tableau Récapitulatif des Statuts

| Composant / Service | Statut | Version exacte | Preuve de vérification exécutée |
|---|:-:|---|---|
| **Windows 11 x64 Host** | `DETECTED` | `10.0.26300` (15,92 Go RAM, ~191 Go libres, `IsAdmin: False`) | Audit système PowerShell |
| **Git** | `ALREADY_INSTALLED` / `VERIFIED` | `2.54.0.windows.1` | `git --version` |
| **Node.js & npm** | `ALREADY_INSTALLED` / `VERIFIED` | Node `v26.13.1` · `npm.cmd 11.20.0` | `node --version` ; `npm.cmd --version` |
| **.NET 10 SDK & ASP.NET Core** | `ALREADY_INSTALLED` / `VERIFIED` | SDK `10.0.401` · ASP.NET Core `10.0.12` | `dotnet --info` |
| **MSVC C++ Build Tools** | `ALREADY_INSTALLED` / `VERIFIED` | Visual Studio 18 (`VC.Tools.x86.x64`) | Liaison native Rust MSVC vérifiée |
| **Microsoft Edge WebView2** | `ALREADY_INSTALLED` / `VERIFIED` | `158.0.4370.61` | Détection runtime Windows 11 |
| **Python 3** | `ALREADY_INSTALLED` / `VERIFIED` | `3.12.10` | `python --version` |
| **Navigateurs (Chrome & Edge)** | `ALREADY_INSTALLED` / `VERIFIED` | Présents sur le poste | Prêts pour tests Web & E2E |
| **Rust & Cargo (`rustup`)** | `VERIFIED` | `rustc 1.100.1` · `cargo 1.100.1` · `rustup 1.29.3` (`clippy`, `rustfmt`) | `& "$env:USERPROFILE\.cargo\bin\rustc.exe" --version` -> `rustc 1.100.1 (20ddd0171 2026-11-25)` + `PATH` utilisateur configuré |
| **EF Core CLI (`dotnet-ef`)** | `VERIFIED` | `11.0.0` | `& "$env:USERPROFILE\.dotnet\tools\dotnet-ef.exe" --version` -> `11.0.0` |
| **PostgreSQL 17 (Service local)** | `VERIFIED` | `PostgreSQL 17.2 on x86_64-windows` | Actif sur `127.0.0.1:5432` ; connexion `psql.exe -U gamelauncher -d gamelauncher_db -c "SELECT version();"` + `backup-restore.ps1 -Action Verify` réussis |
| **MinIO S3 (Service local)** | `VERIFIED` | `RELEASE.2025-10-15T17-29-55Z` (GNU AGPLv3) + `mc RELEASE.2025-08-13T08-35-41Z` | Actif sur `127.0.0.1:9000` (Console `:9001`) ; `GET /minio/health/live` -> `200 OK` + bucket privé `gamelauncher-assets` créé et testé en lecture/écriture |
| **Docker Desktop** | `BLOCKED` | Non installé sur l'hôte | Nécessite élévation Administrateur UAC Windows + WSL2 ; remplacé localement sans perte fonctionnelle par PostgreSQL 17 natif + MinIO S3 natif `VERIFIED` (manifestes Docker Compose fournis dans `infrastructure/docker/`) |
| **Serveur SMTP externe** | `NOT_REQUIRED` | N/A en développement local | Flux de confirmation e-mail et récupération de compte gérés localement par l'API de développement |

---

## 2. État en Direct des Services Réseau Locaux

| Service | Adresse d'écoute | Port | État vérifié | Détails |
|---|---|:-:|---|---|
| **PostgreSQL 17.2** | `127.0.0.1` | `5432` | `VERIFIED` (`LISTENING`) | Base `gamelauncher_db`, rôle `gamelauncher`, extensions `uuid-ossp`, `pgcrypto`, `pg_trgm` actives |
| **MinIO S3 API** | `127.0.0.1` | `9000` | `VERIFIED` (`200 OK`) | Endpoint `/minio/health/live` opérationnel, bucket privé `gamelauncher-assets` prêt |
| **MinIO Console** | `127.0.0.1` | `9001` | `VERIFIED` (`LISTENING`) | Interface d'administration locale MinIO |
