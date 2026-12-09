import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type TransitionEvent as ReactTransitionEvent,
} from 'react';
import { useThemeStore } from '@/stores/themeStore';
import { useLauncherStore } from './store';
import { contrastColor, paletteColors, paletteToRgb, readableAccent, shiftLightness } from './palette';
import type { HoverEdge, HoverExit, Palette } from './types';

export interface RipplePoint {
  x: number;
  y: number;
}

export interface HoverRippleApi {
  start: (element: HTMLElement | null, palette: Palette) => number;
  update: (token: number, palette: Palette) => void;
  end: (token: number, point?: RipplePoint) => void;
  activeToken: number | null;
}

interface ActiveRipple {
  token: number;
  palette: Palette;
  center: RipplePoint;
  radius: number;
}

const NOOP_RIPPLE: HoverRippleApi = {
  start: () => 0,
  update: () => undefined,
  end: () => undefined,
  activeToken: null,
};

const HoverRippleContext = createContext<HoverRippleApi>(NOOP_RIPPLE);

export function useGameHoverRipple(): HoverRippleApi {
  return useContext(HoverRippleContext);
}

function colorOf(color: number[] | undefined, fallback: number[]): string {
  return `rgb(${paletteToRgb(color ?? fallback)})`;
}

function radiusAt(x: number, y: number): number {
  const width = typeof window === 'undefined' ? 1440 : window.innerWidth;
  const height = typeof window === 'undefined' ? 900 : window.innerHeight;
  return Math.hypot(Math.max(x, width - x), Math.max(y, height - y)) + 96;
}

function rippleTransform(open: boolean, exit: HoverExit, leaving: boolean): string {
  if (open) return 'scale(1)';
  if (leaving && exit === 'wipe') return 'translate3d(-120vw, 0, 0) scale(1)';
  if (leaving && exit === 'fade') return 'scale(1)';
  return 'scale(0)';
}

function rippleStyle(
  active: ActiveRipple,
  open: boolean,
  leaving: boolean,
  edge: HoverEdge,
  exit: HoverExit,
  duration: number,
  performanceMode: boolean,
): CSSProperties {
  const colors = paletteColors(active.palette);
  const primary = colorOf(colors.primary, [215, 219, 224]);
  const secondary = colorOf(colors.secondary, [155, 161, 170]);
  const tertiary = colorOf(colors.tertiary, [101, 106, 115]);
  const pixelMask =
    'radial-gradient(circle at center, #000 0%, #000 62%, transparent 82%), radial-gradient(#000 1.4px, transparent 2px)';

  return {
    position: 'fixed',
    left: active.center.x - active.radius,
    top: active.center.y - active.radius,
    width: active.radius * 2,
    height: active.radius * 2,
    borderRadius: '50%',
    pointerEvents: 'none',
    backgroundColor: primary,
    backgroundImage: [
      'linear-gradient(180deg, rgba(5, 7, 11, 0.32), rgba(5, 7, 11, 0.58))',
      `radial-gradient(circle at 22% 18%, ${secondary} 0%, transparent 58%)`,
      `radial-gradient(circle at 78% 28%, ${tertiary} 0%, transparent 62%)`,
      `radial-gradient(circle at 50% 84%, ${primary} 0%, transparent 70%)`,
      `linear-gradient(145deg, ${primary}, ${secondary} 55%, ${tertiary})`,
    ].join(', '),
    filter: edge === 'fade' && !performanceMode ? 'blur(30px)' : undefined,
    opacity: exit === 'fade' && leaving ? 0 : 1,
    transform: rippleTransform(open, exit, leaving),
    transformOrigin: 'center',
    willChange: 'transform, opacity, left, top',
    transition: [
      `transform ${duration}ms cubic-bezier(0.22, 1, 0.36, 1)`,
      `opacity ${duration}ms ease`,
      `left ${duration}ms cubic-bezier(0.22, 1, 0.36, 1)`,
      `top ${duration}ms cubic-bezier(0.22, 1, 0.36, 1)`,
      `width ${duration}ms cubic-bezier(0.22, 1, 0.36, 1)`,
      `height ${duration}ms cubic-bezier(0.22, 1, 0.36, 1)`,
    ].join(', '),
    ...(edge === 'pixels'
      ? {
          maskImage: pixelMask,
          WebkitMaskImage: pixelMask,
          maskSize: '100% 100%, 9px 9px',
          WebkitMaskSize: '100% 100%, 9px 9px',
          maskComposite: 'intersect',
          WebkitMaskComposite: 'source-in',
        }
      : {}),
  } as CSSProperties;
}

export function HoverRippleProvider({ children }: { children: ReactNode }) {
  const reducedMotion = useLauncherStore((state) => state.settings.reducedMotion);
  const performanceMode = useLauncherStore((state) => state.settings.performanceMode);
  const syncCssVariables = useThemeStore((state) => state.syncCssVariables);
  const duration = useLauncherStore((state) => state.settings.hoverDuration) ?? 700;
  const edge = (useLauncherStore((state) => state.settings.hoverEdge) ?? 'fade') as HoverEdge;
  const exit = (useLauncherStore((state) => state.settings.hoverExit) ?? 'shrink') as HoverExit;
  const nextToken = useRef(0);
  const activeRef = useRef<ActiveRipple | null>(null);
  const frameRef = useRef<number | null>(null);
  const clearTimerRef = useRef<number | null>(null);
  const exitingRef = useRef(false);
  const [active, setActive] = useState<ActiveRipple | null>(null);
  const [open, setOpen] = useState(false);
  const [leaving, setLeaving] = useState(false);

  const start = useCallback(
    (element: HTMLElement | null, palette: Palette) => {
      if (reducedMotion || !element) return 0;
      const rect = element.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return 0;
      const center = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
      const token = nextToken.current + 1;
      nextToken.current = token;
      const next = { token, palette, center, radius: radiusAt(center.x, center.y) };
      activeRef.current = next;
      exitingRef.current = false;
      if (clearTimerRef.current !== null) {
        window.clearTimeout(clearTimerRef.current);
        clearTimerRef.current = null;
      }
      setActive(next);
      setOpen(false);
      setLeaving(false);
      if (frameRef.current !== null) window.cancelAnimationFrame(frameRef.current);
      frameRef.current = window.requestAnimationFrame(() => {
        frameRef.current = window.requestAnimationFrame(() => {
          frameRef.current = null;
          if (activeRef.current?.token === token && !exitingRef.current) setOpen(true);
        });
      });
      return token;
    },
    [reducedMotion],
  );

  const update = useCallback((token: number, palette: Palette) => {
    setActive((current) => {
      if (!current || current.token !== token) return current;
      const next = { ...current, palette };
      activeRef.current = next;
      return next;
    });
  }, []);

  const end = useCallback(
    (token: number, point?: RipplePoint) => {
      const current = activeRef.current;
      if (!token || !current || current.token !== token) return;
      if (frameRef.current !== null) {
        window.cancelAnimationFrame(frameRef.current);
        frameRef.current = null;
      }
      exitingRef.current = true;
      if (exit === 'fade') {
        setLeaving(true);
      } else {
        if (exit === 'pointer' && point) {
          const next = { ...current, center: point, radius: radiusAt(point.x, point.y) };
          activeRef.current = next;
          setActive(next);
        }
        setLeaving(exit === 'wipe');
        setOpen(false);
      }
      if (clearTimerRef.current !== null) window.clearTimeout(clearTimerRef.current);
      clearTimerRef.current = window.setTimeout(() => {
        if (activeRef.current?.token !== token) return;
        activeRef.current = null;
        setActive(null);
        setOpen(false);
        setLeaving(false);
        exitingRef.current = false;
        clearTimerRef.current = null;
      }, duration + 120);
    },
    [duration, exit],
  );

  useEffect(
    () => () => {
      if (frameRef.current !== null) window.cancelAnimationFrame(frameRef.current);
      if (clearTimerRef.current !== null) window.clearTimeout(clearTimerRef.current);
    },
    [],
  );

  useEffect(() => {
    if (!active) return;
    const colors = paletteColors(active.palette);
    const accent = readableAccent(colors.primary);
    const secondary = readableAccent(colors.secondary);
    const root = document.documentElement;
    root.style.setProperty('--accent-primary', `rgb(${accent.join(', ')})`);
    root.style.setProperty('--accent-hover', `rgb(${shiftLightness(accent, 10).join(', ')})`);
    root.style.setProperty('--accent-soft', `rgba(${accent.join(', ')}, 0.2)`);
    root.style.setProperty('--accent-secondary', `rgb(${secondary.join(', ')})`);
    root.style.setProperty('--accent-secondary-hover', `rgb(${shiftLightness(secondary, 10).join(', ')})`);
    root.style.setProperty('--accent-contrast', contrastColor(accent));
    root.style.setProperty('--accent-primary-rgb', accent.join(', '));
    return () => {
      syncCssVariables();
    };
  }, [active, syncCssVariables]);

  const handleTransitionEnd = (event: ReactTransitionEvent<HTMLDivElement>) => {
    if (event.propertyName !== 'transform' && event.propertyName !== 'opacity') return;
    if (open && !leaving) return;
    if (frameRef.current !== null) {
      window.cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
    }
    if (clearTimerRef.current !== null) {
      window.clearTimeout(clearTimerRef.current);
      clearTimerRef.current = null;
    }
    activeRef.current = null;
    exitingRef.current = false;
    setActive(null);
    setOpen(false);
    setLeaving(false);
  };

  const value = useMemo(
    () => ({ start, update, end, activeToken: active?.token ?? null }),
    [start, update, end, active?.token],
  );
  const style = active
    ? rippleStyle(active, open, leaving, edge, exit, duration, performanceMode)
    : undefined;

  return (
    <HoverRippleContext.Provider value={value}>
      {children}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-[1] overflow-hidden">
        {active && style ? <div key={active.token} style={style} onTransitionEnd={handleTransitionEnd} /> : null}
      </div>
    </HoverRippleContext.Provider>
  );
}
