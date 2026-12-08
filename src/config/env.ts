import { convertFileSrc } from '@tauri-apps/api/core';

const metaEnv = (import.meta as { env?: Record<string, unknown> }).env ?? {};

export const IS_DEV: boolean = Boolean(metaEnv.DEV ?? true);

/** Version affichée dans l'app. Doit rester alignée avec package.json. */
export const APP_VERSION = '1.0.0';

/**
 * URL/clé publiques Supabase. Elles servent uniquement à afficher l'état de
 * configuration dans l'UI : les appels réseau passent par Rust et les jetons
 * ne sont jamais exposés au JavaScript. La clé service_role n'est jamais ici.
 */
export const SUPABASE_URL = String(metaEnv.VITE_SUPABASE_URL ?? '').replace(/\/$/, '');
export const SUPABASE_ANON_KEY = String(metaEnv.VITE_SUPABASE_ANON_KEY ?? '');

export function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

function encodeSvgDataUri(svg: string): string {
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg.trim())}`;
}

function hashString(value: string): number {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + value.charCodeAt(index)) >>> 0;
  }
  return hash;
}

/** Couverture de secours déterministe : lisible même sans image locale. */
export function generateFallbackCoverSvg(title: string, subtitle?: string): string {
  const safeTitle = (title || 'Jeu').slice(0, 42);
  const initial = safeTitle.trim().charAt(0).toUpperCase() || 'G';
  const hash = hashString(safeTitle);
  const hue = hash % 360;
  const hue2 = (hue + 58) % 360;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 450" width="800" height="450">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="hsl(${hue}, 46%, 13%)"/>
      <stop offset="55%" stop-color="hsl(${hue2}, 38%, 22%)"/>
      <stop offset="100%" stop-color="hsl(${hue}, 52%, 8%)"/>
    </linearGradient>
    <radialGradient id="glow" cx="72%" cy="28%" r="58%">
      <stop offset="0%" stop-color="hsl(${hue2}, 80%, 62%)" stop-opacity="0.42"/>
      <stop offset="100%" stop-color="hsl(${hue}, 50%, 10%)" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="glass" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#ffffff" stop-opacity="0.22"/>
      <stop offset="100%" stop-color="#ffffff" stop-opacity="0.03"/>
    </linearGradient>
  </defs>
  <rect width="800" height="450" fill="url(#bg)"/>
  <rect width="800" height="450" fill="url(#glow)"/>
  <rect x="430" y="92" width="250" height="190" rx="42" fill="url(#glass)" stroke="#ffffff" stroke-opacity="0.24"/>
  <text x="555" y="225" text-anchor="middle" fill="#ffffff" fill-opacity="0.92" font-family="system-ui, sans-serif" font-size="132" font-weight="700">${initial}</text>
  <text x="48" y="354" fill="#ffffff" fill-opacity="0.92" font-family="system-ui, sans-serif" font-size="34" font-weight="700">${escapeXml(safeTitle)}</text>
  <text x="50" y="390" fill="#ffffff" fill-opacity="0.52" font-family="system-ui, sans-serif" font-size="14">${escapeXml((subtitle || 'Bibliothèque locale').slice(0, 52))}</text>
</svg>`;
  return encodeSvgDataUri(svg);
}

function escapeXml(value: string): string {
  return value.replace(/[<>&"\']/g, (char) => {
    switch (char) {
      case '<':
        return '&lt;';
      case '>':
        return '&gt;';
      case '&':
        return '&amp;';
      case '"':
        return '&quot;';
      default:
        return '&apos;';
    }
  });
}

/**
 * Résout une jaquette locale (chemin de fichier) en URL utilisable par la
 * WebView Tauri. En navigateur, les chemins locaux ne sont pas accessibles :
 * on affiche la couverture de secours.
 */
export function resolveAssetUrl(
  src: string | null | undefined,
  fallbackTitle: string,
  fallbackSubtitle?: string,
): string {
  if (!src) return generateFallbackCoverSvg(fallbackTitle, fallbackSubtitle);
  if (/^(https?:|data:|asset:|blob:)/i.test(src)) return src;
  if (isTauriRuntime()) {
    try {
      return convertFileSrc(src);
    } catch {
      return generateFallbackCoverSvg(fallbackTitle, fallbackSubtitle);
    }
  }
  return generateFallbackCoverSvg(fallbackTitle, fallbackSubtitle);
}
