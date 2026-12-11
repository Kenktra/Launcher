# GameLauncher — État d'Avancement du Projet (`PROJECT_STATUS.md`)

> Dernière mise à jour : `2026-12-11` — Phases 1 à 10 exécutées ; onde de thème vérifiée dans l'aperçu et installateurs 1.1.0 configurés.

## 1. Synthèse des Phases de Développement

| Phase | Périmètre | Statut | Preuves & Tests Réalisés |
|---|---|:-:|---|
| **Pré-Phase** | Audit Windows 11 + Sélection/Installation Skillia (`.agents/skills/`) | `TESTED` | 325 Skills audités, 28 installés et vérifiés, `skillia/` intacte (`docs/SKILLS_REPORT.md`). |
| **Phase 1** | Fondations (Monorepo, React 19/Vite, Tauri 2/Rust, ASP.NET Core 10, PostgreSQL 17.2, MinIO S3) | `TESTED` | `dotnet build` (`0` erreur), `vite build` (`0` erreur), `cargo build` (`0` erreur), services `:5432` & `:9000` actifs. |
| **Phase 2** | Authentification, 6 Rôles, Permissions RBAC serveur, Sessions révocables | `TESTED` | ASP.NET Core Identity + JWT + Refresh Sessions hachées + Rate Limiting ; validé par xUnit, Vitest & Playwright E2E. |
| **Phase 3** | Bibliothèque dynamique, Catégories, Recherche/Filtres/Tri, Favoris, Fiches détaillées | `TESTED` | Catalogue servi depuis PostgreSQL 17.2 + couvertures originales HD ; validé par xUnit, Vitest & Playwright E2E. |
| **Phase 4** | Game Runtime Manager Universel (7 runtimes + cycle 12 étapes + `game.manifest.json`) | `TESTED` | `Runtime.Abstractions` + `Web`, `Native`, `DotNet`, `Java`, `Python`, `Unity`, `Godot` (C# & Rust) + lecteur `WebRuntime` isolé. |
| **Phase 5** | Administration complète (16 sections), Espace Développeur & Workflow de Modération (10 étapes) | `TESTED` | Création rapide utilisateur/jeu, soumission `PendingReview` (non publique auto), approbation/rejet motivé, `AuditLogs`. |
| **Phase 6** | Stockage objet S3, Upload vérifié, Téléchargement HTTP `Range` (pause/reprise), Installation & MAJ | `TESTED` | MinIO S3 (`AWSSDK.S3`) + moteur Rust `Range` (`206 Partial Content`), `SHA-256` streaming, anti-Zip-Slip, réparation & préservation `userdata`. |
| **Phase 7** | Communauté (Profils publics, Avatars, Avis, Commentaires, Signalements, Notifications SignalR, Classements) | `TESTED` | Endpoints `/api/users`, `/api/reviews`, `/api/notifications` + Hub SignalR `/hubs/launcher`. |
| **Phase 8** | Architecture de Plugins & Intégrations externes | `TESTED` | Plugins indépendants `Steam`, `Discord`, `TelemetryStats`, `EngineRegistry` activables/synchronisables sans secret côté client. |
| **Phase 9** | Suites de Tests (xUnit, Vitest, Cargo, Playwright), Sécurité, Packaging & Documentation | `TESTED` | `47/47` xUnit + `11/11` Vitest + `15/15` Cargo Rust + `2/2` Playwright E2E (`75/75` tests automatisés réussis). |
| **Phase 10** | Onde de thème au survol des jeux (recoloration pixel par pixel, palette de jaquette, réglages, inversion) | `TESTED` | 7 cas vérifiés dans l'aperçu ; `tsc` et `vite build` réussis ; installateurs 1.1.0 (NSIS/WiX) et workflow CI ajoutés. |

## 2. État Détaillé des Fonctionnalités et Plateformes

| Fonctionnalité / Cible | Statut | Détail Vérifié |
|---|---|---|
| Application Web (Chrome / Edge / Firefox / Safari moderne) | `TESTED` | Testée de bout en bout sous Chromium/Chrome via Playwright sur `http://localhost:5173` connectée à `:5080`. |
| Application Desktop **Windows x64** (`Tauri 2 + Rust`) | `IMPLEMENTED` | Version 1.1.0 : configuration NSIS (par utilisateur, FR/EN) et WiX (fr-FR/en-US) prête ; binaires à produire sur Windows ou via `.github/workflows/ci.yml`. |
| Application Desktop **Linux** (`AppImage`, `DEB`, `RPM`) | `IMPLEMENTED` | Cibles configurées dans `tauri.conf.json` et `.github/workflows/ci.yml` *(non exécutées localement sur hôte Windows 11)*. |
| Application Desktop **macOS** (`DMG`, `.app`) | `IMPLEMENTED` | Cibles configurées dans `tauri.conf.json` et `.github/workflows/ci.yml` *(non exécutées localement sur hôte Windows 11)*. |
| Partage des comptes, permissions et données Web <-> Desktop | `TESTED` | Même API ASP.NET Core 10, même PostgreSQL 17.2 et même stockage objet S3 MinIO. |
| Exécution `WebRuntime` (4 jeux `[DÉMO]` jouables) | `TESTED` | Jeux HTML5/Canvas/3D servis depuis S3 et lancés dans l'`iframe sandbox` avec historique `GameLaunchHistory`. |
| Exécution native Desktop & confirmation de 1er lancement | `TESTED` | Barrière `firstLaunchConfirmed` obligatoire, lancement sans shell ni élévation admin, suivi PID & code retour. |
| Conteneurisation Docker & Docker Compose | `IMPLEMENTED` | `docker-compose.yml` + `Dockerfile.backend` + `Dockerfile.web` livrés ; exécution Docker locale `BLOCKED` (requiert UAC Admin + WSL2). |

## 3. Résultats Réels des Suites de Tests

- **Backend & 7 Runtimes (`dotnet test GameLauncher.sln`)** : **`47 / 47` réussis** (`0` échec).
- **Moteur Desktop Rust Tauri 2 (`cargo test`)** : **`15 / 15` réussis** (`0` échec).
- **Frontend React / TypeScript / Zustand (`vitest run`)** : **`11 / 11` réussis** (`0` échec).
- **Parcours End-to-End Complet (`npx playwright test`)** : **`2 / 2` réussis** (`0` échec).
- **Total consolidé** : **`75 / 75` tests automatisés réussis**.
- **Onde de thème au survol (aperçu)** : 7 cas vérifiés (centre, front organique, bouton partiellement recoloré, fond animé, A→B→C, inversion, anciennes couleurs) ; `tsc` et `vite build` réussis.

## 4. Limitations Documentées et Suites Possibles

1. **Tests natifs Linux & macOS** : conformément à la Section 17 (*« Ne déclare jamais une plateforme compatible si aucun test réel n'a été effectué »*), seuls Web et Windows x64 ont été exécutés réellement lors des phases précédentes ; les binaires 1.1.0 n'ont pas été recompilés dans cette VM Linux (ni Rust ni WebKitGTK). La compilation et le packaging Windows/Linux/macOS sont automatisés dans `.github/workflows/ci.yml` pour exécution sur runners GitHub.
2. **Docker Desktop local** : non installé automatiquement afin de ne pas déclencher d'élévation Administrateur UAC système ni redémarrage Windows ; PostgreSQL 17.2 natif et MinIO S3 AGPLv3 natif assurent 100 % des services localement (`.local-services/`).
3. **Évolutions post-v1 prévues par le cahier des charges** : messagerie privée temps réel entre membres, signature asymétrique Ed25519 détachée des manifestes développeurs et signature Authenticode/Notarization publique des installateurs de production.
4. **Installateurs 1.1.0** : les binaires Windows/Linux/macOS sont produits par `.github/workflows/ci.yml` ; la VM d'édition Linux ne contient ni Rust ni WebKitGTK, donc ils n'ont pas été compilés localement.
