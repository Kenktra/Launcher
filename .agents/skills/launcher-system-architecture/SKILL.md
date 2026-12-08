---
name: launcher-system-architecture
description: "Design end-to-end architecture for complex multi-application and multi-game launchers: control plane API, signed release manifests, local state machine, error taxonomy, library orchestration, and automated launcher test harness. Use when architecting a launcher from scratch or refactoring launcher subsystems."
license: internal-skillia
compatibility: "Antigravity & Agent Skills v1; Windows 11 / cross-platform"
metadata:
  origin: "internal"
  verified_date: "2026-12-03"
  official_sources: "https://v2.tauri.app/security/; https://www.electronjs.org/docs/latest/tutorial/security; https://docs.velopack.io/; https://learn.microsoft.com/en-us/windows/apps/desktop/"
---

# Launcher System Architecture *(Skill interne SKILLIA — non officiel)*

> **Origine** : Skill interne SKILLIA · **Vérifié le** : 2026-12-03
> **Sources officielles** : [Tauri Security](https://v2.tauri.app/security/), [Electron Security](https://www.electronjs.org/docs/latest/tutorial/security), [Velopack Docs](https://docs.velopack.io/), [Windows Desktop Docs](https://learn.microsoft.com/en-us/windows/apps/desktop/)

## 1. Connaissances de référence

Un launcher complexe orchestre simultanément un **client desktop privilégié**, un **plan de contrôle backend** (catalogue, authentification, télémétrie, entitlement) et un **plan de données CDN** (artefacts immuables, deltas, manifestes signés).

### Séparation des responsabilités (4 couches)
1. **UI Renderer (non privilégié)** : affichage catalogue, progression, paramètres, logs — aucun accès direct au système de fichiers ni aux sockets bruts.
2. **Core Service / IPC Host (privilégié)** : machine à états finie (FSM), file de tâches, téléchargements, hashing, décompression, spawning de processus, verrouillage fichiers.
3. **Persistence & State Store** : SQLite (catalogue local, installations, historique, profils) + fichiers JSON atomiques (config utilisateur) + coffre OS (DPAPI / Credential Manager).
4. **Remote Control & Distribution Plane** : API REST versionnée (catalogue/entitlements/channels) + stockage objet/CDN (artefacts adressés par SHA-256 + signature Ed25519).

### Machine à états par titre géré
`NOT_INSTALLED -> PREFLIGHT -> DOWNLOADING -> VERIFYING -> STAGING -> INSTALLING -> READY -> LAUNCHING -> RUNNING -> READY`
Transitions d'erreur obligatoires : `PAUSED`, `VERIFY_FAILED`, `DISK_FULL`, `REPAIRING`, `ROLLBACK_PENDING`, `UNINSTALLING`.

### Taxonomie d'erreurs structurée
Chaque erreur porte `{ code, category, retryable, userMessage, technicalCause, recoveryAction }` :
- `NET_*` (transitoire, retry backoff + bascule miroir),
- `FS_*` (espace disque, verrou fichier antivirus/processus, ACL),
- `SEC_*` (hash invalide, signature Ed25519/Authenticode invalide — **jamais contournable**),
- `PROC_*` (crash jeu, code retour non nul, dépendance runtime VC++/DirectX absente).

## 2. Dépendances
- Complémentaires : `desktop-app-architecture`, `launcher-install-manager`, `launcher-download-engine`, `launcher-integrity-verification`, `launcher-auto-updates`, `launcher-rollback-recovery`, `launcher-process-manager`.
- Outils selon stack choisie : Rust/Tauri v2, Node.js/Electron, ou .NET 8–10/WPF.

## 3. Procédure de conception & implémentation
1. **Choisir la stack hôte** selon contraintes RAM/taille/équipe (`tauri-v2-launcher`, `electron-launcher`, ou `dotnet-desktop-launcher`).
2. **Verrouiller le contrat de manifeste signé** avant d'écrire le downloader :
```json
{
  "schemaVersion": 2,
  "appId": "my-game",
  "channel": "stable",
  "version": "1.4.2",
  "minLauncherVersion": "2.0.0",
  "installSizeBytes": 4294967296,
  "files": [
    { "path": "bin/game.exe", "size": 12451840, "sha256": "...", "chunks": ["..."] }
  ],
  "launch": { "executable": "bin/game.exe", "args": [], "workingDir": "." }
}
```
3. **Implémenter un orchestrateur à file persistée** (SQLite) afin qu'un arrêt brutal reprenne exactement à l'étape en cours (`DOWNLOADING`/`VERIFYING`/`STAGING`).
4. **Isoler l'interface et le cœur** via contrat IPC typé (commandes idempotentes + flux d'événements progressifs).
5. **Mettre en place le harnais de tests automatisés** : serveur HTTP local simulé (coupures 500, latence, corruption d'un octet pour prouver le rejet SHA-256, simulation disque plein, rollback N-1).

## 4. Critères de vérification
- Toute interruption de processus pendant téléchargement/staging laisse l'installation existante intacte.
- Un artefact corrompu d'un seul octet échoue avant tout remplacement dans le répertoire final.
- L'UI ne dispose d'aucune primitive d'exécution shell arbitraire.
