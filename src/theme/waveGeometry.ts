/**
 * Geometry helpers shared by the wave tint canvas and its vector rim.
 *
 * The front shape is a slightly irregular closed curve. The same path string is
 * reused for the SVG rim and drawn inside the canvas, so both are aligned to
 * the pixel.
 */

export interface WaveRect {
  x: number;
  y: number;
  width: number;
  height: number;
  radius: number;
}

export interface WaveControlRect extends WaveRect {
  /** Small icon controls take the tertiary accent role. */
  accent: boolean;
  /** Light controls need a multiply pass: a `color` blend keeps them white. */
  light: boolean;
}

const CONTROL_SELECTOR = [
  'button',
  'input',
  'select',
  'textarea',
  '[role="button"]',
  'a[class*="liquid-glass-button"]',
  'a[class*="bg-accent"]',
  'a[class*="bg-surface"]',
  'a[class*="bg-elevated"]',
  'a[class*="bg-base"]',
].join(', ');

const COVER_SELECTOR = 'img[data-theme-cover="true"]';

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
  if (typeof window === 'undefined') {
    return { width: 0, height: 0 };
  }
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
 * Controls (buttons, fields, glass chips) get the secondary palette role;
 * compact icon controls get the tertiary accent role.
 * Rects are cached briefly: they must stay correct while the page scrolls.
 */
export function getLiveControlRects(now = performance.now()): WaveControlRect[] {
  if (now - controlCacheAt < 220) {
    return controlCache;
  }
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
    if (element.closest('[data-theme-cover="true"]')) continue;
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

/** Covers must stay exactly as drawn: the tint punches soft holes over them. */
export function getLiveCoverRects(now = performance.now()): WaveRect[] {
  if (now - coverCacheAt < 100) {
    return coverCache;
  }
  coverCacheAt = now;
  if (typeof document === 'undefined') {
    coverCache = [];
    return coverCache;
  }

  const rects: WaveRect[] = [];
  for (const element of Array.from(document.querySelectorAll<HTMLImageElement>(COVER_SELECTOR))) {
    const rect = visibleRect(element);
    if (!rect) continue;
    rect.radius = 6;
    rects.push(rect);
  }
  coverCache = rects;
  return coverCache;
}

/**
 * Build a closed, softly irregular organic circle.
 * The path is generated once per wave at a large reference radius and then
 * scaled, which keeps the rim and the tint front identical.
 */
export function buildOrganicWavePath(seed: number, irregularity: number, radius = 1000): string {
  const points = 300;
  const amp = 0.005 + 0.032 * clamp(irregularity);
  const coordinates: Array<[number, number]> = [];

  for (let i = 0; i < points; i += 1) {
    const angle = (i / points) * Math.PI * 2;
    const wobble =
      Math.sin(angle * 3 + seed * 1.7) * 0.52 +
      Math.sin(angle * 5 - seed * 2.3) * 0.29 +
      Math.sin(angle * 8 + seed * 3.9) * 0.16;
    const stretch = Math.sin(angle * 2 + seed * 0.85) * 0.4;
    const r = radius * (1 + amp * wobble + amp * stretch);
    coordinates.push([Math.cos(angle) * r, Math.sin(angle) * r]);
  }

  // Catmull-Rom to cubic Bezier for a perfectly smooth contour.
  const format = (value: number) => value.toFixed(2);
  let d = `M ${format(coordinates[0][0])} ${format(coordinates[0][1])}`;
  for (let i = 0; i < points; i += 1) {
    const p0 = coordinates[(i - 1 + points) % points];
    const p1 = coordinates[i];
    const p2 = coordinates[(i + 1) % points];
    const p3 = coordinates[(i + 2) % points];
    const c1x = p1[0] + (p2[0] - p0[0]) / 6;
    const c1y = p1[1] + (p2[1] - p0[1]) / 6;
    const c2x = p2[0] - (p3[0] - p1[0]) / 6;
    const c2y = p2[1] - (p3[1] - p1[1]) / 6;
    d += ` C ${format(c1x)} ${format(c1y)} ${format(c2x)} ${format(c2y)} ${format(p2[0])} ${format(p2[1])}`;
  }
  return `${d} Z`;
}

/** Append a rounded rectangle to the current canvas path. */
export function traceRoundedRect(
  context: CanvasRenderingContext2D,
  rect: WaveRect,
): void {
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
