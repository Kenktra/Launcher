import { hslToRgb } from './hoverTheme';
import type { Palette } from './types';

function hashString(value: string): number {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + value.charCodeAt(index)) >>> 0;
  }
  return hash;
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

const COVER_PALETTE_CACHE = new Map<string, Promise<Palette>>();
const MAX_COVER_CACHE = 24;
const SAMPLE_SIZE = 48;

function distance(first: number[], second: number[]): number {
  const red = (first[0] ?? 0) - (second[0] ?? 0);
  const green = (first[1] ?? 0) - (second[1] ?? 0);
  const blue = (first[2] ?? 0) - (second[2] ?? 0);
  return Math.sqrt(red * red + green * green + blue * blue);
}

async function extractCoverPalette(src: string): Promise<Palette> {
  if (!src) return fallbackPalette('Jeu');
  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    return fallbackPalette(src);
  }

  const image = new Image();
  image.crossOrigin = 'anonymous';
  image.decoding = 'async';
  await new Promise<void>((resolve, reject) => {
    image.onload = () => resolve();
    image.onerror = () => reject(new Error('Jaquette illisible.'));
    image.src = src;
  });

  const canvas = document.createElement('canvas');
  canvas.width = SAMPLE_SIZE;
  canvas.height = SAMPLE_SIZE;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('Canvas indisponible.');
  context.drawImage(image, 0, 0, SAMPLE_SIZE, SAMPLE_SIZE);
  const pixels = context.getImageData(0, 0, SAMPLE_SIZE, SAMPLE_SIZE).data;

  // Histogramme quantifié : chaque canal est réduit à 16 niveaux. La couleur
  // la plus fréquente reste la principale, les suivantes sont écartées pour
  // garder trois teintes réellement distinctes.
  const buckets = new Map<number, { count: number; red: number; green: number; blue: number }>();
  for (let index = 0; index < pixels.length; index += 4) {
    if (pixels[index + 3] < 32) continue;
    const red = pixels[index];
    const green = pixels[index + 1];
    const blue = pixels[index + 2];
    const key = ((red >> 4) << 8) | ((green >> 4) << 4) | (blue >> 4);
    const bucket = buckets.get(key);
    if (bucket) {
      bucket.count += 1;
      bucket.red += red;
      bucket.green += green;
      bucket.blue += blue;
    } else {
      buckets.set(key, { count: 1, red, green, blue });
    }
  }

  const ranked = [...buckets.values()].sort((first, second) => second.count - first.count);
  const colors: number[][] = [];
  for (const bucket of ranked.slice(0, 80)) {
    const color = [
      Math.round(bucket.red / bucket.count),
      Math.round(bucket.green / bucket.count),
      Math.round(bucket.blue / bucket.count),
    ];
    if (colors.some((existing) => distance(existing, color) < 28)) continue;
    colors.push(color);
    if (colors.length >= 5) break;
  }

  if (colors.length === 0) return fallbackPalette(src);
  return { colors, dominant: colors[0] };
}

/** Palette lue dans la jaquette côté navigateur, mise en cache par source. */
export function coverPalette(src: string): Promise<Palette> {
  const key = src || 'Jeu';
  const cached = COVER_PALETTE_CACHE.get(key);
  if (cached) return cached;
  const promise = extractCoverPalette(src).catch(() => fallbackPalette(key));
  COVER_PALETTE_CACHE.set(key, promise);
  if (COVER_PALETTE_CACHE.size > MAX_COVER_CACHE) {
    const oldest = COVER_PALETTE_CACHE.keys().next().value;
    if (oldest) COVER_PALETTE_CACHE.delete(oldest);
  }
  return promise;
}
