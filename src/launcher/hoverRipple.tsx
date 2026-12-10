import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useLauncherStore } from './store';
import { useEffectiveReducedMotion } from './useEffectiveReducedMotion';
import { paletteColors, paletteToRgb, tintColor } from './palette';
import type { HoverEdge, HoverExit, Palette } from './types';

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

const SVG_NS = 'http://www.w3.org/2000/svg';

interface ActiveRipple {
  token: number;
  palette: Palette;
  element: HTMLElement;
  center: RipplePoint;
  maxRadius: number;
}

interface Motion {
  cx: number;
  cy: number;
  radius: number;
  opacity: number;
}

interface ExitState {
  mode: HoverExit;
  from: Motion;
  point?: RipplePoint;
  startedAt: number | null;
}

function viewportSize() {
  if (typeof document === 'undefined') return { width: 1440, height: 900 };
  const root = document.documentElement;
  return {
    width: root.clientWidth || window.innerWidth,
    height: root.clientHeight || window.innerHeight,
  };
}

function radiusToViewport(center: RipplePoint): number {
  const { width, height } = viewportSize();
  return Math.hypot(Math.max(center.x, width - center.x), Math.max(center.y, height - center.y)) + 96;
}

function easeOutCubic(value: number): number {
  return 1 - (1 - value) ** 3;
}

function lerp(from: number, to: number, progress: number): number {
  return from + (to - from) * progress;
}

function colorOf(color: number[] | undefined, fallback: number[]): string {
  return `rgb(${paletteToRgb(tintColor(color ?? fallback))})`;
}

export function HoverRippleProvider({ children }: { children: ReactNode }) {
  const reducedMotion = useEffectiveReducedMotion();
  const duration = useLauncherStore((state) => state.settings.hoverDuration) ?? 700;
  const edge = (useLauncherStore((state) => state.settings.hoverEdge) ?? 'fade') as HoverEdge;
  const exit = (useLauncherStore((state) => state.settings.hoverExit) ?? 'shrink') as HoverExit;
  const durationRef = useRef(duration);
  const edgeRef = useRef(edge);
  const exitRef = useRef(exit);
  durationRef.current = duration;
  edgeRef.current = edge;
  exitRef.current = exit;

  const nextToken = useRef(0);
  const activeRef = useRef<ActiveRipple | null>(null);
  const motionRef = useRef<Motion | null>(null);
  const exitStateRef = useRef<ExitState | null>(null);
  const enterStartedRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const tickRef = useRef<((now: number) => void) | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const fadeCircleRef = useRef<SVGCircleElement | null>(null);
  const pixelCoreRef = useRef<SVGCircleElement | null>(null);
  const pixelOuterRef = useRef<SVGCircleElement | null>(null);
  const holesRef = useRef<SVGGElement | null>(null);
  const holeRectsRef = useRef<SVGRectElement[]>([]);
  const syncTimerRef = useRef<number | null>(null);
  const [active, setActive] = useState<ActiveRipple | null>(null);
  const [viewport, setViewport] = useState(viewportSize);

  const syncHoles = useCallback(() => {
    const group = holesRef.current;
    if (!group) return;
    const covers = Array.from(document.querySelectorAll<HTMLElement>('[data-game-cover]'));
    if (holeRectsRef.current.length !== covers.length) {
      while (group.firstChild) group.removeChild(group.firstChild);
      holeRectsRef.current = covers.map(() => {
        const node = document.createElementNS(SVG_NS, 'rect');
        node.setAttribute('fill', '#000000');
        group.appendChild(node);
        return node;
      });
    }
    covers.forEach((cover, index) => {
      const node = holeRectsRef.current[index];
      if (!node) return;
      const rect = cover.getBoundingClientRect();
      node.setAttribute('x', String(rect.left));
      node.setAttribute('y', String(rect.top));
      node.setAttribute('width', String(rect.width));
      node.setAttribute('height', String(rect.height));
    });
  }, []);

  const applyMotion = useCallback((motion: Motion) => {
    const radius = Math.max(0, motion.radius);
    if (edgeRef.current === 'pixels') {
      const core = pixelCoreRef.current;
      const outer = pixelOuterRef.current;
      const innerRadius = radius * 0.84;
      if (core) {
        core.setAttribute('cx', String(motion.cx));
        core.setAttribute('cy', String(motion.cy));
        core.setAttribute('r', String(innerRadius));
      }
      if (outer) {
        outer.setAttribute('cx', String(motion.cx));
        outer.setAttribute('cy', String(motion.cy));
        outer.setAttribute('r', String(radius));
      }
    } else {
      const circle = fadeCircleRef.current;
      if (circle) {
        circle.setAttribute('cx', String(motion.cx));
        circle.setAttribute('cy', String(motion.cy));
        circle.setAttribute('r', String(radius));
      }
    }
    if (svgRef.current) svgRef.current.style.opacity = String(motion.opacity);
  }, []);

  const refreshOverlay = useCallback(() => {
    syncHoles();
    const current = activeRef.current;
    const motion = motionRef.current;
    if (!current || !motion || exitStateRef.current) return;
    const rect = current.element.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const center = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    const previousMax = current.maxRadius;
    const wasFull = motion.radius >= previousMax - 0.5;
    current.center = center;
    current.maxRadius = radiusToViewport(center);
    motion.cx = center.x;
    motion.cy = center.y;
    if (wasFull) motion.radius = current.maxRadius;
    applyMotion(motion);
  }, [applyMotion, syncHoles]);

  const scheduleSync = useCallback(() => {
    if (syncTimerRef.current !== null) window.clearTimeout(syncTimerRef.current);
    syncTimerRef.current = window.setTimeout(() => {
      syncTimerRef.current = null;
      refreshOverlay();
    }, 280);
  }, [refreshOverlay]);

  useEffect(() => {
    const updateViewport = () =>
      setViewport((current) => {
        const next = viewportSize();
        return current.width === next.width && current.height === next.height ? current : next;
      });
    updateViewport();
    window.addEventListener('resize', updateViewport);
    const observer =
      typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(updateViewport);
    observer?.observe(document.documentElement);
    return () => {
      window.removeEventListener('resize', updateViewport);
      observer?.disconnect();
    };
  }, []);

  const start = useCallback(
    (element: HTMLElement | null, palette: Palette) => {
      if (reducedMotion || !element) return 0;
      const rect = element.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return 0;
      const center = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
      const token = nextToken.current + 1;
      nextToken.current = token;
      const next: ActiveRipple = {
        token,
        palette,
        element,
        center,
        maxRadius: radiusToViewport(center),
      };
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      exitStateRef.current = null;
      enterStartedRef.current = null;
      setViewport(viewportSize());
      activeRef.current = next;
      motionRef.current = { cx: center.x, cy: center.y, radius: 0, opacity: 1 };
      setActive(next);
      scheduleSync();
      return token;
    },
    [reducedMotion, scheduleSync],
  );

  const update = useCallback((token: number, palette: Palette) => {
    const current = activeRef.current;
    if (!current || current.token !== token) return;
    activeRef.current = { ...current, palette };
    setActive((value) => (value && value.token === token ? { ...value, palette } : value));
  }, []);

  const end = useCallback((token: number, point?: RipplePoint) => {
    const current = activeRef.current;
    const motion = motionRef.current;
    if (!token || !current || current.token !== token || !motion || exitStateRef.current) return;
    exitStateRef.current = {
      mode: exitRef.current,
      from: { ...motion },
      point,
      startedAt: null,
    };
    if (rafRef.current === null && tickRef.current) {
      rafRef.current = window.requestAnimationFrame(tickRef.current);
    }
    scheduleSync();
  }, [scheduleSync]);

  useEffect(() => {
    if (!active) return;
    const finish = () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      if (syncTimerRef.current !== null) {
        window.clearTimeout(syncTimerRef.current);
        syncTimerRef.current = null;
      }
      activeRef.current = null;
      motionRef.current = null;
      exitStateRef.current = null;
      enterStartedRef.current = null;
      setActive(null);
    };
    const tick = (now: number) => {
      const current = activeRef.current;
      const motion = motionRef.current;
      if (!current || !motion) return;
      const durationMs = Math.max(120, durationRef.current);
      const run = exitStateRef.current;
      if (run) {
        if (run.startedAt === null) run.startedAt = now;
        const progress = Math.min(1, (now - run.startedAt) / durationMs);
        const eased = easeOutCubic(progress);
        const from = run.from;
        if (run.mode === 'fade') {
          motion.cx = from.cx;
          motion.cy = from.cy;
          motion.radius = from.radius;
          motion.opacity = from.opacity * (1 - eased);
        } else if (run.mode === 'pointer' && run.point) {
          motion.cx = lerp(from.cx, run.point.x, eased);
          motion.cy = lerp(from.cy, run.point.y, eased);
          motion.radius = from.radius * (1 - eased);
          motion.opacity = 1 - 0.3 * eased;
        } else if (run.mode === 'wipe') {
          const { width } = viewportSize();
          motion.cx = lerp(from.cx, -(width + from.radius * 2 + 48), eased);
          motion.cy = from.cy;
          motion.radius = from.radius;
          motion.opacity = 1 - 0.15 * eased;
        } else {
          motion.cx = from.cx;
          motion.cy = from.cy;
          motion.radius = from.radius * (1 - eased);
          motion.opacity = 1;
        }
        syncHoles();
        applyMotion(motion);
        if (progress < 1) {
          rafRef.current = window.requestAnimationFrame(tick);
        } else {
          finish();
        }
        return;
      }
      const rect = current.element.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        current.center = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
        current.maxRadius = radiusToViewport(current.center);
      }
      if (enterStartedRef.current === null) enterStartedRef.current = now;
      const progress = Math.min(1, (now - enterStartedRef.current) / durationMs);
      const eased = easeOutCubic(progress);
      motion.cx = current.center.x;
      motion.cy = current.center.y;
      motion.radius = current.maxRadius * eased;
      motion.opacity = 1;
      syncHoles();
      applyMotion(motion);
      if (progress < 1) {
        rafRef.current = window.requestAnimationFrame(tick);
      } else {
        rafRef.current = null;
      }
    };
    tickRef.current = tick;
    syncHoles();
    if (motionRef.current) applyMotion(motionRef.current);
    rafRef.current = window.requestAnimationFrame(tick);
    const refreshHoles = () => refreshOverlay();
    window.addEventListener('scroll', refreshHoles, true);
    window.addEventListener('resize', refreshHoles);
    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      if (syncTimerRef.current !== null) {
        window.clearTimeout(syncTimerRef.current);
        syncTimerRef.current = null;
      }
      tickRef.current = null;
      window.removeEventListener('scroll', refreshHoles, true);
      window.removeEventListener('resize', refreshHoles);
      const group = holesRef.current;
      if (group) while (group.firstChild) group.removeChild(group.firstChild);
      holeRectsRef.current = [];
    };
  }, [active, applyMotion, refreshOverlay, syncHoles, edge]);

  useEffect(
    () => () => {
      if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
      if (syncTimerRef.current !== null) window.clearTimeout(syncTimerRef.current);
    },
    [],
  );

  const value = useMemo(() => ({ start, update, end }), [start, update, end]);
  const colors = active ? paletteColors(active.palette) : null;
  const primary = colorOf(colors?.primary, [215, 219, 224]);
  const secondary = colorOf(colors?.secondary, [155, 161, 170]);
  const tertiary = colorOf(colors?.tertiary, [101, 106, 115]);

  return (
    <HoverRippleContext.Provider value={value}>
      {children}
      {active ? (
        <svg
          ref={svgRef}
          aria-hidden="true"
          width="100%"
          height="100%"
          viewBox={`0 0 ${viewport.width} ${viewport.height}`}
          preserveAspectRatio="none"
          className="pointer-events-none fixed inset-0 z-[65] h-full w-full"
          opacity={0}
        >
          <defs>
            <linearGradient id="hover-ripple-tint" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor={primary} />
              <stop offset="52%" stopColor={secondary} />
              <stop offset="100%" stopColor={tertiary} />
            </linearGradient>
            <radialGradient id="hover-ripple-soft-edge" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#ffffff" />
              <stop offset="90%" stopColor="#ffffff" />
              <stop offset="100%" stopColor="#000000" />
            </radialGradient>
            <pattern id="hover-ripple-dots" width="6" height="6" patternUnits="userSpaceOnUse">
              <rect width="6" height="6" fill="#000000" />
              <circle cx="2" cy="2" r="2.2" fill="#ffffff" />
            </pattern>
            <mask
              id="hover-ripple-dot-mask"
              maskUnits="userSpaceOnUse"
              x="0"
              y="0"
              width={viewport.width}
              height={viewport.height}
            >
              <rect width={viewport.width} height={viewport.height} fill="url(#hover-ripple-dots)" />
            </mask>
            <mask
              id="hover-ripple-mask"
              maskUnits="userSpaceOnUse"
              x="0"
              y="0"
              width={viewport.width}
              height={viewport.height}
            >
              <rect width={viewport.width} height={viewport.height} fill="#000000" />
              {edge === 'pixels' ? (
                <>
                  <g mask="url(#hover-ripple-dot-mask)">
                    <circle ref={pixelOuterRef} cx="0" cy="0" r="0" fill="#ffffff" />
                  </g>
                  <circle ref={pixelCoreRef} cx="0" cy="0" r="0" fill="#ffffff" />
                </>
              ) : (
                <circle ref={fadeCircleRef} cx="0" cy="0" r="0" fill="url(#hover-ripple-soft-edge)" />
              )}
              <g ref={holesRef} fill="#000000" />
            </mask>
          </defs>
          <rect
            width={viewport.width}
            height={viewport.height}
            fill="url(#hover-ripple-tint)"
            mask="url(#hover-ripple-mask)"
            opacity="0.46"
          />
        </svg>
      ) : null}
    </HoverRippleContext.Provider>
  );
}
