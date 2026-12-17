import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Download,
  Loader2,
  RefreshCw,
  ShieldCheck,
  X,
} from 'lucide-react';
import { HOST_TEST_BUILD } from '@/config/env';
import { bridge } from './bridge';
import { usePreferences } from './preferences';
import { useLauncherStore } from './store';
import { notifyLauncher } from './notifications/service';
import {
  AUTO_UPDATE_DELAY_MS,
  RELEASES_URL,
  canSelfUpdate,
  checkSelfUpdate,
  installSelfUpdate,
  markAutoUpdateAttempt,
  selfUpdateErrorMessage,
  shouldRunAutoUpdateCheck,
  type SelfUpdateCheck,
  type SelfUpdateProgress,
} from './updater';

export type UpdateOverlayPhase =
  | 'checking'
  | 'downloading'
  | 'installing'
  | 'restarting'
  | 'error';

const PHASE_LABELS: Record<Exclude<UpdateOverlayPhase, 'error'>, string> = {
  checking: 'Recherche de la nouvelle version…',
  downloading: 'Téléchargement de la mise à jour…',
  installing: 'Installation par-dessus ta version…',
  restarting: 'Redémarrage de l’application…',
};

const STEPS = [
  { phase: 'downloading', label: 'Téléchargement' },
  { phase: 'installing', label: 'Installation' },
  { phase: 'restarting', label: 'Redémarrage' },
] as const;

function stepRank(phase: UpdateOverlayPhase): number {
  if (phase === 'checking') return -1;
  return STEPS.findIndex((step) => step.phase === phase);
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 Mo';
  const megabytes = bytes / (1024 * 1024);
  if (megabytes < 1) return `${Math.max(1, Math.round(bytes / 1024))} Ko`;
  return `${megabytes.toFixed(1)} Mo`;
}

const PROGRESS_STYLES = `
@keyframes update-progress-slide {
  0% { transform: translateX(-110%); }
  100% { transform: translateX(330%); }
}
`;

interface UpdateOverlayProps {
  phase: UpdateOverlayPhase;
  version: string | null;
  fromVersion?: string | null;
  progress: SelfUpdateProgress | null;
  error: string | null;
  downloadUrl: string | null;
  downloadLabel?: string;
  onDownload: () => void;
  onRetry: () => void;
  onClose: () => void;
}

export function UpdateOverlay({
  phase,
  version,
  fromVersion = null,
  progress,
  error,
  downloadUrl,
  downloadLabel = 'Télécharger l’installeur',
  onDownload,
  onRetry,
  onClose,
}: UpdateOverlayProps) {
  const busy = phase !== 'error';
  const percent = progress?.percent ?? null;
  const label = phase === 'error' ? 'Mise à jour interrompue' : PHASE_LABELS[phase];
  const rank = stepRank(phase);
  const versions =
    fromVersion && version ? `v${fromVersion} → v${version}` : version ? `v${version}` : null;

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-canvas/88 p-4 backdrop-blur-xl"
      role="dialog"
      aria-modal="true"
      aria-labelledby="update-overlay-title"
      aria-describedby="update-overlay-description"
    >
      <style>{PROGRESS_STYLES}</style>
      <div className="w-full max-w-md rounded-2xl border border-white/12 bg-base/95 p-6 shadow-2xl">
        <div className="flex items-start gap-3">
          <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/15 bg-white/[0.06] text-ink-primary">
            {phase === 'error' ? (
              <AlertTriangle className="h-5 w-5 text-amber-300" strokeWidth={1.8} aria-hidden="true" />
            ) : (
              <ShieldCheck className="h-5 w-5 text-accent" strokeWidth={1.8} aria-hidden="true" />
            )}
          </span>
          <div className="min-w-0">
            <h2 id="update-overlay-title" className="text-sm font-semibold text-ink-primary">
              {version ? `Mise à jour vers la version ${version}` : 'Mise à jour d’Onyx Boot'}
            </h2>
            <p id="update-overlay-description" className="mt-1 text-xs text-ink-secondary">
              L’application se met à jour sans réinstallation. Ta bibliothèque, tes comptes et tes
              réglages restent sur cet appareil.
            </p>
            {versions ? (
              <p className="mt-1 font-mono text-[11px] text-ink-muted">{versions}</p>
            ) : null}
          </div>
        </div>

        <div className="mt-5">
          {phase === 'error' ? (
            <p className="rounded-lg border border-red-300/20 bg-red-300/10 px-3 py-2 text-xs leading-relaxed text-red-200">
              {error}
            </p>
          ) : (
            <>
              <div className="flex items-center gap-2 text-xs text-ink-secondary">
                <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.8} aria-hidden="true" />
                <span>{label}</span>
              </div>
              <div
                className="mt-3 h-2 overflow-hidden rounded-full bg-white/[0.08]"
                role="progressbar"
                aria-label={label}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={percent ?? undefined}
                aria-valuetext={percent === null ? 'Progression en cours' : `${percent} %`}
              >
                {percent === null ? (
                  <div
                    className="h-full w-1/3 rounded-full bg-accent"
                    style={{ animation: 'update-progress-slide 1.4s ease-in-out infinite' }}
                  />
                ) : (
                  <div
                    className="h-full rounded-full bg-accent transition-[width] duration-300"
                    style={{ width: `${percent}%` }}
                  />
                )}
              </div>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink-muted">
                <span>
                  {phase === 'checking'
                    ? 'Connexion à GitHub…'
                    : percent === null
                      ? 'Téléchargement en cours…'
                      : `${percent} %`}
                </span>
                {progress && progress.total > 0 ? (
                  <span>
                    {formatBytes(progress.downloaded)} / {formatBytes(progress.total)}
                  </span>
                ) : null}
              </div>

              <ol className="mt-4 grid grid-cols-3 gap-2">
                {STEPS.map((step, index) => {
                  const done = rank > index;
                  const active = rank === index;
                  return (
                    <li
                      key={step.phase}
                      className={`rounded-lg border px-2 py-1.5 ${
                        active
                          ? 'border-accent/50 bg-accent/10'
                          : done
                            ? 'border-white/10 bg-white/[0.04]'
                            : 'border-white/10 bg-white/[0.02]'
                      }`}
                    >
                      <div className="flex items-center gap-1.5">
                        <span
                          className={`inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[9px] font-bold ${
                            done
                              ? 'bg-accent text-accent-contrast'
                              : active
                                ? 'border border-accent text-accent'
                                : 'border border-white/15 text-ink-muted'
                          }`}
                        >
                          {done ? (
                            <Check className="h-2.5 w-2.5" strokeWidth={3} aria-hidden="true" />
                          ) : (
                            index + 1
                          )}
                        </span>
                        <span
                          className={`truncate text-[10px] font-medium ${
                            active || done ? 'text-ink-primary' : 'text-ink-muted'
                          }`}
                        >
                          {step.label}
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ol>

              <p className="mt-3 text-[11px] leading-relaxed text-ink-muted">
                Ne ferme pas l’application pendant l’installation. Elle redémarre seule avec les
                nouveautés.
              </p>
            </>
          )}
        </div>

        {busy ? null : (
          <div className="mt-5 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-2 text-xs font-semibold text-accent-contrast transition-opacity hover:opacity-90"
            >
              <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
              Réessayer
            </button>
            {downloadUrl ? (
              <button
                type="button"
                onClick={onDownload}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/14 bg-white/[0.05] px-3 py-2 text-xs font-medium text-ink-primary hover:bg-white/[0.09]"
              >
                <Download className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
                {downloadLabel}
              </button>
            ) : null}
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 px-3 py-2 text-xs font-medium text-ink-secondary hover:bg-white/[0.06] hover:text-ink-primary"
            >
              Fermer
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

interface UpdateBannerProps {
  version: string;
  currentVersion: string;
  notes: string;
  showNotes: boolean;
  onInstall: () => void;
  onLater: () => void;
}

export function UpdateBanner({
  version,
  currentVersion,
  notes,
  showNotes,
  onInstall,
  onLater,
}: UpdateBannerProps) {
  return (
    <aside
      role="status"
      aria-live="polite"
      className="liquid-glass-panel fixed right-4 top-20 z-[70] w-[min(92vw,24rem)] rounded-2xl border border-accent/35 bg-base/95 p-4 shadow-2xl backdrop-blur-xl lg:top-4"
    >
      <div className="flex items-start gap-3">
        <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/12 bg-accent/10 text-accent">
          <Download className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-ink-primary">
            Mise à jour disponible · v{version}
          </p>
          <p className="mt-0.5 text-[11px] leading-relaxed text-ink-secondary">
            Tu as la version v{currentVersion}. L’application se met à jour sur place, sans
            réinstaller ta bibliothèque.
          </p>
          {showNotes && notes ? (
            <pre className="mt-2 max-h-24 overflow-y-auto whitespace-pre-wrap break-words font-sans text-[11px] leading-relaxed text-ink-muted">
              {notes}
            </pre>
          ) : null}
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={onInstall}
              className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-[11px] font-semibold text-accent-contrast transition-opacity hover:opacity-90"
            >
              <RefreshCw className="h-3 w-3" strokeWidth={2} aria-hidden="true" />
              Installer maintenant
            </button>
            <button
              type="button"
              onClick={onLater}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 px-3 py-1.5 text-[11px] font-medium text-ink-secondary hover:bg-white/[0.06] hover:text-ink-primary"
            >
              Plus tard
            </button>
          </div>
        </div>
        <button
          type="button"
          onClick={onLater}
          aria-label="Masquer la mise à jour"
          className="rounded-md p-1 text-ink-muted transition-colors hover:bg-white/[0.08] hover:text-ink-primary"
        >
          <X className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
        </button>
      </div>
    </aside>
  );
}

/**
 * Vérifie une mise à jour au démarrage et propose l'installation sur place.
 * La barre de progression reste visible quelle que soit la page ouverte.
 */
export function AppUpdateCenter() {
  const platform = useLauncherStore((state) => state.platform);
  const preferences = usePreferences();
  const [available, setAvailable] = useState<SelfUpdateCheck | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const [phase, setPhase] = useState<UpdateOverlayPhase | null>(null);
  const [progress, setProgress] = useState<SelfUpdateProgress | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!preferences.updates.autoCheck) return;
    if (HOST_TEST_BUILD || !canSelfUpdate(platform)) return;
    if (!shouldRunAutoUpdateCheck()) return;
    // Recherche différée : l'application reste utilisable immédiatement, la
    // requête réseau n'a lieu qu'une fois par jour et jamais hors ligne.
    let cancelled = false;
    let timer: number | null = null;
    const schedule = () => {
      if (cancelled || timer !== null) return;
      if (!shouldRunAutoUpdateCheck()) return;
      if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
      timer = window.setTimeout(() => {
        timer = null;
        if (cancelled) return;
        if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
        if (!shouldRunAutoUpdateCheck()) return;
        void checkSelfUpdate()
          .then((check) => {
            // Seul un contrôle réussi consomme l'intervalle de 24 heures.
            markAutoUpdateAttempt();
            if (check && !cancelled) {
              setAvailable(check);
              notifyLauncher(
                {
                  category: 'updateAvailable',
                  priority: 'high',
                  title: 'Mise à jour disponible',
                  body: `Onyx Boot ${check.version} est prête à être installée.`,
                  action: { label: 'Voir les réglages', route: '/settings' },
                },
                { silent: true },
              );
            }
          })
          .catch(() => {
            // Échec réseau : la tentative n'est pas mémorisée, une nouvelle
            // vérification reste possible.
          });
      }, AUTO_UPDATE_DELAY_MS);
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') schedule();
    };
    schedule();
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      cancelled = true;
      if (timer !== null) window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [platform, preferences.updates.autoCheck]);

  const startInstall = async () => {
    setError(null);
    setProgress(null);
    setPhase('checking');
    let completedRecorded = false;
    try {
      const native = await checkSelfUpdate();
      if (!native) {
        throw new Error("Aucune mise à jour en place n'est publiée pour le moment.");
      }
      setAvailable(native);
      setPhase('downloading');
      await installSelfUpdate((next) => {
        setProgress(next);
        setPhase(next.phase);
        if (next.phase === 'restarting' && !completedRecorded) {
          completedRecorded = true;
          notifyLauncher(
            {
              category: 'updateCompleted',
              title: 'Mise à jour terminée',
              body: `Onyx Boot ${available?.version ?? ''} va redémarrer.`,
            },
            { silent: true },
          );
        }
      });
    } catch (caught) {
      setError(selfUpdateErrorMessage(caught));
      setPhase('error');
    }
  };

  return (
    <>
      {available && !dismissed && phase === null ? (
        <UpdateBanner
          version={available.version}
          currentVersion={available.currentVersion}
          notes={available.notes}
          showNotes={preferences.updates.showNotes}
          onInstall={() => void startInstall()}
          onLater={() => setDismissed(true)}
        />
      ) : null}
      {phase ? (
        <UpdateOverlay
          phase={phase}
          version={available?.version ?? null}
          fromVersion={available?.currentVersion ?? null}
          progress={progress}
          error={error}
          downloadUrl={RELEASES_URL}
          downloadLabel="Voir la page GitHub"
          onDownload={() => void bridge.openExternal(RELEASES_URL)}
          onRetry={() => void startInstall()}
          onClose={() => setPhase(null)}
        />
      ) : null}
    </>
  );
}
