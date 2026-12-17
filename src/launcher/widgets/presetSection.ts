import { isPlainObject } from '@/launcher/presets/schema';
import { registerPresetSection } from '@/launcher/presets/registry';
import { useWidgetStore, widgetMeta, WIDGET_MAX_HEIGHT, WIDGET_MAX_WIDTH, type WidgetInstance } from './store';

function sanitizeInstance(raw: unknown, community: ReturnType<typeof useWidgetStore.getState>['community']): WidgetInstance | null {
  if (!isPlainObject(raw)) return null;
  if (typeof raw.id !== 'string' || typeof raw.type !== 'string') return null;
  const meta = widgetMeta(raw.type, community);
  if (!meta) return null;
  const clampW =
    typeof raw.w === 'number'
      ? Math.min(WIDGET_MAX_WIDTH, Math.max(meta.minSize.w, Math.round(raw.w)))
      : Math.max(meta.minSize.w, meta.defaultSize.w);
  const clampH =
    typeof raw.h === 'number'
      ? Math.min(WIDGET_MAX_HEIGHT, Math.max(meta.minSize.h, Math.round(raw.h)))
      : Math.max(meta.minSize.h, meta.defaultSize.h);
  return {
    id: raw.id,
    type: raw.type,
    w: clampW,
    h: clampH,
    config: isPlainObject(raw.config) ? raw.config : {},
    collapsed: raw.collapsed === true,
  };
}

registerPresetSection({
  id: 'widgets',
  label: 'Widgets',
  description: 'Widgets installés, tailles, positions et configuration.',
  capture: () => ({ instances: useWidgetStore.getState().instances }),
  validate: (value) => {
    if (!isPlainObject(value) || !Array.isArray(value.instances)) return 'Section widgets invalide.';
    return null;
  },
  checkComponents: (value) => {
    if (!isPlainObject(value) || !Array.isArray(value.instances)) return [];
    const community = useWidgetStore.getState().community;
    const seen = new Set<string>();
    const missing = [];
    for (const raw of value.instances) {
      if (!isPlainObject(raw) || typeof raw.type !== 'string') continue;
      if (seen.has(raw.type)) continue;
      seen.add(raw.type);
      if (!widgetMeta(raw.type, community)) {
        const id = raw.type.startsWith('community:') ? raw.type.slice('community:'.length) : raw.type;
        missing.push({
          section: 'widgets',
          item: id,
          reason: raw.type.startsWith('community:')
            ? 'Widget communautaire non installé'
            : 'Widget intégré absent de ce launcher',
        });
      }
    }
    return missing;
  },
  apply: (value) => {
    if (!isPlainObject(value) || !Array.isArray(value.instances)) return;
    const community = useWidgetStore.getState().community;
    const instances = value.instances
      .map((raw) => sanitizeInstance(raw, community))
      .filter((item): item is WidgetInstance => item !== null);
    useWidgetStore.setState({ instances });
  },
  summarize: (value) => {
    if (!isPlainObject(value) || !Array.isArray(value.instances)) return [];
    const community = useWidgetStore.getState().community;
    const names = value.instances
      .map((raw) => (isPlainObject(raw) && typeof raw.type === 'string' ? widgetMeta(raw.type, community)?.name : null))
      .filter(Boolean);
    return [`${value.instances.length} widget(s) : ${names.join(', ') || 'aucun reconnu'}`];
  },
});
