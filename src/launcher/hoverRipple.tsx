import { createContext, useContext, useEffect, useMemo, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { useLauncherStore } from './store';
import { useEffectiveReducedMotion } from './useEffectiveReducedMotion';
import { usePreferences } from './preferences';
import { themeWaveEngine } from './theme-wave/engine';
import { ThemeWaveOverlay } from './theme-wave/Overlay';
import type { Palette } from './types';

export interface RipplePoint {
  x: number;
  y: number;
}

export interface HoverRippleApi {
  /** Faux quand le masque est coupé : inutile d'extraire une palette. */
  enabled: boolean;
  start: (element: HTMLElement | null, palette: Palette, gameId?: string) => number;
  end: (token: number, point?: RipplePoint) => void;
}

const NOOP_RIPPLE: HoverRippleApi = {
  enabled: false,
  start: () => 0,
  end: () => undefined,
};

const HoverRippleContext = createContext<HoverRippleApi>(NOOP_RIPPLE);

export function useGameHoverRipple(): HoverRippleApi {
  return useContext(HoverRippleContext);
}

/**
 * Branche les réglages de l'application sur le moteur d'onde et monte le
 * calque de rendu. `start` ouvre une onde, `end` la rétracte.
 */
export function HoverRippleProvider({ children }: { children: ReactNode }) {
  const reducedMotion = useEffectiveReducedMotion();
  const hoverMask = usePreferences().appearance.hoverMask;
  const performanceMode = useLauncherStore((state) => state.settings.performanceMode);
  const motionOff = reducedMotion || performanceMode;
  const duration = useLauncherStore((state) => state.settings.hoverDuration) ?? 700;
  const edge = useLauncherStore((state) => state.settings.hoverEdge) ?? 'fade';
  const exit = useLauncherStore((state) => state.settings.hoverExit) ?? 'shrink';
  const fluidity = useLauncherStore((state) => state.settings.hoverFluidity) ?? 65;
  const irregularity = Math.min(
    30,
    Math.max(0, useLauncherStore((state) => state.settings.hoverIrregularity) ?? 12),
  );
  const location = useLocation();

  useEffect(() => {
    themeWaveEngine.configure({
      durationMs: duration,
      edgeIrregularity: irregularity / 100,
      fluidity: fluidity / 100,
      rimOpacity: 0.55,
      edgeMode: edge === 'pixels' ? 'pixels' : 'fade',
      exitMode: exit,
      // Le mode performance coupe l'onde, l'effet plein écran le plus coûteux.
      reducedMotion: motionOff,
    });
  }, [duration, edge, exit, fluidity, irregularity, motionOff]);

  useEffect(() => {
    themeWaveEngine.attach();
    if (import.meta.env.DEV) {
      (window as Window & { __themeWave?: typeof themeWaveEngine }).__themeWave =
        themeWaveEngine;
    }
    return () => themeWaveEngine.detach();
  }, []);

  useEffect(() => {
    // Quitter une route ne doit pas laisser une page teintée.
    themeWaveEngine.retractAll();
  }, [location.pathname]);

  useEffect(() => {
    if (motionOff || !hoverMask) themeWaveEngine.retractAll();
  }, [motionOff, hoverMask]);

  const value = useMemo<HoverRippleApi>(
    () => ({
      enabled: hoverMask && !motionOff,
      start: (element, palette, gameId) => {
        if (!hoverMask || !element) return 0;
        return themeWaveEngine.begin(element.getBoundingClientRect(), palette, gameId);
      },
      end: (token, point) => themeWaveEngine.end(token, point),
    }),
    [hoverMask, motionOff],
  );

  return (
    <HoverRippleContext.Provider value={value}>
      {children}
      <ThemeWaveOverlay />
    </HoverRippleContext.Provider>
  );
}
