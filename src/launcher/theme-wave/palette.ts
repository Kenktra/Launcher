import { representativeColors, type HoverRgb } from '../hoverTheme';
import type { Palette } from '../types';

/**
 * Convertit la palette d'une jaquette en quatre rôles pour l'onde :
 *   - primary   : grandes surfaces et fond animé ;
 *   - secondary : contrôles (boutons, champs) ;
 *   - tertiary  : accents et halo du front ;
 *   - rim       : trait fin du front.
 *
 * Les couleurs sont normalisées en OKLCH pour rester vives, distinctes et
 * lisibles, sans sortir de la famille de teintes de la jaquette.
 */

export interface ThemeRgb {
  r: number;
  g: number;
  b: number;
}

export interface ThemeColor extends ThemeRgb {
  hex: string;
  /** OKLab lightness, 0..1 */
  l: number;
  /** OKLCH chroma */
  c: number;
  /** OKLCH hue in degrees */
  h: number;
}

export interface WaveTheme {
  key: string;
  primary: ThemeColor;
  secondary: ThemeColor;
  tertiary: ThemeColor;
  rim: ThemeColor;
}

const NEUTRAL: [HoverRgb, HoverRgb, HoverRgb] = [
  [70, 82, 104],
  [122, 146, 180],
  [198, 210, 228],
];

const clamp = (value: number, min = 0, max = 1): number =>
  Math.min(max, Math.max(min, value));

function linearToSrgb(channel: number): number {
  return channel <= 0.0031308
    ? channel * 12.92
    : 1.055 * Math.pow(clamp(channel), 1 / 2.4) - 0.055;
}

function srgbToLinear(channel: number): number {
  return channel <= 0.04045
    ? channel / 12.92
    : Math.pow((channel + 0.055) / 1.055, 2.4);
}

function rgbToOklab(r: number, g: number, b: number): [number, number, number] {
  const lr = srgbToLinear(r);
  const lg = srgbToLinear(g);
  const lb = srgbToLinear(b);

  const l = 0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb;
  const m = 0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb;
  const s = 0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb;

  const l_ = Math.cbrt(l);
  const m_ = Math.cbrt(m);
  const s_ = Math.cbrt(s);

  return [
    0.2104542553 * l_ + 0.793617785 * m_ - 0.0040720468 * s_,
    1.9779984951 * l_ - 2.428592205 * m_ + 0.4505937099 * s_,
    0.0259040371 * l_ + 0.7827717662 * m_ - 0.808675766 * s_,
  ];
}

function oklabToLinearRgb(l: number, a: number, b: number): [number, number, number] {
  const l_ = l + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = l - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = l - 0.0894841775 * a - 1.291485548 * b;

  const l3 = l_ * l_ * l_;
  const m3 = m_ * m_ * m_;
  const s3 = s_ * s_ * s_;

  return [
    4.0767416621 * l3 - 3.3077115913 * m3 + 0.2309699292 * s3,
    -1.2684380046 * l3 + 2.6097574011 * m3 - 0.3413193965 * s3,
    -0.0041960863 * l3 - 0.7034186147 * m3 + 1.707614701 * s3,
  ];
}

function labToRgb(l: number, a: number, b: number): ThemeRgb {
  const [lr, lg, lb] = oklabToLinearRgb(l, a, b);
  return {
    r: Math.round(clamp(linearToSrgb(lr)) * 255),
    g: Math.round(clamp(linearToSrgb(lg)) * 255),
    b: Math.round(clamp(linearToSrgb(lb)) * 255),
  };
}

function toHex({ r, g, b }: ThemeRgb): string {
  const part = (value: number) => clamp(Math.round(value), 0, 255).toString(16).padStart(2, '0');
  return `#${part(r)}${part(g)}${part(b)}`;
}

function inGamut(l: number, c: number, h: number): boolean {
  const rad = (h * Math.PI) / 180;
  const [r, g, b] = oklabToLinearRgb(l, c * Math.cos(rad), c * Math.sin(rad));
  return (
    r >= -0.0005 && r <= 1.0005 &&
    g >= -0.0005 && g <= 1.0005 &&
    b >= -0.0005 && b <= 1.0005
  );
}

/** Plus grand chroma convertible en RGB pour une clarté et une teinte données. */
function gamutChroma(l: number, c: number, h: number): number {
  let low = 0;
  let high = Math.max(0, c);
  if (inGamut(l, high, h)) return high;
  for (let index = 0; index < 14; index += 1) {
    const mid = (low + high) / 2;
    if (inGamut(l, mid, h)) low = mid;
    else high = mid;
  }
  return low;
}

function makeColor(l: number, chroma: number, hue: number): ThemeColor {
  const c = gamutChroma(l, chroma, hue);
  const rad = (hue * Math.PI) / 180;
  const rgb = labToRgb(l, c * Math.cos(rad), c * Math.sin(rad));
  return {
    ...rgb,
    hex: toHex(rgb),
    l,
    c,
    h: ((hue % 360) + 360) % 360,
  };
}

function hueDistance(a: number, b: number): number {
  const diff = Math.abs(a - b) % 360;
  return diff > 180 ? 360 - diff : diff;
}

function oklchOf(color: HoverRgb): { l: number; c: number; h: number } {
  const [l, a, b] = rgbToOklab(color[0] / 255, color[1] / 255, color[2] / 255);
  return {
    l,
    c: Math.hypot(a, b),
    h: ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360,
  };
}

export function colorToCss(color: ThemeRgb, alpha = 1): string {
  return `rgba(${color.r}, ${color.g}, ${color.b}, ${clamp(alpha)})`;
}

export function buildWaveTheme(palette: Palette): WaveTheme {
  let colors: [HoverRgb, HoverRgb, HoverRgb] = NEUTRAL;
  try {
    colors = representativeColors(palette);
  } catch {
    colors = NEUTRAL;
  }

  const [primaryRgb, secondaryRgb, tertiaryRgb] = colors;
  const first = oklchOf(primaryRgb);
  const second = oklchOf(secondaryRgb);
  const third = oklchOf(tertiaryRgb);

  // Reste dans la famille de teintes de la jaquette : décalages analogiques,
  // jamais une rotation complémentaire qui inventerait une couleur.
  let secondaryHue = second.c < 0.02 ? first.h + 20 : second.h;
  if (hueDistance(first.h, secondaryHue) < 10) secondaryHue = first.h + 20;
  let tertiaryHue = third.c < 0.02 ? secondaryHue + 22 : third.h;
  if (hueDistance(secondaryHue, tertiaryHue) < 9) tertiaryHue = secondaryHue + 22;
  if (hueDistance(first.h, tertiaryHue) < 9) tertiaryHue = secondaryHue + 30;

  const chromaSeed = clamp(Math.max(first.c, second.c * 0.9, third.c * 0.8, 0.03), 0.02, 0.14);

  const primary = makeColor(0.58, chromaSeed * 1.5 + 0.08, first.h);
  const secondary = makeColor(0.71, chromaSeed * 1.35 + 0.095, secondaryHue);
  const tertiary = makeColor(0.83, chromaSeed * 1.15 + 0.07, tertiaryHue);
  const rim = makeColor(0.9, Math.min(0.1, tertiary.c * 0.85), tertiary.h);

  return {
    key: `${primaryRgb.join('-')}:${secondaryRgb.join('-')}:${tertiaryRgb.join('-')}`,
    primary,
    secondary,
    tertiary,
    rim,
  };
}
