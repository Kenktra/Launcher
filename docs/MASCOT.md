# Mascotte Onyx — le Boss en noir

La mascotte officielle d’Onyx Boot est la silhouette noire fournie : un homme en costume,
chapeau fedora, chemise blanche, cravate noire et pince grise, mains dans les poches.
Onyx appelle toujours l’utilisateur **« Boss »**.

## Bibliothèque d’assets (`public/mascot/`)

| Dossier | Contenu |
|---|---|
| `manifest.json` | Version, dimensions de cellule (256 × 352), ordre des planches, animations |
| `svg/expressions/` | 10 expressions en SVG (fond transparent) |
| `svg/poses/` | 9 poses et situations en SVG |
| `svg/animations/` | 8 posters SVG animés (CSS interne, `prefers-reduced-motion` respecté) |
| `sprites/expressions.png` | Planche 5 × 2, cellules 256 × 352, ordre : `neutral, content, surprised, focused, confused, tired, proud, curious, disappointed, thinking` |
| `sprites/poses.png` | Planche 3 × 3, cellules 256 × 352, ordre : `standing, sitting, waving, pointing, download, presenting, error, celebrate, loading` |
| `sprites/<animation>.png` | Planche horizontale : `idle`, `blink`, `interact`, `appear`, `transition`, `welcome`, `success`, `waiting` |

Les PNG sont en RGBA transparent. Les planches sont générées par
`scripts/onyx-mascot/generate_mascot.py` (Pillow) à partir de la même géométrie que le
composant React : aucune déformation de la silhouette, aucun étirement.

## Expressions

`neutral`, `content` (content), `surprised` (surpris), `focused` (concentré), `confused`
(confus), `tired` (fatigué), `proud` (fier), `curious` (curieux), `disappointed` (déçu),
`thinking` (en réflexion). Les expressions sont de fins traits blancs sur le visage noir ;
la silhouette, les proportions, les couleurs (noir, blanc, pince grise) et le style restent
identiques à la référence.

Les anciens noms (`happy`, `success`, `alert`, `sleepy`, `wink`) restent acceptés comme
alias : `happy → content`, `success → proud`, `alert → surprised`, `sleepy → tired`,
`wink → content`.

## Poses

`standing`, `sitting`, `waving` (salue), `pointing` (pointe une information), `download`
(accompagne un téléchargement), `presenting` (présente un nouveau jeu), `error` (indique
une erreur), `celebrate` (célèbre une réussite), `loading` (accompagne un chargement).
Anciens noms acceptés : `float → standing`, `wave → waving`, `point → pointing`,
`hold → download`, `scan → presenting`.

## Animations

| Animation | Durée / boucle | Usage |
|---|---|---|
| `idle` | 6 images, 6 i/s, boucle | Respiration discrète et clignements |
| `blink` | 4 images, 8 i/s, boucle | Clignement des yeux |
| `interact` | 4 images, 10 i/s | Petite réaction à une interaction |
| `appear` | 4 images, 12 i/s | Apparition (fondu + montée) |
| `transition` | 4 images, 10 i/s | Transition entre expressions |
| `welcome` | 6 images, 10 i/s, boucle | Animation de bienvenue (salut) |
| `success` | 6 images, 10 i/s, boucle | Animation de succès (célébration) |
| `waiting` | 6 images, 8 i/s, boucle | Attente / chargement |

Le composant `OnyxMascot` (`src/launcher/mascot/OnyxMascot.tsx`) choisit l’animation selon
la pose (`waving → welcome`, `celebrate → success`, `loading → waiting`, sinon `idle`),
accepte une animation explicite et se désactive avec `animated={false}`. Les animations
sont coupées par `prefers-reduced-motion`, `html.reduce-motion` et le mode Lite.

## Emplacements d’intégration

Accueil (hero), bienvenue et connexion (`OnyxBubble`), chargements, téléchargements
(`OnyxHint`), scanner, assistant de publication (pose `download`), visite guidée
(`GuideMascot`), centre de notifications (messages et bannière), profil actif, mode Lite,
presets, widgets, thèmes et recherche instantanée. La mascotte reste discrète :
`OnyxHint` tient sur une ligne et `OnyxBubble` n’apparaît qu’à l’accueil et à la connexion.
Les contextes `launch`, `error`, `success` et `update` sont définis dans `onyxMessages.ts`
pour de futurs écrans dédiés ; les assets correspondants sont disponibles dans la
bibliothèque.

## Régénérer les assets

```bash
python3 -m venv /tmp/onyxvenv && /tmp/onyxvenv/bin/pip install Pillow
/tmp/onyxvenv/bin/python scripts/onyx-mascot/generate_mascot.py
```
