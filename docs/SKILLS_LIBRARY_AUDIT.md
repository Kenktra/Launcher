# Audit de la bibliothèque de Skills (Google Drive) — GameLauncher

Date de l'audit : 8 décembre 2026
Bibliothèque source : `https://drive.google.com/drive/folders/16yz4GKeBfOuVa7_wCmFZ_HBrEe_Y4DNO`
Dossier Skills : `skills/` (id `1V1KzI3xT8KzGFK4oIjZpSHZ95i4-h7l6`)

---

## 1. Synthèse

| Indicateur | Valeur observée |
|---|---|
| Entrées parcourues (dossiers + fichiers) | **2 255** |
| Fichiers `SKILL.md` distincts | **329** |
| Catégories de premier niveau | **11** (`00_CORE` → `10_ROUTER`) + `Jeu` |
| Skills lus (frontmatter + instructions et sections clés) | **16** |
| Skills installés dans le dépôt | **14** |
| Skills écartés après lecture | **2** |
| Doublons / recouvrements écartés | **~300** (dont 83 dans `Jeu/`) |
| Scripts exécutés depuis la bibliothèque | **0** |
| Écritures sur Google Drive | **0** |
| Ancienne structure `.agent/skills/` | absente |
| Ancienne structure `.agents/skills/` | **absente** avant cet audit |

### Constat important sur l'état du dépôt

Le `README.md` et `docs/SKILLS_REPORT.md` affirment qu'un jeu de **28 Skills**
est installé dans `.agents/skills/`. Au début de cette mission, **ni
`.agent/skills/` ni `.agents/skills/` n'existaient** dans le dépôt, et le dossier
`skillia/` mentionné par le rapport était absent. Les 28 Skills n'ont donc jamais
été versionnés (ou ont été supprimés). Le présent audit repart de la
bibliothèque réelle du Drive et installe une sélection vérifiée de 14 Skills.

---

## 2. Contenu réel de la bibliothèque

Répartition des 329 `SKILL.md` par catégorie :

| Catégorie | Skills | Contenu |
|---|---:|---|
| `00_CORE` | 16 | Orchestration d'agents, contexte, prompt engineering, routage |
| `01_DEVELOPMENT` | 79 | Langages, frontend, backend, desktop, mobile, game dev, launcher engineering (16 modules) |
| `02_AI_AND_ML` | 16 | LLM, agents IA, RAG, embeddings, ML |
| `03_DESIGN_AND_CREATIVE` | 28 | UI/UX, pixel art, 2D/3D, shaders, audio, game art |
| `04_INFRASTRUCTURE` | 37 | Docker, Kubernetes, Linux/Windows, réseau, cloud, CI/CD, monitoring |
| `05_DATA_AND_DATABASES` | 13 | SQL, PostgreSQL, MySQL, MongoDB, Redis, migrations, dataviz |
| `06_SECURITY_AND_TESTING` | 28 | Sécurité défensive, secure dev, code review, tests unit/intégration/E2E/perf |
| `07_PRODUCTIVITY` | 11 | Git/GitHub, ADR, spec, wiki, gestion de projet, shipping |
| `08_SPECIALIZED` | 17 | Game design, architecture launcher, serveurs multijoueurs |
| `10_ROUTER` | 1 | Routeur Python SKILLIA (`skillia-router`) |
| `Jeu` | 83 | Collection thématique jeu vidéo (dont doublons : `vitest`, `playwright-*`, `game-ui-ux`) |
| **Total** | **329** | |

Le dossier `09_META` existe mais ne contient que des index/rapports, aucun
`SKILL.md` : il n'est donc pas compté comme catégorie de skills.

Chaque Skill suit le standard Agent Skills : frontmatter YAML (`name`,
`description`), instructions en Markdown, parfois `references/`, `evals/` et
`scripts/`. La bibliothèque est la même source que `skillia/` décrite dans
`docs/SKILLS_REPORT.md`, avec une dérive de version (329 skills ici contre 325
annoncés).

---

## 3. Méthode d'accès (lecture seule)

1. Listing public des dossiers via
   `https://drive.google.com/embeddedfolderview?id=<FOLDER_ID>` (HTTP GET).
2. Téléchargement des `SKILL.md` via
   `https://drive.google.com/uc?export=download&id=<FILE_ID>` (HTTP GET).
3. Aucun jeton OAuth, aucun appel d'écriture, aucune synchronisation montante.
4. Les scripts Python de la bibliothèque (`SKILLIA_SOURCE.json`, `scripts/`,
   `10_ROUTER/skillia_router.py`) n'ont **pas** été exécutés : provenance non
   vérifiée localement et aucune nécessité pour la mission.
5. Seul le contenu textuel `SKILL.md` a été copié dans le dépôt.

### Confirmation explicite

**Google Drive n'a subi aucune modification.** Toutes les opérations ont été des
`GET` en lecture seule sur une arborescence publique partagée. Aucun fichier
n'a été créé, renommé, déplacé, remplacé, supprimé ou synchronisé côté Drive.
La bibliothèque reste strictement intacte.

---

## 4. Skills consultés et installés

### 4.1 Installés (14)

Chemins source → destination dans `.agents/skills/` :

| # | Skill installé | Chemin source Drive | Taille |
|---:|---|---|---:|
| 1 | `launcher-system-architecture` | `08_SPECIALIZED/launcher-systems/launcher-system-architecture` | 4,6 Ko |
| 2 | `api-and-interface-design` | `01_DEVELOPMENT/software-architecture/api-and-interface-design` | 10,3 Ko |
| 3 | `backend-architecture-patterns` | `01_DEVELOPMENT/backend/architecture/backend-architecture-patterns` | 7,9 Ko |
| 4 | `auth-implementation-patterns` | `01_DEVELOPMENT/backend/authentication/auth-implementation-patterns` | 2,7 Ko |
| 5 | `security-and-hardening` | `06_SECURITY_AND_TESTING/secure-development/security-and-hardening` | 11,1 Ko |
| 6 | `database-schema-designer` | `05_DATA_AND_DATABASES/sql/database-schema-designer` | 10,1 Ko |
| 7 | `frontend-ui-engineering` | `01_DEVELOPMENT/frontend/ui-components/frontend-ui-engineering` | 10,4 Ko |
| 8 | `tailwind-design-system` | `01_DEVELOPMENT/frontend/html-css/tailwind-design-system` | 5,3 Ko |
| 9 | `design-system-patterns` | `03_DESIGN_AND_CREATIVE/ui-ux/design-system-patterns` | 4,0 Ko |
| 10 | `visual-design-foundations` | `03_DESIGN_AND_CREATIVE/ui-ux/visual-design-foundations` | 7,2 Ko |
| 11 | `responsive-design` | `01_DEVELOPMENT/frontend/responsive-design/responsive-design` | 2,0 Ko |
| 12 | `accessibility-compliance` | `03_DESIGN_AND_CREATIVE/ui-ux/accessibility-compliance` | 2,4 Ko |
| 13 | `javascript-testing-patterns` | `06_SECURITY_AND_TESTING/unit-testing/javascript-testing-patterns` | 14,6 Ko |
| 14 | `e2e-testing-patterns` | `06_SECURITY_AND_TESTING/e2e-testing/e2e-testing-patterns` | 4,2 Ko |

Le contenu des `SKILL.md` est conservé à l'identique, à une exception près : le
champ YAML `name` a été normalisé pour correspondre au nom du dossier lorsque la
source différait (`architecture-patterns` → `backend-architecture-patterns`),
conformément au standard Agent Skills.

### 4.2 Lus puis écartés (2)

| Skill | Raison de l'exclusion |
|---|---|
| `01_DEVELOPMENT/backend/servers/nodejs-backend-patterns` | Contenu générique (2 Ko) entièrement recouvert par `backend-architecture-patterns`, `api-and-interface-design` et `security-and-hardening`. Évite un doublon dans le contexte. |
| `05_DATA_AND_DATABASES/database-migrations/database-migration` | Spécifique aux ORM Prisma/TypeORM/Sequelize ; le projet utilise un store JSON côté runtime Node (le prototype C# a été retiré). Les règles de rollback/sauvegarde utiles sont déjà dans `database-schema-designer`. |

---

## 5. Doublons et recouvrements avec `docs/SKILLS_REPORT.md`

Le rapport précédent liste 28 Skills « installés ». Huit d'entre eux font partie
de la présente installation, réalisée cette fois avec le contenu réel :

`launcher-system-architecture`, `backend-architecture-patterns`,
`auth-implementation-patterns`, `security-and-hardening`,
`frontend-ui-engineering`, `tailwind-design-system`,
`javascript-testing-patterns`, `e2e-testing-patterns`.

Les 20 autres Skills annoncés par le rapport n'ont **pas** été réinstallés :
`monorepo-management`, `dotnet-backend-patterns`, `api-design-principles`,
`websocket-realtime`, `supabase-postgres-best-practices`, `database-migration`,
`tauri-v2-launcher`, `launcher-download-engine`, `launcher-install-manager`,
`launcher-integrity-verification`, `launcher-process-manager`,
`react-best-practices`, `react-state-management`, `typescript-advanced-types`,
`rust-async-patterns`, `launcher-authentication`, `launcher-auto-updates`,
`object-storage`, `openapi-spec-generation`, `docker-compose-patterns`.

Motifs : soit déjà couverts par la sélection ci-dessus, soit hors périmètre de
cette mission (desktop Rust/Tauri, infra Docker/S3, OpenAPI), soit remplacés par
des Skills plus généraux. Le client Tauri concerné existe dans `apps/desktop` ;
le prototype C# a été retiré. Cette mission porte sur la plateforme web, l'API
Node opérationnelle et l'expérience launcher.

Recouvrements assumés et justifiés :

- `api-and-interface-design` remplace `api-design-principles` (même domaine,
  contenu plus complet sur les contrats, le versioning et les erreurs).
- `design-system-patterns` complète `tailwind-design-system` : le premier couvre
  la hiérarchie de tokens et le théming, le second la configuration Tailwind v4.
- `database-schema-designer` avait été écarté par le rapport au profit de
  `supabase-postgres-best-practices` + `database-migration`, tous deux absents
  du dépôt ; il est donc réintroduit ici.
- `visual-design-foundations` avait été écarté au profit du Skill global
  `unslop`, absent de ce dépôt ; il est réintroduit pour la direction artistique
  Liquid Glass.

Doublons internes à la bibliothèque (non installés) : `Jeu/vitest` vs
`06_SECURITY_AND_TESTING/unit-testing/javascript-testing-patterns`,
`Jeu/playwright-e2e` vs `06_SECURITY_AND_TESTING/e2e-testing/e2e-testing-patterns`,
`Jeu/game-ui-ux` vs `03_DESIGN_AND_CREATIVE/ui-ux/game-ui-ux`, ainsi que les
variantes `pixel-perfect*`. La collection `Jeu/` (83 skills) recoupe largement
les autres catégories.

---

## 6. Skills écartés et raisons

| Famille | Exemples | Raison |
|---|---|---|
| Desktop / launcher natif | `tauri-v2-launcher`, `electron-launcher`, `wpf-mvvm-launcher`, `launcher-download-engine`, `launcher-install-manager`, `launcher-integrity-verification`, `launcher-process-manager`, `launcher-auto-updates` | Déjà implémentés dans `apps/desktop/src-tauri` ; hors périmètre web de cette mission. |
| Backend C# / infra | `dotnet-backend-patterns`, `object-storage`, `docker-compose-patterns`, `deployment-pipeline-design` | Le runtime opérationnel de cette mission est Node/Express ; pas de déploiement demandé. |
| Realtime / API doc | `websocket-realtime`, `openapi-spec-generation` | SignalR déjà intégré ; aucune documentation OpenAPI demandée. |
| React spécialisé | `react-best-practices`, `react-state-management`, `typescript-advanced-types` | Recouverts par `frontend-ui-engineering` ; l'application utilise déjà React 19 + Zustand + TS strict. |
| Publication externe | `steam-publish`, `itch-publish` | La mission demande un workflow de publication **interne** (soumission → revue Super Admin). |
| Game design / art | genres, `level-design`, `pixel-art`, `shader-programming`, `adaptive-game-music` | Aucun jeu à concevoir ; les jeux existants sont des démos jouables. |
| Mobile natif | `mobile-android-design`, `mobile-ios-design`, `react-native-architecture` | Le responsive demandé est web, pas du natif. |
| Routeur | `10_ROUTER/router-core/skillia-router` | Outil Python de la bibliothèque, non nécessaire et non exécuté. |
| Méta | `09_META/*` | Index et rapports, aucun `SKILL.md`. |

---

## 7. Règles concrètes appliquées à l'implémentation

### 1. `launcher-system-architecture`
- Séparer strictement **UI non privilégiée**, **plan de contrôle API** et
  **plan de données** ; l'UI ne reçoit aucune primitive d'exécution shell.
- Toute transition d'état d'un projet/jeu doit être explicite et reprendre après
  interruption ; une erreur porte un code, une catégorie et une action.
- Un artefact dont le SHA-256 ne correspond pas est rejeté avant tout remplacement.

### 2. `api-and-interface-design`
- Contrat d'abord : types et enveloppe de réponse définis avant les handlers.
- Une seule sémantique d'erreur (`400/401/403/404/409/422/500`) et validation
  uniquement aux frontières ; aucune trace interne renvoyée.
- Extensions additives et rétrocompatibles ; pagination sur les listes.

### 3. `backend-architecture-patterns`
- Dépendances orientées vers le domaine ; aucun cycle entre couches.
- Interfaces (ports) aux frontières, adaptateurs remplaçables (store JSON,
  stockage, notifications).
- Cas d'usage testables sans base réelle.

### 4. `auth-implementation-patterns`
- Jamais de mot de passe en clair ; hachage fort (scrypt/argon2).
- Contrôle d'autorisation systématique côté serveur, jamais uniquement côté UI.
- Rate limiting sur la connexion/bootstrap, sessions expirantes et révocables.

### 5. `security-and-hardening`
- Toute entrée externe est hostile : validation, taille, type, permissions.
- Aucun secret dans le code ou le dépôt ; aucune donnée sensible journalisée.
- Upload : extension + signature magique + checksum ; jamais d'exécution.
  Ne jamais qualifier un fichier de « sûr » sans analyse antivirus réelle.

### 6. `database-schema-designer`
- Modéliser d'abord le domaine (entités, relations, contraintes, accès).
- Normaliser, indexer les clés de recherche, utiliser des énumérations pour les
  états contrôlés (machine à états).
- Toute migration destructrice exige sauvegarde + rollback ; pas de perte de
  données existantes.

### 7. `frontend-ui-engineering`
- Pas d'« esthétique IA » : pas de violet par défaut, pas de dégradés gratuits,
  pas de cartes uniformes sans hiérarchie.
- Échelle d'espacement unique, hiérarchie typographique réelle, états loading /
  erreur / vide traités.
- Vérifier 320 / 768 / 1024 / 1440 px et la navigation clavier.

### 8. `tailwind-design-system`
- Tailwind v4 en CSS-first : `@theme` et tokens, pas de config JS parallèle.
- Variantes de composants explicites, focus visibles, dark/theme par variables.
- Aucune valeur arbitraire répétée en dur.

### 9. `design-system-patterns`
- Hiérarchie primitive → sémantique → composant.
- Nommer les tokens par usage (`text-primary`), pas par apparence.
- Tester chaque thème avec chaque composant ; une évolution de token est un
  changement d'API.

### 10. `visual-design-foundations`
- Échelle typographique et rythme vertical constants ; 2–3 graisses maximum.
- Contrastes vérifiés, espacement sur une échelle, aucun « magic number ».
- Ne pas oublier les états hover / focus / disabled.

### 11. `responsive-design`
- Mobile d'abord ; points de rupture selon le contenu, pas l'appareil.
- Container queries et unités fluides ; cibles tactiles ≥ 44 × 44 px.
- Surveiller le débordement horizontal, `100vh` mobile et le redimensionnement
  des images.

### 12. `accessibility-compliance`
- HTML sémantique avant ARIA ; labels associés, focus jamais supprimé.
- Skip link, ordre de tabulation logique, contraste WCAG 2.2 AA.
- Respecter `prefers-reduced-motion` et annoncer les changements dynamiques.

### 13. `javascript-testing-patterns`
- Structure AAA, noms descriptifs, isolation des dépendances externes.
- Tester les cas d'erreur et les frontières, pas les détails d'implémentation.
- Nettoyage systématique des données de test.

### 14. `e2e-testing-patterns`
- Sélecteurs stables (`data-testid`, rôle, label) ; jamais de `nth-child`.
- Tests indépendants, pas d'attente fixe, assertions sur le comportement visible.
- Nettoyer les données créées et limiter le nombre de parcours E2E.

---

## 8. Vérification finale

```text
$ find .agents/skills -maxdepth 2 -type f | sort
.agents/skills/accessibility-compliance/SKILL.md
.agents/skills/api-and-interface-design/SKILL.md
.agents/skills/auth-implementation-patterns/SKILL.md
.agents/skills/backend-architecture-patterns/SKILL.md
.agents/skills/database-schema-designer/SKILL.md
.agents/skills/design-system-patterns/SKILL.md
.agents/skills/e2e-testing-patterns/SKILL.md
.agents/skills/frontend-ui-engineering/SKILL.md
.agents/skills/javascript-testing-patterns/SKILL.md
.agents/skills/launcher-system-architecture/SKILL.md
.agents/skills/responsive-design/SKILL.md
.agents/skills/security-and-hardening/SKILL.md
.agents/skills/tailwind-design-system/SKILL.md
.agents/skills/visual-design-foundations/SKILL.md
```

- 14/14 fichiers présents, non vides (97 Ko au total), frontmatter YAML valide.
- Structure plate sur un niveau, compatible découverte automatique.
- Aucun script, aucune évaluation, aucun exécutable copié.
- `Google Drive` : **aucune modification**, lecture seule confirmée.
