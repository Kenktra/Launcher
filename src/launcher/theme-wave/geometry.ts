/**
 * Géométrie partagée par le calque de teinte et son liseré vectoriel.
 *
 * Le front est une courbe fermée légèrement irrégulière. Le même chemin sert
 * au liseré SVG et au remplissage canvas, donc les deux restent alignés au
 * pixel près.
 */

export interface WaveRect {
  x: number;
  y: number;
  width: number;
  height: number;
  radius: number;
}

export interface WaveControlRect extends WaveRect {
  /** Les petits contrôles icône prennent le rôle d'accent tertiaire. */
  accent: boolean;
  /** Les contrôles clairs ont besoin d'un passage multiply. */
  light: boolean;
}

const CONTROL_SELECTOR = [
  'button',
  'input',
  'select',
  'textarea',
  '[role="button"]',
  '[role="link"]',
  'a[class*="rounded"]',
  'a[class*="bg-"]',
].join(', ');

const COVER_SELECTOR = '[data-game-cover]';

let controlCacheAt = 0;
let controlCache: WaveControlRect[] = [];
let coverCacheAt = 0;
let coverCache: WaveRect[] = [];

const clamp = (value: number, min = 0, max = 1): number =>
  Math.min(max, Math.max(min, value));

function parseRgb(value: string): [number, number, number] | null {
  const match = value.match(/rgba?\(([^)]+)\)/);
  if (!match) return null;
  const parts = match[1].split(',').map((part) => Number.parseFloat(part));
  if (parts.length < 3 || parts.slice(0, 3).some((part) => !Number.isFinite(part))) {
    return null;
  }
  return [parts[0], parts[1], parts[2]];
}

function viewport(): { width: number; height: number } {
  if (typeof window === 'undefined') return { width: 0, height: 0 };
  return { width: window.innerWidth, height: window.innerHeight };
}

function visibleRect(element: Element): WaveRect | null {
  const rect = element.getBoundingClientRect();
  if (rect.width < 6 || rect.height < 6) return null;
  if (rect.bottom <= 0 || rect.right <= 0) return null;
  if (rect.top >= window.innerHeight || rect.left >= window.innerWidth) return null;
  return {
    x: rect.left,
    y: rect.top,
    width: rect.width,
    height: rect.height,
    radius: 10,
  };
}

/**
 * Les contrôles (boutons, champs, pastilles vitrées) prennent le rôle
 * secondaire ; les contrôles icône compacts prennent le tertiaire.
 * Les rectangles sont mis en cache brièvement : ils doivent rester justes
 * quand la page défile.
 */
export function getLiveControlRects(now = performance.now()): WaveControlRect[] {
  if (now - controlCacheAt < 220) return controlCache;
  controlCacheAt = now;
  if (typeof document === 'undefined') {
    controlCache = [];
    return controlCache;
  }

  const { width: vw, height: vh } = viewport();
  const maxArea = vw * vh * 0.34;
  const seen = new Set<string>();
  const rects: WaveControlRect[] = [];

  for (const element of Array.from(document.querySelectorAll<HTMLElement>(CONTROL_SELECTOR))) {
    if (element.closest('[data-game-cover]')) continue;
    const rect = visibleRect(element);
    if (!rect) continue;
    const area = rect.width * rect.height;
    if (area < 260 || area > maxArea) continue;

    const style = window.getComputedStyle(element);
    if (style.visibility === 'hidden' || Number(style.opacity) < 0.06) continue;
    const hasSurface =
      style.backgroundImage !== 'none' ||
      style.backgroundColor !== 'rgba(0, 0, 0, 0)' ||
      Number.parseFloat(style.borderTopWidth) > 0;
    if (!hasSurface) continue;

    const key = `${Math.round(rect.x)}:${Math.round(rect.y)}:${Math.round(rect.width)}:${Math.round(rect.height)}`;
    if (seen.has(key)) continue;
    seen.add(key);

    const radiusValue = Number.parseFloat(style.borderTopLeftRadius || '10');
    rect.radius = Math.min(18, Number.isFinite(radiusValue) ? radiusValue : 10);
    const textRgb = parseRgb(style.color);
    const textLuminance = textRgb
      ? (0.2126 * textRgb[0] + 0.7152 * textRgb[1] + 0.0722 * textRgb[2]) / 255
      : 1;
    rects.push({
      ...rect,
      accent: rect.width <= 56 && rect.height <= 56,
      light: textLuminance < 0.5,
    });
    if (rects.length >= 56) break;
  }

  controlCache = rects;
  return controlCache;
}

/** Les jaquettes restent exactement telles quelles : la teinte y perce des trous. */
export function getLiveCoverRects(now = performance.now()): WaveRect[] {
  if (now - coverCacheAt < 100) return coverCache;
  coverCacheAt = now;
  if (typeof document === 'undefined') {
    coverCache = [];
    return coverCache;
  }

  const rects: WaveRect[] = [];
  for (const element of Array.from(document.querySelectorAll<HTMLElement>(COVER_SELECTOR))) {
    const rect = visibleRect(element);
    if (!rect) continue;
    rect.radius = 6;
    rects.push(rect);
  }
  coverCache = rects;
  return coverCache;
}

/**
 * Construit un cercle fermé légèrement irrégulier.
 *
 * `irregularity` est la variation relative du rayon : 0,12 donne un contour
 * qui s'écarte d'environ ± 12 % du rayon moyen. Trois ondulations larges sont
 * composées une seule fois par onde, avec des phases dérivées du seed : la
 * forme reste stable pendant toute la durée et ne scintille pas d'une image
 * à l'autre. Le chemin est généré à un grand rayon de référence puis mis à
 * l'échelle : le liseré et le front de teinte restent identiques.
 */
/**
 * Facteur de rayon du contour pour une direction donnée.
 * 0 % renvoie exactement 1 ; 12 % oscille entre environ 0,88 et 1,12.
 */
export function organicRadiusFactor(
  angle: number,
  seed: number,
  irregularity: number,
): number {
  const amp = Math.min(0.32, Math.max(0, irregularity));
  // Somme de trois harmoniques larges, normalisée à ± 1. Pas de bruit fin
  // ni de terme à haute fréquence : le contour reste lisse et organique.
  const wobble =
    Math.sin(angle * 2 + seed) * 0.5 +
    Math.sin(angle * 3 + seed * 1.7 + 1.3) * 0.3 +
    Math.sin(angle * 5 - seed * 2.1 + 2.4) * 0.2;
  return 1 + amp * wobble;
}

export function buildOrganicWavePath(seed: number, irregularity: number, radius = 1000): string {
  const points = 240;
  const coordinates: Array<[number, number]> = [];

  for (let index = 0; index < points; index += 1) {
    const angle = (index / points) * Math.PI * 2;
    const currentRadius = radius * organicRadiusFactor(angle, seed, irregularity);
    coordinates.push([Math.cos(angle) * currentRadius, Math.sin(angle) * currentRadius]);
  }

  // Catmull-Rom vers Bézier cubique pour un contour parfaitement lisse.
  const format = (value: number) => value.toFixed(2);
  let path = `M ${format(coordinates[0][0])} ${format(coordinates[0][1])}`;
  for (let index = 0; index < points; index += 1) {
    const p0 = coordinates[(index - 1 + points) % points];
    const p1 = coordinates[index];
    const p2 = coordinates[(index + 1) % points];
    const p3 = coordinates[(index + 2) % points];
    const c1x = p1[0] + (p2[0] - p0[0]) / 6;
    const c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6;
    const c2y = p2[1] - (p3[1] - p1[1]) / 6;
    path += ` C ${format(c1x)} ${format(c1y)} ${format(c2x)} ${format(c2y)} ${format(p2[0])} ${format(p2[1])}`;
  }
  return `${path} Z`;
}

/** Ajoute un rectangle arrondi au chemin canvas courant. */
export function traceRoundedRect(context: CanvasRenderingContext2D, rect: WaveRect): void {
  const radius = Math.max(0, Math.min(rect.radius, rect.width / 2, rect.height / 2));
  const { x, y, width, height } = rect;
  context.moveTo(x + radius, y);
  context.lineTo(x + width - radius, y);
  context.quadraticCurveTo(x + width, y, x + width, y + radius);
  context.lineTo(x + width, y + height - radius);
  context.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  context.lineTo(x + radius, y + height);
  context.quadraticCurveTo(x, y + height, x, y + height - radius);
  context.lineTo(x, y + radius);
  context.quadraticCurveTo(x, y, x + radius, y);
  context.closePath();
}
