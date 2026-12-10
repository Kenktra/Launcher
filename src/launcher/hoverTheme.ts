import type { Palette } from './types';

/**
 * Traduit les trois couleurs dominantes d'une jaquette en jetons de thème.
 *
 * La teinte vient de la jaquette ; la luminosité est bornée pour garder une
 * interface lisible. Les surfaces restent sombres, les accents sont saturés
 * et le texte est choisi pour conserver un contraste suffisant.
 */

export type HoverRgb = [number, number, number];

export const CORE_HOVER_VARS = [
  '--bg-canvas',
  '--bg-base',
  '--bg-surface',
  '--bg-elevated',
  '--bg-hover',
  '--text-primary',
  '--text-secondary',
  '--text-muted',
  '--accent-primary',
  '--accent-hover',
  '--accent-soft',
  '--accent-secondary',
  '--accent-secondary-hover',
  '--accent-contrast',
  '--border-subtle',
  '--border-strong',
  '--chart-primary',
  '--chart-secondary',
  '--chart-tertiary',
  // Alias utilisés par les utilitaires Tailwind (bg-base, text-ink-primary…).
  // Ils doivent être animés eux aussi, sinon les classes gardent le thème de base.
  '--color-canvas',
  '--color-base',
  '--color-surface',
  '--color-elevated',
  '--color-surface-hover',
  '--color-border-subtle',
  '--color-border-strong',
  '--color-ink-primary',
  '--color-ink-secondary',
  '--color-ink-muted',
  '--color-accent',
  '--color-accent-hover',
  '--color-accent-soft',
  '--color-accent-secondary',
  '--color-accent-secondary-hover',
  '--color-accent-contrast',
] as const;

export const SURFACE_HOVER_VARS = [
  ...CORE_HOVER_VARS,
  '--theme-rim-top',
  '--theme-rim-side',
  '--theme-rim-bottom',
  '--theme-specular-glow',
  '--theme-caustic-highlight',
  '--theme-ambient-shadow',
  '--theme-elevated-shadow',
] as const;

export const BACKGROUND_HOVER_VARS = [
  '--bg-canvas',
  '--color-canvas',
  '--wave-deep-start',
  '--wave-deep-mid',
  '--wave-deep-end',
  '--wave-mid-start',
  '--wave-mid-center',
  '--wave-mid-end',
  '--wave-crest-primary',
  '--wave-crest-secondary',
  '--orb-primary',
  '--orb-secondary',
  '--orb-tertiary',
  '--chart-primary',
  '--chart-secondary',
  '--chart-tertiary',
] as const;

export const ALL_HOVER_VARS = Array.from(
  new Set<string>([...SURFACE_HOVER_VARS, ...BACKGROUND_HOVER_VARS]),
);

export interface HoverTheme {
  vars: Record<string, string>;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function validColor(color: unknown): color is HoverRgb {
  return (
    Array.isArray(color) &&
    color.length >= 3 &&
    color.slice(0, 3).every((channel) => Number.isFinite(channel))
  );
}

function cleanRgb(color: HoverRgb): HoverRgb {
  return [
    clamp(Math.round(color[0]), 0, 255),
    clamp(Math.round(color[1]), 0, 255),
    clamp(Math.round(color[2]), 0, 255),
  ];
}

export function rgbToHsl(color: HoverRgb): [number, number, number] {
  const red = color[0] / 255;
  const green = color[1] / 255;
  const blue = color[2] / 255;
  const max = Math.max(red, green, blue);
  const min = Math.min(red, green, blue);
  const lightness = (max + min) / 2;
  if (max === min) return [0, 0, lightness * 100];
  const delta = max - min;
  const saturation = lightness > 0.5 ? delta / (2 - max - min) : delta / (max + min);
  let hue = 0;
  if (max === red) hue = (green - blue) / delta + (green < blue ? 6 : 0);
  else if (max === green) hue = (blue - red) / delta + 2;
  else hue = (red - green) / delta + 4;
  return [hue * 60, saturation * 100, lightness * 100];
}

export function hslToRgb(hue: number, saturation: number, lightness: number): HoverRgb {
  const s = clamp(saturation, 0, 100) / 100;
  const l = clamp(lightness, 0, 100) / 100;
  const chroma = (1 - Math.abs(2 * l - 1)) * s;
  const normalizedHue = ((((hue % 360) + 360) % 360) / 60);
  const second = chroma * (1 - Math.abs((normalizedHue % 2) - 1));
  let red = 0;
  let green = 0;
  let blue = 0;
  if (normalizedHue < 1) [red, green, blue] = [chroma, second, 0];
  else if (normalizedHue < 2) [red, green, blue] = [second, chroma, 0];
  else if (normalizedHue < 3) [red, green, blue] = [0, chroma, second];
  else if (normalizedHue < 4) [red, green, blue] = [0, second, chroma];
  else if (normalizedHue < 5) [red, green, blue] = [second, 0, chroma];
  else [red, green, blue] = [chroma, 0, second];
  const match = l - chroma / 2;
  return cleanRgb([(red + match) * 255, (green + match) * 255, (blue + match) * 255]);
}

function hsl(hue: number, saturation: number, lightness: number): string {
  return `hsl(${Math.round(hue)} ${Math.round(clamp(saturation, 0, 100))}% ${Math.round(
    clamp(lightness, 0, 100),
  )}%)`;
}

export function colorDistance(first: HoverRgb, second: HoverRgb): number {
  const red = first[0] - second[0];
  const green = first[1] - second[1];
  const blue = first[2] - second[2];
  return Math.sqrt(red * red + green * green + blue * blue);
}

function hueDistance(first: number, second: number): number {
  const delta = Math.abs(first - second) % 360;
  return delta > 180 ? 360 - delta : delta;
}

function rotateHue(color: HoverRgb, degrees: number): HoverRgb {
  const [hue, saturation, lightness] = rgbToHsl(color);
  const nextSaturation = saturation < 12 ? 52 : Math.max(42, saturation);
  return hslToRgb(hue + degrees + (saturation < 12 ? 214 : 0), nextSaturation, clamp(lightness, 42, 66));
}

function rgbCss(color: HoverRgb, alpha = 1): string {
  const [red, green, blue] = cleanRgb(color);
  return alpha >= 1 ? `rgb(${red}, ${green}, ${blue})` : `rgba(${red}, ${green}, ${blue}, ${alpha})`;
}

function luminance(color: HoverRgb): number {
  return color
    .slice(0, 3)
    .map((channel) => {
      const value = channel / 255;
      return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    })
    .reduce((total, channel, index) => total + channel * [0.2126, 0.7152, 0.0722][index], 0);
}

function contrastColor(color: HoverRgb): string {
  // Point de bascule noir/blanc réel : au-dessus d'environ 0,179 de
  // luminance relative, le texte sombre offre le meilleur contraste.
  return luminance(color) > 0.179 ? '#080b0e' : '#fffaf2';
}

function adjustedAccent(color: HoverRgb, fallbackHue: number): HoverRgb {
  const [hue, saturation, lightness] = rgbToHsl(color);
  return hslToRgb(
    saturation < 16 ? fallbackHue : hue,
    clamp(Math.max(48, saturation), 48, 82),
    clamp(lightness, 48, 64),
  );
}

/** Trois couleurs distinctes, dans l'ordre d'importance de la palette. */
export function representativeColors(palette: Palette): [HoverRgb, HoverRgb, HoverRgb] {
  const candidates: HoverRgb[] = [];
  const source = [palette.dominant, ...(palette.colors ?? [])];
  for (const entry of source) {
    if (!validColor(entry)) continue;
    const color = cleanRgb(entry);
    if (candidates.some((existing) => colorDistance(existing, color) < 28)) continue;
    candidates.push(color);
  }
  const primary = candidates[0] ?? [96, 108, 126];
  let secondary =
    candidates.slice(1).find((color) => colorDistance(color, primary) > 42) ??
    rotateHue(primary, 34);
  if (colorDistance(secondary, primary) < 34) secondary = rotateHue(primary, 34);
  let tertiary =
    candidates
      .slice(1)
      .find(
        (color) =>
          colorDistance(color, primary) > 42 && colorDistance(color, secondary) > 36,
      ) ?? rotateHue(secondary, -38);
  if (colorDistance(tertiary, secondary) < 30) tertiary = rotateHue(secondary, -38);
  if (colorDistance(tertiary, primary) < 24) tertiary = rotateHue(primary, 118);
  return [primary, secondary, tertiary];
}

export function buildHoverTheme(
  palette: Palette,
  options: { translucent?: boolean } = {},
): HoverTheme {
  const [primary, secondaryColor, tertiaryColor] = representativeColors(palette);
  const [primaryHue, primarySaturation] = rgbToHsl(primary);
  const neutralPrimary = primarySaturation < 8;
  const surfaceHue = neutralPrimary ? 215 : primaryHue;
  const surfaceSaturation = neutralPrimary
    ? 12
    : clamp(primarySaturation * 0.72, 10, 32);

  let secondaryHue = rgbToHsl(secondaryColor)[0];
  if (neutralPrimary && rgbToHsl(secondaryColor)[1] < 16) secondaryHue = surfaceHue + 34;
  if (hueDistance(secondaryHue, surfaceHue) < 16) secondaryHue = surfaceHue + 32;
  const secondaryAccent = adjustedAccent(secondaryColor, secondaryHue);

  let tertiaryHue = rgbToHsl(tertiaryColor)[0];
  if (rgbToHsl(tertiaryColor)[1] < 16) tertiaryHue = secondaryHue + 46;
  if (hueDistance(tertiaryHue, secondaryHue) < 24) tertiaryHue = secondaryHue + 44;
  if (hueDistance(tertiaryHue, surfaceHue) < 18) tertiaryHue = secondaryHue - 42;
  const tertiaryAccent = adjustedAccent(tertiaryColor, tertiaryHue);
  const secondaryHsl = rgbToHsl(secondaryAccent);
  const tertiaryHsl = rgbToHsl(tertiaryAccent);

  const translucent = options.translucent !== false;
  const baseAlpha = translucent ? 0.78 : 1;
  const surfaceAlpha = translucent ? 0.58 : 1;
  const elevatedAlpha = translucent ? 0.68 : 1;
  const hoverAlpha = translucent ? 0.76 : 1;

  const canvas = hsl(surfaceHue, surfaceSaturation * 0.7, 5);

  const textPrimary = hsl(surfaceHue, clamp(surfaceSaturation * 0.3, 3, 12), 96);
  const textSecondary = hsl(surfaceHue, clamp(surfaceSaturation * 0.45, 5, 17), 72);
  const textMuted = hsl(surfaceHue, clamp(surfaceSaturation * 0.5, 6, 20), 55);

  const accent = rgbCss(secondaryAccent);
  const accentHover = rgbCss(hslToRgb(secondaryHsl[0], secondaryHsl[1], clamp(secondaryHsl[2] + 10, 0, 78)));
  const accentSoft = rgbCss(secondaryAccent, 0.2);
  const accentSecondary = rgbCss(tertiaryAccent);
  const accentSecondaryHover = rgbCss(
    hslToRgb(tertiaryHsl[0], tertiaryHsl[1], clamp(tertiaryHsl[2] + 9, 0, 82)),
  );
  const accentContrast = contrastColor(secondaryAccent);

  const waveDeepStart = hsl(surfaceHue, surfaceSaturation * 0.8, 6);
  const waveDeepMid = hsl(surfaceHue, surfaceSaturation, 10);
  const waveDeepEnd = hsl(surfaceHue, surfaceSaturation * 0.6, 4);
  const waveMidStart = hsl(surfaceHue, surfaceSaturation + 6, 14);
  const waveMidCenter = hsl(secondaryHue, clamp(secondaryHsl[1] * 0.7, 32, 62), 30);
  const waveMidEnd = hsl(surfaceHue, surfaceSaturation, 8);
  const waveCrestPrimary = hsl(secondaryHue, clamp(secondaryHsl[1] * 0.8, 38, 68), 72);
  const waveCrestSecondary = hsl(tertiaryHue, clamp(tertiaryHsl[1] * 0.7, 30, 58), 52);

  const vars: Record<string, string> = {
    '--bg-canvas': canvas,
    '--bg-base': rgbCss(hslToRgb(surfaceHue, surfaceSaturation, 8), baseAlpha),
    '--bg-surface': rgbCss(hslToRgb(surfaceHue, surfaceSaturation, 12), surfaceAlpha),
    '--bg-elevated': rgbCss(hslToRgb(surfaceHue, surfaceSaturation + 2, 17), elevatedAlpha),
    '--bg-hover': rgbCss(hslToRgb(surfaceHue, surfaceSaturation + 3, 22), hoverAlpha),

    '--text-primary': textPrimary,
    '--text-secondary': textSecondary,
    '--text-muted': textMuted,

    '--accent-primary': accent,
    '--accent-hover': accentHover,
    '--accent-soft': accentSoft,
    '--accent-secondary': accentSecondary,
    '--accent-secondary-hover': accentSecondaryHover,
    '--accent-contrast': accentContrast,

    '--border-subtle': rgbCss(hslToRgb(surfaceHue, surfaceSaturation, 60), 0.16),
    '--border-strong': rgbCss(hslToRgb(surfaceHue, surfaceSaturation, 70), 0.28),

    '--theme-rim-top': rgbCss(hslToRgb(surfaceHue, 24, 92), 0.34),
    '--theme-rim-side': rgbCss(hslToRgb(surfaceHue, surfaceSaturation, 60), 0.22),
    '--theme-rim-bottom': rgbCss(tertiaryAccent, 0.18),
    '--theme-specular-glow': rgbCss(secondaryAccent, 0.14),
    '--theme-caustic-highlight': rgbCss(tertiaryAccent, 0.12),
    '--theme-ambient-shadow': rgbCss(hslToRgb(surfaceHue, surfaceSaturation, 2), 0.76),
    '--theme-elevated-shadow': rgbCss(secondaryAccent, 0.2),

    '--wave-deep-start': waveDeepStart,
    '--wave-deep-mid': waveDeepMid,
    '--wave-deep-end': waveDeepEnd,
    '--wave-mid-start': waveMidStart,
    '--wave-mid-center': waveMidCenter,
    '--wave-mid-end': waveMidEnd,
    '--wave-crest-primary': waveCrestPrimary,
    '--wave-crest-secondary': waveCrestSecondary,
    '--orb-primary': rgbCss(secondaryAccent, 0.24),
    '--orb-secondary': rgbCss(tertiaryAccent, 0.19),
    '--orb-tertiary': rgbCss(hslToRgb(surfaceHue, surfaceSaturation, 52), 0.16),

    '--chart-primary': accent,
    '--chart-secondary': accentSecondary,
    '--chart-tertiary': rgbCss(hslToRgb(surfaceHue, surfaceSaturation, 46)),
  };

  // Les variables --color-* de Tailwind sont des alias résolus sur :root.
  // Les animer localement permet aux classes bg-*, text-* et border-* de
  // suivre la même progression que les variables brutes.
  vars['--color-canvas'] = vars['--bg-canvas'];
  vars['--color-base'] = vars['--bg-base'];
  vars['--color-surface'] = vars['--bg-surface'];
  vars['--color-elevated'] = vars['--bg-elevated'];
  vars['--color-surface-hover'] = vars['--bg-hover'];
  vars['--color-border-subtle'] = vars['--border-subtle'];
  vars['--color-border-strong'] = vars['--border-strong'];
  vars['--color-ink-primary'] = vars['--text-primary'];
  vars['--color-ink-secondary'] = vars['--text-secondary'];
  vars['--color-ink-muted'] = vars['--text-muted'];
  vars['--color-accent'] = vars['--accent-primary'];
  vars['--color-accent-hover'] = vars['--accent-hover'];
  vars['--color-accent-soft'] = vars['--accent-soft'];
  vars['--color-accent-secondary'] = vars['--accent-secondary'];
  vars['--color-accent-secondary-hover'] = vars['--accent-secondary-hover'];
  vars['--color-accent-contrast'] = vars['--accent-contrast'];

  return { vars };
}
