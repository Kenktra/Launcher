import { type ChangeEvent, type FormEvent, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronRight,
  CircleAlert,
  CircleDashed,
  Clock3,
  FileArchive,
  FileWarning,
  Fingerprint,
  Gamepad2,
  ImageIcon,
  Loader2,
  Monitor,
  Plus,
  Send,
  ShieldCheck,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import type {
  PublicationStatusName,
  StudioProjectDto,
} from '@/api/platformApi';
import { platformApi, uploadProjectFile } from '@/api/platformApi';
import { CoverImage } from '@/components/ui/CoverImage';
import { formatBytes, formatDate } from '@/config/env';
import { useAuthStore } from '@/stores/authStore';
import { useToastStore } from '@/stores/toastStore';
import { STATUS_LABEL } from '@/pages/StudioDashboardPage';

const STEPS = [
  { key: 1, label: 'Informations' },
  { key: 2, label: 'Fichiers' },
  { key: 3, label: 'Configuration' },
  { key: 4, label: 'Présentation' },
  { key: 5, label: 'Vérification' },
  { key: 6, label: 'Soumission' },
  { key: 7, label: 'Suivi' },
] as const;

const EDITABLE_STATUSES: PublicationStatusName[] = ['Draft', 'Preparing', 'ChangesRequested', 'Rejected'];

const PLATFORM_LABEL: Record<string, string> = {
  web: 'Web',
  windows: 'Windows',
  linux: 'Linux',
  macos: 'macOS',
};

interface ProjectForm {
  title: string;
  shortDescription: string;
  description: string;
  logoUrl: string;
  coverImageUrl: string;
  genre: string;
  categorySlug: string;
  technologies: string;
  platforms: string[];
  minRequirements: string;
  webLaunchUrl: string;
  installInstructions: string;
  dependencies: string;
  screenshots: string[];
  trailerUrl: string;
  changelog: string;
  versionNumber: string;
}

function formFromProject(project: StudioProjectDto): ProjectForm {
  return {
    title: project.title,
    shortDescription: project.shortDescription,
    description: project.description,
    logoUrl: project.logoUrl ?? '',
    coverImageUrl: project.coverImageUrl ?? '',
    genre: project.genre,
    categorySlug: project.categorySlug,
    technologies: project.technologies.join(', '),
    platforms: project.platforms,
    minRequirements: project.minRequirements,
    webLaunchUrl: project.webLaunchUrl ?? '',
    installInstructions: project.installInstructions,
    dependencies: project.dependencies,
    screenshots: project.screenshots,
    trailerUrl: project.trailerUrl ?? '',
    changelog: project.versions.find((v) => v.id === project.currentVersionId)?.changelog ?? '',
    versionNumber: project.versions.find((v) => v.id === project.currentVersionId)?.versionNumber ?? '1.0.0',
  };
}

function Field({
  label,
  hint,
  children,
  required,
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
  required?: boolean;
}) {
  return (
    <div>
      <label className="mb-1.5 block text-xs font-medium text-ink-secondary">
        {label} {required ? <span className="text-accent">*</span> : null}
      </label>
      {children}
      {hint ? <p className="mt-1 text-[10px] leading-relaxed text-ink-muted">{hint}</p> : null}
    </div>
  );
}

const inputClass = 'h-10 w-full rounded-xl border border-white/14 bg-black/20 px-3 text-sm disabled:opacity-60';

export function PublishingWizardPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const accessToken = useAuthStore((s) => s.accessToken);
  const pushToast = useToastStore((s) => s.pushToast);

  const [project, setProject] = useState<StudioProjectDto | null>(null);
  const [form, setForm] = useState<ProjectForm | null>(null);
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [uploadPlatform, setUploadPlatform] = useState('web');
  const [uploadRuntime, setUploadRuntime] = useState('html5');
  const [uploadEntry, setUploadEntry] = useState('index.html');
  const [uploading, setUploading] = useState(false);
  const [validating, setValidating] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitNote, setSubmitNote] = useState('');
  const [newVersionNumber, setNewVersionNumber] = useState('');
  const [newVersionChangelog, setNewVersionChangelog] = useState('');
  const [creatingVersion, setCreatingVersion] = useState(false);
  const [screenshotUrl, setScreenshotUrl] = useState('');

  const dirtyRef = useRef(false);
  const initializedRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const currentVersion = useMemo(
    () => project?.versions.find((v) => v.id === project.currentVersionId) ?? null,
    [project],
  );
  const currentPublished = useMemo(
    () => project?.versions.find((v) => v.id === project.publishedVersionId) ?? null,
    [project],
  );
  const canEditMetadata = Boolean(
    project &&
      (EDITABLE_STATUSES.includes(project.status) ||
        (project.status === 'Published' &&
          project.currentVersionId !== project.publishedVersionId &&
          !project.pendingVersionId)),
  );
  const canUpload = canEditMetadata && project?.status !== 'PendingReview';

  const load = async () => {
    if (!id) return;
    try {
      const data = await platformApi.project(id);
      setProject(data);
      if (!initializedRef.current) {
        setForm(formFromProject(data));
        initializedRef.current = true;
      }
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Projet introuvable');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  // Sauvegarde automatique du brouillon (debounce 900 ms)
  useEffect(() => {
    if (!form || !project || !canEditMetadata || !dirtyRef.current) return;
    const timer = setTimeout(async () => {
      setSaveState('saving');
      try {
        const payload = {
          title: form.title,
          shortDescription: form.shortDescription,
          description: form.description,
          logoUrl: form.logoUrl || null,
          coverImageUrl: form.coverImageUrl || null,
          genre: form.genre,
          categorySlug: form.categorySlug,
          technologies: form.technologies.split(',').map((t) => t.trim()).filter(Boolean),
          platforms: form.platforms,
          minRequirements: form.minRequirements,
          webLaunchUrl: form.webLaunchUrl || null,
          installInstructions: form.installInstructions,
          dependencies: form.dependencies,
          screenshots: form.screenshots,
          trailerUrl: form.trailerUrl || null,
          changelog: form.changelog,
          versionNumber: form.versionNumber,
        };
        const updated = await platformApi.updateProject(project.id, payload);
        setProject(updated);
        setSaveState('saved');
        dirtyRef.current = false;
      } catch (err) {
        setSaveState('error');
        pushToast({
          tone: 'error',
          title: 'Sauvegarde impossible',
          description: err instanceof Error ? err.message : '',
        });
      }
    }, 900);
    return () => clearTimeout(timer);
  }, [form, project, canEditMetadata, pushToast]);

  const update = <K extends keyof ProjectForm>(key: K, value: ProjectForm[K]) => {
    dirtyRef.current = true;
    setSaveState('idle');
    setForm((prev) => (prev ? { ...prev, [key]: value } : prev));
  };

  const handleFileSelected = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file || !project) return;
    if (!canUpload) {
      pushToast({ tone: 'warning', title: 'Projet verrouillé', description: 'Créez une nouvelle version avant de téléverser.' });
      return;
    }
    setUploading(true);
    try {
      const uploaded = await uploadProjectFile(
        project.id,
        file,
        { platform: uploadPlatform, runtime: uploadRuntime, entryPoint: uploadEntry },
        accessToken,
      );
      pushToast({
        tone: uploaded.checks.forbiddenContent === 'flagged' ? 'warning' : 'success',
        title: 'Fichier ajouté',
        description: `SHA-256 ${uploaded.sha256.slice(0, 16)}… — antivirus non disponible.`,
      });
      await load();
    } catch (err) {
      pushToast({ tone: 'error', title: 'Téléversement refusé', description: err instanceof Error ? err.message : '' });
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleValidate = async () => {
    if (!project) return;
    setValidating(true);
    try {
      const result = await platformApi.validateProject(project.id);
      await load();
      pushToast({
        tone: result.valid ? 'success' : 'warning',
        title: result.valid ? 'Dossier complet' : `${result.missingCount} élément(s) manquant(s)`,
        description: result.valid ? 'Toutes les exigences sont satisfaites.' : 'Complétez les champs signalés.',
      });
      setStep(5);
    } catch (err) {
      pushToast({ tone: 'error', title: 'Vérification impossible', description: err instanceof Error ? err.message : '' });
    } finally {
      setValidating(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!project) return;
    setSubmitting(true);
    try {
      const updated = await platformApi.submitProject(project.id, submitNote.trim());
      setProject(updated);
      setStep(7);
      pushToast({
        tone: 'success',
        title: 'Projet soumis',
        description: 'Le Super Admin doit maintenant examiner le dossier.',
      });
    } catch (err) {
      pushToast({ tone: 'error', title: 'Soumission refusée', description: err instanceof Error ? err.message : '' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateVersion = async (e: FormEvent) => {
    e.preventDefault();
    if (!project) return;
    setCreatingVersion(true);
    try {
      const updated = await platformApi.createVersion(project.id, {
        versionNumber: newVersionNumber.trim(),
        changelog: newVersionChangelog.trim(),
      });
      setProject(updated);
      setNewVersionNumber('');
      setNewVersionChangelog('');
      pushToast({ tone: 'success', title: 'Version créée', description: 'Vous pouvez maintenant modifier les fichiers.' });
    } catch (err) {
      pushToast({ tone: 'error', title: 'Création impossible', description: err instanceof Error ? err.message : '' });
    } finally {
      setCreatingVersion(false);
    }
  };

  const handleDeleteFile = async (fileId: string) => {
    if (!project) return;
    try {
      await platformApi.deleteProjectFile(project.id, fileId);
      await load();
      pushToast({ tone: 'info', title: 'Fichier supprimé' });
    } catch (err) {
      pushToast({ tone: 'error', title: 'Suppression impossible', description: err instanceof Error ? err.message : '' });
    }
  };

  if (loading) {
    return <div className="h-96 animate-pulse rounded-2xl border border-white/10 bg-white/[0.04]" />;
  }

  if (error || !project || !form) {
    return (
      <div className="glass-card rounded-2xl px-6 py-12 text-center">
        <Gamepad2 className="mx-auto h-6 w-6 text-ink-muted" />
        <p className="mt-3 text-sm font-medium">Projet indisponible</p>
        <p className="mt-1 text-xs text-ink-muted">{error}</p>
        <Link to="/studio" className="mt-4 inline-flex items-center gap-1.5 text-xs text-accent hover:underline">
          <ArrowLeft className="h-3.5 w-3.5" /> Retour à l’espace studio
        </Link>
      </div>
    );
  }

  const webOnly = form.platforms.length === 1 && form.platforms[0] === 'web';
  const requiresNewVersion =
    project.status === 'Published' && project.currentVersionId === project.publishedVersionId;
  const checklist = project.checklist;
  const missing = checklist.filter((c) => !c.ok);

  return (
    <div className="space-y-4">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <Link to="/studio" className="inline-flex items-center gap-1.5 text-[11px] text-ink-muted hover:text-ink-primary">
            <ArrowLeft className="h-3 w-3" /> Espace studio
          </Link>
          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            <h1 className="truncate text-xl font-semibold tracking-tight sm:text-2xl">{project.title}</h1>
            <span className="rounded-full border border-white/16 bg-white/[0.05] px-2.5 py-0.5 text-[10px] text-ink-secondary">
              {STATUS_LABEL[project.status]}
            </span>
            {saveState === 'saving' ? (
              <span className="inline-flex items-center gap-1 text-[10px] text-ink-muted">
                <Loader2 className="h-3 w-3 animate-spin" /> Sauvegarde…
              </span>
            ) : saveState === 'saved' ? (
              <span className="inline-flex items-center gap-1 text-[10px] text-emerald-300">
                <Check className="h-3 w-3" /> Brouillon enregistré
              </span>
            ) : saveState === 'error' ? (
              <span className="inline-flex items-center gap-1 text-[10px] text-red-300">
                <CircleAlert className="h-3 w-3" /> Non enregistré
              </span>
            ) : null}
          </div>
          <p className="mt-0.5 font-mono text-[11px] text-ink-muted">
            {project.studioName} · v{currentVersion?.versionNumber ?? '—'}
            {currentPublished ? ` · version publique v${currentPublished.versionNumber}` : ''}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to={`/studios/${project.studioSlug}`}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/14 px-3 text-xs hover:bg-white/[0.06]"
          >
            <ChevronRight className="h-3.5 w-3.5" /> Page studio
          </Link>
          {project.publishedVersionId ? (
            <Link
              to={`/games/${project.slug}`}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/14 px-3 text-xs hover:bg-white/[0.06]"
            >
              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-300" /> Fiche publique
            </Link>
          ) : null}
        </div>
      </header>

      {missing.length > 0 && step < 5 ? (
        <div className="flex items-start gap-2 rounded-xl border border-amber-400/25 bg-amber-400/[0.07] px-3.5 py-2.5 text-[11px] text-amber-100">
          <CircleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>
            {missing.length} élément(s) à compléter avant soumission : {missing.slice(0, 4).map((m) => m.label).join(', ')}
            {missing.length > 4 ? '…' : ''}
          </span>
        </div>
      ) : null}

      {requiresNewVersion ? (
        <div className="glass-card space-y-3 rounded-2xl p-4">
          <p className="flex items-center gap-2 text-xs font-medium text-ink-primary">
            <Fingerprint className="h-4 w-4 text-accent" /> Ce jeu est publié — la version publique reste en ligne
          </p>
          <p className="text-[11px] text-ink-secondary">
            Pour mettre à jour sans interrompre le service, créez une nouvelle version. Elle restera
            privée jusqu’à validation du Super Admin.
          </p>
          <form onSubmit={(e) => void handleCreateVersion(e)} className="flex flex-col gap-2 sm:flex-row">
            <input
              required
              value={newVersionNumber}
              onChange={(e) => setNewVersionNumber(e.target.value)}
              placeholder="1.3.0"
              className="h-9 w-28 rounded-lg border border-white/14 bg-black/20 px-3 font-mono text-xs"
            />
            <input
              value={newVersionChangelog}
              onChange={(e) => setNewVersionChangelog(e.target.value)}
              placeholder="Notes de mise à jour"
              className="h-9 flex-1 rounded-lg border border-white/14 bg-black/20 px-3 text-xs"
            />
            <button type="submit" disabled={creatingVersion} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-accent px-3 text-xs font-semibold text-accent-contrast disabled:opacity-50">
              {creatingVersion ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />} Nouvelle version
            </button>
          </form>
        </div>
      ) : null}

      {/* Étapes */}
      <div className="glass-pill flex items-center gap-1 overflow-x-auto rounded-full border border-white/16 p-1">
        {STEPS.map((s) => {
          const active = step === s.key;
          const done = step > s.key;
          return (
            <button
              key={s.key}
              type="button"
              onClick={() => setStep(s.key)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-2 text-[11px] font-medium ${
                active
                  ? 'bg-white text-black'
                  : done
                    ? 'text-emerald-200 hover:bg-white/[0.08]'
                    : 'text-ink-secondary hover:bg-white/[0.08]'
              }`}
            >
              <span className={`inline-flex h-4 w-4 items-center justify-center rounded-full border text-[9px] ${active ? 'border-black/20' : done ? 'border-emerald-400/40' : 'border-white/20'}`}>
                {done ? <Check className="h-2.5 w-2.5" /> : s.key}
              </span>
              {s.label}
            </button>
          );
        })}
      </div>

      <div className="glass-card rounded-2xl p-5">
        {step === 1 ? (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Nom du jeu" required>
                <input disabled={!canEditMetadata} value={form.title} onChange={(e) => update('title', e.target.value)} className={inputClass} />
              </Field>
              <Field label="Genre" required>
                <input disabled={!canEditMetadata} value={form.genre} onChange={(e) => update('genre', e.target.value)} placeholder="ex: puzzle narratif" className={inputClass} />
              </Field>
            </div>
            <Field label="Description courte" required hint="20 à 400 caractères, affichée dans le catalogue.">
              <textarea disabled={!canEditMetadata} rows={2} value={form.shortDescription} onChange={(e) => update('shortDescription', e.target.value)} className="w-full rounded-xl border border-white/14 bg-black/20 px-3 py-2 text-sm disabled:opacity-60" />
            </Field>
            <Field label="Description complète" required hint="80 caractères minimum : mécaniques, univers, contrôles.">
              <textarea disabled={!canEditMetadata} rows={6} value={form.description} onChange={(e) => update('description', e.target.value)} className="w-full rounded-xl border border-white/14 bg-black/20 px-3 py-2 text-sm disabled:opacity-60" />
            </Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Logo" hint="/assets/covers/… ou URL https valide.">
                <input disabled={!canEditMetadata} value={form.logoUrl} onChange={(e) => update('logoUrl', e.target.value)} className={inputClass} />
              </Field>
              <Field label="Image de couverture" required hint="Format 16:9 recommandé.">
                <input disabled={!canEditMetadata} value={form.coverImageUrl} onChange={(e) => update('coverImageUrl', e.target.value)} className={inputClass} />
              </Field>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Catégorie" required>
                <select disabled={!canEditMetadata} value={form.categorySlug} onChange={(e) => update('categorySlug', e.target.value)} className={inputClass}>
                  <option value="action-arcade">Action &amp; Arcade</option>
                  <option value="puzzle-cyber">Puzzle &amp; Cyber</option>
                  <option value="strategie-tactique">Stratégie &amp; Tactique</option>
                  <option value="course-vitesse">Course &amp; Vitesse</option>
                  <option value="aventure-scifi">Aventure Sci-Fi</option>
                  <option value="inde-experimental">Indé &amp; Expérimental</option>
                </select>
              </Field>
              <div className="flex items-end gap-3">
                <div className="h-14 w-14 overflow-hidden rounded-xl border border-white/16 bg-white/[0.04]">
                  <CoverImage src={form.logoUrl} alt="Logo" fallbackTitle={form.title} className="h-full w-full object-cover" />
                </div>
                <div className="h-14 flex-1 overflow-hidden rounded-xl border border-white/16 bg-white/[0.04]">
                  <CoverImage src={form.coverImageUrl} alt="Couverture" fallbackTitle={form.title} className="h-full w-full object-cover" />
                </div>
              </div>
            </div>
          </div>
        ) : null}

        {step === 2 ? (
          <div className="space-y-4">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
              <div className="grid flex-1 gap-2 sm:grid-cols-3">
                <Field label="Plateforme du fichier">
                  <select value={uploadPlatform} onChange={(e) => setUploadPlatform(e.target.value)} className={inputClass}>
                    <option value="web">Web</option>
                    <option value="windows">Windows</option>
                    <option value="linux">Linux</option>
                    <option value="macos">macOS</option>
                  </select>
                </Field>
                <Field label="Runtime">
                  <select value={uploadRuntime} onChange={(e) => setUploadRuntime(e.target.value)} className={inputClass}>
                    <option value="html5">HTML5 / Web</option>
                    <option value="native">Natif</option>
                    <option value="dotnet">.NET</option>
                    <option value="java">Java</option>
                    <option value="python">Python</option>
                    <option value="unity">Unity</option>
                    <option value="godot">Godot</option>
                  </select>
                </Field>
                <Field label="Point d’entrée">
                  <input value={uploadEntry} onChange={(e) => setUploadEntry(e.target.value)} className={inputClass} />
                </Field>
              </div>
              <div>
                <input ref={fileInputRef} type="file" className="hidden" onChange={(e) => void handleFileSelected(e)} />
                <button
                  type="button"
                  disabled={!canUpload || uploading}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex h-10 items-center gap-2 rounded-xl bg-accent px-4 text-xs font-semibold text-accent-contrast disabled:opacity-50"
                >
                  {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <UploadCloud className="h-4 w-4" />}
                  {uploading ? 'Téléversement…' : 'Choisir un fichier'}
                </button>
              </div>
            </div>

            <p className="rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-[10px] leading-relaxed text-ink-muted">
              Formats acceptés : archives (.zip, .7z, .tar.gz), exécutables, bundles web, images et médias.
              Les scripts système (.bat, .ps1, .sh…) et le PHP sont refusés. Une empreinte SHA-256 est
              calculée côté serveur. Aucun antivirus n’est disponible sur cette infrastructure : le
              dossier est contrôlé structurellement, puis examiné manuellement.
            </p>

            {currentVersion && currentVersion.files.length > 0 ? (
              <ul className="space-y-2">
                {currentVersion.files.map((file) => (
                  <li key={file.id} className="flex flex-wrap items-center gap-2.5 rounded-xl border border-white/10 bg-white/[0.03] p-3">
                    <FileArchive className="h-4 w-4 shrink-0 text-ink-secondary" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-medium">{file.name}</p>
                      <p className="truncate font-mono text-[10px] text-ink-muted">
                        {formatBytes(file.sizeBytes)} · {file.platform}/{file.architecture} · {file.runtime} · {file.sha256.slice(0, 16)}…
                      </p>
                      <div className="mt-1 flex flex-wrap gap-1.5 text-[9px]">
                        <span className="rounded-full border border-emerald-400/25 bg-emerald-400/10 px-1.5 py-0.5 text-emerald-200">SHA-256 vérifié</span>
                        <span className="rounded-full border border-white/14 px-1.5 py-0.5 text-ink-muted">Antivirus indisponible</span>
                        {file.checks.forbiddenContent === 'flagged' ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-red-400/25 bg-red-400/10 px-1.5 py-0.5 text-red-200">
                            <FileWarning className="h-2.5 w-2.5" /> Motif suspect
                          </span>
                        ) : (
                          <span className="rounded-full border border-white/14 px-1.5 py-0.5 text-ink-muted">Contenu analysé</span>
                        )}
                      </div>
                    </div>
                    {canUpload ? (
                      <button type="button" onClick={() => void handleDeleteFile(file.id)} aria-label="Supprimer le fichier" className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-red-400/20 text-red-300 hover:bg-red-500/10">
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    ) : null}
                  </li>
                ))}
              </ul>
            ) : (
              <div className="rounded-xl border border-dashed border-white/12 px-4 py-8 text-center">
                <UploadCloud className="mx-auto h-5 w-5 text-ink-muted" />
                <p className="mt-2 text-xs text-ink-secondary">Aucun fichier pour cette version</p>
                <p className="mt-1 text-[11px] text-ink-muted">
                  {webOnly ? 'Un bundle web ou une URL de lancement est requis.' : 'Une archive d’installation est requise.'}
                </p>
              </div>
            )}
          </div>
        ) : null}

        {step === 3 ? (
          <div className="space-y-4">
            <Field label="Plateformes compatibles" required>
              <div className="flex flex-wrap gap-2">
                {['web', 'windows', 'linux', 'macos'].map((platform) => {
                  const active = form.platforms.includes(platform);
                  return (
                    <button
                      key={platform}
                      type="button"
                      disabled={!canEditMetadata}
                      onClick={() =>
                        update(
                          'platforms',
                          active ? form.platforms.filter((p) => p !== platform) : [...form.platforms, platform],
                        )
                      }
                      className={`rounded-full border px-3 py-1.5 text-xs ${
                        active ? 'border-white/40 bg-white text-black' : 'border-white/14 text-ink-secondary hover:bg-white/[0.06]'
                      }`}
                    >
                      {PLATFORM_LABEL[platform]}
                    </button>
                  );
                })}
              </div>
            </Field>

            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Technologies" hint="Séparées par des virgules.">
                <input disabled={!canEditMetadata} value={form.technologies} onChange={(e) => update('technologies', e.target.value)} placeholder="TypeScript, WebGL" className={inputClass} />
              </Field>
              <Field label="URL de lancement web" hint="Requise pour un jeu jouable en navigateur si aucun bundle n’est fourni.">
                <input disabled={!canEditMetadata} value={form.webLaunchUrl} onChange={(e) => update('webLaunchUrl', e.target.value)} placeholder="/samples/mon-jeu/index.html" className={inputClass} />
              </Field>
            </div>

            {!webOnly ? (
              <>
                <Field label="Configuration minimale" required hint="Système, processeur, mémoire, carte graphique.">
                  <textarea disabled={!canEditMetadata} rows={3} value={form.minRequirements} onChange={(e) => update('minRequirements', e.target.value)} className="w-full rounded-xl border border-white/14 bg-black/20 px-3 py-2 text-sm disabled:opacity-60" />
                </Field>
                <Field label="Instructions d’installation" required>
                  <textarea disabled={!canEditMetadata} rows={3} value={form.installInstructions} onChange={(e) => update('installInstructions', e.target.value)} className="w-full rounded-xl border border-white/14 bg-black/20 px-3 py-2 text-sm disabled:opacity-60" />
                </Field>
                <Field label="Dépendances nécessaires">
                  <textarea disabled={!canEditMetadata} rows={2} value={form.dependencies} onChange={(e) => update('dependencies', e.target.value)} className="w-full rounded-xl border border-white/14 bg-black/20 px-3 py-2 text-sm disabled:opacity-60" />
                </Field>
              </>
            ) : (
              <p className="rounded-lg border border-sky-400/20 bg-sky-400/[0.06] px-3 py-2 text-[11px] text-sky-100">
                Jeu web : la configuration minimale et les instructions d’installation ne sont pas demandées.
              </p>
            )}

            <div className="grid gap-3 sm:grid-cols-[10rem_1fr]">
              <Field label="Numéro de version">
                <input
                  disabled={!canEditMetadata}
                  value={form.versionNumber}
                  onChange={(e) => update('versionNumber', e.target.value)}
                  className={`${inputClass} font-mono`}
                />
              </Field>
              <Field label="Notes de mise à jour" hint="Affichées dans l’historique des versions.">
                <textarea
                  disabled={!canEditMetadata}
                  rows={3}
                  value={form.changelog}
                  onChange={(e) => update('changelog', e.target.value)}
                  className="w-full rounded-xl border border-white/14 bg-black/20 px-3 py-2 text-sm disabled:opacity-60"
                />
              </Field>
            </div>
          </div>
        ) : null}

        {step === 4 ? (
          <div className="space-y-4">
            <Field label="Captures d’écran" required hint="Deux captures minimum. URL absolue ou chemin /assets.">
              <div className="flex gap-2">
                <input value={screenshotUrl} onChange={(e) => setScreenshotUrl(e.target.value)} placeholder="https://…" className={inputClass} />
                <button
                  type="button"
                  disabled={!canEditMetadata || !screenshotUrl.trim()}
                  onClick={() => {
                    update('screenshots', [...form.screenshots, screenshotUrl.trim()].slice(0, 12));
                    setScreenshotUrl('');
                  }}
                  className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-white/14 px-3 text-xs hover:bg-white/[0.06] disabled:opacity-50"
                >
                  <Plus className="h-3.5 w-3.5" /> Ajouter
                </button>
              </div>
            </Field>

            {form.screenshots.length > 0 ? (
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {form.screenshots.map((url, index) => (
                  <div key={`${url}-${index}`} className="group relative h-28 overflow-hidden rounded-xl border border-white/12">
                    <CoverImage src={url} alt={`Capture ${index + 1}`} fallbackTitle={`Capture ${index + 1}`} className="h-full w-full object-cover" />
                    {canEditMetadata ? (
                      <button
                        type="button"
                        onClick={() => update('screenshots', form.screenshots.filter((_, i) => i !== index))}
                        aria-label="Retirer la capture"
                        className="absolute right-1.5 top-1.5 inline-flex h-6 w-6 items-center justify-center rounded-md bg-black/60 text-white opacity-0 backdrop-blur transition-opacity group-hover:opacity-100"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    ) : null}
                  </div>
                ))}
              </div>
            ) : (
              <div className="rounded-xl border border-dashed border-white/12 px-4 py-8 text-center">
                <ImageIcon className="mx-auto h-5 w-5 text-ink-muted" />
                <p className="mt-2 text-xs text-ink-secondary">Aucune capture d’écran</p>
              </div>
            )}

            <Field label="Vidéo de présentation (facultatif)">
              <input disabled={!canEditMetadata} value={form.trailerUrl} onChange={(e) => update('trailerUrl', e.target.value)} placeholder="https://…" className={inputClass} />
            </Field>
          </div>
        ) : null}

        {step === 5 ? (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold">Contrôle avant soumission</h2>
                <p className="text-[11px] text-ink-muted">Vérifié côté serveur, sans exécuter aucun fichier.</p>
              </div>
              <button
                type="button"
                onClick={() => void handleValidate()}
                disabled={validating}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/14 px-3 text-xs hover:bg-white/[0.06]"
              >
                {validating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ShieldCheck className="h-3.5 w-3.5" />} Relancer
              </button>
            </div>
            <ul className="space-y-1.5">
              {checklist.map((item) => (
                <li key={item.key} className={`flex items-start gap-2.5 rounded-lg border px-3 py-2 ${item.ok ? 'border-emerald-400/15 bg-emerald-400/[0.04]' : 'border-amber-400/20 bg-amber-400/[0.05]'}`}>
                  {item.ok ? (
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-300" />
                  ) : (
                    <CircleDashed className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" />
                  )}
                  <div className="min-w-0">
                    <p className="text-xs font-medium">{item.label}</p>
                    {!item.ok ? <p className="text-[10px] text-ink-muted">{item.hint}</p> : null}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {step === 6 ? (
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            <h2 className="text-sm font-semibold">Soumission à la vérification</h2>
            <div className="rounded-xl border border-white/12 bg-white/[0.03] p-3.5 text-[11px] leading-relaxed text-ink-secondary">
              En soumettant, le dossier devient lisible par le Super Admin. Aucun accès public n’est créé.
              Une décision (approbation, refus ou demande de modifications) sera notifiée au studio.
            </div>
            <Field label="Message au vérificateur (facultatif)">
              <textarea rows={3} value={submitNote} onChange={(e) => setSubmitNote(e.target.value)} className="w-full rounded-xl border border-white/14 bg-black/20 px-3 py-2 text-sm" />
            </Field>
            <button
              type="submit"
              disabled={submitting || missing.length > 0 || Boolean(project.pendingVersionId)}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-accent px-4 text-xs font-semibold text-accent-contrast disabled:opacity-50"
            >
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              Soumettre à la vérification
            </button>
            {missing.length > 0 ? (
              <p className="text-[11px] text-amber-200">{missing.length} élément(s) manquant(s) : complétez l’étape 5.</p>
            ) : null}
          </form>
        ) : null}

        {step === 7 ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/12 bg-white/[0.03] p-4">
              <div>
                <p className="text-[11px] text-ink-muted">État actuel</p>
                <p className="mt-0.5 text-sm font-semibold">{STATUS_LABEL[project.status]}</p>
              </div>
              <div className="text-right">
                <p className="text-[11px] text-ink-muted">Version en dossier</p>
                <p className="mt-0.5 font-mono text-sm">v{currentVersion?.versionNumber ?? '—'}</p>
              </div>
              {project.publishedVersionId ? (
                <div className="text-right">
                  <p className="text-[11px] text-ink-muted">Version publique</p>
                  <p className="mt-0.5 font-mono text-sm">v{currentPublished?.versionNumber ?? '—'}</p>
                </div>
              ) : null}
            </div>

            <div>
              <h3 className="text-sm font-semibold">Historique du dossier</h3>
              <ol className="mt-3 space-y-2.5 border-l border-white/12 pl-4">
                {project.reviewHistory.length === 0 ? (
                  <li className="text-[11px] text-ink-muted">Aucun événement pour le moment.</li>
                ) : (
                  project.reviewHistory.map((event) => (
                    <li key={event.id} className="relative">
                      <span className="absolute -left-[21px] top-1.5 h-2 w-2 rounded-full bg-[var(--accent-primary)]" />
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-xs font-medium">{STATUS_LABEL[event.toStatus]}</p>
                        <span className="font-mono text-[10px] text-ink-muted">
                          {formatDate(event.at)} · {event.actorUserName}
                        </span>
                      </div>
                      {event.reason ? <p className="mt-0.5 text-[11px] text-ink-secondary">{event.reason}</p> : null}
                    </li>
                  ))
                )}
              </ol>
            </div>

            {project.status === 'ChangesRequested' || project.status === 'Rejected' ? (
              <div className="rounded-xl border border-amber-400/25 bg-amber-400/[0.07] p-3.5 text-[11px] text-amber-100">
                Corrigez le dossier selon les remarques, puis soumettez à nouveau. Utilisez les étapes
                précédentes ; la sauvegarde est automatique.
              </div>
            ) : null}
          </div>
        ) : null}

        <div className="mt-5 flex items-center justify-between border-t border-white/10 pt-4">
          <button
            type="button"
            onClick={() => setStep((s) => Math.max(1, s - 1))}
            disabled={step === 1}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/14 px-3 text-xs text-ink-secondary hover:bg-white/[0.06] disabled:opacity-40"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Précédent
          </button>
          {step < 7 ? (
            <button
              type="button"
              onClick={() => {
                if (step === 5) {
                  void handleValidate();
                } else {
                  setStep((s) => Math.min(7, s + 1));
                }
              }}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-accent px-3.5 text-xs font-semibold text-accent-contrast"
            >
              {step === 5 ? 'Vérifier et continuer' : 'Continuer'} <ArrowRight className="h-3.5 w-3.5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => navigate('/studio')}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/14 px-3.5 text-xs hover:bg-white/[0.06]"
            >
              <Clock3 className="h-3.5 w-3.5" /> Suivre depuis le studio
            </button>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.02] px-3.5 py-2.5 text-[10px] text-ink-muted">
        <Monitor className="h-3.5 w-3.5" />
        Le launcher n’exécute jamais un fichier soumis. L’approbation est une décision humaine du Super Admin.
      </div>
    </div>
  );
}
