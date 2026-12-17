import { useToastStore, type ToastTone } from '@/stores/toastStore';
import type { NotificationCategory, NotificationPriority } from './categories';
import {
  useNotificationsStore,
  type NotifyInput,
  type NotifyOptions,
  type NotifyResult,
} from './store';

const ERROR_CATEGORIES = new Set<NotificationCategory>([
  'downloadInterrupted',
  'installError',
  'systemAlert',
  'launcherUpdate',
]);

const SUCCESS_CATEGORIES = new Set<NotificationCategory>([
  'downloadCompleted',
  'updateCompleted',
  'gameInstalled',
  'timerFinished',
]);

function toneFor(category: NotificationCategory, priority: NotificationPriority): ToastTone {
  if (ERROR_CATEGORIES.has(category)) return 'error';
  if (SUCCESS_CATEGORIES.has(category)) return 'success';
  if (priority === 'high' || category === 'updateAvailable') return 'warning';
  return 'info';
}

let audioContext: AudioContext | null = null;

/** Carillon discret synthétisé (aucun fichier audio). Ne fait rien sans AudioContext. */
export function playChime(priority: NotificationPriority = 'normal'): boolean {
  try {
    if (typeof window === 'undefined') return false;
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return false;
    audioContext = audioContext ?? new Ctor();
    if (audioContext.state === 'suspended') void audioContext.resume().catch(() => undefined);
    const now = audioContext.currentTime;
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    oscillator.type = 'sine';
    const base = priority === 'high' ? 880 : 660;
    oscillator.frequency.setValueAtTime(base, now);
    oscillator.frequency.exponentialRampToValueAtTime(base * 1.33, now + 0.12);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.045, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.3);
    oscillator.connect(gain);
    gain.connect(audioContext.destination);
    oscillator.start(now);
    oscillator.stop(now + 0.32);
    return true;
  } catch {
    return false;
  }
}

/**
 * Point d'entrée unique des notifications du launcher : enregistre dans le
 * centre, affiche un toast visuel si autorisé, joue un carillon si le son est
 * activé, puis émet `onyx:notification` (haptique, accessibilité).
 */
export function notifyLauncher(
  input: NotifyInput,
  options?: NotifyOptions & { silent?: boolean },
): NotifyResult {
  const result = useNotificationsStore.getState().notify(input, options);
  if (!result.id) return result;
  if (!options?.silent) {
    if (result.visual) {
      useToastStore.getState().pushToast({
        tone: toneFor(input.category, result.priority),
        title: input.title,
        description: input.body,
      });
    }
    if (result.sound) playChime(result.priority);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('onyx:notification', {
          detail: {
            id: result.id,
            category: input.category,
            priority: result.priority,
            sensitive: result.sensitive,
            delivered: result.delivered,
          },
        }),
      );
    }
  }
  return result;
}
