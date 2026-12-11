import { useCallback, useEffect, useRef, useState } from 'react';
import { MoonStar } from 'lucide-react';
import { usePreferencesStore } from './preferences';
import { useEffectiveReducedMotion } from './useEffectiveReducedMotion';

const ACTIVITY_EVENTS = ['pointermove', 'pointerdown', 'keydown', 'wheel', 'touchstart'] as const;

function formatClock(date: Date): string {
  return date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
}

function formatDate(date: Date): string {
  return date.toLocaleDateString('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

/**
 * Mode salon : après une période sans activité, l'écran affiche une horloge
 * plein écran. Un mouvement ou une touche rend la main immédiatement.
 */
export function LoungeOverlay() {
  const enabled = usePreferencesStore((state) => state.preferences.appearance.loungeEnabled);
  const idleMinutes = usePreferencesStore(
    (state) => state.preferences.appearance.loungeIdleMinutes,
  );
  const showClock = usePreferencesStore((state) => state.preferences.appearance.showClock);
  const reducedMotion = useEffectiveReducedMotion();
  const [visible, setVisible] = useState(false);
  const [now, setNow] = useState(() => new Date());
  const timerRef = useRef<number | null>(null);

  const reset = useCallback(() => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = null;
    setVisible(false);
    if (!enabled) return;
    const delay = Math.max(1, Math.round(idleMinutes)) * 60_000;
    timerRef.current = window.setTimeout(() => {
      setNow(new Date());
      setVisible(true);
    }, delay);
  }, [enabled, idleMinutes]);

  useEffect(() => {
    reset();
    for (const eventName of ACTIVITY_EVENTS) {
      window.addEventListener(eventName, reset, { passive: true });
    }
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      for (const eventName of ACTIVITY_EVENTS) {
        window.removeEventListener(eventName, reset);
      }
    };
  }, [reset]);

  useEffect(() => {
    if (!visible) return;
    setNow(new Date());
    const interval = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(interval);
  }, [visible]);

  if (!enabled || !visible) return null;

  return (
    <div
      className={`fixed inset-0 z-[85] flex flex-col items-center justify-center bg-canvas/95 px-6 text-center backdrop-blur-2xl ${
        reducedMotion ? '' : 'transition-opacity duration-500'
      }`}
      role="dialog"
      aria-modal="true"
      aria-label="Mode salon"
      onClick={reset}
      onPointerDown={reset}
    >
      <span className="inline-flex h-12 w-12 items-center justify-center rounded-full border border-white/14 bg-white/[0.05] text-ink-secondary">
        <MoonStar className="h-5 w-5" strokeWidth={1.7} aria-hidden="true" />
      </span>

      {showClock ? (
        <>
          <p className="mt-6 text-[clamp(4rem,18vw,13rem)] font-semibold leading-none tabular-nums text-ink-primary">
            {formatClock(now)}
          </p>
          <p className="mt-4 text-sm capitalize text-ink-secondary">{formatDate(now)}</p>
        </>
      ) : (
        <p className="mt-6 text-lg font-medium text-ink-primary">Mode salon</p>
      )}

      <p className="mt-8 text-xs text-ink-muted">
        Bouge la souris ou appuie sur une touche pour revenir.
      </p>
    </div>
  );
}
