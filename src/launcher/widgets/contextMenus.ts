import { create } from 'zustand';
import { persist } from 'zustand/middleware';

/**
 * Menus contextuels personnalisables : bord de l'écran, jeux de la
 * bibliothèque, widgets, raccourcis et notifications. Chaque contexte possède
 * un catalogue d'actions ; l'utilisateur choisit celles qui sont affichées et
 * leur ordre.
 */

export type ContextMenuContext = 'edge' | 'library' | 'widget' | 'shortcut' | 'notification';

export interface ContextActionDef {
  id: string;
  label: string;
  description: string;
}

export const CONTEXT_ACTIONS: Record<ContextMenuContext, ContextActionDef[]> = {
  edge: [
    { id: 'search', label: 'Recherche instantanée', description: 'Ouvrir la recherche (Ctrl K)' },
    { id: 'notifications', label: 'Centre de notifications', description: 'Voir les notifications' },
    { id: 'lite', label: 'Basculer le mode Lite', description: 'Activer ou désactiver le mode Lite' },
    { id: 'widgets', label: 'Gérer les widgets', description: 'Ouvrir la page Widgets' },
    { id: 'profile', label: 'Changer de profil', description: 'Ouvrir le sélecteur de mode' },
  ],
  library: [
    { id: 'launch', label: 'Lancer le jeu', description: 'Démarrer le jeu sélectionné' },
    { id: 'favorite', label: 'Favori', description: 'Ajouter ou retirer des favoris' },
    { id: 'pin', label: 'Épingler', description: 'Épingler ou désépingler dans la bibliothèque' },
    { id: 'hide', label: 'Masquer', description: 'Masquer ou afficher le jeu' },
    { id: 'openCatalog', label: 'Ouvrir la fiche', description: 'Voir la fiche du jeu dans le catalogue' },
  ],
  widget: [
    { id: 'configure', label: 'Configurer', description: 'Modifier les options du widget' },
    { id: 'collapse', label: 'Réduire / déplier', description: 'Replier le widget' },
    { id: 'moveBack', label: 'Déplacer avant', description: 'Placer le widget plus tôt' },
    { id: 'moveForward', label: 'Déplacer après', description: 'Placer le widget plus loin' },
    { id: 'resizeUp', label: 'Agrandir', description: 'Augmenter la largeur et la hauteur' },
    { id: 'resizeDown', label: 'Réduire', description: 'Diminuer la largeur et la hauteur' },
    { id: 'remove', label: 'Supprimer', description: 'Retirer le widget de l’accueil' },
  ],
  shortcut: [
    { id: 'open', label: 'Ouvrir', description: 'Ouvrir le raccourci' },
    { id: 'pin', label: 'Épingler sur l’accueil', description: 'Ajouter aux raccourcis épinglés' },
    { id: 'hide', label: 'Masquer', description: 'Masquer ce raccourci' },
  ],
  notification: [
    { id: 'markRead', label: 'Marquer comme lue', description: 'Marquer la notification comme lue' },
    { id: 'pin', label: 'Épingler sur l’accueil', description: 'Transformer en rappel épinglé' },
    { id: 'remove', label: 'Supprimer', description: 'Retirer la notification' },
  ],
};

export const CONTEXT_LABELS: Record<ContextMenuContext, string> = {
  edge: 'Bord de l’écran',
  library: 'Jeux de la bibliothèque',
  widget: 'Widgets',
  shortcut: 'Raccourcis',
  notification: 'Notifications',
};

export interface ContextMenuEntry {
  id: string;
  enabled: boolean;
}

export type ContextMenuConfig = Record<ContextMenuContext, ContextMenuEntry[]>;

export const CONTEXT_MENUS_STORAGE_KEY = 'gl.launcher.context-menus.v1';

export function defaultContextMenus(): ContextMenuConfig {
  return {
    edge: CONTEXT_ACTIONS.edge.map((action) => ({ id: action.id, enabled: true })),
    library: CONTEXT_ACTIONS.library.map((action) => ({ id: action.id, enabled: true })),
    widget: CONTEXT_ACTIONS.widget.map((action) => ({ id: action.id, enabled: true })),
    shortcut: CONTEXT_ACTIONS.shortcut.map((action) => ({ id: action.id, enabled: true })),
    notification: CONTEXT_ACTIONS.notification.map((action) => ({ id: action.id, enabled: true })),
  };
}

function sanitizeConfig(raw: unknown): ContextMenuConfig {
  const base = defaultContextMenus();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return base;
  const source = raw as Partial<Record<ContextMenuContext, unknown>>;
  for (const context of Object.keys(base) as ContextMenuContext[]) {
    const entries = source[context];
    if (!Array.isArray(entries)) continue;
    const known = new Set(CONTEXT_ACTIONS[context].map((action) => action.id));
    const seen = new Set<string>();
    const next: ContextMenuEntry[] = [];
    for (const entry of entries) {
      if (!entry || typeof entry !== 'object') continue;
      const id = (entry as { id?: unknown }).id;
      if (typeof id !== 'string' || !known.has(id) || seen.has(id)) continue;
      seen.add(id);
      next.push({ id, enabled: (entry as { enabled?: unknown }).enabled !== false });
    }
    // Les nouvelles actions du catalogue sont ajoutées à la fin, activées.
    for (const action of CONTEXT_ACTIONS[context]) {
      if (!seen.has(action.id)) next.push({ id: action.id, enabled: true });
    }
    base[context] = next;
  }
  return base;
}

interface ContextMenuState {
  config: ContextMenuConfig;
  toggleAction: (context: ContextMenuContext, actionId: string) => void;
  moveAction: (context: ContextMenuContext, actionId: string, direction: 'up' | 'down') => void;
  resetContextMenus: () => void;
}

export const useContextMenuStore = create<ContextMenuState>()(
  persist(
    (set) => ({
      config: defaultContextMenus(),
      toggleAction: (context, actionId) =>
        set((state) => ({
          config: {
            ...state.config,
            [context]: state.config[context].map((entry) =>
              entry.id === actionId ? { ...entry, enabled: !entry.enabled } : entry,
            ),
          },
        })),
      moveAction: (context, actionId, direction) =>
        set((state) => {
          const entries = [...state.config[context]];
          const index = entries.findIndex((entry) => entry.id === actionId);
          if (index < 0) return state;
          const target = direction === 'up' ? index - 1 : index + 1;
          if (target < 0 || target >= entries.length) return state;
          [entries[index], entries[target]] = [entries[target], entries[index]];
          return { config: { ...state.config, [context]: entries } };
        }),
      resetContextMenus: () => set({ config: defaultContextMenus() }),
    }),
    {
      name: CONTEXT_MENUS_STORAGE_KEY,
      version: 1,
      partialize: (state) => ({ config: state.config }),
      merge: (persisted, current) => {
        const raw = persisted as { config?: unknown } | undefined;
        return { ...current, config: sanitizeConfig(raw?.config) };
      },
    },
  ),
);

/** Actions activées d'un contexte, dans l'ordre choisi par l'utilisateur. */
export function enabledActions(context: ContextMenuContext, config: ContextMenuConfig): ContextActionDef[] {
  const defs = new Map(CONTEXT_ACTIONS[context].map((action) => [action.id, action]));
  return config[context]
    .filter((entry) => entry.enabled)
    .map((entry) => defs.get(entry.id))
    .filter((action): action is ContextActionDef => Boolean(action));
}
