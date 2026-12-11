/**
 * Cover-driven hover palette.
 *
 * The palette is extracted from the hovered game cover with a weighted,
 * center-biased k-means in OKLab. The three resulting colors are then mapped to
 * the UI roles used by the wave renderer:
 *   - primary   -> the large animated background and broad surfaces
 *   - secondary -> buttons, inputs and other interactive controls
 *   - tertiary  -> accents, front halo and fine details
 *
 * The colors are normalized in OKLCH so that they are vivid, perceptually
 * distinct and never dominated by a tiny detail of the artwork.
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

export interface HoverTheme {
  key: string;
  /** Dominant cover color for the background and large surfaces. */
  primary: ThemeColor;
  /** Distinct cover color for controls. */
  secondary: ThemeColor;
  /** Brightest distinct cover color for accents and the wave rim. */
  tertiary: ThemeColor;
  /** Small accent color used by the front line. */
  rim: ThemeColor;
}

interface ImageThemeSample {
  l: number;
  a: number;
  b: number;
  w: number;
}

interface Cluster {
  l: number;
  a: number;
  b: number;
  weight: number;
  chroma: number;
  hue: number;
  share: number;
  score: number;
}

const themeCache = new Map<string, Promise<HoverTheme>>();
const readyThemes = new Map<string, HoverTheme>();
const ANALYSIS_W = 92;
const ANALYSIS_H = 52;

let analysisCanvas: HTMLCanvasElement | null = null;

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
  const part = (v: number) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0');
  return `#${part(r)}${part(g)}${part(b)}`;
}

function inGamut(l: number, c: number, h: number): boolean {
  const rad = (h * Math.PI) / 180;
  const [r, g, b] = oklabToLinearRgb(l, c * Math.cos(rad), c * Math.sin(rad));
  return r >= -0.0005 && r <= 1.0005 && g >= -0.0005 && g <= 1.0005 && b >= -0.0005 && b <= 1.0005;
}

/** Find the highest in-gamut chroma for a given OKLCH lightness and hue. */
function gamutChroma(l: number, c: number, h: number): number {
  let low = 0;
  let high = Math.max(0, c);
  if (inGamut(l, high, h)) {
    return high;
  }
  for (let i = 0; i < 14; i += 1) {
    const mid = (low + high) / 2;
    if (inGamut(l, mid, h)) {
      low = mid;
    } else {
      high = mid;
    }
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

export function colorToCss(color: ThemeRgb, alpha = 1): string {
  return `rgba(${color.r}, ${color.g}, ${color.b}, ${clamp(alpha)})`;
}

function hueDistance(a: number, b: number): number {
  const diff = Math.abs(a - b) % 360;
  return diff > 180 ? 360 - diff : diff;
}

function labDistance(a: { l: number; a: number; b: number }, b: { l: number; a: number; b: number }): number {
  return Math.hypot(a.l - b.l, a.a - b.a, a.b - b.b);
}

/** Deterministic 32-bit hash so every game gets a stable fallback hue. */
function hashString(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function buildTheme(hueA: number, hueB: number, hueC: number, chromaSeed: number, key: string): HoverTheme {
  const baseChroma = clamp(chromaSeed, 0.02, 0.14);

  // Stay inside the cover's hue family: analogous shifts, never a hard
  // complementary rotation that would invent a color from nowhere.
  let secondaryHue = hueB;
  if (hueDistance(hueA, secondaryHue) < 10) {
    secondaryHue = hueA + 20;
  }
  let tertiaryHue = hueC;
  if (hueDistance(secondaryHue, tertiaryHue) < 9) {
    tertiaryHue = secondaryHue + 22;
  }
  if (hueDistance(hueA, tertiaryHue) < 9) {
    tertiaryHue = secondaryHue + 30;
  }

  const primary = makeColor(0.58, baseChroma * 1.5 + 0.08, hueA);
  const secondary = makeColor(0.71, baseChroma * 1.35 + 0.095, secondaryHue);
  const tertiary = makeColor(0.83, baseChroma * 1.15 + 0.07, tertiaryHue);
  const rim = makeColor(0.9, Math.min(0.1, tertiary.c * 0.85), tertiary.h);

  return { key, primary, secondary, tertiary, rim };
}

function fallbackTheme(seed: string): HoverTheme {
  const hash = hashString(seed || 'GameLauncher');
  const hue = hash % 360;
  return buildTheme(hue, hue + 152, hue + 258, 0.08, `fallback:${seed}`);
}

function weightedMean(samples: ImageThemeSample[]): ImageThemeSample {
  let weight = 0;
  let l = 0;
  let a = 0;
  let b = 0;
  for (const sample of samples) {
    weight += sample.w;
    l += sample.l * sample.w;
    a += sample.a * sample.w;
    b += sample.b * sample.w;
  }
  return {
    l: l / Math.max(0.0001, weight),
    a: a / Math.max(0.0001, weight),
    b: b / Math.max(0.0001, weight),
    w: weight,
  };
}

/** Weighted farthest-first seeds: deterministic and stable between runs. */
function pickSeeds(samples: ImageThemeSample[], k: number): ImageThemeSample[] {
  const seeds: ImageThemeSample[] = [weightedMean(samples)];
  while (seeds.length < k) {
    let best: ImageThemeSample | null = null;
    let bestScore = -1;
    for (const sample of samples) {
      let nearest = Number.POSITIVE_INFINITY;
      for (const seed of seeds) {
        nearest = Math.min(nearest, labDistance(sample, seed));
      }
      const score = sample.w * nearest * nearest;
      if (score > bestScore) {
        bestScore = score;
        best = sample;
      }
    }
    if (!best) break;
    seeds.push({ ...best });
  }
  return seeds;
}

function kMeans(samples: ImageThemeSample[], k: number): Cluster[] {
  const centers = pickSeeds(samples, k);
  const kActual = centers.length;
  if (kActual === 0) return [];

  const assignments = new Int16Array(samples.length);
  for (let iteration = 0; iteration < 9; iteration += 1) {
    let moved = 0;
    for (let i = 0; i < samples.length; i += 1) {
      let nearest = 0;
      let nearestDistance = Number.POSITIVE_INFINITY;
      for (let c = 0; c < kActual; c += 1) {
        const distance = labDistance(samples[i], centers[c]);
        if (distance < nearestDistance) {
          nearestDistance = distance;
          nearest = c;
        }
      }
      if (assignments[i] !== nearest) {
        assignments[i] = nearest;
        moved += 1;
      }
    }

    const sums = centers.map(() => ({ l: 0, a: 0, b: 0, w: 0 }));
    for (let i = 0; i < samples.length; i += 1) {
      const target = sums[assignments[i]];
      target.l += samples[i].l * samples[i].w;
      target.a += samples[i].a * samples[i].w;
      target.b += samples[i].b * samples[i].w;
      target.w += samples[i].w;
    }
    for (let c = 0; c < kActual; c += 1) {
      if (sums[c].w <= 0.0001) continue;
      centers[c].l = sums[c].l / sums[c].w;
      centers[c].a = sums[c].a / sums[c].w;
      centers[c].b = sums[c].b / sums[c].w;
    }
    if (moved === 0 && iteration > 1) break;
  }

  const totals = centers.map(() => ({ l: 0, a: 0, b: 0, w: 0 }));
  for (let i = 0; i < samples.length; i += 1) {
    const target = totals[assignments[i]];
    target.l += samples[i].l * samples[i].w;
    target.a += samples[i].a * samples[i].w;
    target.b += samples[i].b * samples[i].w;
    target.w += samples[i].w;
  }

  const raw = totals
    .filter((cluster) => cluster.w > 0.0001)
    .map((cluster) => ({
      l: cluster.l / cluster.w,
      a: cluster.a / cluster.w,
      b: cluster.b / cluster.w,
      weight: cluster.w,
      chroma: Math.hypot(cluster.a / cluster.w, cluster.b / cluster.w),
      hue:
        ((Math.atan2(cluster.b / cluster.w, cluster.a / cluster.w) * 180) / Math.PI + 360) %
        360,
      share: 0,
      score: 0,
    }));

  // Merge clusters that are visually the same color (slow k-means duplicates).
  const clusters: Cluster[] = [];
  for (const cluster of raw) {
    const twin = clusters.find(
      (existing) => labDistance(existing, cluster) < 0.055 && hueDistance(existing.hue, cluster.hue) < 22,
    );
    if (twin) {
      const totalWeight = twin.weight + cluster.weight;
      twin.l = (twin.l * twin.weight + cluster.l * cluster.weight) / totalWeight;
      twin.a = (twin.a * twin.weight + cluster.a * cluster.weight) / totalWeight;
      twin.b = (twin.b * twin.weight + cluster.b * cluster.weight) / totalWeight;
      twin.weight = totalWeight;
      twin.chroma = Math.hypot(twin.a, twin.b);
      twin.hue = ((Math.atan2(twin.b, twin.a) * 180) / Math.PI + 360) % 360;
    } else {
      clusters.push(cluster);
    }
  }

  const total = clusters.reduce((sum, cluster) => sum + cluster.weight, 0) || 1;
  for (const cluster of clusters) {
    cluster.share = cluster.weight / total;
  }
  return clusters;
}

function themeFromImage(img: HTMLImageElement, seed: string): HoverTheme {
  if (!analysisCanvas) {
    analysisCanvas = document.createElement('canvas');
  }
  analysisCanvas.width = ANALYSIS_W;
  analysisCanvas.height = ANALYSIS_H;
  const context = analysisCanvas.getContext('2d', { willReadFrequently: true });
  if (!context) {
    return fallbackTheme(seed);
  }

  context.clearRect(0, 0, ANALYSIS_W, ANALYSIS_H);
  context.drawImage(img, 0, 0, ANALYSIS_W, ANALYSIS_H);
  let pixels: Uint8ClampedArray;
  try {
    pixels = context.getImageData(0, 0, ANALYSIS_W, ANALYSIS_H).data;
  } catch {
    // Canvas tainted by a cross-origin cover: keep the palette deterministic.
    return fallbackTheme(seed);
  }

  const samples: ImageThemeSample[] = [];
  for (let y = 0; y < ANALYSIS_H; y += 1) {
    for (let x = 0; x < ANALYSIS_W; x += 1) {
      const offset = (y * ANALYSIS_W + x) * 4;
      if (pixels[offset + 3] < 128) continue;
      const r = pixels[offset] / 255;
      const g = pixels[offset + 1] / 255;
      const b = pixels[offset + 2] / 255;
      const [l, a, bb] = rgbToOklab(r, g, b);
      const chroma = Math.hypot(a, bb);

      const dx = (x + 0.5) / ANALYSIS_W - 0.5;
      const dy = (y + 0.5) / ANALYSIS_H - 0.5;
      const radial = Math.min(1, Math.hypot(dx, dy * 1.16) / 0.72);
      const centerBias = 1 - 0.45 * radial * radial;
      const darkPenalty = l < 0.06 ? 0.18 : l < 0.12 ? 0.55 : 1;
      const brightPenalty = l > 0.95 ? 0.42 : 1;
      const chromaBias = 0.55 + Math.min(1, chroma * 6.5) * 0.95;

      samples.push({
        l,
        a,
        b: bb,
        w: centerBias * darkPenalty * brightPenalty * chromaBias,
      });
    }
  }

  if (samples.length === 0) {
    return fallbackTheme(seed);
  }

  const clusters = kMeans(samples, 8);
  if (clusters.length === 0) {
    return fallbackTheme(seed);
  }

  const scored = clusters
    .filter((cluster) => cluster.share >= 0.012 && cluster.l > 0.055)
    .map((cluster) => {
      const lightnessFit =
        cluster.l < 0.18 ? 0.5 : cluster.l < 0.3 ? 0.82 : cluster.l > 0.93 ? 0.55 : 1;
      return {
        ...cluster,
        score:
          Math.sqrt(cluster.share) *
          (0.42 + Math.min(0.5, cluster.chroma) * 2.2) *
          lightnessFit,
      };
    })
    .sort((a, b) => b.score - a.score);

  const pool = scored.length > 0 ? scored : clusters;
  const primary = pool[0];

  const pickNext = (used: Cluster[], minHue: number): Cluster | null => {
    let best: Cluster | null = null;
    let bestScore = -1;
    for (const cluster of pool) {
      if (used.some((entry) => entry === cluster)) continue;
      if (cluster.chroma < 0.018) continue;
      const distance = Math.min(...used.map((entry) => hueDistance(entry.hue, cluster.hue)));
      if (distance < minHue) continue;
      const candidateScore =
        Math.min(distance, 48) * 0.45 + cluster.share * 2.6 + cluster.chroma * 2.4;
      if (candidateScore > bestScore) {
        bestScore = candidateScore;
        best = cluster;
      }
    }
    return best;
  };

  const pickBy = (used: Cluster[], scorer: (cluster: Cluster) => number): Cluster | null => {
    let best: Cluster | null = null;
    let bestScore = -1;
    for (const cluster of pool) {
      if (used.some((entry) => entry === cluster)) continue;
      const score = scorer(cluster);
      if (score > bestScore) {
        bestScore = score;
        best = cluster;
      }
    }
    return best;
  };

  const secondary =
    pickNext([primary], 9) ??
    // A cover can be almost monochrome: keep a real highlight instead of inventing a hue.
    pickBy([primary], (cluster) => cluster.chroma * 2 + cluster.share * 2.2 + cluster.l * 0.3);
  const used = secondary ? [primary, secondary] : [primary];
  const tertiary =
    pickNext(used, 8) ??
    pickBy(
      used,
      (cluster) => cluster.l * 1.6 + cluster.share * 1.6 + cluster.chroma * 1.2,
    );

  const primaryHue = primary.chroma >= 0.02 ? primary.hue : (secondary ?? primary).hue;
  const chromaSeed = Math.max(primary.chroma, secondary?.chroma ?? 0.03, 0.025);

  return buildTheme(
    primaryHue,
    secondary?.hue ?? primaryHue + 20,
    tertiary?.hue ?? (secondary?.hue ?? primaryHue) + 22,
    chromaSeed,
    `cover:${seed}`,
  );
}

async function loadImageForAnalysis(url: string, cors: boolean): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    if (cors) {
      image.crossOrigin = 'anonymous';
    }
    image.decoding = 'async';
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Cover image failed to load'));
    image.src = url;
  });
}

async function computeTheme(url: string, seed: string): Promise<HoverTheme> {
  if (!url) {
    return fallbackTheme(seed);
  }
  try {
    const image = await loadImageForAnalysis(url, false);
    return themeFromImage(image, seed);
  } catch {
    // Retry with CORS in case the cover lives on another origin.
    try {
      const image = await loadImageForAnalysis(url, true);
      return themeFromImage(image, seed);
    } catch {
      return fallbackTheme(seed);
    }
  }
}

/** Synchronously return an already-extracted palette. */
export function peekHoverTheme(url: string | null | undefined, seed: string): HoverTheme | null {
  return readyThemes.get(url || `seed:${seed}`) ?? null;
}

/** Start cover extraction early (on card mount) so hover is instant. */
export function primeHoverTheme(url: string | null | undefined, seed: string): Promise<HoverTheme> {
  return loadHoverTheme(url, seed);
}

/** Extract (or reuse) the three-role palette for a cover. */
export function loadHoverTheme(url: string | null | undefined, seed: string): Promise<HoverTheme> {
  const key = url || `seed:${seed}`;
  const ready = readyThemes.get(key);
  if (ready) {
    return Promise.resolve(ready);
  }
  const cached = themeCache.get(key);
  if (cached) {
    return cached;
  }

  const promise = computeTheme(url || '', seed).then((theme) => {
    readyThemes.set(key, theme);
    return theme;
  });
  themeCache.set(key, promise);
  return promise;
}
