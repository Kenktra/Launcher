import { isPlainObject } from '@/launcher/presets/schema';
import { registerPresetSection } from '@/launcher/presets/registry';
import { MOBILE_MAX_SHORTCUTS, mobileShortcut, useMobileStore } from './mobileStore';

registerPresetSection({
  id: 'mobile',
  label: 'Personnalisation mobile',
  description: 'Raccourcis du panneau mobile et retour haptique au toucher.',
  capture: () => {
    const state = useMobileStore.getState();
    return { shortcuts: state.shortcuts, hapticOnTap: state.hapticOnTap };
  },
  validate: (value) => (isPlainObject(value) ? null : 'Section mobile invalide.'),
  apply: (value) => {
    if (!isPlainObject(value)) return;
    const store = useMobileStore.getState();
    if (Array.isArray(value.shortcuts)) {
      const shortcuts = Array.from(
        new Set(value.shortcuts.filter((id): id is string => typeof id === 'string' && Boolean(mobileShortcut(id)))),
      ).slice(0, MOBILE_MAX_SHORTCUTS);
      if (shortcuts.length > 0) store.setShortcuts(shortcuts);
    }
    if (typeof value.hapticOnTap === 'boolean') store.setHapticOnTap(value.hapticOnTap);
  },
  summarize: (value) => {
    if (!isPlainObject(value) || !Array.isArray(value.shortcuts)) return [];
    return [`${value.shortcuts.length} raccourci(s) mobile`];
  },
});
