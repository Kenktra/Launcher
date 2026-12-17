import { isPlainObject, validatePreset } from '@/launcher/presets/schema';
import { presetSectionIds } from '@/launcher/presets/registry';
import '@/launcher/presets/builtinSections';
import { usePresetStore } from '@/launcher/presets/store';
import { validateCommunityWidget } from '@/launcher/widgets/types';
import { useWidgetStore } from '@/launcher/widgets/store';
import { useMobileStore } from '@/launcher/mobile/mobileStore';
import {
  BACKGROUND_IDS,
  BACKGROUND_PAGE_KEYS,
  BACKGROUND_OPTIONS,
  BACKGROUND_PAGES,
} from '@/launcher/backgrounds/catalog';
import { useThemeStore } from '@/stores/themeStore';
import { useOwnThemeStore } from '@/launcher/themes/store';
import { checkThemeContrast } from '@/launcher/themes/contrast';
import {
  ANIMATION_LEVELS,
  ICON_STYLES,
  normalizeThemeStyle,
  type AnimationLevel,
  type IconStyle,
} from '@/launcher/themes/types';
import type {
  ShopAnimationPackRef,
  ShopCategory,
  ShopIconPackRef,
  ShopListing,
} from './types';

export interface ShopInstallContext {
  setActiveIconPack: (pack: ShopIconPackRef | null) => void;
  setActiveAnimationPack: (pack: ShopAnimationPackRef | null) => void;
}

export interface ShopInstallResult {
  ok: boolean;
  message?: string;
  error?: string;
}

export type ShopInstaller = (listing: ShopListing, ctx: ShopInstallContext) => ShopInstallResult;

const installers = new Map<ShopCategory, ShopInstaller>();

/** Enregistre l'installateur réel d'une catégorie (utilisé aussi par les profils). */
export function registerShopInstaller(kind: ShopCategory, installer: ShopInstaller): void {
  installers.set(kind, installer);
}

export function hasShopInstaller(kind: ShopCategory): boolean {
  return installers.has(kind);
}

export function registeredShopInstallers(): ShopCategory[] {
  return Array.from(installers.keys());
}

export function installShopListing(listing: ShopListing, ctx: ShopInstallContext): ShopInstallResult {
  if (listing.status !== 'published') {
    return {
      ok: false,
      error:
        listing.status === 'pending'
          ? 'Publication en attente de modération : installation bloquée.'
          : 'Publication retirée de la boutique : installation bloquée.',
    };
  }
  const installer = installers.get(listing.kind);
  if (!installer) {
    return { ok: false, error: 'Aucun installateur disponible pour cette catégorie.' };
  }
  try {
    return installer(listing, ctx);
  } catch {
    return { ok: false, error: 'L’installation a échoué : contenu incompatible.' };
  }
}

registerShopInstaller('themes', (listing) => {
  const payload = isPlainObject(listing.payload) ? listing.payload : {};
  const rawTheme = isPlainObject(payload.theme) ? payload.theme : payload;
  const name =
    typeof rawTheme.name === 'string' && rawTheme.name.trim()
      ? rawTheme.name.trim().slice(0, 60)
      : listing.name;
  const style = normalizeThemeStyle(rawTheme.style);
  const contrast = checkThemeContrast(style);
  if (!contrast.ok) {
    return { ok: false, error: `Contraste insuffisant : ${contrast.issues[0]?.message ?? 'couleurs illisibles.'}` };
  }
  const store = useOwnThemeStore.getState();
  // Met à jour le thème local déjà installé depuis cette publication, sinon crée.
  const existing = store.themes.find(
    (theme) => theme.name.toLowerCase() === name.toLowerCase() && theme.author === listing.author,
  );
  const saved = store.saveTheme({
    id: existing?.id,
    name,
    description:
      typeof rawTheme.description === 'string' ? rawTheme.description : listing.description,
    author: listing.author,
    style,
  });
  if (!saved.ok || !saved.id) {
    return { ok: false, error: saved.error ?? 'Enregistrement du thème impossible.' };
  }
  if (!useOwnThemeStore.getState().applyTheme(saved.id)) {
    return { ok: false, error: 'Thème enregistré, mais application impossible.' };
  }
  return { ok: true, message: `Thème « ${name} » installé et appliqué.` };
});

registerShopInstaller('presets', (listing) => {
  const payload = isPlainObject(listing.payload) ? listing.payload : {};
  const known = presetSectionIds();
  const validated = validatePreset(payload.preset ?? payload, known);
  if (!validated.ok || !validated.preset) {
    return { ok: false, error: validated.errors[0] ?? 'Preset invalide.' };
  }
  const sections = known.filter((id) => id in validated.preset!.payload);
  if (sections.length === 0) {
    return { ok: false, error: 'Ce preset ne contient aucune section compatible.' };
  }
  const result = usePresetStore.getState().applyPreset(validated.preset, sections);
  if (result.applied.length === 0) {
    return { ok: false, error: 'Aucune section compatible n’a pu être appliquée.' };
  }
  return {
    ok: true,
    message: `Preset appliqué (${result.applied.length} section${result.applied.length > 1 ? 's' : ''}). Retour arrière disponible dans Presets & packs.`,
  };
});

registerShopInstaller('widgets', (listing) => {
  const payload = isPlainObject(listing.payload) ? listing.payload : {};
  const result = validateCommunityWidget(payload.widget ?? payload);
  if (!result.ok || !result.manifest) {
    return { ok: false, error: result.errors[0] ?? 'Widget invalide.' };
  }
  const manifest = result.manifest;
  const installed = useWidgetStore.getState().installCommunityWidget(manifest);
  if (!installed.ok) {
    return { ok: false, error: installed.errors[0] ?? 'Installation du widget impossible.' };
  }
  useWidgetStore.getState().addWidget(`community:${manifest.id}`);
  return {
    ok: true,
    message: `Widget « ${manifest.name} » installé dans son bac à sable et ajouté à l’accueil.`,
  };
});

registerShopInstaller('backgrounds', (listing) => {
  const payload = isPlainObject(listing.payload) ? listing.payload : {};
  const id = typeof payload.id === 'string' ? payload.id : '';
  if (!BACKGROUND_IDS.has(id) || id === 'dedsec') {
    return { ok: false, error: 'Fond animé inconnu ou réservé.' };
  }
  const pages = Array.isArray(payload.pages)
    ? Array.from(
        new Set(
          payload.pages.filter(
            (page): page is string => typeof page === 'string' && BACKGROUND_PAGE_KEYS.has(page),
          ),
        ),
      )
    : [];
  const targetPages = pages.length > 0 ? pages : BACKGROUND_PAGES.map((page) => page.key);
  const themeStore = useThemeStore.getState();
  const backgrounds = { ...(themeStore.customization.backgrounds ?? {}) };
  for (const key of targetPages) backgrounds[key] = id;
  themeStore.customizeUi({ backgrounds });
  const option = BACKGROUND_OPTIONS.find((entry) => entry.id === id);
  return {
    ok: true,
    message: `Fond « ${option?.name ?? id} » appliqué sur ${targetPages.length} page${targetPages.length > 1 ? 's' : ''}.`,
  };
});

registerShopInstaller('icon-packs', (listing, ctx) => {
  const payload = isPlainObject(listing.payload) ? listing.payload : {};
  const iconStyle = payload.iconStyle;
  if (typeof iconStyle !== 'string' || !(iconStyle in ICON_STYLES)) {
    return { ok: false, error: 'Style d’icônes inconnu.' };
  }
  const style = iconStyle as IconStyle;
  if (typeof document !== 'undefined') {
    document.documentElement.setAttribute('data-theme-icons', style);
  }
  ctx.setActiveIconPack({ listingId: listing.id, iconStyle: style });
  return { ok: true, message: `Pack d’icônes « ${ICON_STYLES[style]} » installé.` };
});

registerShopInstaller('animations', (listing, ctx) => {
  const payload = isPlainObject(listing.payload) ? listing.payload : {};
  const level = payload.level;
  if (typeof level !== 'string' || !(level in ANIMATION_LEVELS)) {
    return { ok: false, error: 'Niveau d’animation inconnu.' };
  }
  const value = level as AnimationLevel;
  if (typeof document !== 'undefined') {
    document.documentElement.setAttribute('data-theme-animation', value);
  }
  ctx.setActiveAnimationPack({ listingId: listing.id, level: value });
  return { ok: true, message: `Pack d’animations « ${ANIMATION_LEVELS[value]} » installé.` };
});

registerShopInstaller('mobile', (listing) => {
  const payload = isPlainObject(listing.payload) ? listing.payload : {};
  if (!Array.isArray(payload.shortcuts)) {
    return { ok: false, error: 'Raccourcis mobiles manquants.' };
  }
  const before = useMobileStore.getState().shortcuts;
  useMobileStore.getState().setShortcuts(payload.shortcuts as string[]);
  const after = useMobileStore.getState().shortcuts;
  if (after.length === 0 || (after.length === before.length && after.every((id) => before.includes(id)))) {
    return { ok: false, error: 'Aucun raccourci mobile valide à appliquer.' };
  }
  return { ok: true, message: `Raccourcis mobiles mis à jour (${after.length}).` };
});

registerShopInstaller('community-packs', (listing, ctx) => {
  const payload = isPlainObject(listing.payload) ? listing.payload : {};
  const items = Array.isArray(payload.items) ? payload.items : [];
  if (items.length === 0) return { ok: false, error: 'Pack communautaire vide.' };
  let applied = 0;
  const failures: string[] = [];
  items.forEach((item, index) => {
    if (!isPlainObject(item) || typeof item.kind !== 'string' || !isPlainObject(item.payload)) {
      failures.push(`élément ${index + 1} invalide`);
      return;
    }
    const subListing: ShopListing = {
      ...listing,
      id: `${listing.id}:${index + 1}`,
      kind: item.kind as ShopCategory,
      payload: item.payload,
    };
    const result = installShopListing(subListing, ctx);
    if (result.ok) applied += 1;
    else failures.push(`élément ${index + 1} : ${result.error ?? 'échec'}`);
  });
  if (applied === 0) {
    return { ok: false, error: `Aucun élément du pack n’a pu être installé (${failures[0] ?? 'incompatible'}).` };
  }
  return {
    ok: true,
    message: `${applied} élément${applied > 1 ? 's' : ''} du pack installé${applied > 1 ? 's' : ''}${failures.length > 0 ? ` ; ${failures.length} ignoré${failures.length > 1 ? 's' : ''}` : ''}.`,
  };
});

// L'installateur « work-profiles » est enregistré par le module des profils
// d'usage (registerShopInstaller('work-profiles', ...)).
