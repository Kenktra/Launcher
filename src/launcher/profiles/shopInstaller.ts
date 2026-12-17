import { isPlainObject } from '@/launcher/presets/schema';
import { registerShopInstaller } from '@/launcher/shop/installers';
import { useProfileStore } from './store';
import { PROFILE_FILE_FORMAT, PROFILE_VERSION } from './types';

// Installateur de la boutique pour la catégorie « Profils de travail ».
registerShopInstaller('work-profiles', (listing) => {
  const payload = isPlainObject(listing.payload) ? listing.payload : {};
  const rawProfile = isPlainObject(payload.profile) ? payload.profile : {};
  const result = useProfileStore.getState().importProfile({
    format: PROFILE_FILE_FORMAT,
    version: PROFILE_VERSION,
    profile: {
      ...rawProfile,
      name: typeof rawProfile.name === 'string' && rawProfile.name.trim() ? rawProfile.name : listing.name,
      description:
        typeof rawProfile.description === 'string' && rawProfile.description.trim()
          ? rawProfile.description
          : listing.description,
    },
  });
  if (!result.ok || !result.id) {
    return { ok: false, error: result.error ?? 'Profil invalide.' };
  }
  const profile = useProfileStore.getState().profiles.find((entry) => entry.id === result.id);
  const applied = useProfileStore.getState().applyProfile(result.id);
  if (!applied) return { ok: false, error: 'Profil importé, mais activation impossible.' };
  return {
    ok: true,
    message: `Profil « ${profile?.name ?? listing.name} » installé et activé.`,
  };
});
