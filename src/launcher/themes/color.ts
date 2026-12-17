export type Rgb = [number, number, number];

export function hexToRgb(value: string | null | undefined): Rgb | null {
  if (!value) return null;
  const match = /^#([0-9a-f]{6})$/i.exec(value.trim());
  if (!match) return null;
  const numeric = Number.parseInt(match[1], 16);
  return [(numeric >> 16) & 255, (numeric >> 8) & 255, numeric & 255];
}

export function isHexColor(value: unknown): value is string {
  return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value.trim());
}

export function rgbToHex(rgb: Rgb): string {
  return `#${rgb
    .slice(0, 3)
    .map((channel) => Math.round(Math.max(0, Math.min(255, channel))).toString(16).padStart(2, '0'))
    .join('')}`;
}

export function mixHex(from: string, to: string, ratio: number): string {
  const a = hexToRgb(from);
  const b = hexToRgb(to);
  if (!a || !b) return from;
  const t = Math.max(0, Math.min(1, ratio));
  return rgbToHex([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]);
}

export function rgbaFromHex(color: string, alpha: number): string {
  const rgb = hexToRgb(color);
  if (!rgb) return color;
  return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${Math.max(0, Math.min(1, alpha)).toFixed(2)})`;
}

export function normalizeHex(value: unknown, fallback: string): string {
  return isHexColor(value) ? value.trim().toUpperCase() : fallback;
}

/** Luminance relative WCAG 2.1 d'une couleur hexadécimale. */
export function relativeLuminance(color: string): number | null {
  const rgb = hexToRgb(color);
  if (!rgb) return null;
  const [red, green, blue] = rgb.map((channel) => {
    const value = channel / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

export function contrastRatio(foreground: string, background: string): number | null {
  const a = relativeLuminance(foreground);
  const b = relativeLuminance(background);
  if (a === null || b === null) return null;
  const lighter = Math.max(a, b);
  const darker = Math.min(a, b);
  return (lighter + 0.05) / (darker + 0.05);
}

/** Couleur de texte lisible (noir ou blanc) sur un fond donné. */
export function contrastForHex(color: string): string {
  const lum = relativeLuminance(color);
  if (lum === null) return '#0A0C10';
  const withWhite = 1.05 / (lum + 0.05);
  const withDark = (lum + 0.05) / 0.053;
  return withDark >= withWhite ? '#0a0c10' : '#ffffff';
}
