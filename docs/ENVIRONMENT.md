# Environnement d'exécution — GameLauncher

Ce document décrit l'environnement de référence du serveur **Node.js/Express** réellement utilisé.

## Runtime

| Élément | Valeur |
|---|---|
| Système | Linux x64 (workspace de développement Freebuff) |
| Runtime | Node.js 20+ (vérifié avec Node 22/26 selon l'image) |
| Gestionnaire | Bun (recommandé) ou npm avec `package-lock.json` |
| Port HTTP | `3000` par défaut (`PORT`) |
| Frontend | React 19, TypeScript, Vite 8, Tailwind CSS 4 |
| Persistance | Fichier JSON atomique + fichiers de builds locaux |

Aucun service externe (PostgreSQL, MinIO, Docker) n'est requis pour lancer l'application. Le projet
C# `backend/` et l'application Tauri `apps/desktop/` sont des prototypes historiques qui ne font pas
partie du chemin d'exécution.

## Configuration

Le serveur lit les variables suivantes (voir `.env.example`) :

| Variable | Valeur par défaut | Rôle |
|---|---|---|
| `PORT` | `3000` | Port HTTP |
| `PLATFORM_DATA_DIR` | `backend/data` | Données persistantes et uploads |
| `SUPER_ADMIN_BOOTSTRAP_TOKEN` | généré | Jeton à usage unique pour `Kenktra_7003` |
| `SEED_DEMO_ACCOUNTS` | actif hors production | Comptes de démonstration |
| `NODE_ENV` | `development` | `production` sert `dist/` et coupe les seeds |

Ne jamais commiter de `.env`, de jeton ou de mot de passe. Le fichier `.env.example` ne contient que
des noms de variables et des valeurs de développement non sensibles.

## Commandes

```bash
bun install --frozen-lockfile
bunx tsx server.ts
npx tsc --noEmit
bunx vite build
bunx tsx --test tests/platform-api.test.ts tests/legacy-admin-guards.test.ts
```

## Réseau et preview

En développement, Vite est monté dans Express et accepte l'hôte de preview fourni par la plateforme.
Ne pas utiliser `allowedHosts: true` ni désactiver l'authentification pour faire fonctionner une
preview. En production, servir l'application derrière un reverse proxy HTTPS qui transmet l'origin
réel ; le serveur ne fait pas confiance à un en-tête `Host` fourni par le client pour construire des
URLs absolues.
