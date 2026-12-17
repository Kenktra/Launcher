import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  FileJson,
  Image as ImageIcon,
  RotateCcw,
  ShieldCheck,
  Store,
  Upload,
} from 'lucide-react';
import { PageHeader } from '@/launcher/components';
import { OnyxHint } from '@/launcher/mascot/OnyxMascot';
import { useToastStore } from '@/stores/toastStore';
import { APP_DISPLAY_VERSION } from '@/config/env';
import {
  PRESET_CATEGORIES,
  PRESET_VERSION,
  buildPreset,
  downloadPreset,
  exportPresetJson,
  isCompatibleLauncher,
  isPresetImage,
  validatePreset,
  type OnyxPreset,
  type PresetCategory,
} from '@/launcher/presets/schema';
import {
  capturePresetSections,
  collectMissingComponents,
  diffPresetPayload,
  listPresetSections,
  subscribePresetSections,
  type ApplyPresetResult,
  type MissingComponent,
  type PresetDiffEntry,
} from '@/launcher/presets/registry';
import { usePresetStore } from '@/launcher/presets/store';
import { ShopPublishDialog } from '@/launcher/shop/ShopPublishDialog';

function readFileAsText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Lecture du fichier impossible.'));
    reader.readAsText(file);
  });
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Lecture de l’image impossible.'));
    reader.readAsDataURL(file);
  });
}

export function PresetsPage() {
  const pushToast = useToastStore((state) => state.pushToast);
  const backup = usePresetStore((state) => state.backup);
  const applyPreset = usePresetStore((state) => state.applyPreset);
  const rollback = usePresetStore((state) => state.rollback);

  const [sections, setSections] = useState(() => listPresetSections());
  useEffect(() => subscribePresetSections(() => setSections(listPresetSections())), []);

  // --- Création / export ---
  const [name, setName] = useState('');
  const [author, setAuthor] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState<PresetCategory>('full');
  const [image, setImage] = useState<string | null>(null);
  const [imageError, setImageError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [exportJson, setExportJson] = useState('');
  const [exportError, setExportError] = useState<string | null>(null);
  const [publishPreset, setPublishPreset] = useState<OnyxPreset | null>(null);

  useEffect(() => {
    setSelected((current) => {
      if (current.size > 0) return current;
      return new Set(sections.map((section) => section.id));
    });
  }, [sections]);

  // --- Import / prévisualisation ---
  const [importText, setImportText] = useState('');
  const [parseErrors, setParseErrors] = useState<string[]>([]);
  const [parseWarnings, setParseWarnings] = useState<string[]>([]);
  const [parsed, setParsed] = useState<OnyxPreset | null>(null);
  const [importSelection, setImportSelection] = useState<Set<string>>(new Set());
  const [diff, setDiff] = useState<PresetDiffEntry[]>([]);
  const [missing, setMissing] = useState<MissingComponent[]>([]);
  const [applyResult, setApplyResult] = useState<ApplyPresetResult | null>(null);

  const toggleSelected = (id: string) => {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleImport = (id: string) => {
    setImportSelection((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleImage = async (file: File | undefined) => {
    setImageError(null);
    if (!file) return;
    if (file.size > 240_000) {
      setImageError('Image trop lourde (240 Ko maximum).');
      return;
    }
    try {
      const dataUrl = await readFileAsDataUrl(file);
      if (!isPresetImage(dataUrl)) {
        setImageError('Format d’image refusé (PNG, JPEG ou WebP uniquement).');
        return;
      }
      setImage(dataUrl);
    } catch (error) {
      setImageError(error instanceof Error ? error.message : 'Image illisible.');
    }
  };

  const buildCurrentPreset = (): { preset?: OnyxPreset; error?: string } => {
    if (!name.trim()) return { error: 'Donne un nom à ton preset.' };
    if (selected.size === 0) return { error: 'Choisis au moins une section à inclure.' };
    const preset = buildPreset({
      name,
      author: author.trim() || 'Anonyme',
      description,
      category,
      image: image ?? undefined,
      payload: capturePresetSections(Array.from(selected)),
    });
    const check = validatePreset(preset, sections.map((section) => section.id));
    if (!check.ok) return { error: check.errors.join(' ') };
    return { preset: check.preset ?? preset };
  };

  const handleExport = () => {
    setExportError(null);
    const built = buildCurrentPreset();
    if (!built.preset) {
      setExportError(built.error ?? 'Preset invalide.');
      return;
    }
    const preset = built.preset;
    const json = exportPresetJson(preset);
    setExportJson(json);
    try {
      downloadPreset(preset);
    } catch {
      // Le téléchargement peut être bloqué (aperçu sans DOM complet) : le JSON reste copiable.
    }
    pushToast({
      tone: 'success',
      title: 'Preset exporté',
      description: `${preset.name} est prêt à être partagé.`,
    });
  };

  const handlePublish = () => {
    setExportError(null);
    const built = buildCurrentPreset();
    if (!built.preset) {
      setExportError(built.error ?? 'Preset invalide.');
      return;
    }
    setPublishPreset(built.preset);
  };

  const handleAnalyze = () => {
    setParseErrors([]);
    setParseWarnings([]);
    setParsed(null);
    setApplyResult(null);
    const result = validatePreset(importText, sections.map((section) => section.id));
    setParseWarnings(result.warnings);
    if (!result.ok || !result.preset) {
      setParseErrors(result.errors);
      return;
    }
    const preset = result.preset;
    setParsed(preset);
    setImportSelection(new Set(Object.keys(preset.payload)));
    setDiff(
      diffPresetPayload(
        capturePresetSections(sections.map((section) => section.id)),
        preset.payload,
      ),
    );
    setMissing(collectMissingComponents(preset.payload));
  };

  const handleApply = () => {
    if (!parsed) return;
    const result = applyPreset(parsed, Array.from(importSelection));
    setApplyResult(result);
    pushToast({
      tone: result.applied.length > 0 ? 'success' : 'warning',
      title: result.applied.length > 0 ? 'Preset appliqué' : 'Aucune section appliquée',
      description:
        result.applied.length > 0
          ? `${result.applied.length} section(s) appliquée(s). Tu peux revenir en arrière.`
          : 'Vérifie les sections sélectionnées et les composants manquants.',
    });
  };

  const handleRollback = () => {
    const result = rollback();
    if (!result) return;
    pushToast({
      tone: 'success',
      title: 'Configuration précédente restaurée',
      description: `${result.applied.length} section(s) restaurée(s).`,
    });
  };

  const compatible = parsed ? isCompatibleLauncher(parsed.minLauncher, APP_DISPLAY_VERSION) : true;
  const sectionLabels = useMemo(
    () => new Map(sections.map((section) => [section.id, section.label])),
    [sections],
  );

  return (
    <div className="max-w-6xl">
      <PageHeader
        title="Presets & configurations"
        description="Exporte ton univers Onyx Boot, importe celui de la communauté et choisis exactement ce que tu veux appliquer. Format JSON versionné, sans code exécutable."
      />
      <OnyxHint context="presets" className="mb-4" />

      {backup ? (
        <div className="mb-4 flex flex-col gap-2 rounded-xl border border-accent/30 bg-accent/[0.07] px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-ink-secondary">
            Configuration précédente sauvegardée le{' '}
            {new Date(backup.at).toLocaleString('fr-FR')} (avant « {backup.source} »).
          </p>
          <button
            type="button"
            onClick={handleRollback}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.05] px-3 py-1.5 text-xs font-medium text-ink-primary hover:bg-white/[0.1]"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Revenir à la configuration précédente
          </button>
        </div>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-2">
        <section className="liquid-glass-panel rounded-2xl border border-white/10 bg-white/[0.03] p-4">
          <h2 className="flex items-center gap-2 text-base font-semibold text-ink-primary">
            <Download className="h-4 w-4 text-accent" aria-hidden="true" />
            Créer et exporter un preset
          </h2>
          <p className="mt-1 text-xs text-ink-muted">
            Format <code className="rounded bg-black/30 px-1">onyx.preset</code> v{PRESET_VERSION}. Tout reste sur cet appareil.
          </p>

          <div className="mt-4 space-y-3">
            <label className="block">
              <span className="mb-1 block text-[11px] font-medium text-ink-secondary">Nom du preset</span>
              <input
                value={name}
                onChange={(event) => setName(event.target.value)}
                maxLength={80}
                placeholder="Mon ambiance Onyx"
                className="w-full rounded-lg border border-white/12 bg-black/20 px-3 py-2 text-sm text-ink-primary outline-none placeholder:text-ink-muted focus:border-accent/60"
              />
            </label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1 block text-[11px] font-medium text-ink-secondary">Auteur</span>
                <input
                  value={author}
                  onChange={(event) => setAuthor(event.target.value)}
                  maxLength={60}
                  placeholder="Ton pseudo"
                  className="w-full rounded-lg border border-white/12 bg-black/20 px-3 py-2 text-sm text-ink-primary outline-none placeholder:text-ink-muted focus:border-accent/60"
                />
              </label>
              <label className="block">
                <span className="mb-1 block text-[11px] font-medium text-ink-secondary">Catégorie</span>
                <select
                  value={category}
                  onChange={(event) => setCategory(event.target.value as PresetCategory)}
                  className="w-full rounded-lg border border-white/12 bg-base px-3 py-2 text-sm text-ink-primary outline-none"
                >
                  {PRESET_CATEGORIES.map((item) => (
                    <option key={item.id} value={item.id}>{item.label}</option>
                  ))}
                </select>
              </label>
            </div>
            <label className="block">
              <span className="mb-1 block text-[11px] font-medium text-ink-secondary">Description</span>
              <textarea
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                maxLength={600}
                rows={2}
                placeholder="Ce que contient ce preset, comment l’utiliser…"
                className="w-full resize-y rounded-lg border border-white/12 bg-black/20 px-3 py-2 text-sm text-ink-primary outline-none placeholder:text-ink-muted focus:border-accent/60"
              />
            </label>
            <label className="block">
              <span className="mb-1 flex items-center gap-1.5 text-[11px] font-medium text-ink-secondary">
                <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" /> Image de présentation (facultative)
              </span>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={(event) => void handleImage(event.target.files?.[0])}
                className="block w-full text-xs text-ink-secondary file:mr-2 file:rounded-md file:border-0 file:bg-white/[0.08] file:px-2.5 file:py-1.5 file:text-xs file:text-ink-primary"
              />
              {imageError ? <span className="mt-1 block text-[11px] text-rose-200">{imageError}</span> : null}
              {image ? (
                <span className="mt-2 flex items-center gap-2">
                  <img src={image} alt="Aperçu du preset" className="h-14 w-24 rounded-lg border border-white/12 object-cover" />
                  <button type="button" onClick={() => setImage(null)} className="text-[11px] text-ink-muted underline hover:text-ink-primary">
                    Retirer l’image
                  </button>
                </span>
              ) : null}
            </label>

            <fieldset>
              <legend className="mb-1.5 text-[11px] font-medium text-ink-secondary">Sections incluses</legend>
              <div className="grid gap-1.5 sm:grid-cols-2">
                {sections.map((section) => (
                  <label key={section.id} className="flex cursor-pointer items-start gap-2 rounded-lg border border-white/10 bg-black/15 px-2.5 py-2 text-xs hover:bg-white/[0.04]">
                    <input
                      type="checkbox"
                      checked={selected.has(section.id)}
                      onChange={() => toggleSelected(section.id)}
                      className="mt-0.5 h-3.5 w-3.5 accent-[var(--accent-primary)]"
                    />
                    <span className="min-w-0">
                      <span className="block font-medium text-ink-primary">{section.label}</span>
                      <span className="block text-[10px] leading-snug text-ink-muted">{section.description}</span>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>

            {exportError ? <p className="text-xs text-rose-200">{exportError}</p> : null}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleExport}
                className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3.5 py-2 text-sm font-semibold text-accent-contrast hover:opacity-90"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                Exporter le preset
              </button>
              <button
                type="button"
                onClick={handlePublish}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.05] px-3.5 py-2 text-sm font-medium text-ink-primary hover:bg-white/[0.09]"
              >
                <Store className="h-4 w-4" aria-hidden="true" />
                Publier dans la boutique
              </button>
            </div>

            {exportJson ? (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-ink-secondary">JSON du preset</span>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard?.writeText(exportJson).catch(() => undefined);
                      pushToast({ tone: 'info', title: 'JSON copié' });
                    }}
                    className="inline-flex items-center gap-1 rounded-md border border-white/12 px-2 py-1 text-[10px] text-ink-secondary hover:bg-white/[0.06]"
                  >
                    <Copy className="h-3 w-3" aria-hidden="true" /> Copier
                  </button>
                </div>
                <textarea
                  readOnly
                  value={exportJson}
                  aria-label="JSON du preset exporté"
                  rows={6}
                  className="w-full rounded-lg border border-white/12 bg-black/30 p-2 font-mono text-[10px] text-ink-secondary outline-none"
                />
              </div>
            ) : null}
          </div>
        </section>

        <section className="liquid-glass-panel rounded-2xl border border-white/10 bg-white/[0.03] p-4">
          <h2 className="flex items-center gap-2 text-base font-semibold text-ink-primary">
            <Upload className="h-4 w-4 text-accent" aria-hidden="true" />
            Importer et prévisualiser
          </h2>
          <p className="mt-1 text-xs text-ink-muted">
            Rien n’est appliqué avant ton accord. Tu vois d’abord les différences et tu choisis les sections.
          </p>

          <div className="mt-4 space-y-3">
            <label className="block">
              <span className="mb-1 block text-[11px] font-medium text-ink-secondary">Fichier de preset (.json)</span>
              <input
                type="file"
                accept=".json,application/json"
                onChange={async (event) => {
                  const file = event.target.files?.[0];
                  if (!file) return;
                  try {
                    setImportText(await readFileAsText(file));
                  } catch (error) {
                    setParseErrors([error instanceof Error ? error.message : 'Fichier illisible.']);
                  }
                }}
                className="block w-full text-xs text-ink-secondary file:mr-2 file:rounded-md file:border-0 file:bg-white/[0.08] file:px-2.5 file:py-1.5 file:text-xs file:text-ink-primary"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-[11px] font-medium text-ink-secondary">Ou coller le JSON du preset</span>
              <textarea
                value={importText}
                onChange={(event) => setImportText(event.target.value)}
                rows={5}
                placeholder='{ "format": "onyx.preset", ... }'
                className="w-full rounded-lg border border-white/12 bg-black/20 p-2 font-mono text-[10px] text-ink-primary outline-none placeholder:text-ink-muted focus:border-accent/60"
              />
            </label>
            <button
              type="button"
              onClick={handleAnalyze}
              disabled={!importText.trim()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.06] px-3.5 py-2 text-sm font-medium text-ink-primary hover:bg-white/[0.1] disabled:opacity-40"
            >
              <FileJson className="h-4 w-4" aria-hidden="true" />
              Analyser le preset
            </button>

            {parseErrors.length > 0 ? (
              <ul className="space-y-1 rounded-lg border border-rose-300/25 bg-rose-400/[0.07] p-2.5 text-[11px] text-rose-100">
                {parseErrors.map((error) => (
                  <li key={error} className="flex items-start gap-1.5">
                    <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" /> {error}
                  </li>
                ))}
              </ul>
            ) : null}
            {parseWarnings.length > 0 ? (
              <ul className="space-y-1 rounded-lg border border-amber-300/25 bg-amber-300/[0.06] p-2.5 text-[11px] text-amber-100">
                {parseWarnings.map((warning) => (
                  <li key={warning}>{warning}</li>
                ))}
              </ul>
            ) : null}

            {parsed ? (
              <div data-testid="preset-preview" className="space-y-3 rounded-xl border border-white/12 bg-black/20 p-3">
                <div className="flex items-start gap-3">
                  {parsed.image ? (
                    <img src={parsed.image} alt="" className="h-16 w-24 shrink-0 rounded-lg border border-white/12 object-cover" />
                  ) : null}
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-ink-primary">{parsed.name}</p>
                    <p className="text-[11px] text-ink-muted">
                      {parsed.author} · {PRESET_CATEGORIES.find((item) => item.id === parsed.category)?.label ?? parsed.category} · v{parsed.version}
                    </p>
                    {parsed.description ? <p className="mt-1 text-xs text-ink-secondary">{parsed.description}</p> : null}
                  </div>
                </div>
                <p className="inline-flex items-center gap-1.5 text-[11px] text-emerald-200">
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" /> Empreinte vérifiée · aucune exécution de code
                </p>
                {!compatible ? (
                  <p className="flex items-start gap-1.5 rounded-lg border border-amber-300/25 bg-amber-300/[0.06] p-2 text-[11px] text-amber-100">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    Ce preset demande Onyx Boot {parsed.minLauncher} ou plus récent (version actuelle : {APP_DISPLAY_VERSION}).
                  </p>
                ) : null}
                {missing.length > 0 ? (
                  <div className="rounded-lg border border-amber-300/25 bg-amber-300/[0.06] p-2 text-[11px] text-amber-100">
                    <p className="font-semibold">Composants manquants (les sections concernées seront ignorées) :</p>
                    <ul className="mt-1 list-disc space-y-0.5 pl-4">
                      {missing.map((item) => (
                        <li key={`${item.section}-${item.item}`}>{item.reason} : {item.item}</li>
                      ))}
                    </ul>
                  </div>
                ) : null}

                <div>
                  <p className="mb-1.5 text-[11px] font-semibold text-ink-secondary">Différences avec ta configuration</p>
                  {diff.length === 0 ? (
                    <p className="text-[11px] text-ink-muted">Aucune différence : ta configuration correspond déjà à ce preset.</p>
                  ) : (
                    <ul className="space-y-1.5">
                      {diff.map((entry) => (
                        <li key={entry.id} className="rounded-lg border border-white/10 bg-white/[0.03] p-2">
                          <label className="flex items-start gap-2 text-xs text-ink-primary">
                            <input
                              type="checkbox"
                              checked={importSelection.has(entry.id)}
                              onChange={() => toggleImport(entry.id)}
                              className="mt-0.5 h-3.5 w-3.5 accent-[var(--accent-primary)]"
                            />
                            <span>
                              <span className="block font-medium">{entry.label}</span>
                              <span className="mt-0.5 block text-[10px] leading-snug text-ink-muted">
                                {entry.changes.join(' · ')}
                              </span>
                            </span>
                          </label>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleApply}
                    disabled={importSelection.size === 0}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3.5 py-2 text-sm font-semibold text-accent-contrast hover:opacity-90 disabled:opacity-40"
                  >
                    <Check className="h-4 w-4" aria-hidden="true" />
                    Appliquer la sélection ({importSelection.size})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setParsed(null);
                      setImportText('');
                      setDiff([]);
                      setMissing([]);
                      setApplyResult(null);
                    }}
                    className="rounded-lg border border-white/12 px-3 py-2 text-xs text-ink-secondary hover:bg-white/[0.06]"
                  >
                    Annuler
                  </button>
                </div>

                {applyResult ? (
                  <p className="text-[11px] text-ink-secondary">
                    {applyResult.applied.length} section(s) appliquée(s)
                    {applyResult.skipped.length > 0
                      ? ` · ignorée(s) : ${applyResult.skipped.map((id) => sectionLabels.get(id) ?? id).join(', ')}`
                      : ''}
                    .
                  </p>
                ) : null}
              </div>
            ) : null}
          </div>
        </section>
      </div>

      {publishPreset ? (
        <ShopPublishDialog
          onClose={() => setPublishPreset(null)}
          initialKind="presets"
          initialName={publishPreset.name}
          initialDescription={publishPreset.description}
          initialPayload={{ preset: publishPreset }}
        />
      ) : null}
    </div>
  );
}

