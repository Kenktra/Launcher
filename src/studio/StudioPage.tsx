import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  CheckCircle2,
  Clock3,
  Download,
  FolderDown,
  Github,
  HardDrive,
  Layers,
  ListChecks,
  Loader2,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { PageHeader } from '@/launcher/components';
import { usePreferencesStore, type StudioPreset } from '@/launcher/preferences';
import {
  STUDIO_APPS,
  STUDIO_PROJECT_KEYS,
  STUDIO_RELEASES_URL,
  useStudioStore,
} from './store';
import { STUDIO_ICONS } from './icons';
import { computeQueueStats, useRenderQueueStore } from './renderQueue';

const EXPORT_PRESETS: { id: StudioPreset; label: string; detail: string }[] = [
  { id: 'web', label: 'Web léger', detail: 'Fichiers plus petits, chargement rapide.' },
  { id: 'high', label: 'Haute qualité', detail: 'Bon équilibre entre poids et détail.' },
  { id: 'archive', label: 'Archive', detail: 'Qualité maximale, fichiers plus lourds.' },
];

function formatSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} Mo`;
}

function StudioToggle({
  id,
  label,
  description,
  checked,
  onChange,
}: {
  id: string;
  label: string;
  description: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <div className="flex items-start justify-between gap-3 rounded-xl border border-white/10 bg-black/15 p-3">
      <div className="min-w-0">
        <p id={`${id}-label`} className="text-xs font-medium text-ink-primary">
          {label}
        </p>
        <p className="mt-0.5 text-[11px] leading-relaxed text-ink-muted">{description}</p>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby={`${id}-label`}
        onClick={() => onChange(!checked)}
        className={`relative mt-0.5 inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors ${
          checked ? 'border-accent/60 bg-accent text-accent-contrast' : 'border-white/15 bg-white/[0.08] text-ink-muted'
        }`}
      >
        <span
          className={`inline-block h-4 w-4 rounded-full bg-current shadow-sm transition-transform ${
            checked ? 'translate-x-6' : 'translate-x-1'
          }`}
          aria-hidden="true"
        />
      </button>
    </div>
  );
}

export function StudioPage() {
  const installed = useStudioStore((state) => state.installed);
  const uninstall = useStudioStore((state) => state.uninstall);
  const reinstall = useStudioStore((state) => state.reinstall);
  const open = useStudioStore((state) => state.open);
  const installedCount = STUDIO_APPS.filter((app) => installed[app.id]).length;
  const studioPreferences = usePreferencesStore((state) => state.preferences.studio);
  const updatePreferences = usePreferencesStore((state) => state.update);
  const jobs = useRenderQueueStore((state) => state.jobs);
  const removeJob = useRenderQueueStore((state) => state.remove);
  const clearDone = useRenderQueueStore((state) => state.clearDone);
  const queueStats = computeQueueStats(jobs);
  const [projectTick, setProjectTick] = useState(0);

  const projects = useMemo(() => {
    void projectTick;
    return STUDIO_APPS.flatMap((app) => {
      let bytes = 0;
      let saved = false;
      for (const key of STUDIO_PROJECT_KEYS[app.id] ?? []) {
        try {
          const value = window.localStorage.getItem(key);
          if (!value) continue;
          saved = true;
          bytes += new Blob([value]).size;
        } catch {
          // stockage indisponible : le projet n'est pas listé
        }
      }
      return saved ? [{ app, bytes }] : [];
    });
  }, [projectTick]);

  return (
    <div className="space-y-5">
      <PageHeader
        title="Studio"
        description="Quatre outils de création sont inclus dans l'installateur. Ils fonctionnent hors ligne. Les projets 3D, photo et code restent sur cet appareil."
        actions={
          <a
            href={STUDIO_RELEASES_URL}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.04] px-3 py-2 text-xs font-medium text-ink-secondary transition-colors hover:bg-white/[0.08] hover:text-ink-primary"
          >
            <Github className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
            GitHub
            <ArrowUpRight className="h-3 w-3" strokeWidth={1.8} aria-hidden="true" />
          </a>
        }
      />

      <section className="grid gap-3 sm:grid-cols-3">
        <div className="liquid-glass-panel rounded-xl border border-white/10 bg-white/[0.03] p-3.5">
          <p className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-widest text-ink-muted">
            <Sparkles className="h-3.5 w-3.5 text-accent" strokeWidth={1.8} aria-hidden="true" />
            Applications
          </p>
          <p className="mt-1 text-lg font-semibold text-ink-primary">
            {installedCount} / {STUDIO_APPS.length} installées
          </p>
          <p className="mt-0.5 text-[11px] text-ink-muted">Les quatre outils sont fournis avec l'app.</p>
        </div>
        <div className="liquid-glass-panel rounded-xl border border-white/10 bg-white/[0.03] p-3.5">
          <p className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-widest text-ink-muted">
            <HardDrive className="h-3.5 w-3.5 text-accent" strokeWidth={1.8} aria-hidden="true" />
            Hors ligne
          </p>
          <p className="mt-1 text-lg font-semibold text-ink-primary">Aucun téléchargement</p>
          <p className="mt-0.5 text-[11px] text-ink-muted">Les moteurs sont dans l'installateur.</p>
        </div>
        <div className="liquid-glass-panel rounded-xl border border-white/10 bg-white/[0.03] p-3.5">
          <p className="flex items-center gap-2 text-[10px] font-semibold uppercase tracking-widest text-ink-muted">
            <Download className="h-3.5 w-3.5 text-accent" strokeWidth={1.8} aria-hidden="true" />
            Réinstallation
          </p>
          <p className="mt-1 text-lg font-semibold text-ink-primary">Version embarquée</p>
          <p className="mt-0.5 text-[11px] text-ink-muted">
            Utilise la version GameLauncher publiée sur GitHub.
          </p>
        </div>
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        {STUDIO_APPS.map((app) => {
          const Icon = STUDIO_ICONS[app.id];
          const isInstalled = installed[app.id];
          return (
            <article
              key={app.id}
              className={`liquid-glass-panel relative overflow-hidden rounded-2xl border p-4 ${
                isInstalled ? 'border-white/12 bg-white/[0.04]' : 'border-dashed border-white/15 bg-white/[0.015]'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-white/12 bg-accent/10 text-accent">
                    <Icon className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[10px] font-semibold uppercase tracking-widest text-ink-muted">{app.tagline}</p>
                    <h2 className="mt-0.5 text-base font-semibold text-ink-primary">{app.name}</h2>
                    <p className="mt-0.5 text-[11px] text-ink-muted">v{app.version} · inclus dans l'installateur</p>
                  </div>
                </div>
                <span
                  className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wide ${
                    isInstalled
                      ? 'border-emerald-300/25 bg-emerald-300/10 text-emerald-200'
                      : 'border-white/12 bg-white/[0.04] text-ink-muted'
                  }`}
                >
                  {isInstalled ? (
                    <CheckCircle2 className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
                  ) : (
                    <RotateCcw className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
                  )}
                  {isInstalled ? 'Installée' : 'Désinstallée'}
                </span>
              </div>

              <p className="mt-3 text-xs leading-relaxed text-ink-secondary">{app.description}</p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {app.capabilities.map((capability) => (
                  <span
                    key={capability}
                    className="rounded-md border border-white/10 bg-white/[0.03] px-1.5 py-0.5 text-[10px] text-ink-muted"
                  >
                    {capability}
                  </span>
                ))}
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-2">
                {isInstalled ? (
                  <>
                    <Link
                      to={app.route}
                      onClick={() => open(app.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-accent-contrast transition-opacity hover:opacity-90"
                    >
                      Ouvrir {app.shortName}
                      <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.9} aria-hidden="true" />
                    </Link>
                    <button
                      type="button"
                      onClick={() => {
                        if (
                          window.confirm(
                            `Désinstaller ${app.name} ? Les projets et réglages de cet outil sur cet appareil seront effacés.`,
                          )
                        ) {
                          uninstall(app.id);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 px-2.5 py-1.5 text-xs text-ink-secondary transition-colors hover:border-red-300/30 hover:bg-red-400/10 hover:text-red-200"
                    >
                      <Trash2 className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
                      Désinstaller
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => reinstall(app.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-accent-contrast transition-opacity hover:opacity-90"
                  >
                    <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.9} aria-hidden="true" />
                    Réinstaller
                  </button>
                )}
                <a
                  href={STUDIO_RELEASES_URL}
                  target="_blank"
                  rel="noreferrer"
                  className="ml-auto inline-flex items-center gap-1 text-[10px] text-ink-muted transition-colors hover:text-ink-primary"
                >
                  Notes de version
                  <ArrowUpRight className="h-3 w-3" strokeWidth={1.8} aria-hidden="true" />
                </a>
              </div>
            </article>
          );
        })}
      </div>

      <section className="rounded-2xl border border-white/10 bg-white/[0.025] p-4">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-ink-primary">
          <RotateCcw className="h-4 w-4 text-accent" strokeWidth={1.8} aria-hidden="true" />
          Désinstallation et réinstallation
        </h2>
        <div className="mt-2 space-y-1.5 text-xs leading-relaxed text-ink-secondary">
          <p>
            « Désinstaller » masque l'outil et efface ses projets locaux. « Réinstaller » restaure
            immédiatement la version incluse dans l'application.
          </p>
          <p>
            Une nouvelle version de chaque atelier arrive avec la release GameLauncher publiée sur
            GitHub. Le bouton GitHub ouvre les releases ; le code source et les installateurs
            Windows y sont disponibles.
          </p>
        </div>
      </section>

      <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-ink-primary">
              <FolderDown className="h-4 w-4 text-accent" strokeWidth={1.8} aria-hidden="true" />
              Export
            </h2>
            <p className="mt-1 max-w-2xl text-xs leading-relaxed text-ink-secondary">
              Choisis le format par défaut. Chaque atelier reprend ce réglage au moment d’exporter un
              fichier. Ces choix restent sur cet appareil.
            </p>
          </div>
          <span className="rounded-full border border-white/12 bg-white/[0.05] px-2.5 py-1 text-[10px] font-medium uppercase tracking-wide text-ink-muted">
            Appliqué aux quatre ateliers
          </span>
        </div>

        <div className="mt-4 grid gap-2 sm:grid-cols-3">
          {EXPORT_PRESETS.map((preset) => {
            const active = studioPreferences.preset === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                aria-pressed={active}
                onClick={() => updatePreferences('studio', { preset: preset.id })}
                className={`rounded-xl border p-3 text-left transition-colors ${
                  active
                    ? 'border-accent/50 bg-accent/10'
                    : 'border-white/10 bg-black/15 hover:bg-white/[0.05]'
                }`}
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-ink-primary">{preset.label}</span>
                  {active ? (
                    <CheckCircle2 className="h-3.5 w-3.5 text-accent" strokeWidth={2} aria-hidden="true" />
                  ) : null}
                </span>
                <span className="mt-1 block text-[11px] leading-relaxed text-ink-muted">
                  {preset.detail}
                </span>
              </button>
            );
          })}
        </div>

        <label className="mt-3 block max-w-md">
          <span className="mb-1 block text-[11px] font-medium text-ink-secondary">
            Dossier d’export
          </span>
          <input
            value={studioPreferences.exportFolder}
            onChange={(event) => updatePreferences('studio', { exportFolder: event.target.value })}
            placeholder="Téléchargements"
            className="w-full rounded-lg border border-white/12 bg-black/20 px-3 py-2 text-xs text-ink-primary outline-none placeholder:text-ink-muted focus:border-accent/60"
          />
          <span className="mt-1 block text-[10px] text-ink-muted">
            Les fichiers exportés vont dans ce dossier. Le navigateur peut demander confirmation.
          </span>
        </label>
      </section>

      {studioPreferences.queueRenders ? (
        <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="flex items-center gap-2 text-sm font-semibold text-ink-primary">
                <ListChecks className="h-4 w-4 text-accent" strokeWidth={1.8} aria-hidden="true" />
                File de rendus
              </h2>
              <p className="mt-1 text-xs text-ink-secondary">
                {queueStats.total === 0
                  ? 'Les rendus longs apparaissent ici avec leur avancement.'
                  : `${queueStats.running} en cours · ${queueStats.queued} en attente · ${queueStats.done} terminé(s)`}
              </p>
            </div>
            {queueStats.done + queueStats.error > 0 ? (
              <button
                type="button"
                onClick={clearDone}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 px-2.5 py-1.5 text-[11px] font-medium text-ink-secondary hover:bg-white/[0.06] hover:text-ink-primary"
              >
                <Trash2 className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
                Vider les rendus terminés
              </button>
            ) : null}
          </div>

          {jobs.length === 0 ? (
            <div className="mt-3 rounded-xl border border-dashed border-white/12 bg-black/15 p-4 text-center">
              <Layers className="mx-auto h-6 w-6 text-ink-muted" strokeWidth={1.6} aria-hidden="true" />
              <p className="mt-2 text-xs font-medium text-ink-primary">Aucun rendu pour le moment</p>
              <p className="mt-1 text-[11px] leading-relaxed text-ink-muted">
                Un rendu ajouté par un atelier reste ici même si tu changes de page.
              </p>
            </div>
          ) : (
            <ul className="mt-3 space-y-2">
              {jobs.map((job) => {
                const Icon = STUDIO_ICONS[job.tool];
                const statusLabel =
                  job.status === 'running'
                    ? `En cours · ${job.progress} %`
                    : job.status === 'queued'
                      ? 'En attente'
                      : job.status === 'done'
                        ? 'Terminé'
                        : 'Échec';
                return (
                  <li
                    key={job.id}
                    className="rounded-xl border border-white/10 bg-black/15 p-3"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/12 bg-white/[0.04] text-ink-secondary">
                        <Icon className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-medium text-ink-primary">{job.label}</p>
                        <p className="mt-0.5 text-[10px] text-ink-muted">
                          {statusLabel}
                          {job.error ? ` · ${job.error}` : ''}
                        </p>
                      </div>
                      {job.status === 'running' ? (
                        <Loader2 className="h-4 w-4 shrink-0 animate-spin text-accent" strokeWidth={1.8} aria-hidden="true" />
                      ) : (
                        <span
                          className={`inline-flex shrink-0 rounded-full border px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wide ${
                            job.status === 'done'
                              ? 'border-emerald-300/25 bg-emerald-300/10 text-emerald-200'
                              : job.status === 'error'
                                ? 'border-red-300/25 bg-red-300/10 text-red-200'
                                : 'border-white/12 bg-white/[0.04] text-ink-muted'
                          }`}
                        >
                          {job.status === 'done' ? 'Fini' : job.status === 'error' ? 'Échec' : 'Attente'}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => removeJob(job.id)}
                        aria-label={`Retirer ${job.label} de la file`}
                        className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/10 text-ink-muted transition-colors hover:bg-white/[0.08] hover:text-ink-primary"
                      >
                        <X className="h-3.5 w-3.5" strokeWidth={1.9} aria-hidden="true" />
                      </button>
                    </div>
                    {job.status === 'running' || job.status === 'queued' ? (
                      <div
                        className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10"
                        role="progressbar"
                        aria-label={`Avancement de ${job.label}`}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={job.progress}
                      >
                        <div
                          className="h-full rounded-full bg-accent transition-[width] duration-300"
                          style={{ width: `${job.progress}%` }}
                        />
                      </div>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      ) : null}

      <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-ink-primary">
              <Clock3 className="h-4 w-4 text-accent" strokeWidth={1.8} aria-hidden="true" />
              Projets récents
            </h2>
            <p className="mt-1 text-xs text-ink-secondary">
              Les ateliers gardent leur projet sur cet appareil. Retrouve ici ceux qui ont déjà été
              enregistrés.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setProjectTick((value) => value + 1)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 px-2.5 py-1.5 text-[11px] font-medium text-ink-secondary hover:bg-white/[0.06] hover:text-ink-primary"
          >
            <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
            Actualiser
          </button>
        </div>

        {projects.length === 0 ? (
          <p className="mt-3 rounded-xl border border-dashed border-white/12 bg-black/15 p-4 text-center text-[11px] text-ink-muted">
            Aucun projet enregistré. Ouvre un atelier pour commencer.
          </p>
        ) : (
          <ul className="mt-3 grid gap-2 sm:grid-cols-2">
            {projects.map(({ app, bytes }) => {
              const Icon = STUDIO_ICONS[app.id];
              return (
                <li key={app.id} className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-black/15 p-3">
                  <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/12 bg-accent/10 text-accent">
                    <Icon className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-medium text-ink-primary">{app.name}</p>
                    <p className="mt-0.5 text-[10px] text-ink-muted">Projet local · {formatSize(bytes)}</p>
                  </div>
                  <Link
                    to={app.route}
                    onClick={() => open(app.id)}
                    className="shrink-0 rounded-lg border border-white/12 px-2 py-1 text-[10px] font-medium text-ink-secondary hover:bg-white/[0.08] hover:text-ink-primary"
                  >
                    Ouvrir
                  </Link>
                </li>
              );
            })}
          </ul>
        )}

        <div className="mt-3">
          <StudioToggle
            id="studio-autosave"
            label="Sauvegarde automatique"
            description="Les ateliers qui la prennent en charge enregistrent le projet en cours sans action de ta part."
            checked={studioPreferences.autosave}
            onChange={(checked) => updatePreferences('studio', { autosave: checked })}
          />
        </div>
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-ink-primary">
            <Layers className="h-4 w-4 text-accent" strokeWidth={1.8} aria-hidden="true" />
            Comparaison avant / après
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
            Quand un atelier montre un aperçu, affiche le résultat à côté de l’image d’origine pour
            juger la retouche.
          </p>
          <div className="mt-3">
            <StudioToggle
              id="studio-before-after"
              label="Afficher la comparaison"
              description="Actif dans les outils qui proposent un aperçu avant application."
              checked={studioPreferences.beforeAfter}
              onChange={(checked) => updatePreferences('studio', { beforeAfter: checked })}
            />
          </div>
        </div>

        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-ink-primary">
            <Download className="h-4 w-4 text-accent" strokeWidth={1.8} aria-hidden="true" />
            Bibliothèque d’assets partagée
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
            Les projets, images et modèles enregistrés restent disponibles pour les quatre ateliers
            de cet appareil.
          </p>
          <p className="mt-2 text-[11px] text-ink-muted">
            {projects.length === 0
              ? 'Aucun espace de projet enregistré pour le moment.'
              : `${projects.length} espace(s) de projet enregistré(s) sur cet appareil.`}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Link
              to="/library"
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/14 bg-white/[0.05] px-3 py-2 text-xs font-medium text-ink-primary hover:bg-white/[0.09]"
            >
              Voir les ateliers dans la bibliothèque
              <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
            </Link>
            <button
              type="button"
              onClick={() => updatePreferences('studio', { sharedAssets: !studioPreferences.sharedAssets })}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 px-3 py-2 text-xs font-medium text-ink-secondary hover:bg-white/[0.06] hover:text-ink-primary"
            >
              {studioPreferences.sharedAssets ? 'Partage local actif' : 'Partage local désactivé'}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
