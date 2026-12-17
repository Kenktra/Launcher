import { useEffect, useState } from 'react';
import { triggerHaptic, type HapticPattern } from './haptics';
import { useMotionStore } from './store';

const ERROR_CATEGORIES = new Set(['downloadInterrupted', 'installError', 'systemAlert', 'launcherUpdate']);
const SUCCESS_CATEGORIES = new Set(['downloadCompleted', 'updateCompleted', 'gameInstalled', 'timerFinished']);

const GLYPHS: Record<HapticPattern, string> = {
  light: '·',
  medium: '•',
  selection: '·',
  success: '✓',
  error: '!',
  notification: '•',
};

/**
 * Retour haptique global : réagit aux notifications réelles et affiche une
 * alternative visuelle discrète quand l'appareil ne vibre pas.
 */
export function HapticFeedbackHost() {
  const visualFallback = useMotionStore((state) => state.visualFallback);
  const [fallback, setFallback] = useState<{ pattern: HapticPattern; key: number } | null>(null);

  useEffect(() => {
    let timer: number | null = null;
    const onVisual = (event: Event) => {
      if (!useMotionStore.getState().visualFallback) return;
      const detail = (event as CustomEvent<{ pattern?: HapticPattern }>).detail;
      const pattern: HapticPattern = detail?.pattern && detail.pattern in GLYPHS ? detail.pattern : 'light';
      setFallback({ pattern, key: Date.now() });
      if (timer !== null) window.clearTimeout(timer);
      timer = window.setTimeout(() => setFallback(null), 520);
    };
    const onNotification = (event: Event) => {
      const detail = (event as CustomEvent<{ category?: string; priority?: string; delivered?: boolean }>).detail;
      if (!detail?.delivered) return;
      if (detail.category && ERROR_CATEGORIES.has(detail.category)) triggerHaptic('error');
      else if (detail.category && SUCCESS_CATEGORIES.has(detail.category)) triggerHaptic('success');
      else if (detail.priority === 'high') triggerHaptic('notification');
      else triggerHaptic('light');
    };
    window.addEventListener('onyx:haptic-visual', onVisual);
    window.addEventListener('onyx:notification', onNotification);
    return () => {
      window.removeEventListener('onyx:haptic-visual', onVisual);
      window.removeEventListener('onyx:notification', onNotification);
      if (timer !== null) window.clearTimeout(timer);
    };
  }, []);

  if (!fallback || !visualFallback) return null;
  return (
    <div
      key={fallback.key}
      data-testid="haptic-fallback"
      data-pattern={fallback.pattern}
      aria-hidden="true"
      className="pointer-events-none fixed bottom-24 left-1/2 z-[60] -translate-x-1/2 lg:bottom-8"
    >
      <span className="haptic-fallback-dot">{GLYPHS[fallback.pattern]}</span>
    </div>
  );
}
