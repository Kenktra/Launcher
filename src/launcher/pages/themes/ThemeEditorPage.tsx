import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Check,
  Download,
  Palette,
  Plus,
  Store,
  RotateCcw,
  Save,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Wand2,
} from 'lucide-react';
import { ConfirmDialog } from '@/components/ui/ModalDialog';
import { PageHeader } from '@/launcher/components';
import { OnyxHint } from '@/launcher/mascot/OnyxMascot';
import { useToastStore } from '@/stores/toastStore';
import { useLauncherStore } from '@/launcher/store';
import { LIQUID_GLASS_THEME_LIST } from '@/stores/themeStore';
import { visibleBackgroundOptions } from '@/launcher/backgrounds/catalog';
import { useCustomizerStore } from '@/launcher/customizer/store';
import { contrastForHex } from '@/launcher/themes/color';
import { autoFixThemeContrast, checkThemeContrast } from '@/launcher/themes/contrast';
import {
  ANIMATION_LEVELS,
  BUTTON_STYLES,
  ICON_STYLES,
  NOTIFICATION_STYLES,
  THEME_FONTS,
  WIDGET_STYLES,
  defaultThemeStyle,
  type CustomThemeStyle,
  type OwnTheme,
  type ThemeFont,
} from '@/launcher/themes/types';

const FONT_OPTIONS = Object.fromEntries(
  Object.entries(THEME_FONTS).map(([key, value]) => [key, value.label]),
) as Record<ThemeFont, string>;
import {
  applyThemeStylePreview,
  downloadThemeJson,
  restoreSavedThemeDom,
  useOwnThemeStore,
} from '@/launcher/themes/store';
import { useShopStore } from '@/launcher/shop/store';

function ColorField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-black/15 px-2.5 py-2">
      <span className="text-xs font-medium text-ink-secondary">{label}</span>
      <span className="flex items-center gap-2">
        <span className="font-mono text-[10px] text-ink-muted">{value}</span>
        <input
          type="color"
          value={value}
          aria-label={label}
          onChange={(event) => onChange(event.target.value.toUpperCase())}
          className="h-7 w-9 cursor-pointer rounded border border-white/15 bg-transparent p-0.5"
        />
      </span>
    </label>
  );
}

function RangeField({
  label,
  value,
  min,
  max,
  unit,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  unit: string;
  onChange: (value: number) => void;
}) {
  return (
    <label className="block">
      <span className="flex items-center justify-between gap-2 text-xs font-medium text-ink-secondary">
        {label}
        <span className="text-[10px] text-ink-muted">
          {value}
          {unit}
        </span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={1}
        value={value}
        aria-label={label}
        onChange={(event) => onChange(Number(event.target.value))}
        className="mt-1 w-full accent-[var(--accent-primary)]"
      />
    </label>
  );
}

function SelectField<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: Record<T, string>;
  onChange: (value: T) => void;
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-ink-secondary">{label}</span>
      <select
        value={value}
        aria-label={label}
        onChange={(event) => onChange(event.target.value as T)}
        className="w-full rounded-lg border border-white/12 bg-base px-2.5 py-2 text-xs text-ink-primary outline-none focus:border-accent/60"
      >
        {(Object.keys(options) as T[]).map((key) => (
          <option key={key} value={key}>
            {options[key]}
          </option>
        ))}
      </select>
    </label>
  );
}

export function ThemeEditorPage() {
  const profile = useLauncherStore((state) => state.profile);
  const pushToast = useToastStore((state) => state.pushToast);
  const themes = useOwnThemeStore((state) => state.themes);
  const activeThemeId = useOwnThemeStore((state) => state.activeThemeId);
  const saveTheme = useOwnThemeStore((state) => state.saveTheme);
  const deleteTheme = useOwnThemeStore((state) => state.deleteTheme);
  const duplicateTheme = useOwnThemeStore((state) => state.duplicateTheme);
  const applyTheme = useOwnThemeStore((state) => state.applyTheme);
  const dedsecUnlocked = useCustomizerStore((state) => state.dedsecUnlocked);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('Mon thème 1');
  const [description, setDescription] = useState('');
  const [author, setAuthor] = useState(profile?.displayName ?? 'Boss');
  const [style, setStyle] = useState<CustomThemeStyle>(() => defaultThemeStyle('neutral-gray'));
  const [deleteTarget, setDeleteTarget] = useState<OwnTheme | null>(null);

  const backgrounds = useMemo(() => visibleBackgroundOptions(dedsecUnlocked), [dedsecUnlocked]);
  const report = useMemo(() => checkThemeContrast(style), [style]);
  // Aperçu en temps réel dans tout le launcher tant que la page est ouverte.
  useEffect(() => {
    applyThemeStylePreview(style, { name, description });
  }, [style, name, description]);

  // En quittant l'éditeur, on restaure le thème réellement enregistré.
  useEffect(() => () => restoreSavedThemeDom(), []);

  const updateStyle = <K extends keyof CustomThemeStyle>(key: K, value: CustomThemeStyle[K]) => {
    setStyle((current) => ({ ...current, [key]: value }));
  };

  const startNew = (baseThemeId = 'neutral-gray') => {
    setEditingId(null);
    setName(`Mon thème ${themes.length + 1}`);
    setDescription('');
    setAuthor(profile?.displayName ?? 'Boss');
    setStyle(defaultThemeStyle(baseThemeId));
  };

  const loadTheme = (theme: OwnTheme) => {
    setEditingId(theme.id);
    setName(theme.name);
    setDescription(theme.description);
    setAuthor(theme.author);
    setStyle({ ...theme.style });
  };

  const handleSave = (applyAfter = false): string | null => {
    const result = saveTheme({ id: editingId ?? undefined, name, description, author, style });
    if (!result.ok || !result.id) {
      pushToast({ tone: 'error', title: 'Enregistrement impossible', description: result.error });
      return null;
    }
    setEditingId(result.id);
    if (applyAfter) {
      applyTheme(result.id);
      pushToast({ tone: 'success', title: 'Thème appliqué', description: `${name} est actif sur ce launcher.` });
    } else {
      pushToast({ tone: 'success', title: 'Thème enregistré', description: `${name} est conservé pour ce compte local.` });
    }
    return result.id;
  };

  const handlePublishToShop = () => {
    const id = handleSave(false);
    if (!id) return;
    const theme = useOwnThemeStore.getState().themes.find((entry) => entry.id === id);
    if (!theme) return;
    const result = useShopStore.getState().publish(
      {
        kind: 'themes',
        name: theme.name,
        author: theme.author || profile?.displayName || 'Boss',
        description: theme.description,
        version: '1.0.0',
        payload: { theme: { name: theme.name, description: theme.description, author: theme.author, style: theme.style } },
      },
      { pseudo: profile?.pseudo ?? 'local', isAdmin: false },
    );
    pushToast(
      result.ok
        ? {
            tone: 'success',
            title: result.updated ? 'Publication mise à jour dans la boutique' : 'Thème publié dans la boutique',
            description: `${theme.name} est visible dans la boutique locale sur cet appareil.`,
          }
        : { tone: 'error', title: 'Publication impossible', description: result.error },
    );
  };

  const handleExport = () => {
    const theme: OwnTheme = {
      id: editingId ?? 'own-export',
      name: name.trim() || 'Mon thème',
      description,
      author,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      style,
    };
    const ok = downloadThemeJson(theme);
    pushToast(
      ok
        ? { tone: 'success', title: 'Thème exporté', description: 'Fichier .onyx-theme.json téléchargé.' }
        : { tone: 'info', title: 'Export indisponible', description: 'Le téléchargement de fichier n’est pas disponible ici.' },
    );
  };

  const previewSurface =
    style.widgetStyle === 'outline'
      ? 'transparent'
      : style.widgetStyle === 'solid'
        ? style.surface
        : `color-mix(in srgb, ${style.surface} ${Math.round(100 - style.translucency * 0.45)}%, transparent)`;
  const previewRadius = style.buttonStyle === 'pill' ? 999 : style.buttonStyle === 'square' ? 4 : Math.round(style.radius * 0.6);

  return (
    <div className="max-w-6xl">
      <PageHeader
        title="Éditeur de thèmes"
        description="Crée ton univers visuel : couleurs, fond animé, typographie, formes, matière et animations. L’aperçu est en temps réel et le contraste est contrôlé automatiquement."
        actions={
          <div className="flex flex-wrap gap-1.5">
            <Link
              to="/shop"
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.04] px-3 py-2 text-xs font-medium text-ink-secondary hover:bg-white/[0.08] hover:text-ink-primary"
            >
              Boutique
            </Link>
            <button
              type="button"
              onClick={() => startNew('neutral-gray')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.04] px-3 py-2 text-xs font-medium text-ink-secondary hover:bg-white/[0.08] hover:text-ink-primary"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" /> Nouveau thème
            </button>
          </div>
        }
      />
      <OnyxHint context="theme" className="mb-4" />

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_23rem]">
        <div className="space-y-4">
          <section className="liquid-glass-panel rounded-2xl border border-white/10 bg-white/[0.03] p-4" aria-label="Identité du thème">
            <h2 className="text-sm font-semibold text-ink-primary">Identité</h2>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <label className="block sm:col-span-2">
                <span className="mb-1 block text-xs font-medium text-ink-secondary">Nom du thème</span>
                <input
                  type="text"
                  value={name}
                  maxLength={60}
                  aria-label="Nom du thème"
                  onChange={(event) => setName(event.target.value)}
                  className="w-full rounded-lg border border-white/12 bg-black/20 px-2.5 py-2 text-sm text-ink-primary outline-none focus:border-accent/60"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-ink-secondary">Auteur</span>
                <input
                  type="text"
                  value={author}
                  maxLength={60}
                  aria-label="Auteur"
                  onChange={(event) => setAuthor(event.target.value)}
                  className="w-full rounded-lg border border-white/12 bg-black/20 px-2.5 py-2 text-xs text-ink-primary outline-none focus:border-accent/60"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-ink-secondary">Thème de base</span>
                <select
                  value={style.baseThemeId}
                  aria-label="Thème de base"
                  onChange={(event) => updateStyle('baseThemeId', event.target.value)}
                  className="w-full rounded-lg border border-white/12 bg-base px-2.5 py-2 text-xs text-ink-primary outline-none focus:border-accent/60"
                >
                  {LIQUID_GLASS_THEME_LIST.map((theme) => (
                    <option key={theme.id} value={theme.id}>
                      {theme.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block sm:col-span-2">
                <span className="mb-1 block text-xs font-medium text-ink-secondary">Description</span>
                <textarea
                  value={description}
                  rows={2}
                  maxLength={300}
                  aria-label="Description du thème"
                  onChange={(event) => setDescription(event.target.value)}
                  placeholder="L’ambiance de ton thème en quelques mots…"
                  className="w-full resize-none rounded-lg border border-white/12 bg-black/20 px-2.5 py-2 text-xs text-ink-primary outline-none placeholder:text-ink-muted focus:border-accent/60"
                />
              </label>
            </div>
          </section>

          <section className="liquid-glass-panel rounded-2xl border border-white/10 bg-white/[0.03] p-4" aria-label="Couleurs du thème">
            <h2 className="text-sm font-semibold text-ink-primary">Couleurs</h2>
            <p className="mt-1 text-xs text-ink-muted">Couleurs principales, secondaires, arrière-plan, surfaces et textes.</p>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              <ColorField label="Accent principal" value={style.accent} onChange={(value) => updateStyle('accent', value)} />
              <ColorField label="Accent secondaire" value={style.secondary} onChange={(value) => updateStyle('secondary', value)} />
              <ColorField label="Arrière-plan" value={style.canvas} onChange={(value) => updateStyle('canvas', value)} />
              <ColorField label="Surface des cartes" value={style.surface} onChange={(value) => updateStyle('surface', value)} />
              <ColorField label="Texte principal" value={style.textPrimary} onChange={(value) => updateStyle('textPrimary', value)} />
              <ColorField label="Texte secondaire" value={style.textSecondary} onChange={(value) => updateStyle('textSecondary', value)} />
            </div>
          </section>

          <section className="liquid-glass-panel rounded-2xl border border-white/10 bg-white/[0.03] p-4" aria-label="Ambiance et formes">
            <h2 className="text-sm font-semibold text-ink-primary">Ambiance, formes et matière</h2>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1 block text-xs font-medium text-ink-secondary">Fond animé</span>
                <select
                  value={style.backgroundId}
                  aria-label="Fond animé"
                  onChange={(event) => updateStyle('backgroundId', event.target.value)}
                  className="w-full rounded-lg border border-white/12 bg-base px-2.5 py-2 text-xs text-ink-primary outline-none focus:border-accent/60"
                >
                  {backgrounds.map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.name}
                    </option>
                  ))}
                </select>
              </label>
              <SelectField label="Typographie" value={style.fontFamily} options={FONT_OPTIONS} onChange={(value) => updateStyle('fontFamily', value)} />
              <SelectField label="Apparence des boutons" value={style.buttonStyle} options={BUTTON_STYLES} onChange={(value) => updateStyle('buttonStyle', value)} />
              <SelectField label="Niveau d’animation" value={style.animation} options={ANIMATION_LEVELS} onChange={(value) => updateStyle('animation', value)} />
              <SelectField label="Style des icônes" value={style.iconStyle} options={ICON_STYLES} onChange={(value) => updateStyle('iconStyle', value)} />
              <SelectField label="Style des widgets" value={style.widgetStyle} options={WIDGET_STYLES} onChange={(value) => updateStyle('widgetStyle', value)} />
              <SelectField label="Style des notifications" value={style.notificationStyle} options={NOTIFICATION_STYLES} onChange={(value) => updateStyle('notificationStyle', value)} />
              <div className="grid gap-2">
                <RangeField label="Arrondi des cartes" value={style.radius} min={0} max={28} unit=" px" onChange={(value) => updateStyle('radius', value)} />
                <RangeField label="Bordures" value={style.borderWidth} min={0} max={3} unit=" px" onChange={(value) => updateStyle('borderWidth', value)} />
              </div>
              <RangeField label="Transparence" value={style.translucency} min={30} max={95} unit=" %" onChange={(value) => updateStyle('translucency', value)} />
              <RangeField label="Flou" value={style.blur} min={0} max={40} unit=" px" onChange={(value) => updateStyle('blur', value)} />
              <RangeField label="Ombres" value={style.shadow} min={0} max={100} unit=" %" onChange={(value) => updateStyle('shadow', value)} />
            </div>
            <p className="mt-2 text-[11px] text-ink-muted">
              Les typographies proposées sont des polices système compatibles : aucun téléchargement externe n’est nécessaire.
            </p>
          </section>

          <section className="liquid-glass-panel rounded-2xl border border-white/10 bg-white/[0.03] p-4" aria-label="Mes thèmes">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-ink-primary">Mes thèmes ({themes.length})</h2>
              {activeThemeId ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-300/30 bg-emerald-300/10 px-2 py-0.5 text-[10px] font-semibold text-emerald-100">
                  <Check className="h-3 w-3" aria-hidden="true" /> Thème personnel actif
                </span>
              ) : null}
            </div>
            {themes.length === 0 ? (
              <p className="mt-2 rounded-xl border border-dashed border-white/12 bg-white/[0.02] p-3 text-xs text-ink-muted">
                Aucun thème personnel pour le moment. Règle les couleurs et la matière ci-dessus, puis enregistre ton premier thème.
              </p>
            ) : (
              <ul data-testid="own-themes-list" className="mt-3 space-y-2">
                {themes.map((theme) => (
                  <li key={theme.id} className="flex flex-wrap items-center gap-2 rounded-xl border border-white/10 bg-black/15 px-3 py-2">
                    <span className="flex shrink-0 gap-1" aria-hidden="true">
                      {[theme.style.accent, theme.style.secondary, theme.style.canvas].map((color) => (
                        <span key={color} className="h-5 w-5 rounded-md border border-white/20" style={{ backgroundColor: color }} />
                      ))}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-xs font-semibold text-ink-primary">
                        {theme.name}
                        {activeThemeId === theme.id ? <span className="ml-1.5 text-[10px] font-medium text-emerald-200">· actif</span> : null}
                      </span>
                      <span className="block truncate text-[10px] text-ink-muted">
                        {theme.author} · {theme.style.backgroundId} · {THEME_FONTS[theme.style.fontFamily].label}
                      </span>
                    </span>
                    <span className="flex flex-wrap items-center gap-1">
                      <button
                        type="button"
                        onClick={() => loadTheme(theme)}
                        aria-label={`Modifier ${theme.name}`}
                        className="rounded-md border border-white/12 px-2 py-1 text-[10px] font-medium text-ink-secondary hover:bg-white/[0.06]"
                      >
                        Modifier
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (applyTheme(theme.id)) {
                            pushToast({ tone: 'success', title: 'Thème appliqué', description: `${theme.name} est actif.` });
                          }
                        }}
                        aria-label={`Appliquer ${theme.name}`}
                        className="rounded-md border border-white/12 px-2 py-1 text-[10px] font-medium text-ink-secondary hover:bg-white/[0.06]"
                      >
                        Appliquer
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const id = duplicateTheme(theme.id);
                          if (id) pushToast({ tone: 'info', title: 'Thème dupliqué' });
                        }}
                        aria-label={`Dupliquer ${theme.name}`}
                        className="rounded-md border border-white/12 px-2 py-1 text-[10px] font-medium text-ink-secondary hover:bg-white/[0.06]"
                      >
                        Dupliquer
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(theme)}
                        aria-label={`Supprimer ${theme.name}`}
                        className="inline-flex h-6 w-6 items-center justify-center rounded-md border border-white/12 text-ink-muted hover:text-rose-200"
                      >
                        <Trash2 className="h-3 w-3" aria-hidden="true" />
                      </button>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <div className="space-y-4 lg:sticky lg:top-6 lg:self-start">
          <section className="liquid-glass-panel rounded-2xl border border-white/10 bg-white/[0.03] p-4" aria-label="Aperçu du thème">
            <h2 className="flex items-center gap-1.5 text-sm font-semibold text-ink-primary">
              <Palette className="h-3.5 w-3.5 text-accent" aria-hidden="true" /> Aperçu en temps réel
            </h2>
            <div
              data-testid="theme-preview"
              className="mt-3 overflow-hidden rounded-2xl border p-4"
              style={{
                background: style.canvas,
                color: style.textPrimary,
                fontFamily: THEME_FONTS[style.fontFamily].stack,
                borderRadius: style.radius,
                borderColor: 'rgba(255,255,255,0.18)',
                borderWidth: style.borderWidth,
              }}
            >
              <p className="text-sm font-semibold">Bienvenue, Boss</p>
              <p className="mt-0.5 text-xs" style={{ color: style.textSecondary }}>
                Aperçu du thème « {name.trim() || 'Sans nom'} » · {style.backgroundId}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                <span
                  className="px-3 py-1.5 text-xs font-semibold"
                  style={{ background: style.accent, color: contrastForHex(style.accent), borderRadius: previewRadius }}
                >
                  Action principale
                </span>
                <span
                  className="px-3 py-1.5 text-xs font-medium"
                  style={{ background: style.secondary, color: contrastForHex(style.secondary), borderRadius: previewRadius }}
                >
                  Secondaire
                </span>
              </div>
              <div
                data-testid="theme-preview-widget"
                className="mt-3 p-3"
                style={{
                  background: previewSurface,
                  border: `1px solid ${style.widgetStyle === 'outline' ? style.accent : 'rgba(255,255,255,0.16)'}`,
                  borderRadius: Math.max(6, style.radius - 4),
                  boxShadow:
                    style.shadow > 0
                      ? `0 ${Math.round(4 + style.shadow * 0.12)}px ${Math.round(12 + style.shadow * 0.3)}px rgba(0,0,0,${(0.15 + style.shadow * 0.003).toFixed(2)})`
                      : 'none',
                  backdropFilter: style.widgetStyle === 'glass' ? `blur(${style.blur}px)` : 'none',
                }}
              >
                <p className="text-xs font-semibold">Widget · {WIDGET_STYLES[style.widgetStyle]}</p>
                <p className="mt-0.5 text-[11px]" style={{ color: style.textSecondary }}>
                  Flou {style.blur} px · transparence {style.translucency} %
                </p>
              </div>
              <div
                data-testid="theme-preview-notification"
                className="mt-2 p-2.5 text-[11px]"
                style={{
                  background: style.notificationStyle === 'minimal' ? 'transparent' : style.surface,
                  border: style.notificationStyle === 'minimal' ? 'none' : '1px solid rgba(255,255,255,0.16)',
                  borderRadius: Math.max(6, style.radius - 6),
                  color: style.textPrimary,
                }}
              >
                Notification · {NOTIFICATION_STYLES[style.notificationStyle]}
              </div>
            </div>
          </section>

          <section
            data-testid="contrast-panel"
            role={report.ok ? undefined : 'alert'}
            className={`rounded-2xl border p-4 ${
              report.ok
                ? 'border-emerald-300/25 bg-emerald-300/[0.05]'
                : 'border-rose-300/30 bg-rose-400/[0.08]'
            }`}
            aria-label="Contrôle du contraste"
          >
            <h2 className="flex items-center gap-1.5 text-sm font-semibold text-ink-primary">
              {report.ok ? (
                <ShieldCheck className="h-4 w-4 text-emerald-200" aria-hidden="true" />
              ) : (
                <ShieldAlert className="h-4 w-4 text-rose-200" aria-hidden="true" />
              )}
              {report.ok ? 'Contraste lisible (WCAG AA)' : `${report.issues.length} problème(s) de lisibilité`}
            </h2>
            <ul className="mt-2 space-y-1 text-[11px] text-ink-secondary">
              <li>Texte principal : {report.ratios.textPrimary?.toFixed(2) ?? '—'}:1 (min. 4,5:1)</li>
              <li>Texte secondaire : {report.ratios.textSecondary?.toFixed(2) ?? '—'}:1 (min. 3:1)</li>
              <li>Accent sur fond : {report.ratios.accent?.toFixed(2) ?? '—'}:1 (min. 3:1)</li>
            </ul>
            {!report.ok ? (
              <>
                <ul className="mt-2 space-y-1 text-[11px] text-rose-100">
                  {report.issues.map((issue) => (
                    <li key={issue.key}>{issue.message}</li>
                  ))}
                </ul>
                <button
                  type="button"
                  onClick={() => {
                    setStyle((current) => autoFixThemeContrast(current));
                    pushToast({ tone: 'info', title: 'Contraste corrigé automatiquement' });
                  }}
                  className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.06] px-2.5 py-1.5 text-[11px] font-medium text-ink-primary hover:bg-white/[0.1]"
                >
                  <Wand2 className="h-3.5 w-3.5" aria-hidden="true" /> Corriger automatiquement
                </button>
              </>
            ) : null}
          </section>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={!report.ok || !name.trim()}
              onClick={() => handleSave(true)}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-accent px-3 py-2 text-xs font-semibold text-accent-contrast hover:opacity-90 disabled:opacity-40"
            >
              <Check className="h-3.5 w-3.5" aria-hidden="true" /> Enregistrer et appliquer
            </button>
            <button
              type="button"
              disabled={!report.ok || !name.trim()}
              onClick={() => handleSave(false)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.05] px-3 py-2 text-xs font-medium text-ink-primary hover:bg-white/[0.09] disabled:opacity-40"
            >
              <Save className="h-3.5 w-3.5" aria-hidden="true" /> Enregistrer
            </button>
            <button
              type="button"
              disabled={!report.ok || !name.trim()}
              onClick={handlePublishToShop}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 px-3 py-2 text-xs font-medium text-ink-secondary hover:bg-white/[0.06] disabled:opacity-40"
            >
              <Store className="h-3.5 w-3.5" aria-hidden="true" /> Publier dans la boutique
            </button>
            <button
              type="button"
              onClick={handleExport}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 px-3 py-2 text-xs font-medium text-ink-secondary hover:bg-white/[0.06]"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" /> Exporter
            </button>
            <button
              type="button"
              onClick={() => startNew(style.baseThemeId)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 px-3 py-2 text-xs font-medium text-ink-secondary hover:bg-white/[0.06]"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> Réinitialiser
            </button>
          </div>
          {!report.ok ? (
            <p className="text-[11px] text-rose-100">
              Enregistrement et application bloqués tant que le texte reste difficile à lire. Utilise « Corriger automatiquement » ou ajuste les couleurs.
            </p>
          ) : null}
        </div>
      </div>

      <ConfirmDialog
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            deleteTheme(deleteTarget.id);
            if (editingId === deleteTarget.id) startNew();
            pushToast({ tone: 'info', title: 'Thème supprimé', description: deleteTarget.name });
          }
          setDeleteTarget(null);
        }}
        title="Supprimer ce thème ?"
        description="Le thème personnel est retiré de ce compte local. Les autres thèmes et réglages ne changent pas."
        confirmLabel="Supprimer"
        destructive
      />
    </div>
  );
}

