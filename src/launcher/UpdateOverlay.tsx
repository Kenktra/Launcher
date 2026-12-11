import { AlertTriangle, Download, Loader2, RefreshCw, ShieldCheck } from 'lucide-react';
import type { SelfUpdateProgress } from './updater';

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

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 Mo';
  const megabytes = bytes / (1024 * 1024);
  if (megabytes < 1) return `${Math.max(1, Math.round(bytes / 1024))} Ko`;
  return `${megabytes.toFixed(1)} Mo`;
}

interface UpdateOverlayProps {
  phase: UpdateOverlayPhase;
  version: string | null;
  progress: SelfUpdateProgress | null;
  error: string | null;
  downloadUrl: string | null;
  onDownload: () => void;
  onRetry: () => void;
  onClose: () => void;
}

export function UpdateOverlay({
  phase,
  version,
  progress,
  error,
  downloadUrl,
  onDownload,
  onRetry,
  onClose,
}: UpdateOverlayProps) {
  const busy = phase !== 'error';
  const percent = progress?.percent ?? null;
  const label = phase === 'error' ? 'Mise à jour interrompue' : PHASE_LABELS[phase];

  return (
    <div
      className="fixed inset-0 z-[90] flex items-center justify-center bg-canvas/88 p-4 backdrop-blur-xl"
      role="dialog"
      aria-modal="true"
      aria-labelledby="update-overlay-title"
      aria-describedby="update-overlay-description"
    >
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
              {version ? `Mise à jour vers la version ${version}` : 'Mise à jour de Game Launcher'}
            </h2>
            <p id="update-overlay-description" className="mt-1 text-xs text-ink-secondary">
              L’application se met à jour sans réinstallation. Ta bibliothèque, tes comptes et tes
              réglages restent sur cet appareil.
            </p>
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
              >
                <div
                  className={`h-full rounded-full bg-accent transition-[width] duration-300 ${
                    percent === null ? 'w-1/3 animate-pulse' : ''
                  }`}
                  style={percent === null ? undefined : { width: `${percent}%` }}
                />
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
                Télécharger l’installeur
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
