import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  type ReactNode,
} from 'react';
import { useLauncherStore } from './store';
import { useEffectiveReducedMotion } from './useEffectiveReducedMotion';
import {
  ALL_HOVER_VARS,
  BACKGROUND_HOVER_VARS,
  CORE_HOVER_VARS,
  SURFACE_HOVER_VARS,
  buildHoverTheme,
  type HoverTheme,
} from './hoverTheme';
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

/**
 * Les cibles sont des blocs et des porteurs de texte : les variables CSS
 * héritées recolorient les enfants, tandis que les zones, cartes, boutons,
 * liens et textes proches du front sont animés à leur propre distance.
 */
const TARGET_SELECTOR = [
  '[data-liquid-background]',
  '[data-liquid-background] > *',
  '[data-screen]',
  '[data-screen] > *',
  'aside',
  'main',
  'header',
  '.liquid-glass-panel',
  'h1',
  'h2',
  'h3',
  'h4',
  'p',
  'label',
  'small',
  'button',
  'a',
  'input',
  'select',
  'textarea',
  '[role="dialog"]',
  '[role="listbox"]',
].join(',');

const SURFACE_SELECTOR = [
  '[data-screen]',
  '[data-screen] > *',
  'aside',
  'main',
  'header',
  '.liquid-glass-panel',
  '[role="dialog"]',
  '[role="listbox"]',
].join(',');

type RoleVars = readonly string[];

interface TargetPlan {
  el: HTMLElement;
  at: number;
  done: boolean;
}

interface Wave {
  token: number;
  palette: Palette;
  theme: HoverTheme;
  translucent: boolean;
  center: RipplePoint;
  seed: number;
  startedAt: number;
  targets: TargetPlan[];
  applied: Set<HTMLElement>;
  exiting: boolean;
  released: boolean;
  edgeMs: number;
  easing: string;
}

interface TargetAnimation {
  animation: Animation;
  seq: number;
  to: Record<string, string>;
  kind: 'enter' | 'exit';
  settled: boolean;
}

interface TargetState {
  latestSeq: number;
  latestWave: number;
  animations: Set<TargetAnimation>;
}

interface ExitSession {
  id: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function roleFor(element: HTMLElement): RoleVars {
  if (element.closest('[data-liquid-background]')) return BACKGROUND_HOVER_VARS;
  if (element.matches(SURFACE_SELECTOR)) return SURFACE_HOVER_VARS;
  return CORE_HOVER_VARS;
}

function visibleTargets(): HTMLElement[] {
  if (typeof document === 'undefined') return [];
  const nodes = Array.from(document.body.querySelectorAll<HTMLElement>(TARGET_SELECTOR));
  const seen = new Set<HTMLElement>();
  for (const element of nodes) {
    if (seen.has(element)) continue;
    if (element.closest('[data-game-cover]')) continue;
    const rect = element.getBoundingClientRect();
    if (rect.width < 3 || rect.height < 3) continue;
    const style = window.getComputedStyle(element);
    if (style.display === 'none' || style.visibility === 'hidden') continue;
    if (Number(style.opacity) === 0) continue;
    seen.add(element);
  }
  return [...seen];
}

function rootBaseVars(): Record<string, string> {
  if (typeof document === 'undefined') return {};
  const style = window.getComputedStyle(document.documentElement);
  const base: Record<string, string> = {};
  for (const name of ALL_HOVER_VARS) {
    base[name] = style.getPropertyValue(name).trim();
  }
  return base;
}

function themeStyleIsTranslucent(): boolean {
  if (typeof document === 'undefined') return true;
  return document.documentElement.getAttribute('data-theme-style') !== 'neutral';
}

function easingFor(edge: HoverEdge, durationMs: number): string {
  if (edge === 'pixels') {
    return `steps(${Math.max(4, Math.round(durationMs / 52))}, end)`;
  }
  return 'cubic-bezier(0.22, 1, 0.36, 1)';
}

function edgeDuration(durationMs: number, edge: HoverEdge): number {
  const ratio = edge === 'pixels' ? 0.3 : 0.46;
  return clamp(durationMs * ratio, 140, 720);
}

const NEUTRAL_HOVER_THEME = buildHoverTheme(
  {
    colors: [
      [70, 82, 104],
      [122, 146, 180],
      [198, 210, 228],
    ],
    dominant: [70, 82, 104],
  },
  { translucent: true },
);

export function HoverRippleProvider({ children }: { children: ReactNode }) {
  const reducedMotion = useEffectiveReducedMotion();
  const duration = useLauncherStore((state) => state.settings.hoverDuration) ?? 700;
  const edge = (useLauncherStore((state) => state.settings.hoverEdge) ?? 'fade') as HoverEdge;
  const exit = (useLauncherStore((state) => state.settings.hoverExit) ?? 'shrink') as HoverExit;
  const fluidity = useLauncherStore((state) => state.settings.hoverFluidity) ?? 65;
  const irregularity =
    useLauncherStore((state) => state.settings.hoverIrregularity) ?? 32;

  const durationRef = useRef(duration);
  const edgeRef = useRef(edge);
  const exitRef = useRef(exit);
  const fluidityRef = useRef(fluidity);
  const irregularityRef = useRef(irregularity);
  durationRef.current = duration;
  edgeRef.current = edge;
  exitRef.current = exit;
  fluidityRef.current = fluidity;
  irregularityRef.current = irregularity;

  const seqRef = useRef(0);
  const tokenRef = useRef(0);
  const statesRef = useRef(new Map<HTMLElement, TargetState>());
  const wavesRef = useRef(new Map<number, Wave>());
  const baseRef = useRef<Record<string, string>>({});
  const rafRef = useRef<number | null>(null);
  const exitStartTimerRef = useRef<number | null>(null);
  const pendingExitRef = useRef(false);
  const exitPointRef = useRef<RipplePoint | undefined>(undefined);
  const exitTimersRef = useRef<number[]>([]);
  const cleanupTimerRef = useRef<number | null>(null);
  const exitSessionRef = useRef<ExitSession | null>(null);
  const mountedRef = useRef(true);

  const cancelExitTimers = useCallback(() => {
    for (const timer of exitTimersRef.current) window.clearTimeout(timer);
    exitTimersRef.current = [];
    if (cleanupTimerRef.current !== null) {
      window.clearTimeout(cleanupTimerRef.current);
      cleanupTimerRef.current = null;
    }
    if (exitStartTimerRef.current !== null) {
      window.clearTimeout(exitStartTimerRef.current);
      exitStartTimerRef.current = null;
    }
    exitSessionRef.current = null;
  }, []);

  const releaseTarget = useCallback((element: HTMLElement) => {
    for (const name of ALL_HOVER_VARS) element.style.removeProperty(name);
  }, []);

  const cancelAll = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    cancelExitTimers();
    pendingExitRef.current = false;
    for (const [element, state] of statesRef.current) {
      for (const item of state.animations) {
        item.animation.cancel();
      }
      releaseTarget(element);
    }
    statesRef.current.clear();
    wavesRef.current.clear();
    baseRef.current = {};
  }, [cancelExitTimers, releaseTarget]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      cancelAll();
    };
  }, [cancelAll]);

  useEffect(() => {
    if (reducedMotion) cancelAll();
  }, [reducedMotion, cancelAll]);

  const getState = useCallback((element: HTMLElement): TargetState => {
    let state = statesRef.current.get(element);
    if (!state) {
      state = { latestSeq: 0, latestWave: 0, animations: new Set() };
      statesRef.current.set(element, state);
    }
    return state;
  }, []);

  const animateTarget = useCallback(
    (
      element: HTMLElement,
      theme: HoverTheme,
      vars: RoleVars,
      kind: 'enter' | 'exit',
      options: { waveToken: number; durationMs: number; easing: string },
    ) => {
      if (!mountedRef.current) return;
      const state = getState(element);
      const from: Record<string, string> = {};
      const to: Record<string, string> = {};
      const computed = window.getComputedStyle(element);
      for (const name of vars) {
        from[name] = computed.getPropertyValue(name).trim() || baseRef.current[name] || theme.vars[name];
        to[name] = kind === 'enter' ? theme.vars[name] : baseRef.current[name] || theme.vars[name];
      }

      const seq = seqRef.current + 1;
      seqRef.current = seq;
      state.latestSeq = seq;
      if (kind === 'enter') state.latestWave = options.waveToken;

      const same = vars.every((name) => from[name] === to[name]);
      if (same && kind === 'enter') {
        // Le calcul est déjà au thème : on fige la valeur pour que l'ancienne
        // animation, annulée parce qu'elle n'est plus la plus récente, ne
        // fasse pas retomber la cible sur une couche antérieure.
        for (const [name, value] of Object.entries(to)) {
          element.style.setProperty(name, value);
        }
        return;
      }

      if (typeof element.animate !== 'function') {
        for (const [name, value] of Object.entries(to)) element.style.setProperty(name, value);
        if (kind === 'exit') state.latestWave = 0;
        return;
      }

      let animation: Animation;
      try {
        animation = element.animate([from, to] as unknown as Keyframe[], {
          duration: Math.max(120, options.durationMs),
          easing: options.easing,
          fill: 'forwards',
        });
      } catch {
        for (const [name, value] of Object.entries(to)) element.style.setProperty(name, value);
        if (kind === 'exit') state.latestWave = 0;
        return;
      }

      const item: TargetAnimation = {
        animation,
        seq,
        to,
        kind,
        settled: false,
      };
      state.animations.add(item);

      const finish = () => {
        if (!mountedRef.current) {
          animation.cancel();
          state.animations.delete(item);
          return;
        }
        if (state.latestSeq === seq) {
          for (const [name, value] of Object.entries(to)) {
            element.style.setProperty(name, value);
          }
          if (kind === 'exit') state.latestWave = 0;
          item.settled = true;
          // Une animation plus récente peut recouvrir celle-ci : les
          // animations déjà terminées en dessous ne servent plus à rien.
          for (const other of [...state.animations]) {
            if (other !== item && other.settled) {
              other.animation.cancel();
              state.animations.delete(other);
            }
          }
        } else {
          animation.cancel();
          state.animations.delete(item);
        }
      };
      animation.finished.then(finish).catch(() => {
        state.animations.delete(item);
      });
    },
    [getState],
  );

  // Un nouveau survol remplace une sortie en cours : on fige la valeur
  // couramment affichée avant d'annuler les animations de sortie. La nouvelle
  // onde démarre ainsi depuis la progression visible, sans flash du thème de
  // base ni saut.
  const interruptExitAnimations = useCallback(() => {
    if (typeof window === 'undefined') return;
    for (const [element, state] of statesRef.current) {
      for (const item of [...state.animations]) {
        if (item.kind !== 'exit') continue;
        const computed = window.getComputedStyle(element);
        for (const name of Object.keys(item.to)) {
          const value = computed.getPropertyValue(name).trim();
          if (value) element.style.setProperty(name, value);
        }
        item.animation.cancel();
        state.animations.delete(item);
      }
    }
  }, []);

  const pump = useCallback(() => {
    rafRef.current = null;
    let pending = false;
    for (const wave of wavesRef.current.values()) {
      if (wave.exiting) continue;
      for (const plan of wave.targets) {
        if (plan.done) continue;
        if (performance.now() - wave.startedAt < plan.at) {
          pending = true;
          continue;
        }
        plan.done = true;
        const state = statesRef.current.get(plan.el);
        if (state && state.latestWave > wave.token) continue;
        wave.applied.add(plan.el);
        animateTarget(plan.el, wave.theme, roleFor(plan.el), 'enter', {
          waveToken: wave.token,
          durationMs: wave.edgeMs,
          easing: wave.easing,
        });
      }
    }
    // Un enregistrement dont la propagation est finie ne sert plus : ses
    // animations vivent dans l'état de chaque cible et continuent sans lui.
    // On garde l'onde la plus récente pour connaître le centre de sortie.
    if (!pending) {
      const latestToken = Math.max(0, ...wavesRef.current.keys());
      for (const [token, wave] of wavesRef.current) {
        if (token === latestToken) continue;
        if (!wave.released || wave.exiting) continue;
        if (!wave.targets.every((plan) => plan.done)) continue;
        wavesRef.current.delete(token);
      }
    }
    if (pending && mountedRef.current) {
      rafRef.current = window.requestAnimationFrame(pump);
    }
  }, [animateTarget]);

  const ensurePump = useCallback(() => {
    if (rafRef.current !== null) return;
    rafRef.current = window.requestAnimationFrame(pump);
  }, [pump]);

  const start = useCallback(
    (element: HTMLElement | null, palette: Palette): number => {
      if (reducedMotion || !element) return 0;
      const rect = element.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return 0;

      pendingExitRef.current = false;
      cancelExitTimers();
      interruptExitAnimations();
      // Un nouveau survol interrompt une sortie déjà commencée. Les ondes
      // sortantes ne doivent pas rester dans la carte : leur enregistrement
      // est inutile et grossirait la carte à chaque aller-retour rapide.
      for (const [token, wave] of wavesRef.current) {
        if (wave.exiting) wavesRef.current.delete(token);
      }
      if (wavesRef.current.size === 0) {
        // Nettoie les cibles déjà revenues à la base avant de capturer le thème.
        let hasActive = false;
        for (const state of statesRef.current.values()) {
          if (state.animations.size > 0 || state.latestWave !== 0) {
            hasActive = true;
            break;
          }
        }
        if (!hasActive) {
          for (const [node] of statesRef.current) releaseTarget(node);
          statesRef.current.clear();
          baseRef.current = rootBaseVars();
        }
      }

      const durationMs = clamp(durationRef.current, 200, 1800);
      const edgeMode = edgeRef.current;
      const edgeMs = edgeDuration(durationMs, edgeMode);
      const easing = easingFor(edgeMode, edgeMs);
      const fluidityValue = clamp(fluidityRef.current, 0, 100) / 100;
      const irregularityValue = clamp(irregularityRef.current, 0, 100) / 100;
      if (Object.keys(baseRef.current).length === 0) baseRef.current = rootBaseVars();

      const center = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
      const token = tokenRef.current + 1;
      tokenRef.current = token;
      const seed = (token * 2.399963 + 0.7) % (Math.PI * 2);
      const all = visibleTargets();
      const raw = all.map((node) => {
        const nodeRect = node.getBoundingClientRect();
        const nodeCenter = {
          x: nodeRect.left + nodeRect.width / 2,
          y: nodeRect.top + nodeRect.height / 2,
        };
        const dx = nodeCenter.x - center.x;
        const dy = nodeCenter.y - center.y;
        const distance = Math.hypot(dx, dy);
        const angle = Math.atan2(dy, dx);
        const wobble =
          Math.sin(angle * 3 + seed) * 0.5 +
          Math.sin(angle * 5 - seed * 1.7) * 0.3 +
          Math.sin(angle * 7 + seed * 2.3) * 0.2;
        const factor = clamp(1 + irregularityValue * 0.36 * wobble, 0.56, 1.44);
        return { node, effective: distance / factor, distance };
      });
      const maxEffective = Math.max(1, ...raw.map((entry) => entry.effective));
      const exponent = 1 + fluidityValue * 2.3;
      const spread = Math.max(120, durationMs - edgeMs);
      const targets: TargetPlan[] = raw.map((entry) => {
        const normal = clamp(entry.effective / maxEffective, 0, 1);
        const curved = 1 - (1 - normal) ** (1 / exponent);
        return {
          el: entry.node,
          at: spread * curved,
          done: false,
        };
      });

      const translucent = themeStyleIsTranslucent();
      const wave: Wave = {
        token,
        palette,
        theme: buildHoverTheme(palette, { translucent }),
        translucent,
        center,
        seed,
        startedAt: performance.now(),
        targets,
        applied: new Set(),
        exiting: false,
        released: false,
        edgeMs,
        easing,
      };
      wavesRef.current.set(token, wave);
      ensurePump();
      return token;
    },
    [cancelExitTimers, ensurePump, interruptExitAnimations, reducedMotion, releaseTarget],
  );

  const update = useCallback(
    (token: number, palette: Palette) => {
      const wave = wavesRef.current.get(token);
      if (!wave || wave.exiting) return;
      wave.palette = palette;
      wave.theme = buildHoverTheme(palette, { translucent: wave.translucent });
      for (const element of wave.applied) {
        const state = statesRef.current.get(element);
        if (!state || state.latestWave !== token) continue;
        animateTarget(element, wave.theme, roleFor(element), 'enter', {
          waveToken: token,
          durationMs: wave.edgeMs,
          easing: wave.easing,
        });
      }
    },
    [animateTarget],
  );

  const beginExit = useCallback(() => {
    pendingExitRef.current = false;
    const waves = [...wavesRef.current.values()];
    const activeWaves = waves.filter((wave) => !wave.exiting);
    if (activeWaves.length === 0 && statesRef.current.size === 0) return;
    // Une carte peut encore être survolée (ou son onde active) : la sortie
    // attend que toutes les cartes soient réellement quittées.
    if (activeWaves.some((wave) => !wave.released)) {
      pendingExitRef.current = false;
      return;
    }
    if (typeof document !== 'undefined' && document.querySelector('.game-card:hover')) {
      pendingExitRef.current = false;
      return;
    }
    if (Object.keys(baseRef.current).length === 0) baseRef.current = rootBaseVars();
    const latest = activeWaves[activeWaves.length - 1];
    const origin = exitPointRef.current ?? latest?.center ?? { x: window.innerWidth / 2, y: window.innerHeight / 2 };
    const mode = exitRef.current;
    const durationMs = clamp(durationRef.current, 200, 1800);
    const exitMs = clamp(durationMs * 0.52, 180, 820);
    const exitEasing = easingFor(edgeRef.current, exitMs);
    // La sortie commence tout de suite ; le décalage reste court pour garder
    // l'effet du réglage (rétraction, balayage) sans retard perceptible.
    const maxDelay = mode === 'fade' ? 0 : Math.min(140, durationMs * 0.2);
    cancelExitTimers();
    const session: ExitSession = { id: Date.now() };
    exitSessionRef.current = session;
    for (const wave of activeWaves) {
      wave.exiting = true;
      for (const plan of wave.targets) plan.done = true;
    }

    const maxDistance = Math.max(
      1,
      ...[...statesRef.current.keys()].map((element) => {
        const rect = element.getBoundingClientRect();
        return Math.hypot(
          rect.left + rect.width / 2 - origin.x,
          rect.top + rect.height / 2 - origin.y,
        );
      }),
    );

    for (const [element, state] of statesRef.current) {
      const rect = element.getBoundingClientRect();
      const centerX = rect.left + rect.width / 2;
      const centerY = rect.top + rect.height / 2;
      let delay = 0;
      if (mode === 'shrink' || mode === 'pointer') {
        const distance = Math.hypot(centerX - origin.x, centerY - origin.y);
        delay = maxDelay * (1 - clamp(distance / maxDistance, 0, 1));
      } else if (mode === 'wipe') {
        delay = maxDelay * (1 - clamp(centerX / Math.max(1, window.innerWidth), 0, 1));
      }
      const timer = window.setTimeout(() => {
        if (!mountedRef.current || exitSessionRef.current?.id !== session.id) return;
        animateTarget(element, latest?.theme ?? NEUTRAL_HOVER_THEME, roleFor(element), 'exit', {
          waveToken: 0,
          durationMs: exitMs,
          easing: exitEasing,
        });
      }, delay);
      exitTimersRef.current.push(timer);
    }

    cleanupTimerRef.current = window.setTimeout(() => {
      cleanupTimerRef.current = null;
      if (!mountedRef.current || exitSessionRef.current?.id !== session.id) return;
      if ([...wavesRef.current.values()].some((wave) => !wave.exiting)) return;
      cancelAll();
    }, maxDelay + exitMs + 320);
  }, [animateTarget, cancelAll, cancelExitTimers]);

  const end = useCallback(
    (token: number, point?: RipplePoint) => {
      if (!token) return;
      const wave = wavesRef.current.get(token);
      if (!wave || wave.exiting) return;
      wave.released = true;
      // Une autre carte peut encore être survolée ou garder le focus : on ne
      // sort que lorsque plus aucune onde n'est active. Le très court délai
      // absorbe l'ordre pointerleave/pointerenter lors d'un passage A → B.
      const hasOtherActive = [...wavesRef.current.values()].some(
        (item) => !item.exiting && !item.released,
      );
      if (hasOtherActive) return;
      if (typeof document !== 'undefined' && document.querySelector('.game-card:hover')) return;
      pendingExitRef.current = true;
      exitPointRef.current = point;
      if (exitStartTimerRef.current === null) {
        exitStartTimerRef.current = window.setTimeout(() => {
          exitStartTimerRef.current = null;
          if (pendingExitRef.current) beginExit();
        }, 70);
      }
    },
    [beginExit],
  );

  const value = useMemo(() => ({ start, update, end }), [start, update, end]);

  return <HoverRippleContext.Provider value={value}>{children}</HoverRippleContext.Provider>;
}
