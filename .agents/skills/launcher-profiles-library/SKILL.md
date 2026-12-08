---
name: launcher-profiles-library
description: "Design multi-account profiles, game/app library catalogs, per-title launch options, settings schema migrations, and isolated mod/save directories in a desktop launcher. Use when managing user profiles, libraries, and preferences."
license: internal-skillia
compatibility: "Antigravity & Agent Skills v1; Windows 11 / cross-platform"
metadata:
  origin: "internal"
  verified_date: "2026-12-03"
  official_sources: "https://learn.microsoft.com/en-us/windows/win32/shell/knownfolderid; https://www.sqlite.org/wal.html"
---

# Launcher Profiles, Library & Settings *(Skill interne SKILLIA — non officiel)*

> **Origine** : Skill interne SKILLIA · **Vérifié le** : 2026-12-03
> **Sources officielles** : [Windows Known Folder IDs](https://learn.microsoft.com/en-us/windows/win32/shell/knownfolderid), [SQLite WAL Mode](https://www.sqlite.org/wal.html)

## 1. Connaissances de référence
- **Emplacements Windows standards** :
  - Données locales machine/caches/installations par défaut : `%LocalAppData%\<Vendor>\<Launcher>\`
  - Profils & préférences utilisateur légères : `%AppData%\<Vendor>\<Launcher>\`
  - Bibliothèques multi-disques : autoriser l'utilisateur à déclarer plusieurs `LibraryRoot` (ex. `D:\Games`, `E:\Apps`) et déplacer un titre d'une bibliothèque à l'autre.
- **Isolation de profils** : chaque profil possède son propre ID, ses filtres/favoris, ses options de lancement (`launchArgs`, `envOverrides`, `pinnedVersion`) et, si le jeu le supporte, un dossier de profil/mods dédié.

## 2. Dépendances
- Complémentaires : `launcher-cache-storage`, `launcher-version-manager`, `launcher-authentication`.

## 3. Procédure de modélisation
1. **Schéma paramètres versionné (`settings.json`)** : inclure `"schemaVersion": 1` et écrire des fonctions de migration pures `migrateV1ToV2(data)` avec sauvegarde préalable `.bak`.
2. **Catalogue bibliothèque local (SQLite WAL)** : tables `library_roots`, `installed_titles`, `profiles`, `profile_title_overrides`, `play_sessions`.
3. **Validation des arguments de lancement personnalisés** : tokenizer proprement en tableau d'arguments (`string[]`) sans jamais concaténer dans une ligne de commande shell.
4. **Détection d'installations existantes (« Locate Existing Game »)** : scanner un dossier choisi par l'utilisateur contre le manifeste officiel et ne réparer que les fichiers divergents.

## 4. Vérification
- Changer de profil bascule immédiatement la bibliothèque, les favoris et les options sans fuite de données entre comptes.
- Un `settings.json` tronqué ou corrompu bascule proprement sur le backup `.bak` ou les valeurs par défaut sûres.
