import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  CircleAlert,
  FileCheck2,
  Plus,
  Rocket,
  Trash2,
} from 'lucide-react';
import { useLauncherStore } from '@/launcher/store';
import { useStudiosStore } from '@/launcher/studios/store';
import { CATEGORIES, formatBytes } from '@/launcher/studios/model';
import { usePlatformStore } from '@/launcher/platform/store';
import {
  PLATFORM_OPTIONS,
  PUBLICATION_STEPS,
  RELEASE_CHANNELS,
  allDraftErrors,
  channelLabel,
  computeContentSha256,
  createPublishDraft,
  formatFromName,
  publishDraftToStore,
  validatePublishDraft,
  validateStep,
  verifyDraftIntegrity,
} from '@/launcher/platform/publish';
import type { PublishDraft } from '@/launcher/platform/types';
import { parseCommaList } from '@/launcher/platform/utils';
import { OnyxHint } from '@/launcher/mascot/OnyxMascot';

const inputClass =
  'w-full rounded-lg border border-white/12 bg-black/20 px-3 py-2 text-sm text-ink-primary outline-none placeholder:text-ink-muted focus:border-accent/60';
const labelClass = 'block text-xs font-medium text-ink-secondary';

function Field({
  label,
  hint,
  children,
  className = '',
}: {
  label: string;
  hint?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={`block ${className}`}>
      <label className="block">
        <span className={labelClass}>{label}</span>
        <span className="mt-1 block">{children}</span>
      </label>
      {hint ? <span className="mt-1 block text-[0.625rem] leading-snug text-ink-muted">{hint}</span> : null}
    </div>
  );
}

function ToggleChips({
  legend,
  options,
  selected,
  onToggle,
}: {
  legend: string;
  options: readonly string[];
  selected: string[];
  onToggle: (value: string) => void;
}) {
  return (
    <fieldset>
      <legend className={labelClass}>{legend}</legend>
      <div className="mt-1.5 flex flex-wrap gap-1.5">
        {options.map((option) => {
          const active = selected.includes(option);
          return (
            <label
              key={option}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                active
                  ? 'border-accent/50 bg-accent/15 text-ink-primary'
                  : 'border-white/12 bg-white/[0.03] text-ink-secondary hover:bg-white/[0.06]'
              }`}
            >
              <input
                type="checkbox"
                className="h-3.5 w-3.5 accent-[var(--accent-primary)]"
                checked={active}
                onChange={() => onToggle(option)}
              />
              {option}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

function SummaryRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 border-b border-white/6 py-1.5 last:border-b-0 sm:flex-row sm:gap-3">
      <dt className="w-48 shrink-0 text-[0.6875rem] text-ink-muted">{label}</dt>
      <dd className="min-w-0 flex-1 text-xs text-ink-primary">{value}</dd>
    </div>
  );
}

/**
 * Assistant de publication en 5 étapes.
 * Le brouillon est conservé sur l’appareil ; l’envoi passe par le pipeline
 * existant (création de la fiche puis soumission à la validation Super Admin).
 */
export function PublishWizardPage() {
  const profile = useLauncherStore((state) => state.profile);
  const actor = profile?.pseudo?.trim() ?? '';
  const studios = useStudiosStore((state) => state.studios);
  const activateDeveloper = useStudiosStore((state) => state.activateDeveloper);
  const createStudio = useStudiosStore((state) => state.createStudio);
  const savePublishDraft = usePlatformStore((state) => state.savePublishDraft);
  const removePublishDraft = usePlatformStore((state) => state.removePublishDraft);

  const myStudios = useMemo(() => {
    const normalized = actor.toLowerCase();
    if (!normalized) return [];
    return studios.filter((studio) =>
      studio.members.some((member) => member.pseudo.toLowerCase() === normalized),
    );
  }, [studios, actor]);

  const [draft, setDraft] = useState<PublishDraft>(() => {
    const stored = actor ? usePlatformStore.getState().publishDrafts[actor] : undefined;
    if (stored) return { ...stored, actor };
    return createPublishDraft(actor);
  });
  const [step, setStep] = useState(1);
  const [visited, setVisited] = useState<number[]>([1]);
  const [errors, setErrors] = useState<string[]>([]);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [result, setResult] = useState<{
    name: string;
    version: string;
    channel: PublishDraft['channel'];
    submissionId: string;
  } | null>(null);
  const [fileContents, setFileContents] = useState<Record<number, string>>({});
  const [newStudioName, setNewStudioName] = useState('');
  const [newStudioTagline, setNewStudioTagline] = useState('');
  const [studioError, setStudioError] = useState<string | null>(null);

  const studioValue = myStudios.some((studio) => studio.id === draft.studioId) ? draft.studioId : '';

  useEffect(() => {
    if (actor && draft.actor !== actor) {
      const stored = usePlatformStore.getState().publishDrafts[actor];
      setDraft(stored ? { ...stored, actor } : createPublishDraft(actor));
    }
  }, [actor, draft.actor]);

  useEffect(() => {
    if (!myStudios.some((studio) => studio.id === draft.studioId) && myStudios.length > 0) {
      setDraft((current) => ({
        ...current,
        studioId: myStudios[0].id,
        developer: current.developer.trim() || myStudios[0].name,
      }));
    }
  }, [draft.studioId, myStudios]);

  useEffect(() => {
    if (!actor) return;
    savePublishDraft({ ...draft, actor });
  }, [draft, actor, savePublishDraft]);

  const update = (patch: Partial<PublishDraft>) => {
    setDraft((current) => {
      const next = { ...current, ...patch };
      if ('files' in patch && patch.integrityVerified === undefined) {
        next.integrityVerified = false;
      }
      return next;
    });
  };

  const integrity = useMemo(() => verifyDraftIntegrity(draft), [draft]);
  const stepErrors = useMemo(() => validatePublishDraft(draft), [draft]);
  const progress = Math.round(
    (Object.values(stepErrors).filter((items) => items.length === 0).length / 5) * 100,
  );

  const toggleInList = (field: 'platforms' | 'supportedPlatforms', value: string) => {
    const current = draft[field];
    update({
      [field]: current.includes(value) ? current.filter((item) => item !== value) : [...current, value],
    } as Partial<PublishDraft>);
  };

  const addScreenshot = () => {
    update({
      screenshots: [
        ...draft.screenshots,
        { id: `shot-${Date.now().toString(36)}-${draft.screenshots.length + 1}`, label: '', url: '' },
      ],
    });
  };

  const patchScreenshot = (index: number, patch: { label?: string; url?: string }) => {
    update({
      screenshots: draft.screenshots.map((shot, position) =>
        position === index ? { ...shot, ...patch } : shot,
      ),
    });
  };

  const removeScreenshot = (index: number) => {
    update({ screenshots: draft.screenshots.filter((_, position) => position !== index) });
  };

  const addFile = () => {
    update({ files: [...draft.files, { name: '', sizeBytes: 0, format: '', sha256: '' }] });
  };

  const patchFile = (
    index: number,
    patch: Partial<{ name: string; sizeBytes: number; format: string; sha256: string }>,
  ) => {
    update({
      files: draft.files.map((file, position) =>
        position === index ? { ...file, ...patch } : file,
      ),
    });
  };

  const removeFile = (index: number) => {
    update({ files: draft.files.filter((_, position) => position !== index) });
    setFileContents((current) => {
      const next: Record<number, string> = {};
      Object.entries(current).forEach(([key, value]) => {
        const numeric = Number(key);
        if (numeric < index) next[numeric] = value;
        else if (numeric > index) next[numeric - 1] = value;
      });
      return next;
    });
  };

  const calculateHash = async (index: number) => {
    const content = fileContents[index] ?? '';
    if (!content) return;
    const hash = await computeContentSha256(content);
    patchFile(index, { sha256: hash });
  };

  const runIntegrityCheck = () => {
    setErrors(integrity.issues);
    if (integrity.ok) update({ integrityVerified: true });
  };

  const handleCreateStudio = () => {
    setStudioError(null);
    if (!actor) {
      setStudioError('Connecte-toi pour créer un studio.');
      return;
    }
    try {
      activateDeveloper(actor);
      const studio = createStudio(actor, {
        name: newStudioName,
        tagline: newStudioTagline,
        description: newStudioTagline || newStudioName,
        logoInitial: newStudioName.trim().slice(0, 2).toUpperCase(),
        color: '#1e293b',
        accent: '#6ea8ff',
        bannerStyle: 'minimal',
      });
      update({ studioId: studio.id, developer: studio.name });
      setNewStudioName('');
      setNewStudioTagline('');
      setStep(1);
    } catch (error) {
      setStudioError(error instanceof Error ? error.message : 'Création du studio impossible.');
    }
  };

  const goNext = () => {
    const currentErrors = validateStep(draft, step);
    if (currentErrors.length > 0) {
      setErrors(currentErrors);
      return;
    }
    setErrors([]);
    const next = Math.min(5, step + 1);
    setStep(next);
    setVisited((current) => (current.includes(next) ? current : [...current, next]));
  };

  const goBack = () => {
    setErrors([]);
    setStep((current) => Math.max(1, current - 1));
  };

  const goToStep = (target: number) => {
    if (target === step) return;
    for (let cursor = 1; cursor < target; cursor += 1) {
      const stepIssues = validateStep(draft, cursor);
      if (stepIssues.length > 0) {
        setStep(cursor);
        setErrors(stepIssues);
        return;
      }
    }
    setStep(target);
    setErrors([]);
    setVisited((current) => (current.includes(target) ? current : [...current, target]));
  };

  const submit = () => {
    setSubmitError(null);
    const steps = validatePublishDraft(draft);
    const invalid = Object.entries(steps).find(([, items]) => items.length > 0);
    if (invalid) {
      setStep(Number(invalid[0]));
      setErrors(invalid[1]);
      return;
    }
    if (!actor) {
      setSubmitError('Connecte-toi avec un compte local pour publier un jeu.');
      return;
    }
    if (!studioValue) {
      setStep(1);
      setErrors(['Choisis un studio ou crée le tien avant de publier.']);
      return;
    }
    try {
      const { game, submission } = publishDraftToStore(
        { ...draft, actor, studioId: studioValue },
        studioValue,
      );
      setResult({
        name: game.name,
        version: submission.version,
        channel: submission.channel ?? draft.channel,
        submissionId: submission.id,
      });
      removePublishDraft(actor);
      setErrors([]);
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : 'Publication impossible.');
    }
  };

  const resetWizard = () => {
    setDraft(createPublishDraft(actor));
    setStep(1);
    setVisited([1]);
    setErrors([]);
    setSubmitError(null);
    setResult(null);
    setFileContents({});
  };

  if (result) {
    return (
      <div data-testid="publish-success" className="mx-auto max-w-2xl">
        <section className="liquid-glass-panel rounded-2xl border border-emerald-300/25 bg-emerald-300/[0.05] p-6 text-center">
          <span className="mx-auto inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-emerald-300/30 bg-emerald-300/10 text-emerald-200">
            <CheckCircle2 className="h-6 w-6" strokeWidth={1.8} aria-hidden="true" />
          </span>
          <h1 className="mt-3 text-xl font-semibold tracking-tight text-ink-primary">
            Demande de publication envoyée
          </h1>
          <p className="mt-1 text-sm text-ink-secondary">
            {result.name} · v{result.version} · {channelLabel(result.channel)}
          </p>
          <p className="mt-2 text-xs leading-relaxed text-ink-muted">
            Référence de soumission : <span className="font-mono">{result.submissionId}</span>. Le jeu
            reste privé jusqu’à la décision d’un administrateur autorisé. Suis son état depuis ton
            studio.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <Link
              to="/studios/manage"
              className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-2 text-sm font-semibold text-accent-contrast"
            >
              Mon studio
              <ArrowRight className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
            </Link>
            <button
              type="button"
              onClick={resetWizard}
              className="rounded-lg border border-white/14 bg-white/[0.04] px-3 py-2 text-sm font-medium text-ink-primary hover:bg-white/[0.08]"
            >
              Publier un autre jeu
            </button>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div data-testid="publish-wizard" className="mx-auto max-w-5xl">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-semibold tracking-tight text-ink-primary sm:text-3xl">
            <Rocket className="h-6 w-6 text-accent" strokeWidth={1.8} aria-hidden="true" />
            Publier un jeu
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-ink-secondary">
            Cinq étapes simples pour présenter ton jeu et l’envoyer à la validation. Ton brouillon est
            enregistré automatiquement sur cet appareil.
          </p>
        </div>
        <span className="rounded-full border border-white/12 bg-white/[0.04] px-3 py-1 text-[0.6875rem] text-ink-secondary">
          Brouillon complété à {progress} %
        </span>
      </div>

      <OnyxHint context={result ? 'publishPending' : 'publish'} pose="download" className="mb-4" />

      {!actor ? (
        <div className="mb-4 rounded-xl border border-amber-300/25 bg-amber-300/[0.06] px-3.5 py-2.5 text-xs text-amber-100">
          Connecte-toi avec un compte local pour préparer et envoyer une publication.
        </div>
      ) : null}

      <ol className="mb-5 grid gap-1.5 sm:grid-cols-5" aria-label="Étapes de publication">
        {PUBLICATION_STEPS.map((item) => {
          const active = item.id === step;
          const complete = stepErrors[item.id]?.length === 0 && (visited.includes(item.id) || item.id < step);
          return (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => goToStep(item.id)}
                aria-current={active ? 'step' : undefined}
                data-testid={`wizard-step-${item.id}`}
                className={`flex w-full items-center gap-2 rounded-xl border px-2.5 py-2 text-left transition-colors ${
                  active
                    ? 'border-accent/50 bg-accent/12'
                    : 'border-white/10 bg-white/[0.025] hover:bg-white/[0.05]'
                }`}
              >
                <span
                  className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-[0.6875rem] font-semibold ${
                    complete
                      ? 'border-emerald-300/40 bg-emerald-300/15 text-emerald-100'
                      : active
                        ? 'border-accent/60 bg-accent/20 text-accent'
                        : 'border-white/15 bg-white/[0.04] text-ink-muted'
                  }`}
                >
                  {complete ? '✓' : item.id}
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-xs font-semibold text-ink-primary">{item.label}</span>
                  <span className="block truncate text-[0.5625rem] text-ink-muted">{item.hint}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>

      {errors.length > 0 ? (
        <div
          role="alert"
          className="mb-4 rounded-xl border border-rose-300/30 bg-rose-300/[0.07] px-3.5 py-2.5 text-xs text-rose-100"
        >
          <p className="flex items-center gap-1.5 font-semibold">
            <CircleAlert className="h-3.5 w-3.5" strokeWidth={1.9} aria-hidden="true" />
            Corrige ces points avant de continuer :
          </p>
          <ul className="mt-1 list-inside list-disc space-y-0.5">
            {errors.map((message) => (
              <li key={message}>{message}</li>
            ))}
          </ul>
        </div>
      ) : null}

      <section className="liquid-glass-panel rounded-2xl border border-white/10 bg-white/[0.03] p-4 sm:p-5">
        {step === 1 ? (
          <div className="space-y-4">
            <div>
              <h2 className="text-base font-semibold text-ink-primary">1. Informations générales</h2>
              <p className="mt-0.5 text-xs text-ink-muted">
                Ce que les joueurs verront en premier pour comprendre ton jeu.
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Nom du jeu">
                <input
                  className={inputClass}
                  value={draft.name}
                  onChange={(event) => update({ name: event.target.value })}
                  placeholder="Ex. Nova Drift"
                />
              </Field>
              <Field label="Développeur / studio">
                <input
                  className={inputClass}
                  value={draft.developer}
                  onChange={(event) => update({ developer: event.target.value })}
                  placeholder="Ton nom ou celui de ton studio"
                />
              </Field>
              <Field label="Description courte" hint="Une phrase d’accroche (10 caractères minimum)." className="sm:col-span-2">
                <input
                  className={inputClass}
                  value={draft.shortDescription}
                  onChange={(event) => update({ shortDescription: event.target.value })}
                  placeholder="Un jeu d’arcade spatial en coopération"
                />
              </Field>
              <Field label="Description complète" hint="Présente le gameplay, l’univers et les points forts." className="sm:col-span-2">
                <textarea
                  className={`${inputClass} min-h-24`}
                  value={draft.description}
                  onChange={(event) => update({ description: event.target.value })}
                  placeholder="Raconte ce que le joueur va vivre…"
                />
              </Field>
              <Field label="Genre">
                <select
                  className={inputClass}
                  value={draft.genre}
                  onChange={(event) => update({ genre: event.target.value })}
                >
                  {CATEGORIES.map((category) => (
                    <option key={category} value={category}>
                      {category}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Tags" hint="Séparés par des virgules.">
                <input
                  className={inputClass}
                  value={draft.tags.join(', ')}
                  onChange={(event) => update({ tags: parseCommaList(event.target.value) })}
                  placeholder="coopération, arcade, science-fiction"
                />
              </Field>
              <Field label="Langues disponibles" hint="Séparées par des virgules.">
                <input
                  className={inputClass}
                  value={draft.languages.join(', ')}
                  onChange={(event) => update({ languages: parseCommaList(event.target.value) })}
                  placeholder="Français, Anglais"
                />
              </Field>
              <div className="sm:col-span-2">
                <ToggleChips
                  legend="Plateformes compatibles"
                  options={PLATFORM_OPTIONS}
                  selected={draft.platforms}
                  onToggle={(value) => toggleInList('platforms', value)}
                />
              </div>
            </div>

            <div className="rounded-xl border border-white/10 bg-black/15 p-3.5">
              <h3 className="text-xs font-semibold text-ink-primary">Studio de publication</h3>
              {myStudios.length > 0 ? (
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  <Field label="Studio de publication">
                    <select
                      className={inputClass}
                      value={studioValue}
                      onChange={(event) => {
                        const studio = myStudios.find((item) => item.id === event.target.value);
                        update({
                          studioId: event.target.value,
                          developer: draft.developer.trim() || studio?.name || draft.developer,
                        });
                      }}
                    >
                      <option value="">Choisir un studio…</option>
                      {myStudios.map((studio) => (
                        <option key={studio.id} value={studio.id}>
                          {studio.name}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <p className="self-end text-[0.6875rem] leading-relaxed text-ink-muted">
                    La demande sera envoyée au studio sélectionné puis validée par un administrateur
                    autorisé.
                  </p>
                </div>
              ) : (
                <div className="mt-2 space-y-2">
                  <p className="text-[0.6875rem] text-ink-muted">
                    Tu n’as pas encore de studio. Crée-le ici pour publier ton jeu.
                  </p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    <Field label="Nom du studio">
                      <input
                        className={inputClass}
                        value={newStudioName}
                        onChange={(event) => setNewStudioName(event.target.value)}
                        placeholder="Ex. Studio Onyx"
                      />
                    </Field>
                    <Field label="Accroche du studio">
                      <input
                        className={inputClass}
                        value={newStudioTagline}
                        onChange={(event) => setNewStudioTagline(event.target.value)}
                        placeholder="Jeux indépendants et ambitieux"
                      />
                    </Field>
                  </div>
                  {studioError ? <p className="text-xs text-rose-200">{studioError}</p> : null}
                  <button
                    type="button"
                    onClick={handleCreateStudio}
                    className="rounded-lg border border-white/14 bg-white/[0.05] px-3 py-1.5 text-xs font-medium text-ink-primary hover:bg-white/[0.09]"
                  >
                    Créer mon studio
                  </button>
                </div>
              )}
            </div>
          </div>
        ) : null}

        {step === 2 ? (
          <div className="space-y-4">
            <div>
              <h2 className="text-base font-semibold text-ink-primary">2. Présentation</h2>
              <p className="mt-0.5 text-xs text-ink-muted">
                Visuels du jeu : logo, couverture, icône, captures et vidéo facultative.
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="URL du logo">
                <input
                  className={inputClass}
                  value={draft.logoUrl}
                  onChange={(event) => update({ logoUrl: event.target.value })}
                  placeholder="https://… ou /brand/…"
                />
              </Field>
              <Field label="URL de l’icône">
                <input
                  className={inputClass}
                  value={draft.iconUrl}
                  onChange={(event) => update({ iconUrl: event.target.value })}
                  placeholder="https://…"
                />
              </Field>
              <Field label="URL de l’image de couverture">
                <input
                  className={inputClass}
                  value={draft.coverUrl}
                  onChange={(event) => update({ coverUrl: event.target.value })}
                  placeholder="https://…"
                />
              </Field>
              <Field label="URL de la vidéo de présentation (facultative)">
                <input
                  className={inputClass}
                  value={draft.videoUrl}
                  onChange={(event) => update({ videoUrl: event.target.value })}
                  placeholder="https://…"
                />
              </Field>
            </div>

            <div>
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-xs font-semibold text-ink-primary">Captures d’écran</h3>
                  <p className="text-[0.625rem] text-ink-muted">
                    Au moins une capture avec un libellé et une URL d’image.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={addScreenshot}
                  className="inline-flex items-center gap-1 rounded-lg border border-white/14 bg-white/[0.05] px-2.5 py-1.5 text-[0.6875rem] font-medium text-ink-primary hover:bg-white/[0.09]"
                >
                  <Plus className="h-3.5 w-3.5" strokeWidth={1.9} aria-hidden="true" />
                  Ajouter une capture
                </button>
              </div>
              {draft.screenshots.length === 0 ? (
                <p className="mt-2 rounded-lg border border-dashed border-white/12 p-3 text-xs text-ink-muted">
                  Aucune capture ajoutée pour le moment.
                </p>
              ) : (
                <ul className="mt-2 space-y-2">
                  {draft.screenshots.map((shot, index) => (
                    <li
                      key={shot.id}
                      className="grid gap-2 rounded-xl border border-white/10 bg-black/15 p-2.5 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_auto] sm:items-end"
                    >
                      <Field label={`Libellé de la capture ${index + 1}`}>
                        <input
                          className={inputClass}
                          value={shot.label}
                          onChange={(event) => patchScreenshot(index, { label: event.target.value })}
                          placeholder="Ex. Combat spatial"
                        />
                      </Field>
                      <Field label={`URL de la capture ${index + 1}`}>
                        <input
                          className={inputClass}
                          value={shot.url}
                          onChange={(event) => patchScreenshot(index, { url: event.target.value })}
                          placeholder="https://…"
                        />
                      </Field>
                      <button
                        type="button"
                        onClick={() => removeScreenshot(index)}
                        aria-label={`Supprimer la capture ${index + 1}`}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/12 text-ink-secondary hover:bg-white/[0.06] hover:text-ink-primary"
                      >
                        <Trash2 className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        ) : null}

        {step === 3 ? (
          <div className="space-y-4">
            <div>
              <h2 className="text-base font-semibold text-ink-primary">3. Version du jeu</h2>
              <p className="mt-0.5 text-xs text-ink-muted">
                Choisis le type de version et décris précisément ce qui change.
              </p>
            </div>

            <fieldset>
              <legend className={labelClass}>Type de version</legend>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                {RELEASE_CHANNELS.map((channel) => {
                  const active = draft.channel === channel.id;
                  return (
                    <label
                      key={channel.id}
                      className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 transition-colors ${
                        active
                          ? 'border-accent/55 bg-accent/10'
                          : 'border-white/10 bg-black/15 hover:bg-white/[0.05]'
                      }`}
                    >
                      <input
                        type="radio"
                        name="release-channel"
                        value={channel.id}
                        checked={active}
                        onChange={() => update({ channel: channel.id })}
                        className="mt-0.5 h-4 w-4 accent-[var(--accent-primary)]"
                      />
                      <span className="min-w-0">
                        <span className="flex items-center gap-2">
                          <span className="text-xs font-semibold text-ink-primary">{channel.label}</span>
                          <span className={`rounded-full border px-1.5 py-0.5 text-[0.5625rem] font-semibold ${channel.badgeClass}`}>
                            {channel.short}
                          </span>
                        </span>
                        <span className="mt-1 block text-[0.6875rem] leading-relaxed text-ink-secondary">
                          {channel.description}
                        </span>
                      </span>
                    </label>
                  );
                })}
              </div>
            </fieldset>

            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Numéro de version" hint="Format semver : 1.0.0, 1.2.0-beta.1…">
                <input
                  className={inputClass}
                  value={draft.version}
                  onChange={(event) => update({ version: event.target.value })}
                  placeholder="1.0.0"
                />
              </Field>
              <Field label="Prérequis" hint="Configuration ou dépendance nécessaire pour jouer.">
                <input
                  className={inputClass}
                  value={draft.prerequisites}
                  onChange={(event) => update({ prerequisites: event.target.value })}
                  placeholder="Windows 10, 8 Go de RAM"
                />
              </Field>
              <Field label="Changelog" hint="Une ligne par nouveauté ou correction." className="sm:col-span-2">
                <textarea
                  className={`${inputClass} min-h-24`}
                  value={draft.changelog}
                  onChange={(event) => update({ changelog: event.target.value })}
                  placeholder={'Nouveau niveau\nÉquilibrage des armes'}
                />
              </Field>
              <Field label="Notes de mise à jour" hint="Message facultatif destiné aux joueurs." className="sm:col-span-2">
                <textarea
                  className={`${inputClass} min-h-16`}
                  value={draft.releaseNotes}
                  onChange={(event) => update({ releaseNotes: event.target.value })}
                  placeholder="Merci à tous les testeurs !"
                />
              </Field>
              <div className="sm:col-span-2">
                <ToggleChips
                  legend="Plateformes prises en charge par cette version"
                  options={PLATFORM_OPTIONS}
                  selected={draft.supportedPlatforms}
                  onToggle={(value) => toggleInList('supportedPlatforms', value)}
                />
              </div>
            </div>
          </div>
        ) : null}

        {step === 4 ? (
          <div className="space-y-4">
            <div>
              <h2 className="text-base font-semibold text-ink-primary">4. Fichiers et installation</h2>
              <p className="mt-0.5 text-xs text-ink-muted">
                Fournis les fichiers du build, configure le lancement et vérifie l’intégrité avant
                l’envoi.
              </p>
            </div>

            <div>
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-semibold text-ink-primary">Fichiers du jeu</h3>
                <button
                  type="button"
                  onClick={addFile}
                  className="inline-flex items-center gap-1 rounded-lg border border-white/14 bg-white/[0.05] px-2.5 py-1.5 text-[0.6875rem] font-medium text-ink-primary hover:bg-white/[0.09]"
                >
                  <Plus className="h-3.5 w-3.5" strokeWidth={1.9} aria-hidden="true" />
                  Ajouter un fichier
                </button>
              </div>
              {draft.files.length === 0 ? (
                <p className="mt-2 rounded-lg border border-dashed border-white/12 p-3 text-xs text-ink-muted">
                  Aucun fichier ajouté. Un build est obligatoire pour publier.
                </p>
              ) : (
                <ul className="mt-2 space-y-2.5">
                  {draft.files.map((file, index) => (
                    <li key={index} className="rounded-xl border border-white/10 bg-black/15 p-3">
                      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                        <Field label={`Nom du fichier ${index + 1}`}>
                          <input
                            className={inputClass}
                            value={file.name}
                            onChange={(event) =>
                              patchFile(index, {
                                name: event.target.value,
                                format: file.format || formatFromName(event.target.value),
                              })
                            }
                            placeholder="nova-drift-windows.zip"
                          />
                        </Field>
                        <Field label={`Taille en octets ${index + 1}`}>
                          <input
                            type="number"
                            min={0}
                            className={inputClass}
                            value={file.sizeBytes || ''}
                            onChange={(event) =>
                              patchFile(index, { sizeBytes: Number(event.target.value) || 0 })
                            }
                            placeholder="52428800"
                          />
                        </Field>
                        <Field label={`Format ${index + 1}`}>
                          <input
                            className={inputClass}
                            value={file.format}
                            onChange={(event) => patchFile(index, { format: event.target.value })}
                            placeholder="ZIP"
                          />
                        </Field>
                        <Field label={`Empreinte SHA-256 ${index + 1}`}>
                          <input
                            className={`${inputClass} font-mono text-[0.6875rem]`}
                            value={file.sha256}
                            onChange={(event) => patchFile(index, { sha256: event.target.value })}
                            placeholder="64 caractères hexadécimaux"
                          />
                        </Field>
                      </div>
                      <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-end">
                        <label className="block min-w-0 flex-1">
                          <span className={labelClass}>
                            Contenu texte pour calculer l’empreinte du fichier {index + 1}
                          </span>
                          <textarea
                            className={`${inputClass} mt-1 min-h-12 font-mono text-[0.6875rem]`}
                            value={fileContents[index] ?? ''}
                            onChange={(event) =>
                              setFileContents((current) => ({ ...current, [index]: event.target.value }))
                            }
                            placeholder="Saisis ou colle un contenu pour calculer son SHA-256 réel."
                          />
                        </label>
                        <button
                          type="button"
                          onClick={() => void calculateHash(index)}
                          aria-label={`Calculer le SHA-256 du fichier ${index + 1}`}
                          className="rounded-lg border border-white/14 bg-white/[0.05] px-2.5 py-2 text-[0.6875rem] font-medium text-ink-primary hover:bg-white/[0.09]"
                        >
                          Calculer SHA-256
                        </button>
                        <button
                          type="button"
                          onClick={() => removeFile(index)}
                          aria-label={`Supprimer le fichier ${index + 1}`}
                          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/12 text-ink-secondary hover:bg-white/[0.06] hover:text-ink-primary"
                        >
                          <Trash2 className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
                        </button>
                      </div>
                      <p className="mt-1.5 text-[0.625rem] text-ink-muted">
                        {file.sizeBytes > 0 ? `Taille : ${formatBytes(file.sizeBytes)} · ` : ''}
                        Intégrité :{' '}
                        <span
                          className={
                            integrity.files[index]?.status === 'ok' ? 'text-emerald-200' : 'text-amber-100'
                          }
                        >
                          {integrity.files[index]?.status === 'ok' ? 'valide' : 'à vérifier'}
                        </span>
                      </p>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="rounded-xl border border-white/10 bg-black/15 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="flex items-center gap-1.5 text-xs font-semibold text-ink-primary">
                    <FileCheck2 className="h-3.5 w-3.5 text-accent" strokeWidth={1.8} aria-hidden="true" />
                    Vérification d’intégrité
                  </h3>
                  <p className="mt-0.5 text-[0.625rem] text-ink-muted">
                    Contrôle le nom, la taille et l’empreinte SHA-256 de chaque fichier.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={runIntegrityCheck}
                  className="rounded-lg border border-white/14 bg-white/[0.05] px-2.5 py-1.5 text-[0.6875rem] font-medium text-ink-primary hover:bg-white/[0.09]"
                >
                  Vérifier l’intégrité
                </button>
              </div>
              <p
                data-testid="integrity-status"
                className={`mt-2 text-[0.6875rem] font-medium ${
                  draft.integrityVerified && integrity.ok ? 'text-emerald-200' : 'text-amber-100'
                }`}
              >
                {draft.integrityVerified && integrity.ok
                  ? `Intégrité vérifiée : ${integrity.files.length} fichier(s) conforme(s).`
                  : integrity.ok
                    ? 'Fichiers conformes : lance la vérification d’intégrité pour confirmer.'
                    : integrity.issues[0] ?? 'Ajoute au moins un fichier.'}
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Configuration de lancement — arguments" hint="Un argument par ligne.">
                <textarea
                  className={`${inputClass} min-h-16 font-mono text-[0.6875rem]`}
                  value={draft.launchArgs}
                  onChange={(event) => update({ launchArgs: event.target.value })}
                  placeholder={'--windowed\n--lang=fr'}
                />
              </Field>
              <Field label="Répertoire de travail">
                <input
                  className={inputClass}
                  value={draft.launchWorkdir}
                  onChange={(event) => update({ launchWorkdir: event.target.value })}
                  placeholder="Ex. C:\\Jeux\\NovaDrift"
                />
              </Field>
              <Field label="Dépendances" hint="Séparées par des virgules." className="sm:col-span-2">
                <input
                  className={inputClass}
                  value={draft.dependencies.join(', ')}
                  onChange={(event) => update({ dependencies: parseCommaList(event.target.value) })}
                  placeholder="DirectX 12, .NET 8"
                />
              </Field>
            </div>
          </div>
        ) : null}

        {step === 5 ? (
          <div className="space-y-4">
            <div>
              <h2 className="text-base font-semibold text-ink-primary">5. Vérification et publication</h2>
              <p className="mt-0.5 text-xs text-ink-muted">
                Relis le récapitulatif complet avant l’envoi. La publication n’est effective qu’après la
                validation d’un administrateur.
              </p>
            </div>

            <div className="grid gap-3 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]">
              <div className="rounded-xl border border-white/10 bg-black/15 p-3.5">
                <h3 className="text-xs font-semibold text-ink-primary">Récapitulatif</h3>
                <dl className="mt-2">
                  <SummaryRow label="Nom du jeu" value={draft.name || '—'} />
                  <SummaryRow label="Description courte" value={draft.shortDescription || '—'} />
                  <SummaryRow label="Description complète" value={draft.description || '—'} />
                  <SummaryRow label="Développeur / studio" value={draft.developer || '—'} />
                  <SummaryRow label="Studio de publication" value={myStudios.find((studio) => studio.id === studioValue)?.name ?? '—'} />
                  <SummaryRow label="Genre" value={draft.genre} />
                  <SummaryRow label="Tags" value={draft.tags.join(', ') || '—'} />
                  <SummaryRow label="Langues" value={draft.languages.join(', ') || '—'} />
                  <SummaryRow label="Plateformes compatibles" value={draft.platforms.join(', ') || '—'} />
                  <SummaryRow label="Version" value={`v${draft.version} · ${channelLabel(draft.channel)}`} />
                  <SummaryRow label="Changelog" value={draft.changelog || '—'} />
                  <SummaryRow label="Notes de mise à jour" value={draft.releaseNotes || '—'} />
                  <SummaryRow label="Prérequis" value={draft.prerequisites || '—'} />
                  <SummaryRow label="Plateformes de la version" value={draft.supportedPlatforms.join(', ') || '—'} />
                  <SummaryRow
                    label="Fichiers"
                    value={
                      draft.files.length > 0 ? (
                        <ul className="space-y-0.5">
                          {draft.files.map((file, index) => (
                            <li key={index} className="font-mono text-[0.625rem]">
                              {file.name} · {formatBytes(file.sizeBytes)} · {file.format || formatFromName(file.name)} ·{' '}
                              {file.sha256.slice(0, 12)}…
                            </li>
                          ))}
                        </ul>
                      ) : (
                        '—'
                      )
                    }
                  />
                  <SummaryRow label="Intégrité" value={draft.integrityVerified ? 'Vérifiée' : 'Non vérifiée'} />
                  <SummaryRow
                    label="Configuration de lancement"
                    value={
                      [draft.launchArgs.trim(), draft.launchWorkdir.trim()]
                        .filter(Boolean)
                        .join(' · ') || '—'
                    }
                  />
                  <SummaryRow label="Dépendances" value={draft.dependencies.join(', ') || '—'} />
                  <SummaryRow
                    label="Présentation"
                    value={
                      [
                        draft.logoUrl && 'logo',
                        draft.coverUrl && 'couverture',
                        draft.iconUrl && 'icône',
                        draft.videoUrl && 'vidéo',
                        `${draft.screenshots.length} capture(s)`,
                      ]
                        .filter(Boolean)
                        .join(' · ')
                    }
                  />
                </dl>
              </div>

              <div className="space-y-3">
                <div className="rounded-xl border border-accent/25 bg-accent/[0.06] p-3.5">
                  <h3 className="text-xs font-semibold text-ink-primary">Ce qui sera visible publiquement</h3>
                  <ul className="mt-2 list-inside list-disc space-y-1 text-[0.6875rem] leading-relaxed text-ink-secondary">
                    <li>Nom, description courte et description complète.</li>
                    <li>Développeur, studio, genre, tags, langues et plateformes compatibles.</li>
                    <li>Logo, icône, image de couverture, captures et vidéo facultative.</li>
                    <li>
                      Numéro de version, type de version ({channelLabel(draft.channel)}), changelog, notes de
                      mise à jour et prérequis.
                    </li>
                    <li>Plateformes prises en charge et liste des fichiers (nom, taille, empreinte).</li>
                    <li>Les dépendances déclarées sont publiées avec la fiche.</li>
                  </ul>
                  <p className="mt-2 text-[0.625rem] leading-relaxed text-ink-muted">
                    Les arguments de lancement et le répertoire de travail restent locaux. Rien n’est
                    publié avant la validation d’un administrateur autorisé.
                  </p>
                </div>

                <div className="space-y-2 rounded-xl border border-white/10 bg-black/15 p-3.5">
                  <label className="flex cursor-pointer items-start gap-2 text-[0.6875rem] leading-relaxed text-ink-secondary">
                    <input
                      type="checkbox"
                      className="mt-0.5 h-4 w-4 accent-[var(--accent-primary)]"
                      checked={draft.confirmPublic}
                      onChange={(event) => update({ confirmPublic: event.target.checked })}
                    />
                    Je confirme que ces informations seront publiques et exactes.
                  </label>
                  <label className="flex cursor-pointer items-start gap-2 text-[0.6875rem] leading-relaxed text-ink-secondary">
                    <input
                      type="checkbox"
                      className="mt-0.5 h-4 w-4 accent-[var(--accent-primary)]"
                      checked={draft.confirmRights}
                      onChange={(event) => update({ confirmRights: event.target.checked })}
                    />
                    Je confirme détenir les droits sur les fichiers et contenus publiés.
                  </label>
                </div>
              </div>
            </div>
          </div>
        ) : null}

        {submitError ? (
          <p role="alert" className="mt-4 rounded-xl border border-rose-300/30 bg-rose-300/[0.07] px-3.5 py-2.5 text-xs text-rose-100">
            {submitError}
          </p>
        ) : null}

        <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-4">
          <button
            type="button"
            onClick={goBack}
            disabled={step === 1}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.04] px-3 py-2 text-xs font-medium text-ink-primary hover:bg-white/[0.08] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.9} aria-hidden="true" />
            Précédent
          </button>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              to="/studios/manage"
              className="rounded-lg px-2.5 py-2 text-xs font-medium text-ink-secondary hover:text-ink-primary"
            >
              Annuler
            </Link>
            {step < 5 ? (
              <button
                type="button"
                onClick={goNext}
                className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3.5 py-2 text-sm font-semibold text-accent-contrast transition-opacity hover:opacity-90"
              >
                Suivant
                <ArrowRight className="h-4 w-4" strokeWidth={1.9} aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                onClick={submit}
                className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3.5 py-2 text-sm font-semibold text-accent-contrast transition-opacity hover:opacity-90"
              >
                <Rocket className="h-4 w-4" strokeWidth={1.9} aria-hidden="true" />
                Envoyer à la validation
              </button>
            )}
          </div>
        </div>
      </section>

      {allDraftErrors(draft).length > 0 ? (
        <p className="mt-3 text-[0.625rem] text-ink-muted">
          {allDraftErrors(draft).length} point(s) restent à compléter avant l’envoi. Tu peux revenir à
          chaque étape librement.
        </p>
      ) : (
        <p className="mt-3 text-[0.625rem] text-emerald-200/90">
          Toutes les étapes sont complètes : tu peux envoyer la demande à la validation.
        </p>
      )}
    </div>
  );
}
