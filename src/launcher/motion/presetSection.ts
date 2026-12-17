import { isPlainObject } from '@/launcher/presets/schema';
import { registerPresetSection } from '@/launcher/presets/registry';
import { useMotionStore } from './store';

registerPresetSection({
  id: 'motion',
  label: 'Animations & haptique',
  description: 'Animations à ressort, retour haptique et alternative visuelle.',
  capture: () => {
    const state = useMotionStore.getState();
    return {
      hapticsEnabled: state.hapticsEnabled,
      springAnimations: state.springAnimations,
      visualFallback: state.visualFallback,
    };
  },
  validate: (value) => (isPlainObject(value) ? null : 'Section mouvement invalide.'),
  apply: (value) => {
    if (!isPlainObject(value)) return;
    const store = useMotionStore.getState();
    if (typeof value.hapticsEnabled === 'boolean') store.setHapticsEnabled(value.hapticsEnabled);
    if (typeof value.springAnimations === 'boolean') store.setSpringAnimations(value.springAnimations);
    if (typeof value.visualFallback === 'boolean') store.setVisualFallback(value.visualFallback);
  },
  summarize: (value) => {
    if (!isPlainObject(value)) return [];
    return [
      `Ressorts ${value.springAnimations === false ? 'désactivés' : 'activés'}, haptique ${value.hapticsEnabled === false ? 'désactivé' : 'activé'}`,
    ];
  },
});
