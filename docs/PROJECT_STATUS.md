# État du projet — GameLauncher

> Dernière mise à jour : 8 décembre 2026, branche `freebuff/7a212379637cb0a90312a44e`.

## Ce qui est opérationnel

| Domaine | État | Détail |
|---|---|---|
| Serveur | Opérationnel | `server.ts` (Express + Vite), port `3000`, persistance JSON atomique |
| Super Admin unique | Opérationnel | `Kenktra_7003`, bootstrap par jeton à usage unique, compte protégé |
| Rôles & permissions | Opérationnel | Rôles globaux configurables, décisions de publication réservées au Super Admin |
| Studios | Opérationnel | Création, membres, rôles internes, page publique, espace de gestion |
| Publication | Opérationnel | Assistant 7 étapes, autosave, SHA-256, file de revue, décisions et publication |
| Mise à jour de jeu | Opérationnel | Nouvelle version, version publique conservée pendant la revue, snapshot public figé |
| DISCOVER | Opérationnel | Catalogue des jeux publiés, recherche, filtres, fiches détaillées |
| Profil joueur | Opérationnel | Statistiques, historique, badges, XP, récompenses ; MY UNIVERSE 3D supprimé |
| Thèmes | Opérationnel | 8 palettes Liquid Glass, Silver Mist clair comme direction de référence |
| Signalements | Opérationnel | Création par les joueurs, file réelle dans l'administration, résolution auditée |

## Vérifications réelles

| Commande | Résultat |
|---|---|
| `npx tsc --noEmit` | 0 erreur |
| `bunx vite build` | build réussi |
| `bunx tsx --test tests/platform-api.test.ts tests/legacy-admin-guards.test.ts` | 12 sous-tests API + 2 tests de garde legacy, 0 échec (14/14) |
| `npx vitest run` | 11 tests UI, 0 échec |

## Limites connues

- Aucun antivirus n'est installé : les fichiers sont contrôlés structurellement (taille, extension,
  magic bytes, SHA-256) et l'absence d'analyse antivirus est affichée honnêtement.
- Aucun installateur desktop signé n'est distribué : le launcher s'ouvre dans le navigateur.
- Les prototypes `backend/` (C#) et `apps/desktop/` (Tauri) ne sont pas exécutés par l'application.
- Le catalogue de démonstration n'est exposé qu'en développement
  (`NODE_ENV !== 'production'` et `SEED_DEMO_ACCOUNTS !== 'false'`).
