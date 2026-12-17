import { isPlainObject } from '@/launcher/presets/schema';
import { registerPresetSection } from '@/launcher/presets/registry';
import { useProfileStore } from './store';

/** Les profils personnels voyagent dans les presets, sans écraser les modes intégrés. */
registerPresetSection({
  id: 'profiles',
  label: 'Profils d’usage',
  description: 'Profils personnalisés et mode actif.',
  capture: () => ({
    activeProfileId: useProfileStore.getState().activeProfileId,
    customProfiles: useProfileStore
      .getState()
      .profiles.filter((profile) => !profile.builtin)
      .map(({ builtin: _builtin, ...profile }) => profile),
  }),
  validate: (value) => (isPlainObject(value) ? null : 'Section des profils invalide.'),
  apply: (value) => {
    if (!isPlainObject(value)) return;
    useProfileStore.getState().restoreFromPreset(value);
  },
  summarize: (value) => {
    if (!isPlainObject(value)) return [];
    const custom = Array.isArray(value.customProfiles) ? value.customProfiles.length : 0;
    const active = useProfileStore
      .getState()
      .profiles.find((profile) => profile.id === value.activeProfileId);
    return [
      `Mode actif : ${active?.name ?? String(value.activeProfileId ?? 'custom')}`,
      `Profils personnalisés : ${custom}`,
    ];
  },
});
