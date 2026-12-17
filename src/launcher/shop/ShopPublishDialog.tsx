import { useState } from 'react';
import { Store, X } from 'lucide-react';
import { useLauncherStore } from '@/launcher/store';
import { useToastStore } from '@/stores/toastStore';
import { useThemeStore } from '@/stores/themeStore';
import { BACKGROUND_IDS, BACKGROUND_PAGES } from '@/launcher/backgrounds/catalog';
import { ANIMATION_LEVELS, defaultThemeStyle, ICON_STYLES } from '@/launcher/themes/types';
import { autoFixThemeContrast } from '@/launcher/themes/contrast';
import { useOwnThemeStore } from '@/launcher/themes/store';
import { buildPreset } from '@/launcher/presets/schema';
import { capturePresetSections, listPresetSections } from '@/launcher/presets/registry';
import '@/launcher/presets/builtinSections';
import { useMobileStore } from '@/launcher/mobile/mobileStore';
import { useProfileStore } from '@/launcher/profiles/store';
import { profileShopPayload } from '@/launcher/profiles/types';
import {
  SHOP_CATEGORIES,
  type ShopCategory,
  type ShopPublishInput,
} from './types';
import { useShopStore } from './store';

/**
 * Brouillon réel et valide pour chaque catégorie, construit depuis l’état
 * courant du launcher (aucune donnée fictive). L’utilisateur peut l’ajuster
 * avant publication.
 */
export function buildShopPayloadDraft(kind: ShopCategory): Record<string, unknown> {
  const profile = useLauncherStore.getState().profile;
  const author = profile?.displayName?.trim() || profile?.pseudo?.trim() || 'Boss';
  const own = useOwnThemeStore.getState();
  const activeOwn = own.themes.find((theme) => theme.id === own.activeThemeId) ?? own.themes[0];
  // Un thème publié doit toujours rester lisible : correction automatique du contraste.
  const style = autoFixThemeContrast(activeOwn?.style ?? defaultThemeStyle());

  switch (kind) {
    case 'themes':
      return {
        theme: {
          name: activeOwn?.name ?? 'Mon thème',
          description: activeOwn?.description ?? '',
          author: activeOwn?.author ?? author,
          style,
        },
      };
    case 'presets': {
      const ids = listPresetSections().map((section) => section.id);
      const preset = buildPreset({
        name: 'Mon preset',
        author,
        description: '',
        category: 'full',
        payload: capturePresetSections(ids),
      });
      return { preset };
    }
    case 'widgets':
      return {
        widget: {
          format: 'onyx.widget',
          version: 1,
          id: 'mon-widget',
          name: 'Mon widget',
          author,
          description: '',
          versionTag: '1.0.0',
          permissions: [],
          defaultSize: { w: 2, h: 1 },
          source: "document.getElementById('root').textContent = 'Bonjour Boss';",
        },
      };
    case 'backgrounds': {
      const backgrounds = (useThemeStore.getState().customization.backgrounds ?? {}) as Record<
        string,
        string
      >;
      const current = backgrounds.home;
      const id =
        typeof current === 'string' && BACKGROUND_IDS.has(current) && current !== 'dedsec'
          ? current
          : 'waves';
      return { id, pages: [BACKGROUND_PAGES[0]?.key ?? 'home'] };
    }
    case 'icon-packs':
      return { iconStyle: style.iconStyle in ICON_STYLES ? style.iconStyle : 'line' };
    case 'animations':
      return { level: style.animation in ANIMATION_LEVELS ? style.animation : 'full' };
    case 'mobile':
      return { shortcuts: [...useMobileStore.getState().shortcuts] };
    case 'work-profiles': {
      const store = useProfileStore.getState();
      const active =
        store.profiles.find((entry) => entry.id === store.activeProfileId) ?? store.profiles[0];
      return active ? profileShopPayload(active) : { profile: { name: 'Mon profil' } };
    }
    case 'community-packs': {
      const store = useProfileStore.getState();
      const active =
        store.profiles.find((entry) => entry.id === store.activeProfileId) ?? store.profiles[0];
      return {
        items: [
          ...(active ? [{ kind: 'work-profiles', payload: profileShopPayload(active) }] : []),
          { kind: 'mobile', payload: { shortcuts: [...useMobileStore.getState().shortcuts] } },
        ],
      };
    }
    default:
      return {};
  }
}

export interface ShopPublishDialogProps {
  onClose: () => void;
  initialKind?: ShopCategory;
  initialPayload?: Record<string, unknown>;
  initialName?: string;
  initialDescription?: string;
  initialVersion?: string;
  initialDependencies?: string[];
}

/** Dialogue de publication réel dans la boutique locale (gratuit, sans paiement). */
export function ShopPublishDialog({
  onClose,
  initialKind = 'themes',
  initialPayload,
  initialName = '',
  initialDescription = '',
  initialVersion = '1.0.0',
  initialDependencies = [],
}: ShopPublishDialogProps) {
  const profile = useLauncherStore((state) => state.profile);
  const pushToast = useToastStore((state) => state.pushToast);
  const [kind, setKind] = useState<ShopCategory>(initialKind);
  const [name, setName] = useState(initialName);
  const [description, setDescription] = useState(initialDescription);
  const [version, setVersion] = useState(initialVersion);
  const [dependencies, setDependencies] = useState(initialDependencies.join(', '));
  const [payloadText, setPayloadText] = useState(() =>
    JSON.stringify(initialPayload ?? buildShopPayloadDraft(initialKind), null, 2),
  );
  const [error, setError] = useState<string | null>(null);

  const changeKind = (next: ShopCategory) => {
    setKind(next);
    setError(null);
    setPayloadText(JSON.stringify(buildShopPayloadDraft(next), null, 2));
  };

  const submit = () => {
    setError(null);
    let payload: Record<string, unknown>;
    try {
      const parsed: unknown = JSON.parse(payloadText);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        setError('Le contenu doit être un objet JSON.');
        return;
      }
      payload = parsed as Record<string, unknown>;
    } catch {
      setError('Le contenu JSON est invalide.');
      return;
    }
    const input: ShopPublishInput = {
      kind,
      name,
      author: profile?.displayName || profile?.pseudo || 'Boss',
      description,
      version,
      payload,
      dependencies: dependencies
        .split(',')
        .map((entry) => entry.trim())
        .filter(Boolean),
    };
    const result = useShopStore.getState().publish(input, {
      pseudo: profile?.pseudo ?? 'local',
      isAdmin: false,
    });
    if (!result.ok) {
      setError(result.error ?? 'Publication impossible.');
      return;
    }
    pushToast({
      tone: 'success',
      title: result.updated ? 'Publication mise à jour' : 'Publication ajoutée à la boutique',
      description: 'Contenu gratuit, stocké localement sur cet appareil.',
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Publier dans la boutique"
        className="glass-panel max-h-[88vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-white/12 bg-base p-4 shadow-strong"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-1.5 text-base font-semibold text-ink-primary">
              <Store className="h-4 w-4 text-accent" aria-hidden="true" /> Publier dans la boutique
            </h2>
            <p className="mt-0.5 text-[11px] text-ink-muted">
              Publication locale et gratuite. Le contenu proposé vient de ta configuration actuelle
              et reste modifiable avant l’envoi.
            </p>
          </div>
          <button
            type="button"
            aria-label="Fermer la publication"
            onClick={onClose}
            className="rounded-lg border border-white/12 p-1.5 text-ink-secondary hover:bg-white/[0.06]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-3 space-y-2.5">
          <label className="block">
            <span className="mb-1 block text-[11px] font-medium text-ink-secondary">Catégorie</span>
            <select
              value={kind}
              aria-label="Catégorie de la publication"
              onChange={(event) => changeKind(event.target.value as ShopCategory)}
              className="w-full rounded-lg border border-white/12 bg-black/25 px-2.5 py-2 text-xs text-ink-primary outline-none focus:border-accent/60"
            >
              {SHOP_CATEGORIES.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.label}
                </option>
              ))}
            </select>
          </label>

          <div className="grid gap-2 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1 block text-[11px] font-medium text-ink-secondary">Nom</span>
              <input
                type="text"
                value={name}
                maxLength={80}
                aria-label="Nom de la publication"
                placeholder="Ex. Mon thème sombre"
                onChange={(event) => setName(event.target.value)}
                className="w-full rounded-lg border border-white/12 bg-black/25 px-2.5 py-2 text-xs text-ink-primary outline-none placeholder:text-ink-muted focus:border-accent/60"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-[11px] font-medium text-ink-secondary">Version</span>
              <input
                type="text"
                value={version}
                maxLength={20}
                aria-label="Version de la publication"
                placeholder="1.0.0"
                onChange={(event) => setVersion(event.target.value)}
                className="w-full rounded-lg border border-white/12 bg-black/25 px-2.5 py-2 text-xs text-ink-primary outline-none placeholder:text-ink-muted focus:border-accent/60"
              />
            </label>
          </div>

          <label className="block">
            <span className="mb-1 block text-[11px] font-medium text-ink-secondary">Description</span>
            <textarea
              value={description}
              maxLength={600}
              rows={2}
              aria-label="Description de la publication"
              placeholder="Ce que contient cette création…"
              onChange={(event) => setDescription(event.target.value)}
              className="w-full resize-y rounded-lg border border-white/12 bg-black/25 px-2.5 py-2 text-xs text-ink-primary outline-none placeholder:text-ink-muted focus:border-accent/60"
            />
          </label>

          <label className="block">
            <span className="mb-1 block text-[11px] font-medium text-ink-secondary">
              Dépendances facultatives (séparées par des virgules)
            </span>
            <input
              type="text"
              value={dependencies}
              maxLength={300}
              aria-label="Dépendances de la publication"
              placeholder="Ex. onyx-boot-theme"
              onChange={(event) => setDependencies(event.target.value)}
              className="w-full rounded-lg border border-white/12 bg-black/25 px-2.5 py-2 text-xs text-ink-primary outline-none placeholder:text-ink-muted focus:border-accent/60"
            />
          </label>

          <label className="block">
            <span className="mb-1 block text-[11px] font-medium text-ink-secondary">
              Contenu JSON ({kind})
            </span>
            <textarea
              value={payloadText}
              rows={9}
              aria-label="Contenu JSON de la publication"
              spellCheck={false}
              onChange={(event) => setPayloadText(event.target.value)}
              className="w-full rounded-lg border border-white/12 bg-black/35 p-2 font-mono text-[10px] text-ink-secondary outline-none focus:border-accent/60"
            />
          </label>

          {error ? (
            <p role="alert" className="rounded-lg border border-rose-300/25 bg-rose-400/[0.07] px-2.5 py-2 text-[11px] text-rose-100">
              {error}
            </p>
          ) : null}

          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-white/15 px-3 py-2 text-xs font-medium text-ink-primary hover:bg-white/[0.06]"
            >
              Annuler
            </button>
            <button
              type="button"
              onClick={submit}
              className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-2 text-xs font-semibold text-accent-contrast hover:opacity-90"
            >
              <Store className="h-3.5 w-3.5" aria-hidden="true" /> Publier
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
