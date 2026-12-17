import { isPlainObject } from '@/launcher/presets/schema';
import { BACKGROUND_OPTIONS } from '@/launcher/backgrounds/catalog';
import {
  ANIMATION_LEVELS,
  ICON_STYLES,
  type AnimationLevel,
  type IconStyle,
} from '@/launcher/themes/types';
import { describeShopPayload } from './validation';
import { shopCategoryLabel, type ShopCategory } from './types';

const CATEGORY_PALETTE: Record<ShopCategory, [string, string, string]> = {
  themes: ['#7C9CFF', '#B58CFF', '#0E1118'],
  presets: ['#3CE6B0', '#7C9CFF', '#0C1414'],
  widgets: ['#FFB86B', '#FF7C9C', '#141014'],
  backgrounds: ['#5AD1FF', '#7C6BFF', '#0A1018'],
  'icon-packs': ['#E7ECF5', '#9AA7BD', '#101217'],
  animations: ['#FF8A5B', '#FFD166', '#171008'],
  mobile: ['#54E0C7', '#6FA8FF', '#0B1216'],
  'work-profiles': ['#9CA3AF', '#F59E0B', '#111317'],
  'community-packs': ['#C084FC', '#F472B6', '#120D18'],
};

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function paletteFor(kind: ShopCategory, payload: unknown): [string, string, string] {
  if (kind === 'themes' && isPlainObject(payload)) {
    const theme = isPlainObject(payload.theme) ? payload.theme : payload;
    const style = isPlainObject(theme.style) ? theme.style : {};
    const accent = typeof style.accent === 'string' ? style.accent : CATEGORY_PALETTE.themes[0];
    const secondary = typeof style.secondary === 'string' ? style.secondary : CATEGORY_PALETTE.themes[1];
    const canvas = typeof style.canvas === 'string' ? style.canvas : CATEGORY_PALETTE.themes[2];
    return [accent, secondary, canvas];
  }
  if (kind === 'backgrounds' && isPlainObject(payload) && typeof payload.id === 'string') {
    const index = Math.max(0, BACKGROUND_OPTIONS.findIndex((option) => option.id === payload.id));
    const option = BACKGROUND_OPTIONS[index] ?? BACKGROUND_OPTIONS[0];
    if (option.category === 'Lumière') return ['#FFD166', '#FF7A59', '#120C18'];
    if (option.category === 'Fluide') return ['#5AD1FF', '#4F7CFF', '#0A1018'];
    if (option.category === 'Particules') return ['#C4B5FD', '#818CF8', '#0B0D18'];
    if (option.category === 'Interactif') return ['#3CE6B0', '#22D3EE', '#071315'];
    if (option.category === 'Géométrie') return ['#F472B6', '#A78BFA', '#110D17'];
  }
  return CATEGORY_PALETTE[kind];
}

/**
 * Construit une image de présentation réelle à partir du contenu publié
 * (palette du thème, fond choisi, etc.), sans ressource fictive.
 */
export function buildShopPreviewDataUrl(
  kind: ShopCategory,
  payload: unknown,
  name: string,
): string {
  const [accent, secondary, canvas] = paletteFor(kind, payload);
  const safeName = escapeXml(name.slice(0, 42));
  const safeCategory = escapeXml(shopCategoryLabel(kind));
  let detail = '';
  if (kind === 'icon-packs' && isPlainObject(payload) && typeof payload.iconStyle === 'string') {
    detail = ICON_STYLES[payload.iconStyle as IconStyle] ?? payload.iconStyle;
  } else if (kind === 'animations' && isPlainObject(payload) && typeof payload.level === 'string') {
    detail = ANIMATION_LEVELS[payload.level as AnimationLevel] ?? payload.level;
  } else {
    detail = describeShopPayload(kind, payload)[1] ?? '';
  }
  const safeDetail = escapeXml(detail.slice(0, 54));
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360" viewBox="0 0 640 360">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${canvas}"/>
      <stop offset="1" stop-color="#050608"/>
    </linearGradient>
    <radialGradient id="orb" cx="0.82" cy="0.18" r="0.7">
      <stop offset="0" stop-color="${accent}" stop-opacity="0.85"/>
      <stop offset="0.55" stop-color="${secondary}" stop-opacity="0.4"/>
      <stop offset="1" stop-color="${secondary}" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="640" height="360" rx="28" fill="url(#bg)"/>
  <rect width="640" height="360" rx="28" fill="url(#orb)"/>
  <circle cx="548" cy="76" r="88" fill="${accent}" fill-opacity="0.14"/>
  <rect x="36" y="40" width="196" height="30" rx="15" fill="#FFFFFF" fill-opacity="0.1"/>
  <text x="52" y="60" font-family="Segoe UI, Arial, sans-serif" font-size="13" font-weight="600" fill="#FFFFFF" fill-opacity="0.86">${safeCategory}</text>
  <text x="36" y="248" font-family="Segoe UI, Arial, sans-serif" font-size="34" font-weight="700" fill="#FFFFFF">${safeName}</text>
  <text x="36" y="282" font-family="Segoe UI, Arial, sans-serif" font-size="15" fill="#FFFFFF" fill-opacity="0.72">${safeDetail}</text>
  <rect x="36" y="308" width="34" height="10" rx="5" fill="${accent}"/>
  <rect x="78" y="308" width="34" height="10" rx="5" fill="${secondary}"/>
  <text x="604" y="318" text-anchor="end" font-family="Segoe UI, Arial, sans-serif" font-size="12" fill="#FFFFFF" fill-opacity="0.55">Onyx Boot</text>
</svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
