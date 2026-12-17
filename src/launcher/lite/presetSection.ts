import { isPlainObject } from '@/launcher/presets/schema';
import { registerPresetSection } from '@/launcher/presets/registry';
import { clampLiteThreshold, isLiteMode, useLiteStore } from './store';

registerPresetSection({
  id: 'lite',
  label: 'Mode Lite',
  description: 'Activation manuelle, automatique ou désactivée, et seuil de batterie.',
  capture: () => {
    const state = useLiteStore.getState();
    return { mode: state.mode, batteryThreshold: state.batteryThreshold };
  },
  validate: (value) => (isPlainObject(value) ? null : 'Section mode Lite invalide.'),
  apply: (value) => {
    if (!isPlainObject(value)) return;
    const store = useLiteStore.getState();
    if (isLiteMode(value.mode)) store.setMode(value.mode);
    if (typeof value.batteryThreshold === 'number') store.setBatteryThreshold(clampLiteThreshold(value.batteryThreshold));
  },
  summarize: (value) => {
    if (!isPlainObject(value)) return [];
    const labels: Record<string, string> = { off: 'désactivé', manual: 'manuel', auto: 'automatique' };
    const mode = isLiteMode(value.mode) ? labels[value.mode] : 'inchangé';
    const threshold = typeof value.batteryThreshold === 'number' ? `, seuil ${clampLiteThreshold(value.batteryThreshold)} %` : '';
    return [`Mode Lite ${mode}${threshold}`];
  },
});
