export interface JellySettings {
  /** Intensité entre 0 et 100. À 0, l'effet est coupé. */
  intensity: number;
  /** Multiplicateur de vitesse entre 0,5 et 2. Plus grand = plus rapide. */
  speed: number;
}

const animations = new WeakMap<Element, Animation>();

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function normalizeSettings(settings: JellySettings): JellySettings {
  return {
    intensity: clamp(Number.isFinite(settings.intensity) ? settings.intensity : 0, 0, 100),
    speed: clamp(Number.isFinite(settings.speed) ? settings.speed : 1, 0.5, 2),
  };
}

function pose(scaleX: number, scaleY: number, skewX = 0, rotate = 0): string {
  return `scale(${scaleX.toFixed(4)}, ${scaleY.toFixed(4)}) skew(${skewX.toFixed(
    2,
  )}deg) rotate(${rotate.toFixed(2)}deg)`;
}

function start(
  element: Element,
  keyframes: Keyframe[],
  duration: number,
  options: KeyframeAnimationOptions = {},
): Animation | null {
  if (typeof element.animate !== 'function') return null;
  animations.get(element)?.cancel();
  const animation = element.animate(keyframes, {
    duration,
    fill: 'none',
    easing: 'ease-in-out',
    ...options,
  });
  animations.set(element, animation);
  animation.addEventListener(
    'finish',
    () => {
      if (animations.get(element) === animation) animations.delete(element);
    },
    { once: true },
  );
  return animation;
}

function amplitude(intensity: number, base: number, strength: number): number {
  return base + (intensity / 100) * strength;
}

/**
 * Appui sur un élément : une compression courte et forte, comme une gelée
 * que l'on presse. L'élément revient à sa forme avant la fin.
 */
export function playJellyPress(element: Element, settings: JellySettings): Animation | null {
  const normalized = normalizeSettings(settings);
  if (normalized.intensity <= 0) return null;
  const a = amplitude(normalized.intensity, 0.03, 0.17);
  return start(
    element,
    [
      { transform: pose(1, 1), offset: 0 },
      {
        transform: pose(1 + a * 0.95, 1 - a * 0.55, -a * 16, -a * 10),
        offset: 0.22,
      },
      {
        transform: pose(1 - a * 0.45, 1 + a * 0.55, a * 12, a * 8),
        offset: 0.5,
      },
      {
        transform: pose(1 + a * 0.22, 1 - a * 0.18, -a * 5, -a * 3),
        offset: 0.76,
      },
      { transform: pose(1, 1), offset: 1 },
    ],
    480 / normalized.speed,
    { easing: 'ease-out' },
  );
}

/**
 * Relâchement : une oscillation plus ample qui finit proprement sur la forme
 * d'origine. Utilisée au pointerup, après un déplacement ou un redimensionnement.
 */
export function playJellyRelease(element: Element, settings: JellySettings): Animation | null {
  const normalized = normalizeSettings(settings);
  if (normalized.intensity <= 0) return null;
  const a = amplitude(normalized.intensity, 0.04, 0.2) * 1.2;
  return start(
    element,
    [
      { transform: pose(1, 1), offset: 0 },
      {
        transform: pose(1 + a, 1 - a * 0.65, -a * 13, -a * 6),
        offset: 0.18,
      },
      {
        transform: pose(1 - a * 0.6, 1 + a * 0.65, a * 11, a * 5),
        offset: 0.38,
      },
      {
        transform: pose(1 + a * 0.42, 1 - a * 0.4, -a * 7, -a * 3),
        offset: 0.58,
      },
      {
        transform: pose(1 - a * 0.2, 1 + a * 0.24, a * 4, a * 2),
        offset: 0.76,
      },
      { transform: pose(1 + a * 0.08, 1 - a * 0.1), offset: 0.9 },
      { transform: pose(1, 1), offset: 1 },
    ],
    760 / normalized.speed,
    { easing: 'cubic-bezier(0.16, 1, 0.3, 1)' },
  );
}

/**
 * Redimensionnement : une ondulation continue tant que la poignée est tenue.
 * Retourne une fonction d'arrêt à appeler au relâchement.
 */
export function startJellyResize(element: Element, settings: JellySettings): () => void {
  const normalized = normalizeSettings(settings);
  if (normalized.intensity <= 0) return () => {};
  const a = amplitude(normalized.intensity, 0.02, 0.16);
  const animation = start(
    element,
    [
      { transform: pose(1, 1), offset: 0 },
      {
        transform: pose(1 + a * 0.55, 1 - a * 0.35, -a * 16, -a * 4),
        offset: 0.25,
      },
      {
        transform: pose(1 - a * 0.35, 1 + a * 0.55, a * 16, a * 4),
        offset: 0.5,
      },
      {
        transform: pose(1 + a * 0.25, 1 - a * 0.18, -a * 7, -a * 2),
        offset: 0.75,
      },
      { transform: pose(1, 1), offset: 1 },
    ],
    440 / normalized.speed,
    { iterations: Infinity, easing: 'ease-in-out' },
  );
  return () => {
    if (!animation) return;
    animation.cancel();
    if (animations.get(element) === animation) animations.delete(element);
  };
}

/** Arrête l'animation active d'un élément, par exemple à la fermeture de l'éditeur. */
export function cancelJelly(element: Element): void {
  const animation = animations.get(element);
  if (!animation) return;
  animation.cancel();
  animations.delete(element);
}
