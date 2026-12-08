# Environnement d'exécution — GameLauncher

Ce document décrit l'environnement de référence du serveur **Node.js/Express** réellement utilisé.

## Runtime

| Élément | Valeur |
|---|---|
| Système | Linux x64 (workspace de développement Freebuff) ; Windows/macOS possibles |
| Runtime | Node.js 20+ |
| Gestionnaire | Bun (recommandé, `bun.lock`) ou npm |
| Port HTTP | `3000` par défaut (`PORT`) |
| Frontend | React 19, TypeScript, Vite 8, Tailwind CSS 4 |
| Persistance | Fichier JSON atomique + fichiers de builds locaux |

Aucun service externe (PostgreSQL, MinIO, Docker) n'est requis pour lancer l'application. Le client
Tauri `apps/desktop/` est optionnel et charge la même application web.

## Configuration

Le serveur charge `.env` via `dotenv` puis lit les variables suivantes (voir `.env.example`) :

| Variable | Valeur par défaut | Rôle |
|---|---|---|
| `PORT` | `3000` | Port HTTP |
| `PLATFORM_DATA_DIR` | `data` | Données persistantes et uploads |
| `LAUNCHER_RELEASES_DIR` | `public/releases` | Installateurs du client de bureau |
| `SUPER_ADMIN_BOOTSTRAP_TOKEN` | généré | Jeton à usage unique pour `Kenktra_7003` |
| `SEED_DEMO_ACCOUNTS` | actif hors production | Comptes de démonstration |
| `NODE_ENV` | `development` | `production` sert `dist/` et coupe les seeds |

Ne jamais commiter de `.env`, de jeton ou de mot de passe. `.env.example` ne contient que des noms de
variables et des valeurs de développement non sensibles.

## Commandes

```bash
bun install --frozen-lockfile
bunx tsx server.ts
npx tsc --noEmit
bunx vite build
npm run test:api
npm run test:ui
```

## Réseau et preview

En développement, Vite est monté dans Express et accepte l'hôte de preview fourni par la plateforme.
Ne pas utiliser `allowedHosts: true` ni désactiver l'authentification pour faire fonctionner une
preview. En production, servir l'application derrière un reverse proxy HTTPS qui transmet l'origin
réel ; le serveur ne fait pas confiance à un en-tête `Host` fourni par le client pour construire des
URLs absolues.
