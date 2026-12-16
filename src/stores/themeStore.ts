import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type {
  AppearancePayloadDto,
  AppearanceSettingsDto,
  AppearanceThemeDto,
  EffectiveModuleDto,
  UserPreferencesDto,
} from '@shared/contracts';

export type LiquidGlassThemeId =
  | 'dedsec'
  | 'neutral-gray'
  | 'silver-mist'
  | 'arctic-cyan'
  | 'crimson'
  | 'turquoise-abyss'
  | 'champagne-gold'
  | 'amethyst'
  | 'obsidian'
  | 'emerald';

export type AccentPresetKey =
  | 'electric-blue'
  | 'nebula-violet'
  | 'tactical-cyan'
  | 'system-emerald'
  | 'forge-amber'
  | 'custom';

export type SurfaceThemeKey = 'abyss' | 'midnight' | 'slate';

export interface LiquidGlassMaterialConfig {
  blurPercent: number; // 0 to 100 (default ~54% => 22px)
  translucencyPercent: number; // 20 to 85 (default 50%)
  specularEnabled: boolean; // default true
  refractionEnabled: boolean; // default true
  darknessPercent: number; // 20 to 80 (default 42%)
  shadowPercent: number; // 10 to 90 (default 50%)
  lowPowerMode: boolean; // default false
}

export interface LiquidGlassThemeDefinition {
  id: string;
  style?: 'neutral' | 'glass';
  fontSans?: string;
  fontMono?: string;
  radiusCard?: number;
  radiusControl?: number;
  spacingUnit?: number;
  shadowSoft?: string;
  shadowStrong?: string;
  transitionMs?: number;
  borderSubtle?: string;
  borderStrong?: string;
  name: string;
  subtitle: string;
  description: string;
  badge: string;
  previewSwatches: [string, string, string];
  // Base canvas & layered glass surfaces
  canvas: string;
  base: string;
  surface: string;
  elevated: string;
  hover: string;
  // Text & contrast
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  // Accent & interactive glass tokens
  accentPrimary: string;
  accentHover: string;
  accentSoft: string;
  accentSecondary: string;
  accentContrast: string;
  // Physical glass optical tokens
  rimTop: string;
  rimSide: string;
  rimBottom: string;
  specularGlow: string;
  causticHighlight: string;
  ambientShadow: string;
  elevatedShadow: string;
  // Background waves & diffuse light halos
  waveDeepStart: string;
  waveDeepMid: string;
  waveDeepEnd: string;
  waveMidStart: string;
  waveMidCenter: string;
  waveMidEnd: string;
  waveCrestPrimary: string;
  waveCrestSecondary: string;
  orbPrimary: string;
  orbSecondary: string;
  orbTertiary: string;
  // Data visualization tokens
  chartPrimary: string;
  chartSecondary: string;
  chartTertiary: string;
}

export const LIQUID_GLASS_THEMES: Record<string, LiquidGlassThemeDefinition> = {
  dedsec: {
    id: 'dedsec',
    name: 'DedSec',
    subtitle: 'Glitch urbain, code et contestation',
    description:
      'Hommage à DedSec : noir profond, blanc cassé et rouge signal, avec des reflets de glitch et une ambiance de réseau pirate.',
    badge: 'Principal',
    previewSwatches: ['#FF2D55', '#E6EAF2', '#07080A'],
    canvas: '#07080A',
    base: 'rgba(13, 15, 19, 0.80)',
    surface: 'rgba(21, 24, 30, 0.62)',
    elevated: 'rgba(31, 35, 43, 0.70)',
    hover: 'rgba(44, 49, 60, 0.78)',
    textPrimary: '#F5F7FA',
    textSecondary: '#B8BEC9',
    textMuted: '#6F7785',
    accentPrimary: '#FF2D55',
    accentHover: '#FF5C7A',
    accentSoft: 'rgba(255, 45, 85, 0.18)',
    accentSecondary: '#E6EAF2',
    accentContrast: '#0A0A0C',
    rimTop: 'rgba(245, 247, 250, 0.34)',
    rimSide: 'rgba(255, 45, 85, 0.24)',
    rimBottom: 'rgba(0, 0, 0, 0.48)',
    specularGlow: 'rgba(255, 45, 85, 0.22)',
    causticHighlight: 'rgba(230, 234, 242, 0.14)',
    ambientShadow: 'rgba(0, 0, 0, 0.86)',
    elevatedShadow: 'rgba(255, 45, 85, 0.16)',
    waveDeepStart: '#0A0C10',
    waveDeepMid: '#151922',
    waveDeepEnd: '#050608',
    waveMidStart: '#20242E',
    waveMidCenter: '#3A0D19',
    waveMidEnd: '#0B0D12',
    waveCrestPrimary: '#FF2D55',
    waveCrestSecondary: '#E6EAF2',
    orbPrimary: 'rgba(255, 45, 85, 0.24)',
    orbSecondary: 'rgba(230, 234, 242, 0.14)',
    orbTertiary: 'rgba(90, 20, 38, 0.28)',
    chartPrimary: '#FF2D55',
    chartSecondary: '#E6EAF2',
    chartTertiary: '#7A1C30',
    borderSubtle: 'rgba(255, 255, 255, 0.12)',
    borderStrong: 'rgba(255, 45, 85, 0.36)',
    fontSans: 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif',
    fontMono: 'ui-monospace, "Cascadia Code", SFMono-Regular, Menlo, monospace',
    radiusCard: 6,
    radiusControl: 4,
    spacingUnit: 4,
    shadowSoft: '0 1px 2px rgba(0, 0, 0, 0.34), 0 10px 28px -18px rgba(255, 45, 85, 0.28)',
    shadowStrong: '0 2px 8px rgba(0, 0, 0, 0.42), 0 22px 52px -24px rgba(255, 45, 85, 0.36)',
    transitionMs: 120,
  },
  'neutral-gray': {
    id: 'neutral-gray',
    style: 'neutral',
    name: 'Neutral Gray',
    subtitle: 'Gris neutre & cadres sobres',
    description:
      'Thème par défaut : surfaces opaques grises, hiérarchie lisible et aucun effet ne déforme les visuels des jeux.',
    badge: 'Défaut',
    previewSwatches: ['#D7DBE0', '#4A4E56', '#17181B'],
    canvas: '#0D0E10',
    base: '#17181B',
    surface: '#1D1F23',
    elevated: '#25272C',
    hover: '#2F3238',
    textPrimary: '#F1F2F4',
    textSecondary: '#A9ADB5',
    textMuted: '#71767F',
    accentPrimary: '#D7DBE0',
    accentHover: '#F2F4F7',
    accentSoft: 'rgba(215, 219, 224, 0.14)',
    accentSecondary: '#9BA1AA',
    accentContrast: '#111214',
    rimTop: 'rgba(255, 255, 255, 0.10)',
    rimSide: 'rgba(255, 255, 255, 0.06)',
    rimBottom: 'rgba(0, 0, 0, 0.30)',
    specularGlow: 'rgba(255, 255, 255, 0.04)',
    causticHighlight: 'rgba(255, 255, 255, 0.03)',
    ambientShadow: 'rgba(0, 0, 0, 0.42)',
    elevatedShadow: 'rgba(0, 0, 0, 0.30)',
    waveDeepStart: '#101114',
    waveDeepMid: '#17191D',
    waveDeepEnd: '#0C0D0F',
    waveMidStart: '#202329',
    waveMidCenter: '#2A2D34',
    waveMidEnd: '#121316',
    waveCrestPrimary: '#8B9098',
    waveCrestSecondary: '#545962',
    orbPrimary: 'rgba(160, 166, 176, 0.10)',
    orbSecondary: 'rgba(120, 126, 136, 0.08)',
    orbTertiary: 'rgba(80, 85, 94, 0.10)',
    chartPrimary: '#D7DBE0',
    chartSecondary: '#9BA1AA',
    chartTertiary: '#656A73',
    borderSubtle: '#303339',
    borderStrong: '#474B53',
    fontSans: 'ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif',
    fontMono: 'ui-monospace, "Cascadia Code", SFMono-Regular, Menlo, monospace',
    radiusCard: 12,
    radiusControl: 9,
    spacingUnit: 4,
    shadowSoft: '0 1px 2px rgba(0, 0, 0, 0.24), 0 8px 24px -16px rgba(0, 0, 0, 0.55)',
    shadowStrong: '0 2px 6px rgba(0, 0, 0, 0.30), 0 18px 48px -24px rgba(0, 0, 0, 0.72)',
    transitionMs: 150,
  },
  'silver-mist': {
    id: 'silver-mist',
    name: 'Silver Mist',
    subtitle: 'Argent froid & verre givré',
    description: 'Argent métallique, gris perle, blanc givré et reflets spéculaires cristallins.',
    badge: 'Signature',
    previewSwatches: ['#F8FAFC', '#C3CAD5', '#3F4756'],
    canvas: '#C9CED7',
    base: 'rgba(255, 255, 255, 0.46)',
    surface: 'rgba(255, 255, 255, 0.32)',
    elevated: 'rgba(255, 255, 255, 0.58)',
    hover: 'rgba(255, 255, 255, 0.72)',
    textPrimary: '#171A21',
    textSecondary: '#3F4756',
    textMuted: '#68707E',
    accentPrimary: '#FFFFFF',
    accentHover: '#F5F7FA',
    accentSoft: 'rgba(255, 255, 255, 0.38)',
    accentSecondary: '#98A2B0',
    accentContrast: '#11141A',
    rimTop: 'rgba(255, 255, 255, 0.95)',
    rimSide: 'rgba(255, 255, 255, 0.55)',
    rimBottom: 'rgba(100, 116, 139, 0.20)',
    specularGlow: 'rgba(255, 255, 255, 0.55)',
    causticHighlight: 'rgba(255, 255, 255, 0.32)',
    ambientShadow: 'rgba(15, 23, 42, 0.22)',
    elevatedShadow: 'rgba(255, 255, 255, 0.55)',
    waveDeepStart: '#DCE1E7',
    waveDeepMid: '#B7BFCB',
    waveDeepEnd: '#EDF0F4',
    waveMidStart: '#C5CCD6',
    waveMidCenter: '#E9ECF1',
    waveMidEnd: '#AEB7C3',
    waveCrestPrimary: '#FFFFFF',
    waveCrestSecondary: '#8C96A6',
    orbPrimary: 'rgba(255, 255, 255, 0.65)',
    orbSecondary: 'rgba(148, 163, 184, 0.30)',
    orbTertiary: 'rgba(255, 255, 255, 0.40)',
    chartPrimary: '#334155',
    chartSecondary: '#64748B',
    chartTertiary: '#94A3B8',
  },
  'arctic-cyan': {
    id: 'arctic-cyan',
    name: 'Arctic Cyan',
    subtitle: 'Cyan glacé & cristal polaire',
    description: 'Cyan lumineux, transparences cristallines et réfractions froides de haute précision.',
    badge: 'Cristallin',
    previewSwatches: ['#38BDF8', '#67E8F9', '#0B1520'],
    canvas: '#070D14',
    base: 'rgba(12, 23, 35, 0.72)',
    surface: 'rgba(18, 34, 52, 0.56)',
    elevated: 'rgba(26, 49, 73, 0.64)',
    hover: 'rgba(36, 67, 98, 0.72)',
    textPrimary: '#F0F9FF',
    textSecondary: '#93C5FD',
    textMuted: '#5B86B0',
    accentPrimary: '#38BDF8',
    accentHover: '#7DD3FC',
    accentSoft: 'rgba(56, 189, 248, 0.18)',
    accentSecondary: '#67E8F9',
    accentContrast: '#061018',
    rimTop: 'rgba(186, 230, 253, 0.48)',
    rimSide: 'rgba(56, 189, 248, 0.26)',
    rimBottom: 'rgba(14, 165, 233, 0.18)',
    specularGlow: 'rgba(103, 232, 249, 0.26)',
    causticHighlight: 'rgba(56, 189, 248, 0.18)',
    ambientShadow: 'rgba(2, 8, 16, 0.72)',
    elevatedShadow: 'rgba(56, 189, 248, 0.22)',
    waveDeepStart: '#0B1623',
    waveDeepMid: '#122940',
    waveDeepEnd: '#070E17',
    waveMidStart: '#163552',
    waveMidCenter: '#0284C7',
    waveMidEnd: '#0C1D2E',
    waveCrestPrimary: '#67E8F9',
    waveCrestSecondary: '#38BDF8',
    orbPrimary: 'rgba(56, 189, 248, 0.26)',
    orbSecondary: 'rgba(103, 232, 249, 0.20)',
    orbTertiary: 'rgba(14, 116, 144, 0.24)',
    chartPrimary: '#38BDF8',
    chartSecondary: '#67E8F9',
    chartTertiary: '#0284C7',
  },
  crimson: {
    id: 'crimson',
    name: 'Crimson',
    subtitle: 'Rouge rubis & carmin profond',
    description: 'Verre sombre élégant traversé de reflets cristal rouge rubis et carmin.',
    badge: 'Intense',
    previewSwatches: ['#F43F5E', '#FB7185', '#1A0B10'],
    canvas: '#0D070A',
    base: 'rgba(28, 14, 20, 0.74)',
    surface: 'rgba(42, 19, 28, 0.56)',
    elevated: 'rgba(62, 26, 40, 0.64)',
    hover: 'rgba(84, 34, 53, 0.72)',
    textPrimary: '#FFF1F2',
    textSecondary: '#FDA4AF',
    textMuted: '#9F5866',
    accentPrimary: '#F43F5E',
    accentHover: '#FB7185',
    accentSoft: 'rgba(244, 63, 94, 0.18)',
    accentSecondary: '#FDA4AF',
    accentContrast: '#140508',
    rimTop: 'rgba(254, 205, 211, 0.44)',
    rimSide: 'rgba(244, 63, 94, 0.28)',
    rimBottom: 'rgba(190, 18, 60, 0.20)',
    specularGlow: 'rgba(251, 113, 133, 0.25)',
    causticHighlight: 'rgba(244, 63, 94, 0.16)',
    ambientShadow: 'rgba(12, 3, 6, 0.75)',
    elevatedShadow: 'rgba(244, 63, 94, 0.22)',
    waveDeepStart: '#170A0F',
    waveDeepMid: '#2D121D',
    waveDeepEnd: '#0E0609',
    waveMidStart: '#3F1727',
    waveMidCenter: '#BE123C',
    waveMidEnd: '#1C0B12',
    waveCrestPrimary: '#FDA4AF',
    waveCrestSecondary: '#F43F5E',
    orbPrimary: 'rgba(244, 63, 94, 0.24)',
    orbSecondary: 'rgba(225, 29, 72, 0.18)',
    orbTertiary: 'rgba(136, 19, 55, 0.24)',
    chartPrimary: '#F43F5E',
    chartSecondary: '#FB7185',
    chartTertiary: '#BE123C',
  },
  'turquoise-abyss': {
    id: 'turquoise-abyss',
    name: 'Turquoise Abyss',
    subtitle: 'Turquoise minéral & lagon profond',
    description: 'Vert d’eau froid, profondeur aquatique et reflets caustiques de lagon minéral.',
    badge: 'Minéral',
    previewSwatches: ['#14B8A6', '#2DD4BF', '#081818'],
    canvas: '#061011',
    base: 'rgba(11, 27, 29, 0.73)',
    surface: 'rgba(16, 40, 43, 0.56)',
    elevated: 'rgba(23, 58, 62, 0.64)',
    hover: 'rgba(32, 78, 83, 0.72)',
    textPrimary: '#F0FDFA',
    textSecondary: '#99F6E4',
    textMuted: '#52948B',
    accentPrimary: '#2DD4BF',
    accentHover: '#5EEAD4',
    accentSoft: 'rgba(45, 212, 191, 0.18)',
    accentSecondary: '#14B8A6',
    accentContrast: '#041211',
    rimTop: 'rgba(204, 251, 241, 0.45)',
    rimSide: 'rgba(45, 212, 191, 0.26)',
    rimBottom: 'rgba(13, 148, 136, 0.20)',
    specularGlow: 'rgba(94, 234, 212, 0.25)',
    causticHighlight: 'rgba(20, 184, 166, 0.18)',
    ambientShadow: 'rgba(2, 10, 11, 0.74)',
    elevatedShadow: 'rgba(45, 212, 191, 0.20)',
    waveDeepStart: '#08191B',
    waveDeepMid: '#0F2E32',
    waveDeepEnd: '#051011',
    waveMidStart: '#133E43',
    waveMidCenter: '#0D9488',
    waveMidEnd: '#0A2022',
    waveCrestPrimary: '#5EEAD4',
    waveCrestSecondary: '#14B8A6',
    orbPrimary: 'rgba(45, 212, 191, 0.25)',
    orbSecondary: 'rgba(20, 184, 166, 0.19)',
    orbTertiary: 'rgba(17, 94, 89, 0.24)',
    chartPrimary: '#2DD4BF',
    chartSecondary: '#5EEAD4',
    chartTertiary: '#0D9488',
  },
  'champagne-gold': {
    id: 'champagne-gold',
    name: 'Champagne Gold',
    subtitle: 'Or champagne & bronze léger',
    description: 'Or pâle sophistiqué, bronze satiné et reflets métalliques chauds de haute horlogerie.',
    badge: 'Prestige',
    previewSwatches: ['#F59E0B', '#FDE68A', '#18140C'],
    canvas: '#0D0B08',
    base: 'rgba(26, 22, 16, 0.74)',
    surface: 'rgba(39, 33, 23, 0.56)',
    elevated: 'rgba(58, 48, 33, 0.64)',
    hover: 'rgba(78, 65, 44, 0.72)',
    textPrimary: '#FFFBEB',
    textSecondary: '#FDE68A',
    textMuted: '#9C8456',
    accentPrimary: '#FBBF24',
    accentHover: '#FDE68A',
    accentSoft: 'rgba(251, 191, 36, 0.17)',
    accentSecondary: '#F59E0B',
    accentContrast: '#140F05',
    rimTop: 'rgba(254, 243, 199, 0.46)',
    rimSide: 'rgba(251, 191, 36, 0.26)',
    rimBottom: 'rgba(180, 83, 9, 0.20)',
    specularGlow: 'rgba(253, 230, 138, 0.24)',
    causticHighlight: 'rgba(245, 158, 11, 0.16)',
    ambientShadow: 'rgba(10, 8, 4, 0.74)',
    elevatedShadow: 'rgba(251, 191, 36, 0.20)',
    waveDeepStart: '#17130C',
    waveDeepMid: '#2B2315',
    waveDeepEnd: '#0E0B07',
    waveMidStart: '#3D301C',
    waveMidCenter: '#B45309',
    waveMidEnd: '#1B160D',
    waveCrestPrimary: '#FDE68A',
    waveCrestSecondary: '#F59E0B',
    orbPrimary: 'rgba(251, 191, 36, 0.23)',
    orbSecondary: 'rgba(217, 119, 6, 0.18)',
    orbTertiary: 'rgba(146, 64, 14, 0.22)',
    chartPrimary: '#FBBF24',
    chartSecondary: '#FDE68A',
    chartTertiary: '#D97706',
  },
  amethyst: {
    id: 'amethyst',
    name: 'Amethyst',
    subtitle: 'Violet améthyste & lavande froide',
    description: 'Cristal violet profond, lavande froide et subtils reflets rosés irisés.',
    badge: 'Irisé',
    previewSwatches: ['#A855F7', '#E879F9', '#140C1E'],
    canvas: '#0B0712',
    base: 'rgba(22, 14, 34, 0.73)',
    surface: 'rgba(34, 21, 52, 0.56)',
    elevated: 'rgba(50, 31, 76, 0.64)',
    hover: 'rgba(68, 42, 102, 0.72)',
    textPrimary: '#FAF5FF',
    textSecondary: '#D8B4FE',
    textMuted: '#8663A8',
    accentPrimary: '#C084FC',
    accentHover: '#E9D5FF',
    accentSoft: 'rgba(192, 132, 252, 0.18)',
    accentSecondary: '#F472B6',
    accentContrast: '#11061C',
    rimTop: 'rgba(243, 232, 255, 0.46)',
    rimSide: 'rgba(192, 132, 252, 0.28)',
    rimBottom: 'rgba(217, 70, 239, 0.18)',
    specularGlow: 'rgba(232, 121, 249, 0.25)',
    causticHighlight: 'rgba(168, 85, 247, 0.18)',
    ambientShadow: 'rgba(8, 4, 14, 0.75)',
    elevatedShadow: 'rgba(192, 132, 252, 0.22)',
    waveDeepStart: '#140B21',
    waveDeepMid: '#26143F',
    waveDeepEnd: '#0C0714',
    waveMidStart: '#361C59',
    waveMidCenter: '#7E22CE',
    waveMidEnd: '#180D29',
    waveCrestPrimary: '#E9D5FF',
    waveCrestSecondary: '#E879F9',
    orbPrimary: 'rgba(192, 132, 252, 0.25)',
    orbSecondary: 'rgba(232, 121, 249, 0.18)',
    orbTertiary: 'rgba(107, 33, 168, 0.24)',
    chartPrimary: '#C084FC',
    chartSecondary: '#E879F9',
    chartTertiary: '#9333EA',
  },
  obsidian: {
    id: 'obsidian',
    name: 'Obsidian',
    subtitle: 'Noir profond & verre fumé métallique',
    description: 'Anthracite absolu, gris graphite et verre noir volcanique aux arêtes métalliques.',
    badge: 'Stealth',
    previewSwatches: ['#94A3B8', '#475569', '#050608'],
    canvas: '#050608',
    base: 'rgba(12, 14, 18, 0.78)',
    surface: 'rgba(19, 22, 28, 0.62)',
    elevated: 'rgba(29, 33, 42, 0.68)',
    hover: 'rgba(42, 48, 60, 0.76)',
    textPrimary: '#F1F5F9',
    textSecondary: '#94A3B8',
    textMuted: '#64748B',
    accentPrimary: '#CBD5E1',
    accentHover: '#F8FAFC',
    accentSoft: 'rgba(203, 213, 225, 0.14)',
    accentSecondary: '#64748B',
    accentContrast: '#050608',
    rimTop: 'rgba(226, 232, 240, 0.36)',
    rimSide: 'rgba(148, 163, 184, 0.20)',
    rimBottom: 'rgba(71, 85, 105, 0.16)',
    specularGlow: 'rgba(148, 163, 184, 0.18)',
    causticHighlight: 'rgba(100, 116, 139, 0.14)',
    ambientShadow: 'rgba(0, 0, 0, 0.85)',
    elevatedShadow: 'rgba(148, 163, 184, 0.15)',
    waveDeepStart: '#080A0D',
    waveDeepMid: '#13171E',
    waveDeepEnd: '#040507',
    waveMidStart: '#1A1F29',
    waveMidCenter: '#334155',
    waveMidEnd: '#0B0D12',
    waveCrestPrimary: '#CBD5E1',
    waveCrestSecondary: '#64748B',
    orbPrimary: 'rgba(148, 163, 184, 0.18)',
    orbSecondary: 'rgba(71, 85, 105, 0.16)',
    orbTertiary: 'rgba(30, 41, 59, 0.24)',
    chartPrimary: '#CBD5E1',
    chartSecondary: '#94A3B8',
    chartTertiary: '#475569',
  },
  emerald: {
    id: 'emerald',
    name: 'Emerald',
    subtitle: 'Émeraude profond & jade cristallin',
    description: 'Vert minéral noble, jade translucide et reflets cristallins de haute pureté.',
    badge: 'Jade',
    previewSwatches: ['#10B981', '#34D399', '#071712'],
    canvas: '#06110D',
    base: 'rgba(11, 26, 20, 0.73)',
    surface: 'rgba(16, 39, 30, 0.56)',
    elevated: 'rgba(24, 57, 44, 0.64)',
    hover: 'rgba(34, 77, 60, 0.72)',
    textPrimary: '#ECFDF5',
    textSecondary: '#A7F3D0',
    textMuted: '#539678',
    accentPrimary: '#34D399',
    accentHover: '#6EE7B7',
    accentSoft: 'rgba(52, 211, 153, 0.18)',
    accentSecondary: '#10B981',
    accentContrast: '#04120C',
    rimTop: 'rgba(209, 250, 229, 0.45)',
    rimSide: 'rgba(52, 211, 153, 0.26)',
    rimBottom: 'rgba(5, 150, 105, 0.20)',
    specularGlow: 'rgba(110, 231, 183, 0.25)',
    causticHighlight: 'rgba(16, 185, 129, 0.18)',
    ambientShadow: 'rgba(2, 10, 7, 0.75)',
    elevatedShadow: 'rgba(52, 211, 153, 0.21)',
    waveDeepStart: '#081A13',
    waveDeepMid: '#103024',
    waveDeepEnd: '#050F0B',
    waveMidStart: '#154231',
    waveMidCenter: '#059669',
    waveMidEnd: '#0A2118',
    waveCrestPrimary: '#6EE7B7',
    waveCrestSecondary: '#10B981',
    orbPrimary: 'rgba(52, 211, 153, 0.25)',
    orbSecondary: 'rgba(16, 185, 129, 0.19)',
    orbTertiary: 'rgba(6, 95, 70, 0.24)',
    chartPrimary: '#34D399',
    chartSecondary: '#6EE7B7',
    chartTertiary: '#059669',
  },
};

export const LIQUID_GLASS_THEME_LIST: LiquidGlassThemeDefinition[] = Object.values(LIQUID_GLASS_THEMES);

export interface AccentPalette {
  key: AccentPresetKey;
  label: string;
  primary: string;
  hover: string;
  soft: string;
  secondary: string;
  contrast: string;
}

export const ACCENT_PRESETS: Record<Exclude<AccentPresetKey, 'custom'>, AccentPalette> = {
  'nebula-violet': {
    key: 'nebula-violet',
    label: 'Silver Mist',
    primary: LIQUID_GLASS_THEMES['silver-mist'].accentPrimary,
    hover: LIQUID_GLASS_THEMES['silver-mist'].accentHover,
    soft: LIQUID_GLASS_THEMES['silver-mist'].accentSoft,
    secondary: LIQUID_GLASS_THEMES['silver-mist'].accentSecondary,
    contrast: LIQUID_GLASS_THEMES['silver-mist'].accentContrast,
  },
  'electric-blue': {
    key: 'electric-blue',
    label: 'Arctic Cyan',
    primary: LIQUID_GLASS_THEMES['arctic-cyan'].accentPrimary,
    hover: LIQUID_GLASS_THEMES['arctic-cyan'].accentHover,
    soft: LIQUID_GLASS_THEMES['arctic-cyan'].accentSoft,
    secondary: LIQUID_GLASS_THEMES['arctic-cyan'].accentSecondary,
    contrast: LIQUID_GLASS_THEMES['arctic-cyan'].accentContrast,
  },
  'tactical-cyan': {
    key: 'tactical-cyan',
    label: 'Turquoise Abyss',
    primary: LIQUID_GLASS_THEMES['turquoise-abyss'].accentPrimary,
    hover: LIQUID_GLASS_THEMES['turquoise-abyss'].accentHover,
    soft: LIQUID_GLASS_THEMES['turquoise-abyss'].accentSoft,
    secondary: LIQUID_GLASS_THEMES['turquoise-abyss'].accentSecondary,
    contrast: LIQUID_GLASS_THEMES['turquoise-abyss'].accentContrast,
  },
  'system-emerald': {
    key: 'system-emerald',
    label: 'Emerald',
    primary: LIQUID_GLASS_THEMES.emerald.accentPrimary,
    hover: LIQUID_GLASS_THEMES.emerald.accentHover,
    soft: LIQUID_GLASS_THEMES.emerald.accentSoft,
    secondary: LIQUID_GLASS_THEMES.emerald.accentSecondary,
    contrast: LIQUID_GLASS_THEMES.emerald.accentContrast,
  },
  'forge-amber': {
    key: 'forge-amber',
    label: 'Champagne Gold',
    primary: LIQUID_GLASS_THEMES['champagne-gold'].accentPrimary,
    hover: LIQUID_GLASS_THEMES['champagne-gold'].accentHover,
    soft: LIQUID_GLASS_THEMES['champagne-gold'].accentSoft,
    secondary: LIQUID_GLASS_THEMES['champagne-gold'].accentSecondary,
    contrast: LIQUID_GLASS_THEMES['champagne-gold'].accentContrast,
  },
};

export const SURFACE_PRESETS: Record<
  SurfaceThemeKey,
  {
    label: string;
    canvas: string;
    base: string;
    surface: string;
    elevated: string;
    hover: string;
  }
> = {
  abyss: {
    label: 'Silver Mist (#0A0C10)',
    canvas: LIQUID_GLASS_THEMES['silver-mist'].canvas,
    base: LIQUID_GLASS_THEMES['silver-mist'].base,
    surface: LIQUID_GLASS_THEMES['silver-mist'].surface,
    elevated: LIQUID_GLASS_THEMES['silver-mist'].elevated,
    hover: LIQUID_GLASS_THEMES['silver-mist'].hover,
  },
  midnight: {
    label: 'Obsidian (#050608)',
    canvas: LIQUID_GLASS_THEMES.obsidian.canvas,
    base: LIQUID_GLASS_THEMES.obsidian.base,
    surface: LIQUID_GLASS_THEMES.obsidian.surface,
    elevated: LIQUID_GLASS_THEMES.obsidian.elevated,
    hover: LIQUID_GLASS_THEMES.obsidian.hover,
  },
  slate: {
    label: 'Arctic Cyan (#070D14)',
    canvas: LIQUID_GLASS_THEMES['arctic-cyan'].canvas,
    base: LIQUID_GLASS_THEMES['arctic-cyan'].base,
    surface: LIQUID_GLASS_THEMES['arctic-cyan'].surface,
    elevated: LIQUID_GLASS_THEMES['arctic-cyan'].elevated,
    hover: LIQUID_GLASS_THEMES['arctic-cyan'].hover,
  },
};

export const DEFAULT_GLASS_MATERIAL: LiquidGlassMaterialConfig = {
  blurPercent: 55,
  translucencyPercent: 52,
  specularEnabled: true,
  refractionEnabled: true,
  darknessPercent: 42,
  shadowPercent: 52,
  lowPowerMode: false,
};

/** Réglages fins de l'interface, appliqués par-dessus le thème de base. */
export interface UiCustomization {
  accent: string | null;
  canvas: string | null;
  borderColor: string | null;
  borderWidth: number | null;
  radius: number | null;
  spacing: number | null;
  /** Fond animé choisi pour chaque page. Une page absente garde le fond par défaut. */
  backgrounds: Record<string, string> | null;
}

export const DEFAULT_UI_CUSTOMIZATION: UiCustomization = {
  accent: null,
  canvas: null,
  borderColor: null,
  borderWidth: null,
  radius: null,
  spacing: null,
  backgrounds: null,
};

export function hasUiCustomization(customization: UiCustomization): boolean {
  const hasBackgrounds =
    customization.backgrounds !== null &&
    customization.backgrounds !== undefined &&
    Object.keys(customization.backgrounds).length > 0;
  return (
    hasBackgrounds ||
    customization.accent !== null ||
    customization.canvas !== null ||
    customization.borderColor !== null ||
    customization.borderWidth !== null ||
    customization.radius !== null ||
    customization.spacing !== null
  );
}

function parseHexColor(value: string | null | undefined): [number, number, number] | null {
  if (!value) return null;
  const match = /^#([0-9a-f]{6})$/i.exec(value.trim());
  if (!match) return null;
  const numeric = Number.parseInt(match[1], 16);
  return [(numeric >> 16) & 255, (numeric >> 8) & 255, numeric & 255];
}

function rgbHex(channels: number[]): string {
  return `#${channels
    .slice(0, 3)
    .map((channel) => Math.round(Math.max(0, Math.min(255, channel))).toString(16).padStart(2, '0'))
    .join('')}`;
}

function mixHex(color: string, target: string, ratio: number): string {
  const from = parseHexColor(color);
  const to = parseHexColor(target);
  if (!from || !to) return color;
  return rgbHex([
    from[0] + (to[0] - from[0]) * ratio,
    from[1] + (to[1] - from[1]) * ratio,
    from[2] + (to[2] - from[2]) * ratio,
  ]);
}

function rgbaFromHex(color: string, alpha: number): string {
  const rgb = parseHexColor(color);
  return rgb ? `rgba(${rgb.join(', ')}, ${alpha})` : color;
}

function contrastForHex(color: string): string {
  const rgb = parseHexColor(color);
  if (!rgb) return '#0a0c10';
  const [red, green, blue] = rgb.map((channel) => {
    const value = channel / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  const luminance = 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  const withWhite = 1.05 / (luminance + 0.05);
  const withDark = (luminance + 0.05) / 0.053;
  return withDark >= withWhite ? '#0a0c10' : '#ffffff';
}

export function applyLiquidGlassThemeToDom(
  themeId: string,
  material: LiquidGlassMaterialConfig = DEFAULT_GLASS_MATERIAL,
  override?: LiquidGlassThemeDefinition,
  customization: UiCustomization = DEFAULT_UI_CUSTOMIZATION,
): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const theme =
    override ?? LIQUID_GLASS_THEMES[themeId] ?? LIQUID_GLASS_THEMES['neutral-gray'];

  root.setAttribute('data-theme', theme.id);
  root.setAttribute('data-theme-style', theme.style ?? 'glass');
  root.classList.toggle('low-power-glass', Boolean(material.lowPowerMode));
  root.style.setProperty('--font-sans', theme.fontSans ?? LIQUID_GLASS_THEMES['neutral-gray'].fontSans ?? '');
  root.style.setProperty('--font-mono', theme.fontMono ?? LIQUID_GLASS_THEMES['neutral-gray'].fontMono ?? '');
  root.style.setProperty('--radius-card', `${theme.radiusCard ?? 12}px`);
  root.style.setProperty('--radius-control', `${theme.radiusControl ?? 9}px`);
  root.style.setProperty('--spacing-unit', `${theme.spacingUnit ?? 4}px`);
  root.style.setProperty('--shadow-soft', theme.shadowSoft ?? LIQUID_GLASS_THEMES['neutral-gray'].shadowSoft ?? '');
  root.style.setProperty('--shadow-strong', theme.shadowStrong ?? LIQUID_GLASS_THEMES['neutral-gray'].shadowStrong ?? '');
  root.style.setProperty('--theme-transition', `${theme.transitionMs ?? 150}ms`);
  root.style.setProperty('--border-subtle', theme.borderSubtle ?? 'rgba(255,255,255,0.12)');
  root.style.setProperty('--border-strong', theme.borderStrong ?? 'rgba(255,255,255,0.24)');

  // Core surface & text tokens
  root.style.setProperty('--bg-canvas', customization.canvas ?? theme.canvas);
  root.style.setProperty('--bg-base', customization.canvas ? mixHex(customization.canvas, '#ffffff', 0.05) : theme.base);
  root.style.setProperty('--bg-surface', customization.canvas ? mixHex(customization.canvas, '#ffffff', 0.09) : theme.surface);
  root.style.setProperty('--bg-elevated', customization.canvas ? mixHex(customization.canvas, '#ffffff', 0.13) : theme.elevated);
  root.style.setProperty('--bg-hover', customization.canvas ? mixHex(customization.canvas, '#ffffff', 0.18) : theme.hover);

  root.style.setProperty('--text-primary', theme.textPrimary);
  root.style.setProperty('--text-secondary', theme.textSecondary);
  root.style.setProperty('--text-muted', theme.textMuted);

  // Accent tokens
  const accent = customization.accent ?? theme.accentPrimary;
  root.style.setProperty('--accent-primary', accent);
  root.style.setProperty('--accent-hover', customization.accent ? mixHex(customization.accent, '#ffffff', 0.16) : theme.accentHover);
  root.style.setProperty('--accent-soft', customization.accent ? rgbaFromHex(customization.accent, 0.18) : theme.accentSoft);
  root.style.setProperty('--accent-secondary', theme.accentSecondary);
  root.style.setProperty('--accent-secondary-hover', theme.accentHover);
  root.style.setProperty('--accent-contrast', customization.accent ? contrastForHex(customization.accent) : theme.accentContrast);
  const accentRgb = parseHexColor(accent);
  if (accentRgb) root.style.setProperty('--accent-primary-rgb', accentRgb.join(', '));
  else root.style.removeProperty('--accent-primary-rgb');

  // Optical Liquid Glass tokens
  const blurPx = material.lowPowerMode ? 8 : Math.round(6 + (material.blurPercent / 100) * 28);
  const surfaceAlphaScale = (0.35 + ((100 - material.translucencyPercent) / 100) * 0.55).toFixed(2);
  const specularScale = material.specularEnabled ? '1' : '0.25';

  root.style.setProperty('--glass-blur', `${blurPx}px`);
  root.style.setProperty('--glass-blur-heavy', `${Math.round(blurPx * 1.35)}px`);
  root.style.setProperty('--glass-blur-light', `${Math.max(6, Math.round(blurPx * 0.65))}px`);
  root.style.setProperty('--glass-alpha-scale', surfaceAlphaScale);
  root.style.setProperty('--glass-specular-scale', specularScale);

  root.style.setProperty('--theme-rim-top', material.specularEnabled ? theme.rimTop : 'rgba(255,255,255,0.12)');
  root.style.setProperty('--theme-rim-side', material.specularEnabled ? theme.rimSide : 'rgba(255,255,255,0.08)');
  root.style.setProperty('--theme-rim-bottom', theme.rimBottom);
  root.style.setProperty('--theme-specular-glow', material.specularEnabled ? theme.specularGlow : 'transparent');
  root.style.setProperty('--theme-caustic-highlight', material.refractionEnabled ? theme.causticHighlight : 'transparent');
  root.style.setProperty('--theme-ambient-shadow', theme.ambientShadow);
  root.style.setProperty('--theme-elevated-shadow', theme.elevatedShadow);

  // Background wave & halo tokens
  root.style.setProperty('--wave-deep-start', theme.waveDeepStart);
  root.style.setProperty('--wave-deep-mid', theme.waveDeepMid);
  root.style.setProperty('--wave-deep-end', theme.waveDeepEnd);
  root.style.setProperty('--wave-mid-start', theme.waveMidStart);
  root.style.setProperty('--wave-mid-center', theme.waveMidCenter);
  root.style.setProperty('--wave-mid-end', theme.waveMidEnd);
  root.style.setProperty('--wave-crest-primary', theme.waveCrestPrimary);
  root.style.setProperty('--wave-crest-secondary', theme.waveCrestSecondary);
  root.style.setProperty('--orb-primary', theme.orbPrimary);
  root.style.setProperty('--orb-secondary', theme.orbSecondary);
  root.style.setProperty('--orb-tertiary', theme.orbTertiary);

  // Charts
  root.style.setProperty('--chart-primary', theme.chartPrimary);
  root.style.setProperty('--chart-secondary', theme.chartSecondary);
  root.style.setProperty('--chart-tertiary', theme.chartTertiary);

  // Personnalisation des bordures, arrondis et espacements
  if (customization.borderColor) {
    root.style.setProperty('--ui-border-color', customization.borderColor);
  } else {
    root.style.removeProperty('--ui-border-color');
  }
  if (customization.borderWidth !== null) {
    root.style.setProperty('--ui-border-width', `${customization.borderWidth}px`);
  } else {
    root.style.removeProperty('--ui-border-width');
  }
  if (customization.borderColor || customization.borderWidth !== null) {
    root.setAttribute('data-ui-border', 'true');
  } else {
    root.removeAttribute('data-ui-border');
  }

  if (customization.radius !== null) {
    root.style.setProperty('--ui-radius', `${customization.radius}px`);
    root.setAttribute('data-ui-radius', 'true');
  } else {
    root.style.removeProperty('--ui-radius');
    root.removeAttribute('data-ui-radius');
  }

  if (customization.spacing !== null) {
    root.style.setProperty('--spacing', `${customization.spacing}px`);
  } else {
    root.style.removeProperty('--spacing');
  }
}

// Legacy helper kept for backward compatibility
export function applyThemeCssVariables(
  accentPreset: AccentPresetKey,
  _surfacePreset: SurfaceThemeKey,
  _customHex: string,
): void {
  const map: Record<AccentPresetKey, LiquidGlassThemeId> = {
    'nebula-violet': 'silver-mist',
    'electric-blue': 'arctic-cyan',
    'tactical-cyan': 'turquoise-abyss',
    'system-emerald': 'emerald',
    'forge-amber': 'champagne-gold',
    custom: 'amethyst',
  };
  applyLiquidGlassThemeToDom(map[accentPreset] ?? 'silver-mist', DEFAULT_GLASS_MATERIAL);
}

export function serverThemeToDefinition(theme: AppearanceThemeDto): LiquidGlassThemeDefinition {
  const t = theme.tokens;
  return {
    id: theme.id,
    style: theme.style,
    name: theme.name,
    subtitle: theme.description.slice(0, 90),
    description: theme.description,
    badge: theme.recommended ? 'Recommandé' : theme.style === 'neutral' ? 'Neutre' : 'Liquid Glass',
    previewSwatches: [t.accentPrimary, t.elevated, t.canvas],
    canvas: t.canvas,
    base: t.base,
    surface: t.surface,
    elevated: t.elevated,
    hover: t.hover,
    textPrimary: t.textPrimary,
    textSecondary: t.textSecondary,
    textMuted: t.textMuted,
    accentPrimary: t.accentPrimary,
    accentHover: t.accentHover,
    accentSoft: t.accentSoft,
    accentSecondary: t.accentSecondary,
    accentContrast: t.accentContrast,
    rimTop: t.rimTop,
    rimSide: t.rimSide,
    rimBottom: t.rimBottom,
    specularGlow: t.specularGlow,
    causticHighlight: t.causticHighlight,
    ambientShadow: t.ambientShadow,
    elevatedShadow: t.elevatedShadow,
    waveDeepStart: t.waveDeepStart,
    waveDeepMid: t.waveDeepMid,
    waveDeepEnd: t.waveDeepEnd,
    waveMidStart: t.waveMidStart,
    waveMidCenter: t.waveMidCenter,
    waveMidEnd: t.waveMidEnd,
    waveCrestPrimary: t.waveCrestPrimary,
    waveCrestSecondary: t.waveCrestSecondary,
    orbPrimary: t.orbPrimary,
    orbSecondary: t.orbSecondary,
    orbTertiary: t.orbTertiary,
    chartPrimary: t.chartPrimary,
    chartSecondary: t.chartSecondary,
    chartTertiary: t.chartTertiary,
    borderSubtle: t.borderSubtle,
    borderStrong: t.borderStrong,
    fontSans: t.fontSans,
    fontMono: t.fontMono,
    radiusCard: t.radiusCard,
    radiusControl: t.radiusControl,
    spacingUnit: t.spacingUnit,
    shadowSoft: t.shadowSoft,
    shadowStrong: t.shadowStrong,
    transitionMs: t.transitionMs,
  };
}

interface ThemeState {
  themeId: string;
  activeTheme: LiquidGlassThemeDefinition;
  availableThemes: LiquidGlassThemeDefinition[];
  appearanceSettings: AppearanceSettingsDto | null;
  themeLocked: boolean;
  themeLockReason: string | null;
  siteSettings: AppearancePayloadDto['site'] | null;
  effectiveModules: EffectiveModuleDto[];
  preferences: UserPreferencesDto | null;
  glassMaterial: LiquidGlassMaterialConfig;
  accentPreset: AccentPresetKey;
  surfacePreset: SurfaceThemeKey;
  customAccentHex: string;
  customization: UiCustomization;
  hasCustomization: boolean;
  sidebarCollapsed: boolean;
  installRoot: string;
  loadAppearance: () => Promise<AppearancePayloadDto | null>;
  selectTheme: (themeId: string) => Promise<void>;
  setThemeId: (themeId: string) => void;
  applyThemeSelection: (themeId: string, customization: UiCustomization) => void;
  setCustomization: (customization: UiCustomization) => void;
  setGlassMaterial: (partial: Partial<LiquidGlassMaterialConfig>) => void;
  resetGlassMaterial: () => void;
  setAccentPreset: (preset: AccentPresetKey) => void;
  setSurfacePreset: (preset: SurfaceThemeKey) => void;
  setCustomAccentHex: (hex: string) => void;
  customizeUi: (partial: Partial<UiCustomization>) => void;
  resetCustomization: () => void;
  toggleSidebar: () => void;
  setSidebarCollapsed: (collapsed: boolean) => void;
  setInstallRoot: (path: string) => void;
  syncCssVariables: () => void;
}

export const useThemeStore = create<ThemeState>()(
  persist(
    (set, get) => ({
      themeId: 'neutral-gray',
      activeTheme: LIQUID_GLASS_THEMES['neutral-gray'],
      availableThemes: LIQUID_GLASS_THEME_LIST,
      appearanceSettings: null,
      themeLocked: false,
      themeLockReason: null,
      siteSettings: null,
      effectiveModules: [],
      preferences: null,
      glassMaterial: DEFAULT_GLASS_MATERIAL,
      accentPreset: 'nebula-violet',
      surfacePreset: 'abyss',
      customAccentHex: '#D7DBE0',
      customization: DEFAULT_UI_CUSTOMIZATION,
      hasCustomization: false,
      sidebarCollapsed: false,
      installRoot: '',

      loadAppearance: async () => {
        // Launcher personnel : l'apparence vient du thème local et de Zustand,
        // plus d'un contrôleur communautaire. On réapplique les variables CSS.
        const { themeId, glassMaterial, activeTheme, customization } = get();
        applyLiquidGlassThemeToDom(themeId, glassMaterial, activeTheme, customization);
        return null;
      },

      selectTheme: async (themeId) => {
        if (get().themeLocked) return;
        const next = get().availableThemes.find((theme) => theme.id === themeId);
        if (!next) return;
        set({
          themeId: next.id,
          activeTheme: next,
          customAccentHex: next.accentPrimary,
          customization: DEFAULT_UI_CUSTOMIZATION,
          hasCustomization: false,
        });
        applyLiquidGlassThemeToDom(next.id, get().glassMaterial, next, DEFAULT_UI_CUSTOMIZATION);
      },

      setThemeId: (themeId) => {
        const theme = LIQUID_GLASS_THEMES[themeId] ?? LIQUID_GLASS_THEMES['neutral-gray'];
        set({
          themeId: theme.id,
          activeTheme: theme,
          customAccentHex: theme.accentPrimary,
          customization: DEFAULT_UI_CUSTOMIZATION,
          hasCustomization: false,
        });
        applyLiquidGlassThemeToDom(theme.id, get().glassMaterial, theme, DEFAULT_UI_CUSTOMIZATION);
      },

      applyThemeSelection: (themeId, customization) => {
        const next =
          get().availableThemes.find((theme) => theme.id === themeId) ??
          LIQUID_GLASS_THEMES[themeId] ??
          LIQUID_GLASS_THEMES['neutral-gray'];
        set({
          themeId: next.id,
          activeTheme: next,
          customAccentHex: customization.accent ?? next.accentPrimary,
          customization,
          hasCustomization: hasUiCustomization(customization),
        });
        applyLiquidGlassThemeToDom(next.id, get().glassMaterial, next, customization);
      },

      setCustomization: (customization) => {
        set({ customization, hasCustomization: hasUiCustomization(customization) });
        applyLiquidGlassThemeToDom(get().themeId, get().glassMaterial, get().activeTheme, customization);
      },

      setGlassMaterial: (partial) => {
        const next = { ...get().glassMaterial, ...partial };
        set({ glassMaterial: next });
        applyLiquidGlassThemeToDom(get().themeId, next, get().activeTheme, get().customization);
      },

      resetGlassMaterial: () => {
        set({ glassMaterial: DEFAULT_GLASS_MATERIAL });
        applyLiquidGlassThemeToDom(get().themeId, DEFAULT_GLASS_MATERIAL, get().activeTheme, get().customization);
      },

      setAccentPreset: (accentPreset) => {
        const presetToTheme: Record<AccentPresetKey, LiquidGlassThemeId> = {
          'nebula-violet': 'silver-mist',
          'electric-blue': 'arctic-cyan',
          'tactical-cyan': 'turquoise-abyss',
          'system-emerald': 'emerald',
          'forge-amber': 'champagne-gold',
          custom: 'amethyst',
        };
        const nextThemeId = presetToTheme[accentPreset] ?? 'silver-mist';
        set({ accentPreset, themeId: nextThemeId, activeTheme: LIQUID_GLASS_THEMES[nextThemeId] });
        applyLiquidGlassThemeToDom(nextThemeId, get().glassMaterial, LIQUID_GLASS_THEMES[nextThemeId]);
      },

      setSurfacePreset: (surfacePreset) => {
        const surfaceToTheme: Record<SurfaceThemeKey, LiquidGlassThemeId> = {
          abyss: 'silver-mist',
          midnight: 'obsidian',
          slate: 'arctic-cyan',
        };
        const nextThemeId = surfaceToTheme[surfacePreset] ?? get().themeId;
        const nextTheme = LIQUID_GLASS_THEMES[nextThemeId] ?? get().activeTheme;
        set({ surfacePreset, themeId: nextThemeId, activeTheme: nextTheme });
        applyLiquidGlassThemeToDom(nextThemeId, get().glassMaterial, nextTheme);
      },

      setCustomAccentHex: (customAccentHex) => {
        set({ customAccentHex, accentPreset: 'custom' });
        applyLiquidGlassThemeToDom(get().themeId, get().glassMaterial, get().activeTheme, get().customization);
      },

      customizeUi: (partial) => {
        const customization = { ...get().customization, ...partial };
        set({ customization, hasCustomization: hasUiCustomization(customization) });
        applyLiquidGlassThemeToDom(get().themeId, get().glassMaterial, get().activeTheme, customization);
      },

      resetCustomization: () => {
        set({ customization: DEFAULT_UI_CUSTOMIZATION, hasCustomization: false });
        applyLiquidGlassThemeToDom(get().themeId, get().glassMaterial, get().activeTheme, DEFAULT_UI_CUSTOMIZATION);
      },

      toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
      setSidebarCollapsed: (sidebarCollapsed) => set({ sidebarCollapsed }),
      setInstallRoot: (installRoot) => set({ installRoot }),

      syncCssVariables: () => {
        const { themeId, glassMaterial, activeTheme, customization } = get();
        applyLiquidGlassThemeToDom(themeId, glassMaterial, activeTheme, customization);
      },
    }),
    {
      name: 'gamelauncher-theme-liquid-glass-v3',
      version: 1,
      migrate: (persisted) => persisted as ThemeState,
      merge: (persisted, current) => {
        const raw = persisted as Partial<ThemeState> | undefined;
        if (!raw || typeof raw !== 'object') return current;
        const themeId =
          typeof raw.themeId === 'string' && LIQUID_GLASS_THEMES[raw.themeId]
            ? raw.themeId
            : current.themeId;
        const customization = {
          ...DEFAULT_UI_CUSTOMIZATION,
          ...(raw.customization && typeof raw.customization === 'object'
            ? raw.customization
            : {}),
        };
        const glassMaterial = {
          ...DEFAULT_GLASS_MATERIAL,
          ...(raw.glassMaterial && typeof raw.glassMaterial === 'object'
            ? raw.glassMaterial
            : {}),
        };
        return {
          ...current,
          themeId,
          activeTheme: LIQUID_GLASS_THEMES[themeId] ?? current.activeTheme,
          glassMaterial,
          accentPreset:
            typeof raw.accentPreset === 'string' ? raw.accentPreset : current.accentPreset,
          surfacePreset:
            typeof raw.surfacePreset === 'string' ? raw.surfacePreset : current.surfacePreset,
          customAccentHex:
            typeof raw.customAccentHex === 'string'
              ? raw.customAccentHex
              : current.customAccentHex,
          customization,
          hasCustomization: hasUiCustomization(customization),
          sidebarCollapsed:
            typeof raw.sidebarCollapsed === 'boolean'
              ? raw.sidebarCollapsed
              : current.sidebarCollapsed,
          installRoot:
            typeof raw.installRoot === 'string' ? raw.installRoot : current.installRoot,
        };
      },
      onRehydrateStorage: () => (state) => {
        if (state) {
          applyLiquidGlassThemeToDom(
            state.themeId ?? 'neutral-gray',
            state.glassMaterial ?? DEFAULT_GLASS_MATERIAL,
            state.activeTheme ?? LIQUID_GLASS_THEMES['neutral-gray'],
            state.customization ?? DEFAULT_UI_CUSTOMIZATION,
          );
        }
      },
    },
  ),
);
