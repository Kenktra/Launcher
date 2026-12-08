import { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  CheckCircle2,
  Copy,
  Eye,
  Palette,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Send,
  Shield,
  SlidersHorizontal,
  Star,
  X,
} from 'lucide-react';
import type {
  AppearanceSettingsDto,
  AppearanceThemeDto,
  AuthUserDto,
  ThemeAvailability,
  ThemeStyle,
  ThemeTokensDto,
} from '@shared/contracts';
import type { RoleDefinitionDto } from '@/api/endpoints';
import { controlCenterApi } from '@/api/controlCenterApi';
import { useThemeStore } from '@/stores/themeStore';

type Toast = (t: {
  type: 'success' | 'error' | 'info' | 'warning';
  title: string;
  message?: string;
}) => void;

type ThemeDraft = {
  id?: string;
  name: string;
  description: string;
  style: ThemeStyle;
  availability: ThemeAvailability;
  roles: string[];
  userIds: string[];
  recommended: boolean;
  tokens: ThemeTokensDto;
};

const FONT_OPTIONS = [
  { label: 'Plus Jakarta Sans (défaut)', value: '"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif' },
  { label: 'Inter', value: 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif' },
  { label: 'IBM Plex Sans', value: '"IBM Plex Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif' },
  { label: 'System UI', value: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif' },
  { label: 'Georgia (serif)', value: 'Georgia, "Times New Roman", serif' },
];

const MONO_OPTIONS = [
  { label: 'JetBrains Mono', value: '"JetBrains Mono", "Cascadia Code", ui-monospace, SFMono-Regular, Menlo, monospace' },
  { label: 'Mono système', value: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace' },
];

const COLOR_GROUPS: Array<{ title: string; keys: Array<[keyof ThemeTokensDto, string]> }> = [
  {
    title: 'Fonds & surfaces',
    keys: [
      ['canvas', 'Canvas'],
      ['base', 'Base'],
      ['surface', 'Surface'],
      ['elevated', 'Élevé'],
      ['hover', 'Survol'],
    ],
  },
  {
    title: 'Textes',
    keys: [
      ['textPrimary', 'Primaire'],
      ['textSecondary', 'Secondaire'],
      ['textMuted', 'Discret'],
    ],
  },
  {
    title: 'Accent',
    keys: [
      ['accentPrimary', 'Accent'],
      ['accentHover', 'Accent survol'],
      ['accentSoft', 'Accent doux'],
      ['accentSecondary', 'Accent secondaire'],
      ['accentContrast', 'Contraste accent'],
    ],
  },
  {
    title: 'Bordures & arêtes',
    keys: [
      ['borderSubtle', 'Bordure douce'],
      ['borderStrong', 'Bordure forte'],
      ['rimTop', 'Arête haute'],
      ['rimBottom', 'Arête basse'],
    ],
  },
  {
    title: 'Ombres & effets',
    keys: [
      ['ambientShadow', 'Ombre ambiante'],
      ['elevatedShadow', 'Ombre élevée'],
      ['specularGlow', 'Reflet spéculaire'],
      ['causticHighlight', 'Caustique'],
    ],
  },
];

const PREVIEW_TABS = [
  'Accueil',
  'Découvrir',
  'Bibliothèque',
  'Jeu',
  'Profil',
  'Paramètres',
  'Menu',
  'Modale',
] as const;

function fallbackTokens(themes: AppearanceThemeDto[]): ThemeTokensDto {
  return (
    themes.find((theme) => theme.id === 'neutral-gray')?.tokens ??
    themes[0]?.tokens ?? {
      canvas: '#0d0e10',
      base: '#17181b',
      surface: '#1d1f23',
      elevated: '#25272c',
      hover: '#2f3238',
      textPrimary: '#f1f2f4',
      textSecondary: '#a9adb5',
      textMuted: '#71767f',
      accentPrimary: '#d7dbe0',
      accentHover: '#f2f4f7',
      accentSoft: 'rgba(215, 219, 224, 0.14)',
      accentSecondary: '#9ba1aa',
      accentContrast: '#111214',
      borderSubtle: '#303339',
      borderStrong: '#474b53',
      rimTop: 'rgba(255,255,255,0.10)',
      rimSide: 'rgba(255,255,255,0.06)',
      rimBottom: 'rgba(0,0,0,0.30)',
      specularGlow: 'rgba(255,255,255,0.04)',
      causticHighlight: 'rgba(255,255,255,0.03)',
      ambientShadow: 'rgba(0,0,0,0.42)',
      elevatedShadow: 'rgba(0,0,0,0.30)',
      waveDeepStart: '#101114',
      waveDeepMid: '#17191d',
      waveDeepEnd: '#0c0d0f',
      waveMidStart: '#202329',
      waveMidCenter: '#2a2d34',
      waveMidEnd: '#121316',
      waveCrestPrimary: '#8b9098',
      waveCrestSecondary: '#545962',
      orbPrimary: 'rgba(160,166,176,0.10)',
      orbSecondary: 'rgba(120,126,136,0.08)',
      orbTertiary: 'rgba(80,85,94,0.10)',
      chartPrimary: '#d7dbe0',
      chartSecondary: '#9ba1aa',
      chartTertiary: '#656a73',
      fontSans: FONT_OPTIONS[0].value,
      fontMono: MONO_OPTIONS[0].value,
      radiusCard: 12,
      radiusControl: 9,
      spacingUnit: 4,
      shadowSoft: '0 1px 2px rgba(0,0,0,0.24), 0 8px 24px -16px rgba(0,0,0,0.55)',
      shadowStrong: '0 2px 6px rgba(0,0,0,0.30), 0 18px 48px -24px rgba(0,0,0,0.72)',
      transitionMs: 150,
    }
  );
}

function ColorField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const hex = /^#[0-9a-f]{6}$/i.test(value) ? value : '#000000';
  return (
    <label className="block text-[11px]">
      <span className="mb-1 block text-ink-secondary">{label}</span>
      <div className="flex items-center gap-1.5">
        <input
          type="color"
          value={hex}
          onChange={(e) => onChange(e.target.value)}
          aria-label={`${label} — sélecteur`}
          className="h-8 w-9 shrink-0 cursor-pointer rounded-lg border border-border-subtle bg-transparent p-0.5"
        />
        <input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-label={`${label} — valeur CSS`}
          spellCheck={false}
          className="min-w-0 flex-1 rounded-lg px-2 py-1.5 font-mono text-[11px]"
        />
      </div>
    </label>
  );
}

export function AdminThemesSection({
  roles,
  users,
  pushToast,
  onRefresh,
}: {
  roles: RoleDefinitionDto[];
  users: AuthUserDto[];
  pushToast: Toast;
  onRefresh: () => Promise<void>;
}) {
  const [themes, setThemes] = useState<AppearanceThemeDto[]>([]);
  const [appearance, setAppearance] = useState<AppearanceSettingsDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [editor, setEditor] = useState<ThemeDraft | null>(null);
  const [previewTab, setPreviewTab] = useState<(typeof PREVIEW_TABS)[number]>('Accueil');
  const [saving, setSaving] = useState(false);
  const [roleThemeDraft, setRoleThemeDraft] = useState<Record<string, string>>({});

  const load = async () => {
    setLoading(true);
    try {
      const res = await controlCenterApi.adminThemes();
      setThemes(res.themes);
      setAppearance(res.appearance);
      setRoleThemeDraft(res.appearance.roleThemes);
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Thèmes indisponibles',
        message: err instanceof Error ? err.message : 'Accès Super Admin requis.',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const defaultTheme = useMemo(
    () => themes.find((theme) => theme.id === appearance?.defaultThemeId) ?? themes[0],
    [themes, appearance],
  );

  const openNew = () => {
    setEditor({
      name: 'Nouveau thème',
      description: '',
      style: 'neutral',
      availability: 'private',
      roles: [],
      userIds: [],
      recommended: false,
      tokens: structuredClone(fallbackTokens(themes)),
    });
    setPreviewTab('Accueil');
  };

  const openEdit = (theme: AppearanceThemeDto) => {
    setEditor({
      id: theme.id,
      name: theme.name,
      description: theme.description,
      style: theme.style,
      availability: theme.availability,
      roles: [...theme.roles],
      userIds: [...theme.userIds],
      recommended: theme.recommended,
      tokens: structuredClone(theme.tokens),
    });
    setPreviewTab('Accueil');
  };

  const saveEditor = async (publish: boolean) => {
    if (!editor) return;
    if (editor.name.trim().length < 2) {
      pushToast({ type: 'warning', title: 'Nom requis', message: 'Deux caractères minimum.' });
      return;
    }
    setSaving(true);
    try {
      const payload = {
        name: editor.name.trim(),
        description: editor.description,
        style: editor.style,
        availability: editor.availability,
        roles: editor.roles,
        userIds: editor.userIds,
        recommended: editor.recommended,
        tokens: editor.tokens,
      };
      const saved = editor.id
        ? await controlCenterApi.updateTheme(editor.id, payload)
        : await controlCenterApi.createTheme(payload);
      const published = publish ? await controlCenterApi.publishTheme(saved.id) : saved;
      setThemes((prev) => {
        const exists = prev.some((theme) => theme.id === published.id);
        return exists ? prev.map((theme) => (theme.id === published.id ? published : theme)) : [...prev, published];
      });
      setEditor(null);
      pushToast({
        type: 'success',
        title: publish ? 'Thème enregistré et publié' : 'Thème enregistré',
        message: 'Les tokens sont validés côté serveur et les changements sont audités.',
      });
      await load();
      await onRefresh();
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Enregistrement refusé',
        message: err instanceof Error ? err.message : 'Vérifiez les couleurs et les polices.',
      });
    } finally {
      setSaving(false);
    }
  };

  const runAction = async (action: 'publish' | 'archive' | 'duplicate' | 'default', theme: AppearanceThemeDto) => {
    try {
      if (action === 'publish') await controlCenterApi.publishTheme(theme.id);
      if (action === 'archive') await controlCenterApi.archiveTheme(theme.id);
      if (action === 'duplicate') await controlCenterApi.duplicateTheme(theme.id);
      if (action === 'default') await controlCenterApi.setDefaultTheme(theme.id);
      await load();
      await useThemeStore.getState().loadAppearance();
      await onRefresh();
      pushToast({
        type: 'success',
        title:
          action === 'publish'
            ? 'Thème publié'
            : action === 'archive'
              ? 'Thème archivé'
              : action === 'duplicate'
                ? 'Thème dupliqué'
                : 'Thème par défaut mis à jour',
        message: 'Les utilisateurs autorisés verront le changement à leur prochaine synchronisation.',
      });
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Action impossible',
        message: err instanceof Error ? err.message : 'Erreur serveur.',
      });
    }
  };

  const saveAppearance = async () => {
    if (!appearance) return;
    try {
      const updated = await controlCenterApi.updateAppearance({
        defaultThemeId: appearance.defaultThemeId,
        mandatoryThemeId: appearance.mandatoryThemeId,
        roleThemes: roleThemeDraft,
        allowUserThemeSelection: appearance.allowUserThemeSelection,
        allowUserLayoutCustomization: appearance.allowUserLayoutCustomization,
      });
      setAppearance(updated);
      setRoleThemeDraft(updated.roleThemes);
      await useThemeStore.getState().loadAppearance();
      pushToast({
        type: 'success',
        title: 'Priorités d’apparence enregistrées',
        message: 'Thème obligatoire > thème de rôle > préférence personnelle > thème global.',
      });
      await onRefresh();
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Configuration refusée',
        message: err instanceof Error ? err.message : 'Erreur serveur.',
      });
    }
  };

  const resetAll = async () => {
    if (
      !window.confirm(
        'Restaurer l’apparence globale par défaut (thème neutre, sélection personnelle autorisée) ? Les thèmes personnalisés ne sont pas supprimés. Action auditée.',
      )
    ) {
      return;
    }
    try {
      const reset = await controlCenterApi.resetAppearance();
      setAppearance(reset);
      setRoleThemeDraft(reset.roleThemes);
      await useThemeStore.getState().loadAppearance();
      await onRefresh();
      pushToast({
        type: 'warning',
        title: 'Apparence globale restaurée',
        message: 'Le thème neutre gris redevient le défaut ; Liquid Glass reste disponible.',
      });
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Restauration refusée',
        message: err instanceof Error ? err.message : 'Erreur serveur.',
      });
    }
  };

  return (
    <div className="space-y-5">
      <header className="glass-tier-3 rounded-2xl border border-border-subtle p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <Palette className="mt-0.5 h-5 w-5 text-accent" />
            <div>
              <h2 className="text-base font-semibold text-ink-primary">Thèmes &amp; apparence</h2>
              <p className="mt-1 max-w-3xl text-xs text-ink-secondary">
                Thème neutre gris par défaut, Liquid Glass conservé, thèmes personnalisés persistés
                côté serveur. Les composants consomment les mêmes design tokens.
              </p>
            </div>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => void load()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-border-subtle bg-base px-3 py-2 text-xs text-ink-secondary hover:text-ink-primary"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Actualiser
            </button>
            <button
              type="button"
              onClick={() => void resetAll()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Restaurer les défauts
            </button>
            <button
              type="button"
              onClick={openNew}
              className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-3 py-2 text-xs font-semibold text-accent-contrast"
            >
              <Plus className="h-3.5 w-3.5" /> Créer un thème
            </button>
          </div>
        </div>
      </header>

      {loading ? (
        <p className="rounded-2xl border border-border-subtle bg-base/60 p-6 text-xs text-ink-secondary">
          Chargement des thèmes…
        </p>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {themes.map((theme) => {
              const isDefault = appearance?.defaultThemeId === theme.id;
              const isMandatory = appearance?.mandatoryThemeId === theme.id;
              return (
                <article key={theme.id} className="glass-tier-2 rounded-2xl border border-border-subtle p-4">
                  <div
                    className="mb-3 h-24 overflow-hidden rounded-xl border border-border-subtle p-3"
                    style={{
                      background: `linear-gradient(135deg, ${theme.tokens.canvas}, ${theme.tokens.waveDeepMid})`,
                      color: theme.tokens.textPrimary,
                    }}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] uppercase tracking-wider opacity-70">
                        {theme.style === 'neutral' ? 'Neutre' : 'Liquid Glass'}
                      </span>
                      <span className="rounded bg-black/20 px-1.5 py-0.5 text-[10px]">
                        v{theme.version}
                      </span>
                    </div>
                    <div
                      className="mt-3 rounded-lg border p-2 text-xs"
                      style={{
                        background: theme.tokens.elevated,
                        borderColor: theme.tokens.borderSubtle,
                        color: theme.tokens.textPrimary,
                        borderRadius: theme.tokens.radiusControl,
                      }}
                    >
                      Aperçu · {theme.name}
                    </div>
                    <div className="mt-2 flex gap-1">
                      {[theme.tokens.accentPrimary, theme.tokens.textSecondary, theme.tokens.canvas].map(
                        (color) => (
                          <span
                            key={color}
                            className="h-3 w-3 rounded-full border border-white/20"
                            style={{ background: color }}
                          />
                        ),
                      )}
                    </div>
                  </div>

                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-semibold text-ink-primary">{theme.name}</h3>
                      <p className="mt-0.5 line-clamp-2 text-[11px] text-ink-secondary">
                        {theme.description}
                      </p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <span
                        className={`rounded-md px-1.5 py-0.5 text-[10px] font-medium ${
                          theme.status === 'published'
                            ? 'bg-emerald-500/15 text-emerald-200'
                            : theme.status === 'archived'
                              ? 'bg-slate-500/15 text-slate-300'
                              : 'bg-amber-500/15 text-amber-200'
                        }`}
                      >
                        {theme.status === 'published' ? 'Publié' : theme.status === 'archived' ? 'Archivé' : 'Brouillon'}
                      </span>
                      {isDefault && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-accent/15 px-1.5 py-0.5 text-[10px] text-accent">
                          <Star className="h-3 w-3" /> Défaut
                        </span>
                      )}
                      {isMandatory && (
                        <span className="inline-flex items-center gap-1 rounded-md bg-red-500/15 px-1.5 py-0.5 text-[10px] text-red-200">
                          <Shield className="h-3 w-3" /> Obligatoire
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-1 text-[10px] text-ink-muted">
                    <span className="rounded bg-base px-1.5 py-0.5">
                      {theme.availability === 'public'
                        ? 'Public'
                        : theme.availability === 'admins'
                          ? 'Admins'
                          : theme.availability === 'group'
                            ? 'Groupe'
                            : 'Privé'}
                    </span>
                    {theme.recommended && <span className="rounded bg-base px-1.5 py-0.5">Recommandé</span>}
                    {theme.createdBy === 'system' && <span className="rounded bg-base px-1.5 py-0.5">Système</span>}
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-border-subtle pt-2.5">
                    <button
                      type="button"
                      onClick={() => openEdit(theme)}
                      className="rounded-lg border border-border-subtle px-2 py-1 text-[11px] text-ink-secondary hover:text-ink-primary"
                    >
                      Éditer
                    </button>
                    <button
                      type="button"
                      onClick={() => void runAction('duplicate', theme)}
                      className="inline-flex items-center gap-1 rounded-lg border border-border-subtle px-2 py-1 text-[11px] text-ink-secondary hover:text-ink-primary"
                    >
                      <Copy className="h-3 w-3" /> Dupliquer
                    </button>
                    {theme.status !== 'published' && theme.status !== 'archived' && (
                      <button
                        type="button"
                        onClick={() => void runAction('publish', theme)}
                        className="inline-flex items-center gap-1 rounded-lg bg-accent px-2 py-1 text-[11px] font-semibold text-accent-contrast"
                      >
                        <Send className="h-3 w-3" /> Publier
                      </button>
                    )}
                    {theme.status === 'published' && !isDefault && (
                      <button
                        type="button"
                        onClick={() => void runAction('default', theme)}
                        className="inline-flex items-center gap-1 rounded-lg border border-border-subtle px-2 py-1 text-[11px] text-ink-secondary hover:text-ink-primary"
                      >
                        <Star className="h-3 w-3" /> Défaut
                      </button>
                    )}
                    {theme.status !== 'archived' && !isDefault && !isMandatory && (
                      <button
                        type="button"
                        onClick={() => void runAction('archive', theme)}
                        className="inline-flex items-center gap-1 rounded-lg border border-border-subtle px-2 py-1 text-[11px] text-red-200 hover:bg-red-500/10"
                      >
                        <Archive className="h-3 w-3" /> Archiver
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>

          {appearance && (
            <section className="glass-tier-3 space-y-4 rounded-2xl border border-border-subtle p-5">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="h-4 w-4 text-accent" />
                <div>
                  <h3 className="text-sm font-semibold text-ink-primary">Priorité des configurations</h3>
                  <p className="text-[11px] text-ink-secondary">
                    Sécurité &gt; thème obligatoire &gt; thème de rôle &gt; préférence personnelle &gt; thème global.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                <label className="text-xs">
                  <span className="mb-1 block text-ink-secondary">Thème global par défaut</span>
                  <select
                    value={appearance.defaultThemeId}
                    onChange={(e) => setAppearance({ ...appearance, defaultThemeId: e.target.value })}
                    className="w-full rounded-xl px-3 py-2 text-xs"
                  >
                    {themes
                      .filter((theme) => theme.status === 'published')
                      .map((theme) => (
                        <option key={theme.id} value={theme.id}>
                          {theme.name}
                        </option>
                      ))}
                  </select>
                </label>
                <label className="text-xs">
                  <span className="mb-1 block text-ink-secondary">Thème obligatoire (verrouille le choix)</span>
                  <select
                    value={appearance.mandatoryThemeId ?? ''}
                    onChange={(e) =>
                      setAppearance({ ...appearance, mandatoryThemeId: e.target.value || null })
                    }
                    className="w-full rounded-xl px-3 py-2 text-xs"
                  >
                    <option value="">Aucun — choix autorisé</option>
                    {themes
                      .filter((theme) => theme.status === 'published')
                      .map((theme) => (
                        <option key={theme.id} value={theme.id}>
                          {theme.name}
                        </option>
                      ))}
                  </select>
                </label>
                <div className="space-y-2 text-xs">
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={appearance.allowUserThemeSelection}
                      onChange={(e) =>
                        setAppearance({ ...appearance, allowUserThemeSelection: e.target.checked })
                      }
                    />
                    Autoriser le choix personnel
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={appearance.allowUserLayoutCustomization}
                      onChange={(e) =>
                        setAppearance({
                          ...appearance,
                          allowUserLayoutCustomization: e.target.checked,
                        })
                      }
                    />
                    Autoriser les préférences de mise en page
                  </label>
                </div>
              </div>

              <div>
                <div className="mb-2 text-xs font-medium text-ink-secondary">Thème par rôle</div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
                  {roles.map((role) => (
                    <label key={role.name} className="text-[11px]">
                      <span className="mb-1 block text-ink-muted">{role.name}</span>
                      <select
                        value={roleThemeDraft[role.name] ?? ''}
                        onChange={(e) =>
                          setRoleThemeDraft((prev) => {
                            const next = { ...prev };
                            if (!e.target.value) delete next[role.name];
                            else next[role.name] = e.target.value;
                            return next;
                          })
                        }
                        className="w-full rounded-lg px-2 py-1.5 text-[11px]"
                      >
                        <option value="">Thème global</option>
                        {themes
                          .filter((theme) => theme.status === 'published')
                          .map((theme) => (
                            <option key={theme.id} value={theme.id}>
                              {theme.name}
                            </option>
                          ))}
                      </select>
                    </label>
                  ))}
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => void saveAppearance()}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-accent-contrast"
                >
                  <Save className="h-3.5 w-3.5" /> Enregistrer les priorités
                </button>
              </div>
            </section>
          )}
        </>
      )}

      {editor && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Éditeur de thème"
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/80 p-4 backdrop-blur-md"
        >
          <div className="glass-tier-3 my-5 w-full max-w-6xl space-y-4 rounded-2xl border border-border-strong p-6">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2">
                <Palette className="h-5 w-5 text-accent" />
                <div>
                  <h3 className="text-base font-bold text-ink-primary">
                    {editor.id ? `Éditer « ${editor.name} »` : 'Créer un thème'}
                  </h3>
                  <p className="text-xs text-ink-secondary">
                    Aperçu temps réel sur les surfaces de l’application. Couleurs validées côté serveur.
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="Fermer"
                onClick={() => setEditor(null)}
                className="rounded-lg p-1 text-ink-muted hover:text-ink-primary"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-5 xl:grid-cols-[1.15fr_0.85fr]">
              <div className="space-y-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="text-xs">
                    <span className="mb-1 block text-ink-secondary">Nom du thème</span>
                    <input
                      value={editor.name}
                      onChange={(e) => setEditor({ ...editor, name: e.target.value })}
                      className="w-full rounded-xl px-3 py-2 text-xs"
                    />
                  </label>
                  <label className="text-xs">
                    <span className="mb-1 block text-ink-secondary">Style de rendu</span>
                    <select
                      value={editor.style}
                      onChange={(e) => setEditor({ ...editor, style: e.target.value as ThemeStyle })}
                      className="w-full rounded-xl px-3 py-2 text-xs"
                    >
                      <option value="neutral">Neutre — surfaces opaques</option>
                      <option value="glass">Liquid Glass — transparence</option>
                    </select>
                  </label>
                </div>

                <label className="block text-xs">
                  <span className="mb-1 block text-ink-secondary">Description</span>
                  <textarea
                    value={editor.description}
                    onChange={(e) => setEditor({ ...editor, description: e.target.value })}
                    rows={2}
                    className="w-full rounded-xl px-3 py-2 text-xs"
                  />
                </label>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="text-xs">
                    <span className="mb-1 block text-ink-secondary">Disponibilité</span>
                    <select
                      value={editor.availability}
                      onChange={(e) =>
                        setEditor({ ...editor, availability: e.target.value as ThemeAvailability })
                      }
                      className="w-full rounded-xl px-3 py-2 text-xs"
                    >
                      <option value="private">Privé Super Admin</option>
                      <option value="admins">Administrateurs</option>
                      <option value="group">Groupes / utilisateurs sélectionnés</option>
                      <option value="public">Public</option>
                    </select>
                  </label>
                  <label className="flex items-end gap-2 pb-2 text-xs">
                    <input
                      type="checkbox"
                      checked={editor.recommended}
                      onChange={(e) => setEditor({ ...editor, recommended: e.target.checked })}
                    />
                    <span>Marquer comme recommandé</span>
                  </label>
                </div>

                {editor.availability === 'group' && (
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                    <div>
                      <div className="mb-1 text-xs text-ink-secondary">Rôles</div>
                      <div className="max-h-32 space-y-1 overflow-y-auto rounded-xl border border-border-subtle p-2">
                        {roles.map((role) => {
                          const checked = editor.roles.includes(role.name);
                          return (
                            <label key={role.name} className="flex items-center gap-2 px-1 py-0.5 text-[11px]">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() =>
                                  setEditor({
                                    ...editor,
                                    roles: checked
                                      ? editor.roles.filter((name) => name !== role.name)
                                      : [...editor.roles, role.name],
                                  })
                                }
                              />
                              {role.name}
                            </label>
                          );
                        })}
                      </div>
                    </div>
                    <div>
                      <div className="mb-1 text-xs text-ink-secondary">Comptes</div>
                      <div className="max-h-32 space-y-1 overflow-y-auto rounded-xl border border-border-subtle p-2">
                        {users.map((user) => {
                          const checked = editor.userIds.includes(user.id);
                          return (
                            <label key={user.id} className="flex items-center gap-2 px-1 py-0.5 text-[11px]">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() =>
                                  setEditor({
                                    ...editor,
                                    userIds: checked
                                      ? editor.userIds.filter((id) => id !== user.id)
                                      : [...editor.userIds, user.id],
                                  })
                                }
                              />
                              @{user.userName}
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}

                {COLOR_GROUPS.map((group) => (
                  <div key={group.title}>
                    <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                      {group.title}
                    </div>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {group.keys.map(([key, label]) => (
                        <ColorField
                          key={key}
                          label={label}
                          value={String(editor.tokens[key])}
                          onChange={(value) =>
                            setEditor({
                              ...editor,
                              tokens: { ...editor.tokens, [key]: value },
                            })
                          }
                        />
                      ))}
                    </div>
                  </div>
                ))}

                <div>
                  <div className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                    Typographie, formes &amp; animation
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <label className="text-[11px]">
                      <span className="mb-1 block text-ink-secondary">Police principale</span>
                      <select
                        value={editor.tokens.fontSans}
                        onChange={(e) =>
                          setEditor({
                            ...editor,
                            tokens: { ...editor.tokens, fontSans: e.target.value },
                          })
                        }
                        className="w-full rounded-lg px-2 py-1.5 text-[11px]"
                      >
                        {FONT_OPTIONS.map((font) => (
                          <option key={font.label} value={font.value}>
                            {font.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="text-[11px]">
                      <span className="mb-1 block text-ink-secondary">Police monospace</span>
                      <select
                        value={editor.tokens.fontMono}
                        onChange={(e) =>
                          setEditor({
                            ...editor,
                            tokens: { ...editor.tokens, fontMono: e.target.value },
                          })
                        }
                        className="w-full rounded-lg px-2 py-1.5 text-[11px]"
                      >
                        {MONO_OPTIONS.map((font) => (
                          <option key={font.label} value={font.value}>
                            {font.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    {[
                      ['radiusCard', 'Arrondi cartes (px)', 0, 32],
                      ['radiusControl', 'Arrondi contrôles (px)', 0, 24],
                      ['spacingUnit', 'Unité d’espacement (px)', 2, 10],
                      ['transitionMs', 'Animation (ms)', 0, 800],
                    ].map(([key, label, min, max]) => (
                      <label key={String(key)} className="text-[11px]">
                        <span className="mb-1 block text-ink-secondary">{label}</span>
                        <input
                          type="number"
                          min={min as number}
                          max={max as number}
                          value={Number(editor.tokens[key as keyof ThemeTokensDto])}
                          onChange={(e) =>
                            setEditor({
                              ...editor,
                              tokens: {
                                ...editor.tokens,
                                [key as keyof ThemeTokensDto]: Number(e.target.value),
                              },
                            })
                          }
                          className="w-full rounded-lg px-2 py-1.5 font-mono text-[11px]"
                        />
                      </label>
                    ))}
                    {(['shadowSoft', 'shadowStrong'] as const).map((key) => (
                      <label key={key} className="text-[11px] sm:col-span-2">
                        <span className="mb-1 block text-ink-secondary">
                          {key === 'shadowSoft' ? 'Ombre douce (CSS)' : 'Ombre forte (CSS)'}
                        </span>
                        <input
                          value={editor.tokens[key]}
                          onChange={(e) =>
                            setEditor({
                              ...editor,
                              tokens: { ...editor.tokens, [key]: e.target.value },
                            })
                          }
                          spellCheck={false}
                          className="w-full rounded-lg px-2 py-1.5 font-mono text-[11px]"
                        />
                      </label>
                    ))}
                  </div>
                </div>
              </div>

              <div className="space-y-3">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-ink-primary">
                  <Eye className="h-4 w-4 text-accent" /> Aperçu en temps réel
                </div>
                <div className="flex flex-wrap gap-1">
                  {PREVIEW_TABS.map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setPreviewTab(tab)}
                      className={`rounded-lg px-2 py-1 text-[11px] ${
                        previewTab === tab
                          ? 'bg-accent font-semibold text-accent-contrast'
                          : 'border border-border-subtle text-ink-secondary'
                      }`}
                    >
                      {tab}
                    </button>
                  ))}
                </div>
                <div
                  className="overflow-hidden rounded-2xl border p-4"
                  style={{
                    background: `linear-gradient(160deg, ${editor.tokens.canvas}, ${editor.tokens.waveDeepMid})`,
                    color: editor.tokens.textPrimary,
                    fontFamily: editor.tokens.fontSans,
                    borderColor: editor.tokens.borderSubtle,
                  }}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] uppercase tracking-wider opacity-70">{previewTab}</span>
                    <span
                      className="h-6 w-6 rounded-lg"
                      style={{ background: editor.tokens.accentPrimary }}
                    />
                  </div>

                  {previewTab === 'Accueil' && (
                    <>
                      <h4 className="mt-3 text-lg font-semibold">Bibliothèque</h4>
                      <p className="mt-1 text-xs" style={{ color: editor.tokens.textSecondary }}>
                        Reprendre là où vous vous êtes arrêté.
                      </p>
                      <div className="mt-3 grid grid-cols-2 gap-2">
                        {[0, 1].map((index) => (
                          <div
                            key={index}
                            className="overflow-hidden border"
                            style={{
                              background: editor.tokens.surface,
                              borderColor: editor.tokens.borderSubtle,
                              borderRadius: editor.tokens.radiusCard,
                            }}
                          >
                            <div
                              className="h-12"
                              style={{
                                background:
                                  index === 0
                                    ? `linear-gradient(135deg, ${editor.tokens.waveMidCenter}, ${editor.tokens.canvas})`
                                    : `linear-gradient(135deg, ${editor.tokens.waveDeepStart}, ${editor.tokens.accentSoft})`,
                              }}
                            />
                            <div className="p-2">
                              <div className="text-[11px] font-medium">Jeu {index + 1}</div>
                              <div className="text-[10px]" style={{ color: editor.tokens.textMuted }}>
                                {index === 0 ? 'Installé' : 'Dans la bibliothèque'}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </>
                  )}

                  {(previewTab === 'Bibliothèque' || previewTab === 'Découvrir') && (
                    <div className="mt-3">
                      <div
                        className="flex items-center gap-2 rounded-lg border px-2 py-1.5 text-[11px]"
                        style={{
                          background: editor.tokens.base,
                          borderColor: editor.tokens.borderSubtle,
                          borderRadius: editor.tokens.radiusControl,
                        }}
                      >
                        <span style={{ color: editor.tokens.accentPrimary }}>⌕</span>
                        <span style={{ color: editor.tokens.textMuted }}>Rechercher un jeu…</span>
                      </div>
                      {['Tous', 'Favoris', 'Installés'].map((filter, index) => (
                        <div
                          key={filter}
                          className="mt-1.5 flex items-center justify-between rounded-lg px-2 py-1.5 text-[11px]"
                          style={{
                            background: index === 0 ? editor.tokens.accentSoft : editor.tokens.surface,
                            color: index === 0 ? editor.tokens.accentPrimary : editor.tokens.textSecondary,
                            borderRadius: editor.tokens.radiusControl,
                          }}
                        >
                          <span>{filter}</span>
                          <span>{index + 2}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {previewTab === 'Profil' && (
                    <div className="mt-3 flex items-center gap-3">
                      <div
                        className="flex h-12 w-12 items-center justify-center rounded-full text-base font-bold"
                        style={{ background: editor.tokens.accentPrimary, color: editor.tokens.accentContrast }}
                      >
                        K
                      </div>
                      <div>
                        <div className="text-sm font-semibold">Kenktra_7003</div>
                        <div className="text-[11px]" style={{ color: editor.tokens.textSecondary }}>
                          Niveau 12 · 148 h jouées
                        </div>
                      </div>
                    </div>
                  )}

                  {previewTab === 'Jeu' && (
                    <div className="mt-3 flex gap-3">
                      <div
                        className="h-20 w-16 shrink-0 rounded-lg"
                        style={{
                          background: `linear-gradient(160deg, ${editor.tokens.waveMidCenter}, ${editor.tokens.accentSoft})`,
                          borderRadius: editor.tokens.radiusCard,
                        }}
                      />
                      <div className="min-w-0">
                        <div className="text-sm font-semibold">Nebula Vanguard</div>
                        <div className="text-[11px]" style={{ color: editor.tokens.textSecondary }}>
                          Action · Web &amp; Desktop · 4,6 ★
                        </div>
                        <div className="mt-2 flex gap-1.5">
                          <span
                            className="rounded-lg px-2 py-1 text-[10px] font-semibold"
                            style={{
                              background: editor.tokens.accentPrimary,
                              color: editor.tokens.accentContrast,
                              borderRadius: editor.tokens.radiusControl,
                            }}
                          >
                            Jouer
                          </span>
                          <span
                            className="rounded-lg border px-2 py-1 text-[10px]"
                            style={{ borderColor: editor.tokens.borderSubtle }}
                          >
                            Télécharger
                          </span>
                        </div>
                      </div>
                    </div>
                  )}

                  {previewTab === 'Paramètres' && (
                    <div className="mt-3 space-y-1.5">
                      {['Thème et apparence', 'Préférences de notifications', 'Sessions actives'].map(
                        (label) => (
                          <div
                            key={label}
                            className="flex items-center justify-between border px-2 py-1.5 text-[11px]"
                            style={{
                              background: editor.tokens.surface,
                              borderColor: editor.tokens.borderSubtle,
                              borderRadius: editor.tokens.radiusControl,
                            }}
                          >
                            <span>{label}</span>
                            <span style={{ color: editor.tokens.textMuted }}>›</span>
                          </div>
                        ),
                      )}
                    </div>
                  )}

                  {previewTab === 'Menu' && (
                    <div className="mt-3 space-y-1">
                      {['Accueil', 'Découvrir', 'Bibliothèque', 'Paramètres'].map((label, index) => (
                        <div
                          key={label}
                          className="px-2 py-1.5 text-[11px]"
                          style={{
                            background: index === 0 ? editor.tokens.accentSoft : 'transparent',
                            color: index === 0 ? editor.tokens.accentPrimary : editor.tokens.textSecondary,
                            borderRadius: editor.tokens.radiusControl,
                          }}
                        >
                          {label}
                        </div>
                      ))}
                    </div>
                  )}

                  {previewTab === 'Modale' && (
                    <div
                      className="mt-3 border p-3"
                      style={{
                        background: editor.tokens.elevated,
                        borderColor: editor.tokens.borderSubtle,
                        borderRadius: editor.tokens.radiusCard,
                        boxShadow: editor.tokens.shadowStrong,
                      }}
                    >
                      <div className="text-sm font-semibold">Confirmer la suppression ?</div>
                      <p className="mt-1 text-[11px]" style={{ color: editor.tokens.textSecondary }}>
                        Cette action est journalisée et nécessite une confirmation.
                      </p>
                      <div className="mt-3 flex justify-end gap-2">
                        <button
                          type="button"
                          className="rounded-lg border px-2 py-1 text-[10px]"
                          style={{
                            borderColor: editor.tokens.borderStrong,
                            color: editor.tokens.textSecondary,
                          }}
                        >
                          Annuler
                        </button>
                        <button
                          type="button"
                          className="rounded-lg px-2 py-1 text-[10px] font-semibold"
                          style={{
                            background: editor.tokens.accentPrimary,
                            color: editor.tokens.accentContrast,
                          }}
                        >
                          Confirmer
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                <div className="rounded-xl border border-border-subtle bg-base/60 p-3 text-[11px] text-ink-secondary">
                  <div className="font-semibold text-ink-primary">Portées du thème</div>
                  <p className="mt-1">
                    {editor.availability === 'public'
                      ? 'Tous les utilisateurs autorisés peuvent le sélectionner.'
                      : editor.availability === 'admins'
                        ? 'Réservé aux administrateurs.'
                        : editor.availability === 'group'
                          ? `${editor.roles.length} rôle(s), ${editor.userIds.length} compte(s).`
                          : 'Visible uniquement par le Super Admin.'}
                  </p>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap justify-end gap-2 border-t border-border-subtle pt-3">
              <button
                type="button"
                onClick={() => setEditor(null)}
                className="rounded-xl border border-border-subtle bg-base px-4 py-2 text-xs text-ink-secondary"
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void saveEditor(false)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-border-subtle bg-base px-4 py-2 text-xs text-ink-primary disabled:opacity-50"
              >
                <Save className="h-3.5 w-3.5" /> Enregistrer le brouillon
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void saveEditor(true)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-accent-contrast disabled:opacity-50"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                {saving ? 'Enregistrement…' : 'Enregistrer et publier'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
