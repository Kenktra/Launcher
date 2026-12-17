import { isPlainObject, isSafeJson, validatePreset } from '@/launcher/presets/schema';
import { presetSectionIds } from '@/launcher/presets/registry';
import '@/launcher/presets/builtinSections';
import { validateCommunityWidget } from '@/launcher/widgets/types';
import {
  BACKGROUND_IDS,
  BACKGROUND_PAGE_KEYS,
  BACKGROUND_PAGES,
} from '@/launcher/backgrounds/catalog';
import { MOBILE_MAX_SHORTCUTS, mobileShortcut } from '@/launcher/mobile/mobileStore';
import {
  ANIMATION_LEVELS,
  ICON_STYLES,
  normalizeThemeStyle,
  type AnimationLevel,
  type IconStyle,
} from '@/launcher/themes/types';
import { checkThemeContrast } from '@/launcher/themes/contrast';
import { SHOP_PAYLOAD_MAX_BYTES, type ShopCategory } from './types';

export interface ShopPayloadValidation {
  ok: boolean;
  error?: string;
  payload?: Record<string, unknown>;
}

function bytesOf(value: unknown): number {
  try {
    return JSON.stringify(value).length;
  } catch {
    return Number.POSITIVE_INFINITY;
  }
}

function validateThemePayload(raw: Record<string, unknown>): ShopPayloadValidation {
  const theme = isPlainObject(raw.theme) ? raw.theme : raw;
  const name = typeof theme.name === 'string' ? theme.name.trim().slice(0, 60) : '';
  if (!name) return { ok: false, error: 'Le thème publié doit avoir un nom.' };
  const style = normalizeThemeStyle(theme.style);
  const contrast = checkThemeContrast(style);
  if (!contrast.ok) {
    return {
      ok: false,
      error: `Contraste insuffisant dans le thème : ${contrast.issues[0]?.message ?? 'couleurs illisibles.'}`,
    };
  }
  return {
    ok: true,
    payload: {
      theme: {
        name,
        description:
          typeof theme.description === 'string' ? theme.description.trim().slice(0, 300) : '',
        author: typeof theme.author === 'string' ? theme.author.trim().slice(0, 60) : '',
        style,
      },
    },
  };
}

function validatePresetPayload(raw: Record<string, unknown>): ShopPayloadValidation {
  const presetInput = raw.preset ?? raw;
  const known = presetSectionIds();
  const result = validatePreset(presetInput, known);
  if (!result.ok || !result.preset) {
    return { ok: false, error: result.errors[0] ?? 'Preset invalide.' };
  }
  const compatible = known.filter((id) => id in result.preset!.payload);
  if (compatible.length === 0) {
    return { ok: false, error: 'Ce preset ne contient aucune section compatible avec ce launcher.' };
  }
  return { ok: true, payload: { preset: result.preset } };
}

function validateWidgetPayload(raw: Record<string, unknown>): ShopPayloadValidation {
  const result = validateCommunityWidget(raw.widget ?? raw);
  if (!result.ok || !result.manifest) {
    return { ok: false, error: result.errors[0] ?? 'Widget invalide.' };
  }
  return { ok: true, payload: { widget: result.manifest } };
}

function validateBackgroundPayload(raw: Record<string, unknown>): ShopPayloadValidation {
  const id = raw.id;
  if (typeof id !== 'string' || !BACKGROUND_IDS.has(id)) {
    return { ok: false, error: 'Fond animé inconnu.' };
  }
  if (id === 'dedsec') {
    return { ok: false, error: 'Le fond DedSec reste réservé à l’easter egg local.' };
  }
  const requestedPages = Array.isArray(raw.pages)
    ? raw.pages.filter(
        (page): page is string => typeof page === 'string' && BACKGROUND_PAGE_KEYS.has(page),
      )
    : [];
  const pages = requestedPages.length > 0
    ? Array.from(new Set(requestedPages))
    : BACKGROUND_PAGES.map((page) => page.key);
  return { ok: true, payload: { id, pages } };
}

function validateIconPackPayload(raw: Record<string, unknown>): ShopPayloadValidation {
  const iconStyle = raw.iconStyle;
  if (typeof iconStyle !== 'string' || !(iconStyle in ICON_STYLES)) {
    return { ok: false, error: 'Style d’icônes inconnu.' };
  }
  return { ok: true, payload: { iconStyle: iconStyle as IconStyle } };
}

function validateAnimationPayload(raw: Record<string, unknown>): ShopPayloadValidation {
  const level = raw.level;
  if (typeof level !== 'string' || !(level in ANIMATION_LEVELS)) {
    return { ok: false, error: 'Niveau d’animation inconnu.' };
  }
  return { ok: true, payload: { level: level as AnimationLevel } };
}

function validateMobilePayload(raw: Record<string, unknown>): ShopPayloadValidation {
  if (!Array.isArray(raw.shortcuts)) {
    return { ok: false, error: 'La liste des raccourcis mobiles est obligatoire.' };
  }
  const shortcuts = Array.from(
    new Set(
      raw.shortcuts.filter(
        (entry): entry is string => typeof entry === 'string' && Boolean(mobileShortcut(entry)),
      ),
    ),
  ).slice(0, MOBILE_MAX_SHORTCUTS);
  if (shortcuts.length === 0) {
    return { ok: false, error: 'Aucun raccourci mobile valide.' };
  }
  return { ok: true, payload: { shortcuts } };
}

function validateWorkProfilePayload(raw: Record<string, unknown>): ShopPayloadValidation {
  const profile = isPlainObject(raw.profile) ? raw.profile : null;
  if (!profile) return { ok: false, error: 'Définition de profil manquante.' };
  const name = typeof profile.name === 'string' ? profile.name.trim() : '';
  if (!name) return { ok: false, error: 'Le profil doit avoir un nom.' };
  return { ok: true, payload: { profile: { ...profile, name } } };
}

function validateCommunityPackPayload(raw: Record<string, unknown>): ShopPayloadValidation {
  if (!Array.isArray(raw.items) || raw.items.length === 0) {
    return { ok: false, error: 'Un pack communautaire doit contenir au moins un élément.' };
  }
  if (raw.items.length > 12) {
    return { ok: false, error: 'Un pack communautaire contient 12 éléments au maximum.' };
  }
  const items: { kind: ShopCategory; payload: Record<string, unknown> }[] = [];
  for (let index = 0; index < raw.items.length; index += 1) {
    const item = raw.items[index];
    if (!isPlainObject(item) || typeof item.kind !== 'string' || item.kind === 'community-packs' || !isPlainObject(item.payload)) {
      return { ok: false, error: `Élément ${index + 1} invalide dans le pack.` };
    }
    const checked = validateShopPayload(item.kind as ShopCategory, item.payload);
    if (!checked.ok) {
      return { ok: false, error: `Élément ${index + 1} : ${checked.error}` };
    }
    items.push({ kind: item.kind as ShopCategory, payload: checked.payload! });
  }
  return { ok: true, payload: { items } };
}

/** Valide et normalise le contenu d'une publication selon sa catégorie. */
export function validateShopPayload(kind: ShopCategory, payload: unknown): ShopPayloadValidation {
  if (!isPlainObject(payload)) return { ok: false, error: 'Le contenu de la publication doit être un objet JSON.' };
  if (!isSafeJson(payload)) return { ok: false, error: 'Contenu JSON non sûr : clés ou structures interdites.' };
  if (bytesOf(payload) > SHOP_PAYLOAD_MAX_BYTES) {
    return { ok: false, error: 'Contenu trop volumineux (64 Ko maximum).' };
  }
  switch (kind) {
    case 'themes':
      return validateThemePayload(payload);
    case 'presets':
      return validatePresetPayload(payload);
    case 'widgets':
      return validateWidgetPayload(payload);
    case 'backgrounds':
      return validateBackgroundPayload(payload);
    case 'icon-packs':
      return validateIconPackPayload(payload);
    case 'animations':
      return validateAnimationPayload(payload);
    case 'mobile':
      return validateMobilePayload(payload);
    case 'work-profiles':
      return validateWorkProfilePayload(payload);
    case 'community-packs':
      return validateCommunityPackPayload(payload);
    default:
      return { ok: false, error: 'Catégorie de publication inconnue.' };
  }
}

/** Résumé lisible du contenu réel d'une publication (aperçu avant installation). */
export function describeShopPayload(kind: ShopCategory, payload: unknown): string[] {
  if (!isPlainObject(payload)) return [];
  switch (kind) {
    case 'themes': {
      const theme = isPlainObject(payload.theme) ? payload.theme : payload;
      const style = isPlainObject(theme.style) ? theme.style : {};
      const lines = [`Thème : ${typeof theme.name === 'string' ? theme.name : 'sans nom'}`];
      for (const key of ['accent', 'secondary', 'canvas'] as const) {
        if (typeof style[key] === 'string') lines.push(`${key} : ${style[key]}`);
      }
      if (typeof style.radius === 'number') lines.push(`Arrondi des cartes : ${style.radius} px`);
      if (typeof style.backgroundId === 'string') lines.push(`Fond animé : ${style.backgroundId}`);
      return lines;
    }
    case 'presets': {
      const preset = isPlainObject(payload.preset) ? payload.preset : payload;
      const sections = isPlainObject(preset.payload) ? Object.keys(preset.payload) : [];
      return [
        `Preset : ${typeof preset.name === 'string' ? preset.name : 'sans nom'}`,
        `Sections incluses : ${sections.join(', ') || 'aucune'}`,
      ];
    }
    case 'widgets': {
      const widget = isPlainObject(payload.widget) ? payload.widget : payload;
      const permissions = Array.isArray(widget.permissions) && widget.permissions.length > 0
        ? widget.permissions.join(', ')
        : 'aucune permission';
      return [
        `Widget : ${typeof widget.name === 'string' ? widget.name : 'sans nom'}`,
        `Permissions demandées : ${permissions}`,
        'Exécution isolée : bac à sable sans accès réseau.',
      ];
    }
    case 'backgrounds':
      return [
        `Fond : ${typeof payload.id === 'string' ? payload.id : 'inconnu'}`,
        `Pages : ${Array.isArray(payload.pages) ? payload.pages.length : 0}`,
      ];
    case 'icon-packs':
      return [`Style d’icônes : ${String(payload.iconStyle ?? 'inconnu')}`];
    case 'animations':
      return [`Niveau d’animation : ${String(payload.level ?? 'inconnu')}`];
    case 'mobile': {
      const shortcuts = Array.isArray(payload.shortcuts) ? payload.shortcuts : [];
      const labels = shortcuts
        .map((id) => (typeof id === 'string' ? mobileShortcut(id)?.label ?? id : String(id)))
        .join(', ');
      return [`Raccourcis mobiles : ${labels || 'aucun'}`];
    }
    case 'work-profiles': {
      const profile = isPlainObject(payload.profile) ? payload.profile : {};
      return [`Profil : ${typeof profile.name === 'string' ? profile.name : 'sans nom'}`];
    }
    case 'community-packs': {
      const items = Array.isArray(payload.items) ? payload.items : [];
      return [
        `Éléments : ${items.length}`,
        ...items.map((item, index) =>
          isPlainObject(item) ? `${index + 1}. ${String(item.kind ?? 'inconnu')}` : `${index + 1}. invalide`,
        ),
      ];
    }
    default:
      return [];
  }
}
