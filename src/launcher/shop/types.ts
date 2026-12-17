import type { AnimationLevel, IconStyle } from '@/launcher/themes/types';
import { isPlainObject } from '@/launcher/presets/schema';

export const SHOP_STORAGE_KEY = 'gl.launcher.shop.v1';
export const SHOP_NAME_MAX = 80;
export const SHOP_DESCRIPTION_MAX = 600;
export const SHOP_AUTHOR_MAX = 60;
export const SHOP_DEPENDENCIES_MAX = 12;
export const SHOP_PAYLOAD_MAX_BYTES = 64 * 1024;
export const SHOP_MAX_LISTINGS = 100;
export const SHOP_MAX_REPORTS = 20;
export const SHOP_REPORT_THRESHOLD = 2;
export const SHOP_MIN_LAUNCHER = '1.8.0';
export const SHOP_VERSION_PATTERN = /^\d+\.\d+\.\d+$/;

export const SHOP_CATEGORIES = [
  { id: 'themes', label: 'Thèmes', description: 'Palettes, formes et ambiances complètes.' },
  { id: 'presets', label: 'Presets complets', description: 'Configurations exportables du launcher.' },
  { id: 'widgets', label: 'Widgets', description: 'Widgets communautaires isolés dans leur bac à sable.' },
  { id: 'backgrounds', label: 'Fonds d’écran', description: 'Fonds animés appliqués aux pages choisies.' },
  { id: 'icon-packs', label: 'Packs d’icônes', description: 'Styles d’icônes fins, marqués ou minimales.' },
  { id: 'animations', label: 'Animations', description: 'Niveaux d’animation complets, discrets ou coupés.' },
  { id: 'mobile', label: 'Personnalisation mobile', description: 'Raccourcis du panneau mobile.' },
  { id: 'work-profiles', label: 'Profils de travail', description: 'Configurations de profils d’usage.' },
  { id: 'community-packs', label: 'Packs communautaires', description: 'Assemblages de plusieurs personnalisations.' },
] as const;

export type ShopCategory = (typeof SHOP_CATEGORIES)[number]['id'];

export const SHOP_CATEGORY_IDS = new Set<string>(SHOP_CATEGORIES.map((category) => category.id));

export function isShopCategory(value: unknown): value is ShopCategory {
  return typeof value === 'string' && SHOP_CATEGORY_IDS.has(value);
}

export function shopCategoryLabel(category: ShopCategory): string {
  return SHOP_CATEGORIES.find((entry) => entry.id === category)?.label ?? category;
}

export type ShopListingStatus = 'published' | 'pending' | 'rejected' | 'hidden';

const SHOP_STATUSES = new Set<string>(['published', 'pending', 'rejected', 'hidden']);

export interface ShopListing {
  id: string;
  kind: ShopCategory;
  name: string;
  author: string;
  description: string;
  images: string[];
  version: string;
  publishedAt: string;
  updatedAt: string;
  category: ShopCategory;
  dependencies: string[];
  compatibility: { minLauncher: string; platforms: string[] };
  status: ShopListingStatus;
  price: 0;
  payload: Record<string, unknown>;
  moderationReason?: string;
}

export interface ShopPublishInput {
  kind: ShopCategory;
  name: string;
  author?: string;
  description: string;
  version: string;
  payload: Record<string, unknown>;
  dependencies?: string[];
}

export interface ShopRating {
  rating: number;
  comment: string;
  at: string;
}

export interface ShopReport {
  id: string;
  account: string;
  reason: string;
  at: string;
}

export interface ShopInstallation {
  listingId: string;
  version: string;
  installedAt: string;
}

export interface ShopIconPackRef {
  listingId: string;
  iconStyle: IconStyle;
}

export interface ShopAnimationPackRef {
  listingId: string;
  level: AnimationLevel;
}

export function isValidShopVersion(value: unknown): value is string {
  return typeof value === 'string' && SHOP_VERSION_PATTERN.test(value.trim());
}

export function ratingSummary(entries: Record<string, ShopRating> | undefined): {
  count: number;
  average: number;
} {
  const values = Object.values(entries ?? {});
  if (values.length === 0) return { count: 0, average: 0 };
  const total = values.reduce((sum, entry) => sum + entry.rating, 0);
  return { count: values.length, average: Math.round((total / values.length) * 10) / 10 };
}

/** Revalide une publication relue depuis le stockage local. */
export function normalizeShopListing(raw: unknown): ShopListing | null {
  if (!isPlainObject(raw)) return null;
  const id = typeof raw.id === 'string' ? raw.id.trim().slice(0, 80) : '';
  if (!id) return null;
  if (!isShopCategory(raw.kind)) return null;
  const name = typeof raw.name === 'string' ? raw.name.trim().slice(0, SHOP_NAME_MAX) : '';
  if (!name) return null;
  const author =
    (typeof raw.author === 'string' && raw.author.trim().slice(0, SHOP_AUTHOR_MAX)) || 'Anonyme';
  const description =
    typeof raw.description === 'string' ? raw.description.slice(0, SHOP_DESCRIPTION_MAX) : '';
  const version = isValidShopVersion(raw.version) ? raw.version.trim() : '1.0.0';
  const now = new Date(0).toISOString();
  const publishedAt = typeof raw.publishedAt === 'string' ? raw.publishedAt : now;
  const updatedAt = typeof raw.updatedAt === 'string' ? raw.updatedAt : publishedAt;
  const images = Array.isArray(raw.images)
    ? raw.images.filter((image): image is string => typeof image === 'string' && image.length > 0).slice(0, 3)
    : [];
  const dependencies = Array.isArray(raw.dependencies)
    ? raw.dependencies
        .filter((entry): entry is string => typeof entry === 'string' && entry.trim().length > 0)
        .map((entry) => entry.trim().slice(0, 80))
        .slice(0, SHOP_DEPENDENCIES_MAX)
    : [];
  const status = typeof raw.status === 'string' && SHOP_STATUSES.has(raw.status)
    ? (raw.status as ShopListingStatus)
    : 'published';
  const payload = isPlainObject(raw.payload) ? raw.payload : null;
  if (!payload) return null;
  const compatibilityRaw = isPlainObject(raw.compatibility) ? raw.compatibility : {};
  const platforms = Array.isArray(compatibilityRaw.platforms)
    ? compatibilityRaw.platforms.filter((entry): entry is string => typeof entry === 'string')
    : ['desktop', 'mobile'];
  return {
    id,
    kind: raw.kind,
    name,
    author,
    description,
    images,
    version,
    publishedAt,
    updatedAt,
    category: isShopCategory(raw.category) ? raw.category : raw.kind,
    dependencies,
    compatibility: {
      minLauncher:
        typeof compatibilityRaw.minLauncher === 'string' ? compatibilityRaw.minLauncher : SHOP_MIN_LAUNCHER,
      platforms,
    },
    status,
    price: 0,
    payload,
    moderationReason:
      typeof raw.moderationReason === 'string' ? raw.moderationReason.slice(0, 200) : undefined,
  };
}
