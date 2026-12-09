import type { Palette } from './types';

export function paletteToRgb(color: number[] | undefined): string {
  if (!color || color.length < 3) return 'D7DBE0';
  return color
    .slice(0, 3)
    .map((channel) => Math.max(0, Math.min(255, Math.round(channel))))
    .join(', ');
}

function hashString(value: string): number {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + value.charCodeAt(index)) >>> 0;
  }
  return hash;
}

function hslToRgb(hue: number, saturation: number, lightness: number): number[] {
  const s = saturation / 100;
  const l = lightness / 100;
  const chroma = (1 - Math.abs(2 * l - 1)) * s;
  const normalizedHue = (((hue % 360) + 360) % 360) / 60;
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
  return [red, green, blue].map((channel) => Math.round((channel + match) * 255));
}

function rgbToHsl(color: number[]): [number, number, number] {
  const red = (color[0] ?? 0) / 255;
  const green = (color[1] ?? 0) / 255;
  const blue = (color[2] ?? 0) / 255;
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

export function shiftLightness(color: number[], delta: number): number[] {
  const [hue, saturation, lightness] = rgbToHsl(color);
  return hslToRgb(hue, saturation, Math.min(96, Math.max(8, lightness + delta)));
}

/** Garde la teinte de la jaquette, mais force une luminosité lisible sur fond sombre. */
export function readableAccent(color: number[] | undefined): number[] {
  if (!color || color.length < 3) return [215, 219, 224];
  const [hue, saturation, lightness] = rgbToHsl(color);
  return hslToRgb(hue, saturation, Math.min(72, Math.max(52, lightness)));
}

export function contrastColor(color: number[]): string {
  const [red, green, blue] = color.slice(0, 3).map((channel) => {
    const value = channel / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  const luminance = 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  const withWhite = 1.05 / (luminance + 0.05);
  const withDark = (luminance + 0.05) / 0.053;
  return withDark >= withWhite ? '#0a0c10' : '#ffffff';
}

/** Palette déterministe de la jaquette de secours, sans lire de fichier. */
export function fallbackPalette(title: string): Palette {
  const hash = hashString(title || 'Jeu');
  const hue = hash % 360;
  const accentHue = (hue + 58) % 360;
  return {
    colors: [
      hslToRgb(hue, 46, 13),
      hslToRgb(accentHue, 38, 22),
      hslToRgb(accentHue, 80, 62),
      hslToRgb(hue, 52, 8),
      [255, 255, 255],
    ],
    dominant: hslToRgb(accentHue, 66, 58),
  };
}

export function paletteColors(palette: Palette): {
  primary: number[];
  secondary: number[];
  tertiary: number[];
} {
  return {
    primary: palette.dominant,
    secondary: palette.colors?.[2] ?? palette.dominant,
    tertiary: palette.colors?.[1] ?? palette.colors?.[2] ?? palette.dominant,
  };
}
