import { useMotionStore } from './store';

export type HapticPattern = 'light' | 'medium' | 'selection' | 'success' | 'error' | 'notification';

/** Motifs de vibration (ms). Un nombre = vibration simple, un tableau = motif. */
export const HAPTIC_PATTERNS: Record<HapticPattern, number | number[]> = {
  light: 10,
  medium: 22,
  selection: 6,
  success: [12, 40, 18],
  error: [30, 60, 30],
  notification: [15, 90, 15],
};

/** Vrai uniquement si l'appareil expose réellement l'API Vibration. */
export function hapticsSupported(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function';
}

/**
 * Déclenche un retour haptique réel si l'appareil le prend en charge et si
 * l'utilisateur ne l'a pas désactivé. Sinon, aucune vibration n'est simulée :
 * un événement `onyx:haptic-visual` propose une alternative visuelle discrète.
 */
export function triggerHaptic(
  pattern: HapticPattern,
  options: { enabled?: boolean } = {},
): boolean {
  const enabled = options.enabled ?? useMotionStore.getState().hapticsEnabled;
  if (!enabled) return false;
  let vibrated = false;
  if (hapticsSupported()) {
    try {
      vibrated = navigator.vibrate(HAPTIC_PATTERNS[pattern]) !== false;
    } catch {
      vibrated = false;
    }
  }
  if (!vibrated && typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('onyx:haptic-visual', { detail: { pattern } }));
  }
  return vibrated;
}
