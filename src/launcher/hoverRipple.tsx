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
  start: (element: HTMLElement | null, palette: Palette) => number;
  update: (token: number, palette: Palette) => void;
  end: (token: number, point?: RipplePoint) => void;
}

const NOOP_RIPPLE: HoverRippleApi = {
  start: () => 0,
  update: () => undefined,
  end: () => undefined,
};

const HoverRippleContext = createContext<HoverRippleApi>(NOOP_RIPPLE);

export function useGameHoverRipple(): HoverRippleApi {
  return useContext(HoverRippleContext);
}

/**
 * Branche les réglages de l'application sur le moteur d'onde et monte le
 * calque de rendu. L'API reste identique pour les cartes de jeu : `start`
 * ouvre une onde, `update` remplace sa palette, `end` la rétracte.
 */
export function HoverRippleProvider({ children }: { children: ReactNode }) {
  const reducedMotion = useEffectiveReducedMotion();
  const hoverMask = usePreferences().appearance.hoverMask;
  const duration = useLauncherStore((state) => state.settings.hoverDuration) ?? 700;
  const edge = useLauncherStore((state) => state.settings.hoverEdge) ?? 'fade';
  const exit = useLauncherStore((state) => state.settings.hoverExit) ?? 'shrink';
  const fluidity = useLauncherStore((state) => state.settings.hoverFluidity) ?? 65;
  const irregularity =
    useLauncherStore((state) => state.settings.hoverIrregularity) ?? 32;
  const location = useLocation();

  useEffect(() => {
    themeWaveEngine.configure({
      durationMs: duration,
      edgeIrregularity: irregularity / 100,
      fluidity: fluidity / 100,
      rimOpacity: 0.55,
      edgeMode: edge === 'pixels' ? 'pixels' : 'fade',
      exitMode: exit,
      reducedMotion,
    });
  }, [duration, edge, exit, fluidity, irregularity, reducedMotion]);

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
    if (reducedMotion || !hoverMask) themeWaveEngine.retractAll();
  }, [reducedMotion, hoverMask]);

  const value = useMemo<HoverRippleApi>(
    () => ({
      start: (element, palette) => {
        if (!hoverMask || !element) return 0;
        return themeWaveEngine.begin(element.getBoundingClientRect(), palette);
      },
      update: (token, palette) => themeWaveEngine.updateTheme(token, palette),
      end: (token, point) => themeWaveEngine.end(token, point),
    }),
    [hoverMask],
  );

  return (
    <HoverRippleContext.Provider value={value}>
      {children}
      <ThemeWaveOverlay />
    </HoverRippleContext.Provider>
  );
}
