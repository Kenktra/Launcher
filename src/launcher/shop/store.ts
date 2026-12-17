import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { isPlainObject } from '@/launcher/presets/schema';
import type { AnimationLevel, IconStyle } from '@/launcher/themes/types';
import { useOwnThemeStore } from '@/launcher/themes/store';
import {
  SHOP_AUTHOR_MAX,
  SHOP_DEPENDENCIES_MAX,
  SHOP_DESCRIPTION_MAX,
  SHOP_MAX_LISTINGS,
  SHOP_MAX_REPORTS,
  SHOP_MIN_LAUNCHER,
  SHOP_NAME_MAX,
  SHOP_REPORT_THRESHOLD,
  SHOP_STORAGE_KEY,
  isShopCategory,
  isValidShopVersion,
  normalizeShopListing,
  type ShopAnimationPackRef,
  type ShopCategory,
  type ShopIconPackRef,
  type ShopInstallation,
  type ShopListing,
  type ShopListingStatus,
  type ShopPublishInput,
  type ShopRating,
  type ShopReport,
} from './types';
import { validateShopPayload } from './validation';
import { buildShopPreviewDataUrl } from './preview';
import { installShopListing, type ShopInstallResult } from './installers';

export interface ShopActor {
  pseudo: string;
  isAdmin?: boolean;
}

export interface ShopPublishResult {
  ok: boolean;
  id?: string;
  error?: string;
  updated?: boolean;
}

interface ShopStoreState {
  listings: ShopListing[];
  favorites: Record<string, string[]>;
  ratings: Record<string, Record<string, ShopRating>>;
  reports: Record<string, ShopReport[]>;
  installations: Record<string, ShopInstallation[]>;
  activeIconPack: ShopIconPackRef | null;
  activeAnimationPack: ShopAnimationPackRef | null;
  publish: (input: ShopPublishInput, actor: ShopActor) => ShopPublishResult;
  moderate: (
    listingId: string,
    status: Extract<ShopListingStatus, 'published' | 'rejected' | 'hidden'>,
    isAdmin: boolean,
    reason?: string,
  ) => boolean;
  removeListing: (listingId: string, actor: ShopActor) => boolean;
  toggleFavorite: (listingId: string, account: string) => boolean;
  isFavorite: (listingId: string, account: string) => boolean;
  rateListing: (listingId: string, account: string, rating: number, comment?: string) => boolean;
  reportListing: (
    listingId: string,
    account: string,
    reason: string,
  ) => { ok: boolean; error?: string };
  installListing: (listingId: string, account: string) => ShopInstallResult;
  setActiveIconPack: (pack: ShopIconPackRef | null) => void;
  setActiveAnimationPack: (pack: ShopAnimationPackRef | null) => void;
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function cleanAccount(account: string | undefined): string {
  return (account ?? '').trim().slice(0, 60) || 'local';
}

/** Réapplique les packs d'icônes/animations installés si aucun thème personnel n'est actif. */
export function applyShopPacksToDom(): void {
  if (typeof document === 'undefined') return;
  if (useOwnThemeStore.getState().activeThemeId) return;
  const state = useShopStore.getState();
  const root = document.documentElement;
  if (state.activeIconPack) root.setAttribute('data-theme-icons', state.activeIconPack.iconStyle);
  else root.removeAttribute('data-theme-icons');
  if (state.activeAnimationPack) {
    root.setAttribute('data-theme-animation', state.activeAnimationPack.level);
  } else {
    root.removeAttribute('data-theme-animation');
  }
}

export const useShopStore = create<ShopStoreState>()(
  persist(
    (set, get) => {
      const installContext = {
        setActiveIconPack: (pack: ShopIconPackRef | null) => set({ activeIconPack: pack }),
        setActiveAnimationPack: (pack: ShopAnimationPackRef | null) =>
          set({ activeAnimationPack: pack }),
      };
      return {
        listings: [],
        favorites: {},
        ratings: {},
        reports: {},
        installations: {},
        activeIconPack: null,
        activeAnimationPack: null,

        publish: (input, actor) => {
          const kind = input.kind;
          if (!isShopCategory(kind)) return { ok: false, error: 'Catégorie inconnue.' };
          const name = (input.name ?? '').trim().slice(0, SHOP_NAME_MAX);
          if (!name) return { ok: false, error: 'Le nom de la publication est obligatoire.' };
          const author =
            (actor.pseudo ?? '').trim().slice(0, SHOP_AUTHOR_MAX) ||
            (input.author ?? '').trim().slice(0, SHOP_AUTHOR_MAX) ||
            'Anonyme';
          if (author.length > SHOP_AUTHOR_MAX) return { ok: false, error: 'Nom d’auteur trop long.' };
          const description = (input.description ?? '').trim().slice(0, SHOP_DESCRIPTION_MAX);
          const version = typeof input.version === 'string' ? input.version.trim() : '';
          if (!isValidShopVersion(version)) {
            return { ok: false, error: 'Version invalide (format x.y.z attendu).' };
          }
          const dependencies = Array.isArray(input.dependencies)
            ? Array.from(
                new Set(
                  input.dependencies
                    .filter((entry): entry is string => typeof entry === 'string')
                    .map((entry) => entry.trim().slice(0, 80))
                    .filter(Boolean),
                ),
              ).slice(0, SHOP_DEPENDENCIES_MAX)
            : [];
          const checked = validateShopPayload(kind, input.payload);
          if (!checked.ok || !checked.payload) {
            return { ok: false, error: checked.error ?? 'Contenu invalide.' };
          }
          const payload = checked.payload;
          // Validation de l'installateur quand il existe (ex. profil de travail).
          const now = new Date().toISOString();
          const images = [buildShopPreviewDataUrl(kind, payload, name)];
          const listings = get().listings;
          const existing = listings.find(
            (listing) =>
              listing.kind === kind &&
              listing.name.toLowerCase() === name.toLowerCase() &&
              listing.author.toLowerCase() === author.toLowerCase(),
          );
          if (existing) {
            const updated: ShopListing = {
              ...existing,
              name,
              description,
              images,
              version,
              updatedAt: now,
              dependencies,
              payload,
              // Une mise à jour par l'auteur ne contourne jamais la modération :
              // le statut (pending/rejected/hidden) et les signalements sont conservés.
              status: existing.status,
              moderationReason: existing.moderationReason,
              compatibility: { ...existing.compatibility, minLauncher: SHOP_MIN_LAUNCHER },
            };
            set({
              listings: listings.map((listing) => (listing.id === existing.id ? updated : listing)),
            });
            return { ok: true, id: updated.id, updated: true };
          }
          if (listings.length >= SHOP_MAX_LISTINGS) {
            return { ok: false, error: `Limite de ${SHOP_MAX_LISTINGS} publications atteinte.` };
          }
          const id = makeId('shop');
          const listing: ShopListing = {
            id,
            kind,
            name,
            author,
            description,
            images,
            version,
            publishedAt: now,
            updatedAt: now,
            category: kind,
            dependencies,
            compatibility: { minLauncher: SHOP_MIN_LAUNCHER, platforms: ['desktop', 'mobile'] },
            status: 'published',
            price: 0,
            payload,
          };
          set({ listings: [...listings, listing] });
          return { ok: true, id, updated: false };
        },

        moderate: (listingId, status, isAdmin, reason) => {
          if (!isAdmin) return false;
          if (!['published', 'rejected', 'hidden'].includes(status)) return false;
          const listing = get().listings.find((entry) => entry.id === listingId);
          if (!listing) return false;
          const nextReports = { ...get().reports };
          if (status === 'published') delete nextReports[listingId];
          set({
            listings: get().listings.map((entry) =>
              entry.id === listingId
                ? {
                    ...entry,
                    status,
                    moderationReason:
                      status === 'published'
                        ? undefined
                        : (reason ?? '').trim().slice(0, 200) || 'Décision de modération.',
                  }
                : entry,
            ),
            reports: nextReports,
          });
          return true;
        },

        removeListing: (listingId, actor) => {
          const listing = get().listings.find((entry) => entry.id === listingId);
          if (!listing) return false;
          const allowed =
            Boolean(actor.isAdmin) ||
            (Boolean(actor.pseudo) &&
              listing.author.toLowerCase() === actor.pseudo.trim().toLowerCase());
          if (!allowed) return false;
          const nextReports = { ...get().reports };
          delete nextReports[listingId];
          const activeIconPack =
            get().activeIconPack?.listingId === listingId ? null : get().activeIconPack;
          const activeAnimationPack =
            get().activeAnimationPack?.listingId === listingId ? null : get().activeAnimationPack;
          set({
            listings: get().listings.filter((entry) => entry.id !== listingId),
            reports: nextReports,
            activeIconPack,
            activeAnimationPack,
          });
          return true;
        },

        toggleFavorite: (listingId, account) => {
          const key = cleanAccount(account);
          if (!get().listings.some((entry) => entry.id === listingId)) return false;
          const current = get().favorites[key] ?? [];
          const next = current.includes(listingId)
            ? current.filter((id) => id !== listingId)
            : [...current, listingId];
          set({ favorites: { ...get().favorites, [key]: next } });
          return next.includes(listingId);
        },

        isFavorite: (listingId, account) =>
          (get().favorites[cleanAccount(account)] ?? []).includes(listingId),

        rateListing: (listingId, account, rating, comment = '') => {
          const key = cleanAccount(account);
          if (!get().listings.some((entry) => entry.id === listingId)) return false;
          if (!Number.isInteger(rating) || rating < 1 || rating > 5) return false;
          const entry: ShopRating = {
            rating,
            comment: comment.trim().slice(0, 200),
            at: new Date().toISOString(),
          };
          set({
            ratings: {
              ...get().ratings,
              [listingId]: { ...(get().ratings[listingId] ?? {}), [key]: entry },
            },
          });
          return true;
        },

        reportListing: (listingId, account, reason) => {
          const key = cleanAccount(account);
          const listing = get().listings.find((entry) => entry.id === listingId);
          if (!listing) return { ok: false, error: 'Publication introuvable.' };
          const cleanReason = reason.trim().slice(0, 300);
          if (!cleanReason) return { ok: false, error: 'Indique le motif du signalement.' };
          const existing = get().reports[listingId] ?? [];
          if (existing.some((report) => report.account === key)) {
            return { ok: false, error: 'Tu as déjà signalé cette publication.' };
          }
          if (existing.length >= SHOP_MAX_REPORTS) {
            return { ok: false, error: 'Trop de signalements pour cette publication.' };
          }
          const reports = [
            ...existing,
            { id: makeId('report'), account: key, reason: cleanReason, at: new Date().toISOString() },
          ];
          const uniqueAccounts = new Set(reports.map((report) => report.account)).size;
          const shouldHold = uniqueAccounts >= SHOP_REPORT_THRESHOLD && listing.status === 'published';
          set({
            reports: { ...get().reports, [listingId]: reports },
            listings: shouldHold
              ? get().listings.map((entry) =>
                  entry.id === listingId
                    ? {
                        ...entry,
                        status: 'pending' as const,
                        moderationReason: 'Signalements multiples à vérifier.',
                      }
                    : entry,
                )
              : get().listings,
          });
          return { ok: true };
        },

        installListing: (listingId, account) => {
          const listing = get().listings.find((entry) => entry.id === listingId);
          if (!listing) return { ok: false, error: 'Publication introuvable.' };
          const result = installShopListing(listing, installContext);
          if (!result.ok) return result;
          const key = cleanAccount(account);
          const current = get().installations[key] ?? [];
          const record: ShopInstallation = {
            listingId,
            version: listing.version,
            installedAt: new Date().toISOString(),
          };
          set({
            installations: {
              ...get().installations,
              [key]: [...current.filter((entry) => entry.listingId !== listingId), record],
            },
          });
          return result;
        },

        setActiveIconPack: (pack) => set({ activeIconPack: pack }),
        setActiveAnimationPack: (pack) => set({ activeAnimationPack: pack }),
      };
    },
    {
      name: SHOP_STORAGE_KEY,
      version: 1,
      partialize: (state) => ({
        listings: state.listings,
        favorites: state.favorites,
        ratings: state.ratings,
        reports: state.reports,
        installations: state.installations,
        activeIconPack: state.activeIconPack,
        activeAnimationPack: state.activeAnimationPack,
      }),
      merge: (persisted, current) => {
        const raw = isPlainObject(persisted) ? persisted : {};
        const listings: ShopListing[] = [];
        const seen = new Set<string>();
        if (Array.isArray(raw.listings)) {
          for (const entry of raw.listings) {
            const listing = normalizeShopListing(entry);
            if (!listing || seen.has(listing.id)) continue;
            seen.add(listing.id);
            listings.push(listing);
            if (listings.length >= SHOP_MAX_LISTINGS) break;
          }
        }
        const validIds = new Set(listings.map((listing) => listing.id));
        const favorites: Record<string, string[]> = {};
        if (isPlainObject(raw.favorites)) {
          for (const [account, ids] of Object.entries(raw.favorites)) {
            if (!Array.isArray(ids)) continue;
            const clean = ids.filter((id): id is string => typeof id === 'string' && validIds.has(id));
            if (clean.length > 0) favorites[account.slice(0, 60)] = clean;
          }
        }
        const ratings: Record<string, Record<string, ShopRating>> = {};
        if (isPlainObject(raw.ratings)) {
          for (const [listingId, entries] of Object.entries(raw.ratings)) {
            if (!validIds.has(listingId) || !isPlainObject(entries)) continue;
            const clean: Record<string, ShopRating> = {};
            for (const [account, value] of Object.entries(entries)) {
              if (!isPlainObject(value)) continue;
              const rating = typeof value.rating === 'number' && Number.isInteger(value.rating)
                ? Math.min(5, Math.max(1, value.rating))
                : 0;
              if (rating === 0) continue;
              clean[account.slice(0, 60)] = {
                rating,
                comment: typeof value.comment === 'string' ? value.comment.slice(0, 200) : '',
                at: typeof value.at === 'string' ? value.at : new Date(0).toISOString(),
              };
            }
            if (Object.keys(clean).length > 0) ratings[listingId] = clean;
          }
        }
        const reports: Record<string, ShopReport[]> = {};
        if (isPlainObject(raw.reports)) {
          for (const [listingId, entries] of Object.entries(raw.reports)) {
            if (!validIds.has(listingId) || !Array.isArray(entries)) continue;
            const clean = entries
              .filter((entry): entry is ShopReport => isPlainObject(entry) && typeof entry.reason === 'string')
              .slice(0, SHOP_MAX_REPORTS);
            if (clean.length > 0) reports[listingId] = clean;
          }
        }
        const installations: Record<string, ShopInstallation[]> = {};
        if (isPlainObject(raw.installations)) {
          for (const [account, entries] of Object.entries(raw.installations)) {
            if (!Array.isArray(entries)) continue;
            const clean = entries.filter(
              (entry): entry is ShopInstallation =>
                isPlainObject(entry) &&
                typeof entry.listingId === 'string' &&
                validIds.has(entry.listingId),
            );
            if (clean.length > 0) installations[account.slice(0, 60)] = clean;
          }
        }
        const activeIconPack =
          isPlainObject(raw.activeIconPack) &&
          typeof raw.activeIconPack.listingId === 'string' &&
          typeof raw.activeIconPack.iconStyle === 'string'
            ? (raw.activeIconPack as unknown as ShopIconPackRef)
            : null;
        const activeAnimationPack =
          isPlainObject(raw.activeAnimationPack) &&
          typeof raw.activeAnimationPack.listingId === 'string' &&
          typeof raw.activeAnimationPack.level === 'string'
            ? (raw.activeAnimationPack as unknown as ShopAnimationPackRef)
            : null;
        return {
          ...current,
          listings,
          favorites,
          ratings,
          reports,
          installations,
          activeIconPack,
          activeAnimationPack,
        };
      },
    },
  ),
);

export type { ShopCategory, ShopListing, ShopInstallResult, IconStyle, AnimationLevel };
