import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  ArrowLeft,
  Check,
  ClipboardCopy,
  FileJson,
  Loader2,
  Palette,
  Sparkles,
  Wand2,
  X,
} from 'lucide-react';
import {
  BACKGROUND_PAGE_KEYS,
  BACKGROUND_PAGES,
  visibleBackgroundOptions,
} from '@/launcher/backgrounds/catalog';
import {
  DEFAULT_UI_CUSTOMIZATION,
  LIQUID_GLASS_THEME_LIST,
  type UiCustomization,
} from '@/stores/themeStore';
import { useCustomizerStore } from './store';

type CreatorTab = 'preset' | 'import' | 'prompt';

const HEX_COLOR = /^#[0-9a-f]{6}$/i;
const MAX_NAME = 40;

export interface ImportedTheme {
  name: string;
  baseThemeId: string;
  ui: UiCustomization;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function cleanColor(value: unknown): string | null {
  return typeof value === 'string' && HEX_COLOR.test(value.trim()) ? value.trim() : null;
}

function cleanNumber(value: unknown, min: number, max: number): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  return Math.min(max, Math.max(min, Math.round(value)));
}

/**
 * Valide un thème importé. Seuls le nom, la base et les réglages d'interface
 * connus sont acceptés : aucun sélecteur, aucune règle CSS libre et aucun
 * script ne peut entrer par ce chemin.
 */
export function parseImportedTheme(
  raw: string,
  options: { dedsecUnlocked: boolean },
): { theme: ImportedTheme | null; error: string | null } {
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    return { theme: null, error: 'Le texte n’est pas un JSON valide.' };
  }
  if (!isRecord(value)) {
    return { theme: null, error: 'Le thème doit être un objet JSON.' };
  }
  const name = typeof value.name === 'string' ? value.name.trim().slice(0, MAX_NAME) : '';
  if (name.length < 2) {
    return { theme: null, error: 'Le champ « name » doit contenir au moins 2 caractères.' };
  }
  const baseThemeId =
    typeof value.baseThemeId === 'string' ? value.baseThemeId.trim() : 'neutral-gray';
  const baseExists = LIQUID_GLASS_THEME_LIST.some((theme) => theme.id === baseThemeId);
  if (!baseExists) {
    return {
      theme: null,
      error: `Le champ « baseThemeId » doit être un thème existant (${LIQUID_GLASS_THEME_LIST.filter(
        (theme) => theme.id !== 'dedsec' || options.dedsecUnlocked,
      )
        .map((theme) => theme.id)
        .join(', ')}).`,
    };
  }
  if (baseThemeId === 'dedsec' && !options.dedsecUnlocked) {
    return { theme: null, error: 'Le thème DedSec est encore verrouillé.' };
  }

  const ui: UiCustomization = { ...DEFAULT_UI_CUSTOMIZATION };
  const rawUi = isRecord(value.ui) ? value.ui : {};
  ui.accent = cleanColor(rawUi.accent);
  ui.canvas = cleanColor(rawUi.canvas);
  ui.borderColor = cleanColor(rawUi.borderColor);
  ui.borderWidth = cleanNumber(rawUi.borderWidth, 0, 12);
  ui.radius = cleanNumber(rawUi.radius, 0, 40);
  ui.spacing = cleanNumber(rawUi.spacing, 0, 20);

  if (isRecord(rawUi.backgrounds)) {
    const allowed = new Set(
      visibleBackgroundOptions(options.dedsecUnlocked).map((background) => background.id),
    );
    const backgrounds: Record<string, string> = {};
    for (const [page, background] of Object.entries(rawUi.backgrounds)) {
      if (typeof background !== 'string') continue;
      if (!BACKGROUND_PAGE_KEYS.has(page)) continue;
      if (!allowed.has(background)) continue;
      backgrounds[page] = background;
    }
    if (Object.keys(backgrounds).length > 0) ui.backgrounds = backgrounds;
  }

  return { theme: { name, baseThemeId, ui }, error: null };
}

function promptForTheme(input: {
  name: string;
  mood: string;
  primary: string;
  secondary: string;
  animation: string;
  details: string;
  dedsecUnlocked: boolean;
}): string {
  const bases = LIQUID_GLASS_THEME_LIST.filter(
    (theme) => theme.id !== 'dedsec' || input.dedsecUnlocked,
  )
    .map((theme) => `- ${theme.id} — ${theme.name} (${theme.subtitle})`)
    .join('\n');
  const backgrounds = visibleBackgroundOptions(input.dedsecUnlocked)
    .filter((background) => background.id !== 'none')
    .map((background) => `- ${background.id} — ${background.name} : ${background.description}`)
    .join('\n');
  const pages = BACKGROUND_PAGES.map((page) => `"${page.key}"`).join(', ');
  const safeName = (input.name || 'Mon thème').replace(/["\\\n\r]/g, ' ').trim().slice(0, MAX_NAME);

  return `Tu es directeur artistique d’interface. Crée un thème personnel pour un launcher de jeux.

Nom demandé : ${safeName}
Ambiance : ${input.mood || 'sobre, lisible, atmosphérique'}
Couleur principale : ${input.primary}
Couleur secondaire : ${input.secondary}
Animation de fond voulue : ${input.animation}
Précisions : ${input.details || 'aucune précision supplémentaire'}

Réponds UNIQUEMENT avec un objet JSON valide, sans texte autour, au format exact suivant :
{
  "name": "${safeName}",
  "baseThemeId": "neutral-gray",
  "ui": {
    "accent": "${input.primary}",
    "canvas": "#0B0D12",
    "borderColor": null,
    "borderWidth": null,
    "radius": 12,
    "spacing": 4,
    "backgrounds": { "home": "aurora", "library": "aurora" }
  }
}

Contraintes de validation :
- "name" : 2 à ${MAX_NAME} caractères.
- "baseThemeId" : exactement un des identifiants suivants.
${bases}
- Les couleurs doivent être au format #RRGGBB. "canvas" doit rester assez sombre pour garder le texte lisible.
- "borderWidth" 0 à 12, "radius" 0 à 40, "spacing" 0 à 20, ou null pour la valeur du thème de base.
- "backgrounds" : clés uniquement parmi ${pages}. Valeurs uniquement parmi les fonds du catalogue :
${backgrounds}
- Tu peux décrire une animation originale dans une clé "animationDescription" (texte libre) : elle sera conservée avec le prompt, mais le launcher appliquera le fond du catalogue le plus proche. Une nouvelle scène demande un développement à part.
- Aucun code, aucune URL, aucun sélecteur CSS.

Choisis un fond cohérent avec l’ambiance et les couleurs, puis termine ta réponse par le JSON seul.

Précisions : ${input.details || 'aucune précision supplémentaire'}`;
}

function Field({
  label,
  children,
  hint,
}: {
  label: string;
  children: ReactNode;
  hint?: string;
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-[11px] font-medium text-ink-secondary">{label}</span>
      {children}
      {hint ? <span className="mt-1 block text-[10px] text-ink-muted">{hint}</span> : null}
    </label>
  );
}

const inputClass =
  'w-full rounded-lg border border-white/14 bg-black/25 px-2.5 py-2 text-xs text-ink-primary outline-none placeholder:text-ink-muted focus:border-accent/60';

export function ThemePromptDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const account = useCustomizerStore((state) => state.accounts[state.activeAccount]);
  const duplicateTheme = useCustomizerStore((state) => state.duplicateTheme);
  const dedsecUnlocked = useCustomizerStore((state) => state.dedsecUnlocked);
  const [tab, setTab] = useState<CreatorTab>('preset');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [presetName, setPresetName] = useState('Mon thème');
  const [presetBase, setPresetBase] = useState('neutral-gray');
  const [presetAccent, setPresetAccent] = useState('#38BDF8');
  const [presetCanvas, setPresetCanvas] = useState('');
  const [presetBackground, setPresetBackground] = useState('none');

  const [importText, setImportText] = useState('');

  const [promptName, setPromptName] = useState('Mon thème');
  const [promptMood, setPromptMood] = useState('sombre et lumineux, ambiance spatiale');
  const [promptPrimary, setPromptPrimary] = useState('#38BDF8');
  const [promptSecondary, setPromptSecondary] = useState('#A78BFA');
  const [promptAnimation, setPromptAnimation] = useState('aurore lente');
  const [promptDetails, setPromptDetails] = useState('');
  const [promptText, setPromptText] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) {
      setError(null);
      setBusy(false);
      setCopied(false);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const baseThemes = useMemo(
    () =>
      LIQUID_GLASS_THEME_LIST.filter(
        (theme) => theme.id !== 'dedsec' || dedsecUnlocked,
      ),
    [dedsecUnlocked],
  );
  const backgrounds = useMemo(() => visibleBackgroundOptions(dedsecUnlocked), [dedsecUnlocked]);
  const pages = BACKGROUND_PAGES;

  if (!open) return null;

  const createFromTheme = (theme: ImportedTheme): string | null => {
    const cleanName = theme.name.trim();
    if (cleanName.length < 2) return 'Choisis un nom de 2 caractères minimum.';
    if (account?.customThemes.some((item) => item.name.toLowerCase() === cleanName.toLowerCase())) {
      return 'Un thème personnel porte déjà ce nom.';
    }
    const id = duplicateTheme(theme.baseThemeId, cleanName);
    if (!id) return 'Création impossible : aucun compte local actif.';
    const state = useCustomizerStore.getState();
    const current = state.accounts[state.activeAccount];
    if (!current) return 'Création impossible : le compte local se prépare.';
    const customThemes = current.customThemes.map((item) =>
      item.id === id
        ? {
            ...item,
            ui: { ...item.ui, ...theme.ui },
            overrides: {},
          }
        : item,
    );
    useCustomizerStore.setState({
      accounts: {
        ...state.accounts,
        [state.activeAccount]: { ...current, customThemes },
      },
    });
    useCustomizerStore.getState().selectTheme(id);
    return null;
  };

  const createPreset = () => {
    setError(null);
    const ui: UiCustomization = {
      ...DEFAULT_UI_CUSTOMIZATION,
      accent: cleanColor(presetAccent),
      canvas: cleanColor(presetCanvas),
      backgrounds:
        presetBackground === 'none'
          ? null
          : Object.fromEntries(pages.map((page) => [page.key, presetBackground])),
    };
    const message = createFromTheme({ name: presetName, baseThemeId: presetBase, ui });
    if (message) setError(message);
    else onClose();
  };

  const applyImport = (raw: string) => {
    setError(null);
    const parsed = parseImportedTheme(raw, { dedsecUnlocked });
    if (!parsed.theme) {
      setError(parsed.error);
      return;
    }
    const message = createFromTheme(parsed.theme);
    if (message) setError(message);
    else {
      setImportText('');
      onClose();
    }
  };

  const readFile = async (file: File | null) => {
    if (!file) return;
    if (file.size > 64 * 1024) {
      setError('Le fichier dépasse 64 Ko.');
      return;
    }
    try {
      setImportText(await file.text());
      setError(null);
    } catch {
      setError('Lecture du fichier impossible.');
    }
  };

  const generatePrompt = () => {
    setPromptText(
      promptForTheme({
        name: promptName.trim().slice(0, MAX_NAME),
        mood: promptMood,
        primary: cleanColor(promptPrimary) ?? promptPrimary,
        secondary: cleanColor(promptSecondary) ?? promptSecondary,
        animation: promptAnimation,
        details: promptDetails,
        dedsecUnlocked,
      }),
    );
    setCopied(false);
    setError(null);
  };

  const copyPrompt = async () => {
    if (!promptText) return;
    try {
      await navigator.clipboard.writeText(promptText);
      setCopied(true);
    } catch {
      const area = document.createElement('textarea');
      area.value = promptText;
      area.style.position = 'fixed';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(area);
      setCopied(ok);
      if (!ok) setError('Copie impossible. Sélectionne le texte et copie-le à la main.');
    }
  };

  const TABS: { id: CreatorTab; label: string }[] = [
    { id: 'preset', label: 'Modèle' },
    { id: 'import', label: 'Importer' },
    { id: 'prompt', label: 'Prompt IA' },
  ];

  return (
    <div
      className="fixed inset-0 z-[95] flex items-center justify-center bg-black/70 p-3 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="theme-creator-title"
    >
      <div className="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-white/14 bg-base shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-white/10 px-4 py-3">
          <div>
            <h2
              id="theme-creator-title"
              className="flex items-center gap-2 text-sm font-semibold text-ink-primary"
            >
              <Wand2 className="h-4 w-4 text-accent" strokeWidth={1.8} aria-hidden="true" />
              Créer un thème
            </h2>
            <p className="mt-0.5 text-[11px] text-ink-muted">
              Trois chemins : un modèle, un fichier, ou un prompt pour ton IA.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/12 text-ink-secondary hover:bg-white/[0.08] hover:text-ink-primary"
          >
            <X className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
          </button>
        </div>

        <div className="scrollbar-thin overflow-y-auto px-4 py-3">
          <div role="tablist" aria-label="Méthode de création" className="mb-3 flex gap-1.5">
            {TABS.map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={tab === item.id}
                onClick={() => {
                  setTab(item.id);
                  setError(null);
                }}
                className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                  tab === item.id
                    ? 'border-accent/50 bg-accent/10 text-ink-primary'
                    : 'border-white/10 text-ink-secondary hover:bg-white/[0.05] hover:text-ink-primary'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          {tab === 'preset' ? (
            <div className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Nom du thème">
                  <input
                    value={presetName}
                    onChange={(event) => setPresetName(event.target.value)}
                    maxLength={MAX_NAME}
                    className={inputClass}
                  />
                </Field>
                <Field label="Thème de base">
                  <select
                    value={presetBase}
                    onChange={(event) => setPresetBase(event.target.value)}
                    className={inputClass}
                  >
                    {baseThemes.map((theme) => (
                      <option key={theme.id} value={theme.id}>
                        {theme.name}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Couleur d’accent">
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={cleanColor(presetAccent) ?? '#38BDF8'}
                      onChange={(event) => setPresetAccent(event.target.value)}
                      className="h-9 w-12 cursor-pointer rounded-lg border border-white/14 bg-black/20 p-1"
                      aria-label="Couleur d’accent"
                    />
                    <input
                      value={presetAccent}
                      onChange={(event) => setPresetAccent(event.target.value)}
                      className={inputClass}
                      aria-label="Code couleur d’accent"
                    />
                  </div>
                </Field>
                <Field label="Couleur de fond" hint="Vide : fond du thème de base.">
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={cleanColor(presetCanvas) ?? '#0B0D12'}
                      onChange={(event) => setPresetCanvas(event.target.value)}
                      className="h-9 w-12 cursor-pointer rounded-lg border border-white/14 bg-black/20 p-1"
                      aria-label="Couleur de fond"
                    />
                    <input
                      value={presetCanvas}
                      onChange={(event) => setPresetCanvas(event.target.value)}
                      placeholder="Automatique"
                      className={inputClass}
                      aria-label="Code couleur de fond"
                    />
                  </div>
                </Field>
                <Field
                  label="Fond animé"
                  hint="Le même fond est appliqué à toutes les pages du thème."
                >
                  <select
                    value={presetBackground}
                    onChange={(event) => setPresetBackground(event.target.value)}
                    className={inputClass}
                  >
                    <option value="none">Garder celui du thème</option>
                    {backgrounds.map((background) => (
                      <option key={background.id} value={background.id}>
                        {background.name}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>
              <button
                type="button"
                onClick={createPreset}
                className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-2 text-xs font-semibold text-accent-contrast hover:opacity-90"
              >
                <Sparkles className="h-3.5 w-3.5" strokeWidth={1.9} aria-hidden="true" />
                Créer et sélectionner
              </button>
            </div>
          ) : null}

          {tab === 'import' ? (
            <div className="space-y-3">
              <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3 text-[11px] leading-relaxed text-ink-secondary">
                Colle le JSON produit par ton IA, ou choisis un fichier .json. Seuls le nom, la base et
                les réglages d’apparence connus sont acceptés. Aucun code n’est exécuté.
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/14 bg-white/[0.05] px-3 py-2 text-xs font-medium text-ink-primary hover:bg-white/[0.09]">
                  <FileJson className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
                  Choisir un fichier
                  <input
                    type="file"
                    accept="application/json,.json"
                    className="sr-only"
                    onChange={(event) => void readFile(event.target.files?.[0] ?? null)}
                  />
                </label>
                <span className="text-[10px] text-ink-muted">64 Ko maximum.</span>
              </div>
              <textarea
                value={importText}
                onChange={(event) => setImportText(event.target.value)}
                rows={10}
                spellCheck={false}
                placeholder={'{\n  "name": "Mon thème",\n  "baseThemeId": "neutral-gray",\n  "ui": { "accent": "#38BDF8" }\n}'}
                className="w-full rounded-lg border border-white/14 bg-black/30 px-3 py-2 font-mono text-[11px] text-ink-primary outline-none placeholder:text-ink-muted focus:border-accent/60"
                aria-label="Thème JSON à importer"
              />
              <button
                type="button"
                onClick={() => applyImport(importText)}
                disabled={!importText.trim() || busy}
                className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-2 text-xs font-semibold text-accent-contrast hover:opacity-90 disabled:opacity-40"
              >
                {busy ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.8} aria-hidden="true" />
                ) : (
                  <Palette className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
                )}
                Importer et sélectionner
              </button>
            </div>
          ) : null}

          {tab === 'prompt' ? (
            <div className="space-y-3">
              <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3 text-[11px] leading-relaxed text-ink-secondary">
                Remplis ce que tu veux. Le launcher écrit un prompt complet pour ton IA. Le prompt finit
                par tes précisions, pour qu’elle crée un thème et une ambiance de fond sur mesure.
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Nom du thème">
                  <input
                    value={promptName}
                    onChange={(event) => setPromptName(event.target.value)}
                    maxLength={MAX_NAME}
                    className={inputClass}
                  />
                </Field>
                <Field label="Ambiance">
                  <input
                    value={promptMood}
                    onChange={(event) => setPromptMood(event.target.value)}
                    className={inputClass}
                  />
                </Field>
                <Field label="Couleur principale">
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={cleanColor(promptPrimary) ?? '#38BDF8'}
                      onChange={(event) => setPromptPrimary(event.target.value)}
                      className="h-9 w-12 cursor-pointer rounded-lg border border-white/14 bg-black/20 p-1"
                      aria-label="Couleur principale"
                    />
                    <input
                      value={promptPrimary}
                      onChange={(event) => setPromptPrimary(event.target.value)}
                      className={inputClass}
                    />
                  </div>
                </Field>
                <Field label="Couleur secondaire">
                  <div className="flex items-center gap-2">
                    <input
                      type="color"
                      value={cleanColor(promptSecondary) ?? '#A78BFA'}
                      onChange={(event) => setPromptSecondary(event.target.value)}
                      className="h-9 w-12 cursor-pointer rounded-lg border border-white/14 bg-black/20 p-1"
                      aria-label="Couleur secondaire"
                    />
                    <input
                      value={promptSecondary}
                      onChange={(event) => setPromptSecondary(event.target.value)}
                      className={inputClass}
                    />
                  </div>
                </Field>
                <Field label="Animation de fond" hint="Exemple : braises lentes, aurore, pluie de code.">
                  <input
                    value={promptAnimation}
                    onChange={(event) => setPromptAnimation(event.target.value)}
                    className={inputClass}
                  />
                </Field>
                <Field label="Ce que tu veux préciser" hint="Ce texte finit le prompt, mot pour mot.">
                  <textarea
                    value={promptDetails}
                    onChange={(event) => setPromptDetails(event.target.value)}
                    rows={3}
                    className={inputClass}
                    placeholder="Bleu glacé, reflets de verre, ambiance de nuit polaire…"
                  />
                </Field>
              </div>
              <button
                type="button"
                onClick={generatePrompt}
                className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-2 text-xs font-semibold text-accent-contrast hover:opacity-90"
              >
                <Wand2 className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
                Générer le prompt
              </button>

              {promptText ? (
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[10px] font-semibold uppercase tracking-widest text-ink-muted">
                      Prompt prêt
                    </p>
                    <button
                      type="button"
                      onClick={() => void copyPrompt()}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/14 bg-white/[0.05] px-2.5 py-1.5 text-[11px] font-medium text-ink-primary hover:bg-white/[0.09]"
                    >
                      {copied ? (
                        <Check className="h-3.5 w-3.5 text-emerald-300" strokeWidth={2} aria-hidden="true" />
                      ) : (
                        <ClipboardCopy className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
                      )}
                      {copied ? 'Copié' : 'Copier le prompt'}
                    </button>
                  </div>
                  <textarea
                    readOnly
                    value={promptText}
                    rows={9}
                    className="w-full rounded-lg border border-white/12 bg-black/30 px-3 py-2 font-mono text-[10px] leading-relaxed text-ink-secondary outline-none"
                    aria-label="Prompt généré"
                  />
                  <div className="rounded-lg border border-white/10 bg-white/[0.03] p-2.5">
                    <p className="text-[10px] leading-relaxed text-ink-muted">
                      Colle la réponse de ton IA ci-dessous. Elle doit être le JSON seul.
                    </p>
                    <textarea
                      value={importText}
                      onChange={(event) => setImportText(event.target.value)}
                      rows={4}
                      spellCheck={false}
                      placeholder="Colle le JSON renvoyé par ton IA…"
                      className="mt-1.5 w-full rounded-lg border border-white/14 bg-black/25 px-2.5 py-2 font-mono text-[10px] text-ink-primary outline-none placeholder:text-ink-muted focus:border-accent/60"
                      aria-label="Thème généré par l’IA"
                    />
                    <button
                      type="button"
                      onClick={() => applyImport(importText)}
                      disabled={!importText.trim()}
                      className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-white/14 bg-white/[0.06] px-2.5 py-1.5 text-[11px] font-medium text-ink-primary hover:bg-white/[0.1] disabled:opacity-40"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
                      Importer le thème généré
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}

          {error ? (
            <p
              role="alert"
              className="mt-3 rounded-lg border border-red-300/25 bg-red-300/10 px-3 py-2 text-[11px] leading-relaxed text-red-200"
            >
              {error}
            </p>
          ) : null}

          <p className="mt-3 text-[10px] leading-relaxed text-ink-muted">
            Le thème est enregistré pour le compte local actif. Il ne quitte pas cet appareil et n’est
            pas publié.
          </p>
        </div>
      </div>
    </div>
  );
}
