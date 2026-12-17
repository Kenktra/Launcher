# Widgets et menus contextuels

## Widgets intégrés

| Type | Nom | Priorité | Taille par défaut | Options |
|---|---|---|---|---|
| `clock` | Horloge | normale | 2 × 1 | format 24 h / 12 h, date |
| `calendar` | Calendrier | basse | 2 × 2 | — |
| `quickNotes` | Notes rapides | normale | 2 × 2 | texte local |
| `weather` | Météo | basse | 2 × 1 | ville (Open-Meteo, si en ligne) |
| `timer` | Minuteur | normale | 2 × 1 | durée en minutes |
| `stopwatch` | Chronomètre | normale | 2 × 1 | tours |
| `gameStats` | Statistiques de jeu | normale | 2 × 1 | — |
| `downloads` | Suivi des téléchargements | normale | 2 × 1 | — |
| `friends` | Activité des amis | basse | 2 × 2 | — |
| `system` | Informations système | basse | 2 × 1 | — |
| `shortcuts` | Raccourcis vers les applications | normale | 2 × 1 | applications affichées, dossiers d’applications |

Chaque widget peut être ajouté, supprimé, déplacé (boutons ou glisser-déposer),
redimensionné (largeur 1–4, hauteur 1–3, bornes minimales par widget), réduit et
configuré. Les widgets de priorité basse sont suspendus par le mode Lite.

Les widgets sont enregistrés dans `gl.launcher.widgets.v1` (instances + widgets
communautaires installés) et inclus dans les presets (`widgets`).

## Menus contextuels

Contextes : `edge` (bord droit de l'écran), `library` (jeux), `widget`,
`shortcut`, `notification`. Pour chaque contexte, l'utilisateur active/désactive
les actions et choisit leur ordre dans **Widgets & menus contextuels**. La
configuration est enregistrée dans `gl.launcher.context-menus.v1`.

## Widgets communautaires — format `onyx.widget` v1

```json
{
  "format": "onyx.widget",
  "version": 1,
  "id": "mon-widget",
  "name": "Mon widget",
  "author": "Boss",
  "description": "Ce que fait le widget.",
  "versionTag": "1.0.0",
  "permissions": ["theme:read", "storage", "time:read", "notifications:post"],
  "defaultSize": { "w": 2, "h": 1 },
  "source": "document.getElementById('root').textContent = 'Bonjour Boss';"
}
```

### Sécurité et limites

- Le code tourne dans une **iframe `sandbox="allow-scripts"`** : pas de
  `allow-same-origin`, pas de formulaires, pas de pop-ups, aucun accès au DOM du
  launcher.
- **CSP stricte** dans le document : `default-src 'none'`, `connect-src 'none'`,
  `img-src data:`. Aucun appel réseau n'est possible.
- Le code ne doit pas contenir de balise `<script>` (il est déjà exécuté dans
  son bac à sable) ; toute balise `</script` est échappée.
- Les messages `postMessage` sont filtrés par `WidgetBridge` :
  - source vérifiée (`event.source === iframe.contentWindow`) ;
  - permissions explicites uniquement (`theme:read`, `storage`, `time:read`,
    `notifications:post`) ;
  - débit limité à 40 messages par seconde ;
  - stockage limité à 16 Ko par widget ;
  - notifications limitées à 5 par minute et 140 caractères.
- L'utilisateur voit les permissions demandées et doit les accepter avant
  l'installation, dans **Widgets & menus contextuels** comme dans l’aperçu de la
  boutique locale (case de consentement obligatoire pour les widgets et les packs
  qui en contiennent). Les erreurs du widget sont affichées sans casser le launcher.

### API `window.OnyxWidget`

```js
// permission theme:read — { type: 'theme', theme: { accent, text, muted, surface, radius } }
// ou { error: 'permission-refusee' }
const theme = await OnyxWidget.getTheme();
// permission time:read — { type: 'time', iso } ou { error: 'permission-refusee' }
const time = await OnyxWidget.getTime();
// permission storage — { type: 'storage', key, value: string | null } ou { error }
const stored = await OnyxWidget.storage.get(key);
// permission storage — { type: 'storage:set', ok: true } ou { error: 'quota-depasse' | ... }
await OnyxWidget.storage.set(key, value);
// permission notifications:post — null (notification postée) ou { error: 'debit-depasse' | ... }
await OnyxWidget.notify('Texte');
```

Toutes les réponses d’erreur sont de la forme `{ error: 'permission-refusee' | 'debit-depasse' | ... }`.

Le thème actif est aussi injecté en CSS (`--accent` via `.accent`, couleurs de
texte) et poussé via `window.OnyxWidgetOnTheme(theme)` quand il change.

### Installation

Page **Widgets & menus contextuels** (`/widgets`) : coller ou importer un paquet
JSON, cliquer **Analyser le widget**, lire les permissions, cocher l'accord puis
**Installer le widget**. Le widget est ajouté à l'accueil et peut être retiré à
tout moment (la désinstallation retire aussi ses instances).
