import {
  LIQUID_GLASS_THEMES,
  type LiquidGlassThemeDefinition,
} from '@/stores/themeStore';
import { BACKGROUND_IDS } from '@/launcher/backgrounds/catalog';
import { contrastForHex, mixHex, normalizeHex, rgbaFromHex } from './color';

export const THEME_FONTS = {
  sans: {
    label: 'Sans système',
    stack: 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif',
  },
  rounded: {
    label: 'Arrondie',
    stack: '"SF Pro Rounded", "Nunito", "Segoe UI", ui-rounded, system-ui, sans-serif',
  },
  serif: {
    label: 'Serif',
    stack: 'ui-serif, Georgia, "Times New Roman", serif',
  },
  mono: {
    label: 'Monospace',
    stack: 'ui-monospace, "Cascadia Code", SFMono-Regular, Menlo, monospace',
  },
  condensed: {
    label: 'Condensée',
    stack: '"Arial Narrow", "Roboto Condensed", "Helvetica Neue", sans-serif',
  },
} as const;

export type ThemeFont = keyof typeof THEME_FONTS;

export const BUTTON_STYLES = {
  rounded: 'Arrondis',
  pill: 'Pilule',
  square: 'Angles nets',
  outline: 'Contour seul',
} as const;

export const ICON_STYLES = {
  line: 'Fines',
  bold: 'Marquées',
  minimal: 'Minimales',
} as const;

export const ANIMATION_LEVELS = {
  full: 'Complètes',
  subtle: 'Discrètes',
  none: 'Aucune',
} as const;

export const WIDGET_STYLES = {
  glass: 'Verre liquide',
  solid: 'Opaque',
  outline: 'Contour',
} as const;

export const NOTIFICATION_STYLES = {
  glass: 'Verre liquide',
  solid: 'Opaque',
  minimal: 'Minimales',
} as const;

export type ButtonStyle = keyof typeof BUTTON_STYLES;
export type IconStyle = keyof typeof ICON_STYLES;
export type AnimationLevel = keyof typeof ANIMATION_LEVELS;
export type WidgetStyle = keyof typeof WIDGET_STYLES;
export type NotificationStyle = keyof typeof NOTIFICATION_STYLES;

export interface CustomThemeStyle {
  baseThemeId: string;
  accent: string;
  secondary: string;
  canvas: string;
  surface: string;
  textPrimary: string;
  textSecondary: string;
  backgroundId: string;
  fontFamily: ThemeFont;
  radius: number;
  buttonStyle: ButtonStyle;
  translucency: number;
  blur: number;
  shadow: number;
  borderWidth: number;
  animation: AnimationLevel;
  iconStyle: IconStyle;
  widgetStyle: WidgetStyle;
  notificationStyle: NotificationStyle;
}

export interface OwnTheme {
  id: string;
  name: string;
  description: string;
  author: string;
  createdAt: string;
  updatedAt: string;
  style: CustomThemeStyle;
}

export const OWN_THEMES_STORAGE_KEY = 'gl.launcher.themes.v1';
export const THEME_ID_PREFIX = 'onyx-';
export const MAX_OWN_THEMES = 40;

function oneOf<T extends string>(value: unknown, options: Record<T, unknown>, fallback: T): T {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(options, value)
    ? (value as T)
    : fallback;
}

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, Math.round(value)));
}

function baseOrNeutral(baseThemeId: unknown): LiquidGlassThemeDefinition {
  if (typeof baseThemeId === 'string' && LIQUID_GLASS_THEMES[baseThemeId]) {
    return LIQUID_GLASS_THEMES[baseThemeId];
  }
  return LIQUID_GLASS_THEMES['neutral-gray'];
}

/** Style de départ cohérent avec la direction artistique d'Onyx Boot. */
export function defaultThemeStyle(baseThemeId: string = 'silver-mist'): CustomThemeStyle {
  const base = baseOrNeutral(baseThemeId);
  const canvas = normalizeHex(base.canvas, '#0D0E10');
  return {
    baseThemeId: base.id,
    accent: normalizeHex(base.accentPrimary, '#D7DBE0'),
    secondary: normalizeHex(base.accentSecondary, '#9BA1AA'),
    canvas,
    surface: mixHex(canvas, '#ffffff', 0.08),
    textPrimary: normalizeHex(base.textPrimary, '#F5F7FA'),
    textSecondary: normalizeHex(base.textSecondary, '#B8BEC9'),
    backgroundId: 'waves',
    fontFamily: 'sans',
    radius: clampNumber(base.radiusCard ?? 14, 0, 28, 14),
    buttonStyle: 'rounded',
    translucency: 55,
    blur: 22,
    shadow: 50,
    borderWidth: 1,
    animation: 'full',
    iconStyle: 'line',
    widgetStyle: 'glass',
    notificationStyle: 'glass',
  };
}

export function normalizeThemeStyle(raw: unknown, fallbackBase = 'neutral-gray'): CustomThemeStyle {
  const fallback = defaultThemeStyle(fallbackBase);
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return fallback;
  const source = raw as Partial<Record<keyof CustomThemeStyle, unknown>>;
  const base = baseOrNeutral(source.baseThemeId ?? fallbackBase);
  return {
    baseThemeId: base.id,
    accent: normalizeHex(source.accent, fallback.accent),
    secondary: normalizeHex(source.secondary, fallback.secondary),
    canvas: normalizeHex(source.canvas, fallback.canvas),
    surface: normalizeHex(source.surface, mixHex(normalizeHex(source.canvas, fallback.canvas), '#ffffff', 0.08)),
    textPrimary: normalizeHex(source.textPrimary, fallback.textPrimary),
    textSecondary: normalizeHex(source.textSecondary, fallback.textSecondary),
    backgroundId:
      typeof source.backgroundId === 'string' && BACKGROUND_IDS.has(source.backgroundId)
        ? source.backgroundId
        : fallback.backgroundId,
    fontFamily: oneOf(source.fontFamily, THEME_FONTS, fallback.fontFamily),
    radius: clampNumber(source.radius, 0, 28, fallback.radius),
    buttonStyle: oneOf(source.buttonStyle, BUTTON_STYLES, fallback.buttonStyle),
    translucency: clampNumber(source.translucency, 30, 95, fallback.translucency),
    blur: clampNumber(source.blur, 0, 40, fallback.blur),
    shadow: clampNumber(source.shadow, 0, 100, fallback.shadow),
    borderWidth: clampNumber(source.borderWidth, 0, 3, fallback.borderWidth),
    animation: oneOf(source.animation, ANIMATION_LEVELS, fallback.animation),
    iconStyle: oneOf(source.iconStyle, ICON_STYLES, fallback.iconStyle),
    widgetStyle: oneOf(source.widgetStyle, WIDGET_STYLES, fallback.widgetStyle),
    notificationStyle: oneOf(source.notificationStyle, NOTIFICATION_STYLES, fallback.notificationStyle),
  };
}

export function normalizeOwnTheme(raw: unknown): OwnTheme | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const source = raw as Partial<Record<keyof OwnTheme, unknown>>;
  if (typeof source.id !== 'string' || !source.id.trim()) return null;
  if (typeof source.name !== 'string' || !source.name.trim()) return null;
  const now = new Date().toISOString();
  return {
    id: source.id.trim().slice(0, 80),
    name: source.name.trim().slice(0, 60),
    description: typeof source.description === 'string' ? source.description.trim().slice(0, 300) : '',
    author: typeof source.author === 'string' && source.author.trim() ? source.author.trim().slice(0, 60) : 'Boss',
    createdAt: typeof source.createdAt === 'string' ? source.createdAt : now,
    updatedAt: typeof source.updatedAt === 'string' ? source.updatedAt : now,
    style: normalizeThemeStyle(source.style),
  };
}

export function shadowSoft(percent: number): string {
  const alpha = 0.16 + (percent / 100) * 0.34;
  return `0 1px 2px rgba(0, 0, 0, ${(alpha * 0.5).toFixed(2)}), 0 ${Math.round(6 + percent * 0.12)}px ${Math.round(18 + percent * 0.3)}px -${Math.round(10 + percent * 0.08)}px rgba(0, 0, 0, ${alpha.toFixed(2)})`;
}

export function shadowStrong(percent: number): string {
  const alpha = 0.22 + (percent / 100) * 0.4;
  return `0 2px 8px rgba(0, 0, 0, ${(alpha * 0.6).toFixed(2)}), 0 ${Math.round(14 + percent * 0.18)}px ${Math.round(36 + percent * 0.4)}px -${Math.round(16 + percent * 0.1)}px rgba(0, 0, 0, ${alpha.toFixed(2)})`;
}

/** Convertit un thème personnel en définition complète du moteur de thèmes. */
export function buildThemeDefinition(
  theme: Pick<OwnTheme, 'id' | 'name' | 'description' | 'style'>,
): LiquidGlassThemeDefinition {
  const style = theme.style;
  const base = baseOrNeutral(style.baseThemeId);
  const surface = style.surface;
  const borderSubtle = rgbaFromHex(style.textPrimary, 0.1 + style.borderWidth * 0.05);
  const borderStrong = rgbaFromHex(style.textPrimary, 0.18 + style.borderWidth * 0.07);
  return {
    ...base,
    id: `${THEME_ID_PREFIX}${theme.id}`,
    style: 'glass',
    name: theme.name,
    subtitle: 'Thème personnalisé',
    description: theme.description || 'Thème personnalisé créé dans Onyx Boot.',
    badge: 'Perso',
    previewSwatches: [style.accent, style.secondary, style.canvas],
    canvas: style.canvas,
    base: mixHex(style.canvas, '#ffffff', 0.04),
    surface,
    elevated: mixHex(surface, '#ffffff', 0.07),
    hover: mixHex(surface, '#ffffff', 0.13),
    textPrimary: style.textPrimary,
    textSecondary: style.textSecondary,
    textMuted: mixHex(style.textSecondary, style.canvas, 0.25),
    accentPrimary: style.accent,
    accentHover: mixHex(style.accent, '#ffffff', 0.16),
    accentSoft: rgbaFromHex(style.accent, 0.18),
    accentSecondary: style.secondary,
    accentContrast: contrastForHex(style.accent),
    rimTop: rgbaFromHex('#ffffff', 0.34),
    rimSide: rgbaFromHex(style.accent, 0.24),
    rimBottom: rgbaFromHex('#000000', 0.45),
    specularGlow: rgbaFromHex(style.accent, 0.22),
    causticHighlight: rgbaFromHex(style.secondary, 0.14),
    ambientShadow: 'rgba(0, 0, 0, 0.72)',
    elevatedShadow: rgbaFromHex(style.accent, 0.18),
    waveDeepStart: style.canvas,
    waveDeepMid: mixHex(style.canvas, style.accent, 0.18),
    waveDeepEnd: style.canvas,
    waveMidStart: mixHex(style.canvas, style.secondary, 0.22),
    waveMidCenter: mixHex(style.canvas, style.accent, 0.3),
    waveMidEnd: style.canvas,
    waveCrestPrimary: mixHex(style.accent, '#ffffff', 0.25),
    waveCrestSecondary: mixHex(style.secondary, '#ffffff', 0.2),
    orbPrimary: rgbaFromHex(style.accent, 0.32),
    orbSecondary: rgbaFromHex(style.secondary, 0.26),
    orbTertiary: rgbaFromHex(style.canvas, 0.35),
    chartPrimary: style.accent,
    chartSecondary: style.secondary,
    chartTertiary: mixHex(style.accent, style.secondary, 0.5),
    borderSubtle,
    borderStrong,
    fontSans: THEME_FONTS[style.fontFamily].stack,
    radiusCard: style.radius,
    radiusControl: Math.round(style.radius * 0.7),
    shadowSoft: shadowSoft(style.shadow),
    shadowStrong: shadowStrong(style.shadow),
  };
}
