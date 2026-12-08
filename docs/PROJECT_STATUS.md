# État du projet — GameLauncher

> Dernière mise à jour : 8 décembre 2026, branche `freebuff/7a212379637cb0a90312a44e`.

## Ce qui est opérationnel

| Domaine | État | Détail |
|---|---|---|
| Serveur | Opérationnel | `server.ts` (Express + Vite), port `3000`, persistance JSON atomique |
| Accès launcher | Opérationnel | `/launcher` détecte l'appareil, inventaire réel des installateurs, SHA-256 |
| Super Admin unique | Opérationnel | `Kenktra_7003`, bootstrap par jeton à usage unique, compte protégé |
| Rôles & permissions | Opérationnel | Rôles globaux configurables, décisions de publication réservées au Super Admin |
| Studios | Opérationnel | Création, membres, rôles internes, page publique, espace de gestion |
| Publication | Opérationnel | Assistant 7 étapes, autosave, SHA-256, file de revue, décisions et publication |
| Mise à jour de jeu | Opérationnel | Nouvelle version, version publique conservée pendant la revue, snapshot public figé |
| DISCOVER | Opérationnel | Catalogue des jeux publiés, recherche, filtres, fiches détaillées |
| Profil joueur | Opérationnel | Statistiques, historique, badges, XP, récompenses ; MY UNIVERSE 3D supprimé |
| Thèmes | Opérationnel | 8 palettes Liquid Glass, Silver Mist clair comme direction de référence |
| Signalements | Opérationnel | Création par les joueurs, file réelle dans l'administration, résolution auditée |
| Client desktop | Optionnel | Projet Tauri `apps/desktop/` compilable localement, aucun binaire livré |

## Vérifications réelles

| Commande | Résultat |
|---|---|
| `npx tsc --noEmit` | 0 erreur |
| `bunx vite build` | build réussi |
| `npm run test:api` | Tests HTTP API + gardes legacy + inventaire launcher, 0 échec |
| `npm run test:ui` | Tests Vitest navigation, recherche, publication, launcher et stores, 0 échec |

Les tests UI couvrent également le parcours de publication complet (étapes 1→7, validation,
soumission, checklist bloquante, autosave) et les recherches par saisie et paramètre d'URL.

## Nettoyage du legacy

- Prototype C# (`backend/`), runtimes .NET (`runtimes/`), infrastructure Docker/PostgreSQL
  (`infrastructure/`), solution Visual Studio et pages « développeur legacy » supprimés.
- Types 3D inutilisés retirés des contrats ; MY UNIVERSE reste absent de l'interface.
- Dépendances inutilisées (`three`, `@google/genai`, `motion`, `autoprefixer`) retirées.
- Données locales déplacées de `backend/data/` vers `data/` (ignoré par Git).
- `LANCER.bat` limité au vrai serveur Node.

## Limites connues

- Aucun antivirus n'est installé : les fichiers sont contrôlés structurellement (taille, extension,
  magic bytes, SHA-256) et l'absence d'analyse antivirus est affichée honnêtement.
- Aucun installateur desktop publié n'est distribué dans le dépôt : le launcher web reste disponible
  et `/launcher` explique comment compiler le client.
- Le client Tauri n'est pas compilé dans cet environnement Linux ; les paquets natifs doivent être
  produits et vérifiés sur les systèmes cibles.
- Le catalogue de démonstration n'est exposé qu'en développement
  (`NODE_ENV !== 'production'` et `SEED_DEMO_ACCOUNTS !== 'false'`).
