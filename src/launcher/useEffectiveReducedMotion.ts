import { useAccountPreferences } from './accountPreferences';
import { useLauncherStore } from './store';

/**
 * Source unique de la règle « animations réduites ».
 *
 * Le réglage global de l’appareil reste prioritaire, puis la préférence du
 * compte connecté s’applique. Les composants qui animent l’interface et le
 * shell lisent tous cette valeur pour éviter deux comportements différents.
 */
export function useEffectiveReducedMotion(): boolean {
  const globalReducedMotion = useLauncherStore((state) => state.settings.reducedMotion);
  const profile = useLauncherStore((state) => state.profile);
  const preferences = useAccountPreferences(profile?.pseudo);
  return globalReducedMotion || preferences.reducedMotion;
}
