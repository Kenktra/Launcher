/**
 * Simulateur de ressort amorti (masse-ressort-frottement) pour des animations
 * physiques cohérentes. Pur, testable, sans dépendance au DOM.
 */
export interface SpringConfig {
  stiffness: number;
  damping: number;
  mass: number;
}

export interface SpringState {
  position: number;
  velocity: number;
}

export const SPRING_PRESETS: Record<'snappy' | 'gentle' | 'bouncy', SpringConfig> = {
  snappy: { stiffness: 420, damping: 34, mass: 1 },
  gentle: { stiffness: 220, damping: 26, mass: 1 },
  bouncy: { stiffness: 360, damping: 18, mass: 1 },
};

function safeConfig(config: SpringConfig): SpringConfig {
  const stiffness = Number.isFinite(config.stiffness) && config.stiffness > 0 ? config.stiffness : SPRING_PRESETS.snappy.stiffness;
  const damping = Number.isFinite(config.damping) && config.damping >= 0 ? config.damping : SPRING_PRESETS.snappy.damping;
  const mass = Number.isFinite(config.mass) && config.mass > 0 ? config.mass : 1;
  return { stiffness, damping, mass };
}

/** Avance le ressort d'un pas de temps (dt en secondes, borné pour rester stable). */
export function stepSpring(
  state: SpringState,
  target: number,
  dt: number,
  config: SpringConfig = SPRING_PRESETS.snappy,
): SpringState {
  const { stiffness, damping, mass } = safeConfig(config);
  const step = Number.isFinite(dt) ? Math.min(0.032, Math.max(0, dt)) : 0;
  if (step === 0) return { ...state };
  const force = -stiffness * (state.position - target);
  const friction = -damping * state.velocity;
  const acceleration = (force + friction) / mass;
  const velocity = state.velocity + acceleration * step;
  const position = state.position + velocity * step;
  return { position, velocity };
}

export function isSpringSettled(
  state: SpringState,
  target: number,
  positionEpsilon = 0.001,
  velocityEpsilon = 0.01,
): boolean {
  return Math.abs(state.position - target) < positionEpsilon && Math.abs(state.velocity) < velocityEpsilon;
}

export interface SpringSimulation {
  positions: number[];
  steps: number;
  settled: boolean;
  durationMs: number;
}

/** Simule un ressort de `from` vers `to` jusqu'à stabilisation (ou maxSteps). */
export function simulateSpring(
  from: number,
  to: number,
  options: { config?: SpringConfig; dt?: number; maxSteps?: number } = {},
): SpringSimulation {
  const config = options.config ?? SPRING_PRESETS.snappy;
  const dt = options.dt && options.dt > 0 ? Math.min(0.032, options.dt) : 1 / 60;
  const maxSteps = options.maxSteps && options.maxSteps > 0 ? Math.floor(options.maxSteps) : 240;
  let state: SpringState = { position: from, velocity: 0 };
  const positions: number[] = [from];
  let settled = isSpringSettled(state, to);
  let steps = 0;
  while (!settled && steps < maxSteps) {
    state = stepSpring(state, to, dt, config);
    positions.push(state.position);
    steps += 1;
    settled = isSpringSettled(state, to);
  }
  return { positions, steps, settled, durationMs: Math.round(steps * dt * 1000) };
}

/** Durée estimée (ms) pour stabiliser un ressort entre deux valeurs. */
export function springDurationMs(
  from: number,
  to: number,
  config: SpringConfig = SPRING_PRESETS.snappy,
): number {
  return simulateSpring(from, to, { config }).durationMs;
}
