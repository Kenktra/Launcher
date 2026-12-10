# Skills installés — GameLauncher

Sélection vérifiée de **14 Skills** issue de la bibliothèque Google Drive
`skills/` (dossier public, lecture seule), installée au format Agent Skills
(`<nom>/SKILL.md`, un seul niveau de profondeur).

Chaque Skill a été lu avant installation. Aucun script, binaire, `evals/` ou
`SKILLIA_SOURCE.json` provenant de la bibliothèque n'a été copié ni exécuté.

| Skill | Domaine | À charger quand… |
|---|---|---|
| `launcher-system-architecture` | Architecture launcher | Concevoir ou refondre le plan de contrôle, les manifestes, la machine à états d'installation |
| `api-and-interface-design` | API | Créer/modifier des routes REST, des contrats TypeScript, des erreurs normalisées |
| `backend-architecture-patterns` | Architecture backend | Séparer domaine/application/infrastructure, éviter les cycles de dépendances |
| `auth-implementation-patterns` | Authentification | Sessions, mots de passe, RBAC, brute-force, bootstrap d'administration |
| `security-and-hardening` | Sécurité | Toute entrée utilisateur, upload, permission, secret, session |
| `database-schema-designer` | Données | Modéliser studios, projets, versions, soumissions, rôles |
| `frontend-ui-engineering` | Frontend | Construire des écrans production, éviter l'esthétique IA générique |
| `tailwind-design-system` | Design system | Tokens Tailwind v4, thèmes, variantes de composants |
| `design-system-patterns` | Design system | Hiérarchie primitive → sémantique → composant, infrastructure de thèmes |
| `visual-design-foundations` | Direction artistique | Typographie, couleur, espacement, iconographie, Liquid Glass |
| `responsive-design` | Responsive | Mobile d'abord, container queries, cibles tactiles 44 px |
| `accessibility-compliance` | Accessibilité | WCAG 2.2 AA, ARIA, focus, contrastes, mouvement réduit |
| `javascript-testing-patterns` | Tests | Tests unitaires/intégration Vitest, AAA, cas d'erreur |
| `e2e-testing-patterns` | Tests | Parcours Playwright, sélecteurs stables, indépendance des tests |

## Skills internes du launcher

Ces documents décrivent l'état réel du launcher natif, pas une fonctionnalité visible.

| Skill | Domaine | À charger quand… |
|---|---|---|
| `launcher-system-architecture` | Architecture launcher | Concevoir le plan de contrôle et les manifestes |
| `launcher-profiles-library` | Profils, bibliothèque, migrations, arguments | Modifier les comptes, les préférences, la bibliothèque ou le centre de contrôle |

## Règles transverses retenues

1. **Valider à la frontière, faire confiance à l'intérieur** : toute route API
   valide ses entrées avant d'appeler le domaine.
2. **Une seule forme d'erreur** : enveloppe `{ success, message, errors }`
   cohérente, jamais de trace interne exposée.
3. **Autorisation serveur obligatoire** : cacher un bouton n'est jamais une
   protection ; chaque route sensible revérifie session + permission.
4. **Tokens sémantiques** : aucune couleur/ombre codée en dur dans un écran ;
   tout passe par les variables de thème (8 palettes).
5. **Mobile d'abord** : 320 px → 768 px → 1024 px → 1440 px, cibles tactiles
   ≥ 44 px, pas de débordement horizontal.
6. **Aucune affirmation de sécurité non vérifiée** : un fichier est décrit
   comme « contrôles structurels effectués », jamais « sûr » sans antivirus.

Voir [`docs/SKILLS_LIBRARY_AUDIT.md`](../../docs/SKILLS_LIBRARY_AUDIT.md) pour
l'audit complet de la bibliothèque, les doublons et les skills écartés.
