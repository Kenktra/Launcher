import { hslToRgb } from './hoverTheme';
import type { Palette } from './types';

/**
 * Extraction de la palette d'une jaquette.
 *
 * L'image est réduite à 56 × 56 pixels, les pixels transparents sont ignorés
 * et les couleurs sont regroupées dans l'espace perceptuel OKLab. Les groupes
 * sont ensuite classés par proportion réelle : les trois groupes distincts les
 * plus présents deviennent la couleur principale, secondaire et tertiaire.
 *
 * Si l'image ne contient pas trois groupes nettement différents, les couleurs
 * manquantes sont des variantes de luminosité des couleurs réelles. Aucune
 * teinte absente de la jaquette n'est inventée.
 */

type Rgb = [number, number, number];

interface Lab {
  l: number;
  a: number;
  b: number;
}

interface Cluster {
  count: number;
  rgb: Rgb;
  lab: Lab;
}

interface Accumulator {
  count: number;
  r: number;
  g: number;
  b: number;
  l: number;
  a: number;
  bb: number;
}

const SAMPLE_SIZE = 56;
const ALPHA_FLOOR = 96;
const MAX_CLUSTERS = 10;
/** Deux nuances plus proches que cela sont fusionnées. */
const MERGE_DISTANCE = 0.035;
/** Distance minimale entre deux des trois couleurs retenues. */
const DISTINCT_DISTANCE = 0.055;
const CACHE_LIMIT = 64;

const PALETTE_CACHE = new Map<string, Palette>();
const PALETTE_REQUESTS = new Map<string, Promise<Palette | null>>();

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));

const cleanChannel = (value: number): number =>
  Math.round(Math.min(255, Math.max(0, Number.isFinite(value) ? value : 0)));

function hashString(value: string): number {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + value.charCodeAt(index)) >>> 0;
  }
  return hash;
}

/** Palette déterministe de secours quand aucune jaquette n'est lisible. */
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

function srgbToLinear(channel: number): number {
  const value = channel / 255;
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

function linearToSrgb(channel: number): number {
  const value = channel <= 0.0031308 ? channel * 12.92 : 1.055 * channel ** (1 / 2.4) - 0.055;
  return cleanChannel(clamp01(value) * 255);
}

function rgbToOklab([r, g, b]: Rgb): Lab {
  const lr = srgbToLinear(r);
  const lg = srgbToLinear(g);
  const lb = srgbToLinear(b);

  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);

  return {
    l: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    a: 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    b: 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  };
}

function oklabToRgb(lab: Lab): Rgb {
  const l = lab.l + 0.3963377774 * lab.a + 0.2158037573 * lab.b;
  const m = lab.l - 0.1055613458 * lab.a - 0.0638541728 * lab.b;
  const s = lab.l - 0.0894841775 * lab.a - 1.291485548 * lab.b;

  const l3 = l * l * l;
  const m3 = m * m * m;
  const s3 = s * s * s;

  return [
    linearToSrgb(4.0767416621 * l3 - 3.3077115913 * m3 + 0.2309699292 * s3),
    linearToSrgb(-1.2684380046 * l3 + 2.6097574011 * m3 - 0.3413193965 * s3),
    linearToSrgb(-0.0041960863 * l3 - 0.7034186147 * m3 + 1.707614701 * s3),
  ];
}

function labDistance(first: Lab, second: Lab): number {
  const dl = first.l - second.l;
  const da = first.a - second.a;
  const db = first.b - second.b;
  return Math.sqrt(dl * dl + da * da + db * db);
}

function cleanRgb(color: Rgb): Rgb {
  return [cleanChannel(color[0]), cleanChannel(color[1]), cleanChannel(color[2])];
}

function mergeCluster(cluster: Cluster, bin: Cluster): void {
  const total = cluster.count + bin.count;
  cluster.rgb = [
    (cluster.rgb[0] * cluster.count + bin.rgb[0] * bin.count) / total,
    (cluster.rgb[1] * cluster.count + bin.rgb[1] * bin.count) / total,
    (cluster.rgb[2] * cluster.count + bin.rgb[2] * bin.count) / total,
  ];
  cluster.lab = {
    l: (cluster.lab.l * cluster.count + bin.lab.l * bin.count) / total,
    a: (cluster.lab.a * cluster.count + bin.lab.a * bin.count) / total,
    b: (cluster.lab.b * cluster.count + bin.lab.b * bin.count) / total,
  };
  cluster.count = total;
}

/** Variante de luminosité d'une couleur réelle, sans changer sa teinte. */
function shiftLightness(color: Rgb, delta: number): Rgb {
  const lab = rgbToOklab(color);
  return cleanRgb(
    oklabToRgb({
      l: clamp01(lab.l + delta),
      a: lab.a,
      b: lab.b,
    }),
  );
}

function ensureThree(colors: Rgb[]): [Rgb, Rgb, Rgb] {
  const pool = colors.slice(0, 3);
  if (pool.length === 0) pool.push([110, 116, 128]);
  const base = pool[0];
  const deltas = [0.16, -0.16, 0.3, -0.3, 0.44, -0.44];
  for (const delta of deltas) {
    if (pool.length >= 3) break;
    const candidate = shiftLightness(base, delta);
    if (pool.every((existing) => labDistance(rgbToOklab(existing), rgbToOklab(candidate)) >= 0.025)) {
      pool.push(candidate);
    }
  }
  while (pool.length < 3) pool.push(pool[Math.max(0, pool.length - 1)]);
  return [pool[0], pool[1], pool[2]];
}

/** Regroupe les pixels et renvoie les trois groupes dominants distincts. */
function paletteFromPixels(pixels: Uint8ClampedArray): Palette | null {
  if (pixels.length < 4) return null;

  const bins = new Map<string, Accumulator>();
  for (let index = 0; index + 3 < pixels.length; index += 4) {
    if (pixels[index + 3] < ALPHA_FLOOR) continue;
    const rgb: Rgb = [pixels[index], pixels[index + 1], pixels[index + 2]];
    const lab = rgbToOklab(rgb);
    // Les cases quantifiées réduisent le bruit d'anticrénelage sans perdre
    // les proportions : chaque pixel compte dans une seule case.
    const key = `${Math.round(lab.l / 0.05)}:${Math.round(lab.a / 0.04)}:${Math.round(lab.b / 0.04)}`;
    const bin = bins.get(key);
    if (bin) {
      bin.count += 1;
      bin.r += rgb[0];
      bin.g += rgb[1];
      bin.b += rgb[2];
      bin.l += lab.l;
      bin.a += lab.a;
      bin.bb += lab.b;
    } else {
      bins.set(key, {
        count: 1,
        r: rgb[0],
        g: rgb[1],
        b: rgb[2],
        l: lab.l,
        a: lab.a,
        bb: lab.b,
      });
    }
  }
  if (bins.size === 0) return null;

  const ranked = [...bins.values()]
    .map((bin) => ({
      count: bin.count,
      rgb: [bin.r / bin.count, bin.g / bin.count, bin.b / bin.count] as Rgb,
      lab: { l: bin.l / bin.count, a: bin.a / bin.count, b: bin.bb / bin.count },
    }))
    .sort((first, second) => second.count - first.count);

  // Fusion des nuances presque identiques. Une case qui arrive après la
  // limite de groupes rejoint le groupe le plus proche : sa population reste
  // comptée, elle n'est pas jetée.
  const clusters: Cluster[] = [];
  for (const bin of ranked) {
    let nearest = -1;
    let nearestDistance = Number.POSITIVE_INFINITY;
    for (let index = 0; index < clusters.length; index += 1) {
      const distance = labDistance(clusters[index].lab, bin.lab);
      if (distance < nearestDistance) {
        nearestDistance = distance;
        nearest = index;
      }
    }
    if (nearest >= 0 && (nearestDistance <= MERGE_DISTANCE || clusters.length >= MAX_CLUSTERS)) {
      mergeCluster(clusters[nearest], bin);
    } else {
      clusters.push({ ...bin, rgb: cleanRgb(bin.rgb) });
    }
  }

  clusters.sort((first, second) => second.count - first.count);

  const chosen: Cluster[] = [];
  for (const cluster of clusters) {
    if (chosen.length >= 3) break;
    const distinct = chosen.every(
      (existing) => labDistance(existing.lab, cluster.lab) >= DISTINCT_DISTANCE,
    );
    if (distinct) chosen.push(cluster);
  }

  const colors = ensureThree(chosen.map((cluster) => cleanRgb(cluster.rgb)));
  return { colors, dominant: colors[0] };
}

function remember(key: string, palette: Palette): void {
  if (!key) return;
  PALETTE_CACHE.set(key, palette);
  while (PALETTE_CACHE.size > CACHE_LIMIT) {
    const oldest = PALETTE_CACHE.keys().next().value;
    if (!oldest) break;
    PALETTE_CACHE.delete(oldest);
  }
}

/**
 * Extrait la palette de l'image réellement affichée. Renvoie null si l'image
 * n'est pas encore prête ou si le canvas est protégé par le navigateur.
 */
export function extractPaletteFromImage(
  image: HTMLImageElement,
  cacheKey: string,
): Palette | null {
  if (typeof document === 'undefined') return null;
  const cached = PALETTE_CACHE.get(cacheKey);
  if (cached) return cached;
  if (!image.complete || image.naturalWidth === 0) return null;

  try {
    const canvas = document.createElement('canvas');
    canvas.width = SAMPLE_SIZE;
    canvas.height = SAMPLE_SIZE;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) return null;
    // `object-fit: cover` recadre l'image dans la carte. On échantillonne la
    // partie réellement visible, pas les bandes hautes et basses masquées.
    let sourceX = 0;
    let sourceY = 0;
    let sourceWidth = image.naturalWidth;
    let sourceHeight = image.naturalHeight;
    const fit = window.getComputedStyle(image).objectFit;
    const boxWidth = image.clientWidth || image.width;
    const boxHeight = image.clientHeight || image.height;
    if (fit === 'cover' && boxWidth > 0 && boxHeight > 0) {
      const scale = Math.max(boxWidth / sourceWidth, boxHeight / sourceHeight);
      sourceWidth = Math.min(sourceWidth, boxWidth / scale);
      sourceHeight = Math.min(sourceHeight, boxHeight / scale);
      sourceX = (image.naturalWidth - sourceWidth) / 2;
      sourceY = (image.naturalHeight - sourceHeight) / 2;
    }
    context.drawImage(
      image,
      sourceX,
      sourceY,
      sourceWidth,
      sourceHeight,
      0,
      0,
      SAMPLE_SIZE,
      SAMPLE_SIZE,
    );
    const pixels = context.getImageData(0, 0, SAMPLE_SIZE, SAMPLE_SIZE).data;
    const palette = paletteFromPixels(pixels);
    if (palette) remember(cacheKey, palette);
    return palette;
  } catch {
    // Canvas « tainted » : l'appelant peut réessayer avec l'extracteur natif.
    return null;
  }
}

async function loadPalette(src: string, cacheKey: string): Promise<Palette | null> {
  if (!src || typeof document === 'undefined' || typeof Image === 'undefined') return null;
  const image = new Image();
  image.crossOrigin = 'anonymous';
  image.decoding = 'async';
  const loaded = new Promise<boolean>((resolve) => {
    image.onload = () => resolve(true);
    image.onerror = () => resolve(false);
    image.src = src;
  });
  if (!(await loaded)) return null;
  try {
    await image.decode();
  } catch {
    // Le décodage n'est pas indispensable après onload.
  }
  return extractPaletteFromImage(image, cacheKey);
}

/** Charge une image et extrait sa palette. Met en cache par identifiant + source. */
export function paletteFromSource(src: string, cacheKey = src): Promise<Palette | null> {
  const cached = PALETTE_CACHE.get(cacheKey);
  if (cached) return Promise.resolve(cached);
  const pending = PALETTE_REQUESTS.get(cacheKey);
  if (pending) return pending;

  const request = loadPalette(src, cacheKey);
  PALETTE_REQUESTS.set(cacheKey, request);
  void request.then((palette) => {
    if (palette) remember(cacheKey, palette);
    if (PALETTE_REQUESTS.get(cacheKey) === request) PALETTE_REQUESTS.delete(cacheKey);
  });
  return request;
}

/** Palette d'un tampon RGBA déjà décodé (repli natif, même clusterer). */
export function paletteFromRgba(
  pixels: ArrayLike<number>,
  cacheKey: string,
): Palette | null {
  const cached = PALETTE_CACHE.get(cacheKey);
  if (cached) return cached;
  const data =
    pixels instanceof Uint8ClampedArray ? pixels : Uint8ClampedArray.from(pixels);
  const palette = paletteFromPixels(data);
  if (palette) remember(cacheKey, palette);
  return palette;
}

/** Palette lue dans la jaquette, avec repli lisible si l'image échoue. */
export async function coverPalette(src: string, cacheKey = src): Promise<Palette> {
  return (await paletteFromSource(src, cacheKey)) ?? fallbackPalette(src);
}
