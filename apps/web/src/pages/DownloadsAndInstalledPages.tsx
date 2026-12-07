import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpCircle,
  CheckCircle2,
  Compass,
  Download,
  HardDrive,
  Monitor,
  Pause,
  Play,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import type { GameInstallationDto } from '@shared/contracts';
import { CoverImage } from '@/components/ui/CoverImage';
import { ConfirmDialog } from '@/components/ui/ModalDialog';
import { PlatformBadges, RuntimeBadge } from '@/components/ui/PlatformBadges';
import { formatBytes, formatDate, formatSpeed } from '@/config/env';
import { useAuthStore } from '@/stores/authStore';
import { useDesktopStore } from '@/stores/desktopStore';

export function DownloadsPage() {
  const isDesktop = useDesktopStore((s) => s.isDesktop);
  const downloads = useDesktopStore((s) => s.downloads);
  const pauseDownload = useDesktopStore((s) => s.pauseDownload);
  const resumeDownload = useDesktopStore((s) => s.resumeDownload);
  const cancelDownload = useDesktopStore((s) => s.cancelDownload);

  const taskList = Object.values(downloads);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink-primary">
            Gestionnaire de téléchargements
          </h1>
          <p className="mt-1 text-sm text-ink-secondary">
            Transferts HTTP Range repris sur incident, contrôle d'intégrité SHA-256 et extraction anti-Zip-Slip.
          </p>
        </div>
      </div>

      {!isDesktop ? (
        <div className="rounded-2xl border border-border-strong bg-surface p-8 space-y-4">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-accent/35 bg-accent-soft text-accent-hover">
              <Monitor className="h-5 w-5" strokeWidth={1.75} aria-hidden="true" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-base font-semibold text-ink-primary">
                Fonctionnalité gérée par GameLauncher Desktop (Tauri 2)
              </h2>
              <p className="max-w-2xl text-xs leading-relaxed text-ink-secondary">
                Vous consultez actuellement l'application depuis un navigateur web. L'écriture sur
                disque, la reprise HTTP Range (`Accept-Ranges: bytes`), la vérification SHA-256
                flux-à-flux et l'installation locale sont exécutées exclusivement par le moteur Rust
                de l'application Desktop Tauri 2.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-3 pt-2">
            <Link
              to="/discover?platform=web"
              className="inline-flex items-center gap-2 rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-accent-contrast hover:bg-accent-hover"
            >
              <Compass className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              <span>Parcourir les jeux jouables instantanément sur Web</span>
            </Link>
            <Link
              to="/installed"
              className="inline-flex items-center gap-2 rounded-lg border border-border-subtle bg-elevated px-4 py-2 text-xs font-medium text-ink-primary"
            >
              <span>Voir mes installations synchronisées</span>
            </Link>
          </div>
        </div>
      ) : taskList.length === 0 ? (
        <div className="rounded-2xl border border-border-subtle bg-surface p-12 text-center space-y-3">
          <Download className="mx-auto h-8 w-8 text-ink-muted" strokeWidth={1.75} aria-hidden="true" />
          <h2 className="text-sm font-semibold text-ink-primary">Aucun téléchargement actif</h2>
          <p className="text-xs text-ink-secondary">
            Lancez l'installation d'un jeu depuis le catalogue pour suivre sa progression ici.
          </p>
          <Link
            to="/discover"
            className="mt-2 inline-flex items-center gap-2 rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-accent-contrast"
          >
            Explorer le catalogue
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {taskList.map((task) => {
            const pct =
              task.totalBytes > 0
                ? Math.min(100, Math.round((task.downloadedBytes / task.totalBytes) * 100))
                : 0;

            return (
              <div
                key={task.taskId}
                className="rounded-xl border border-border-subtle bg-surface p-5 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5">
                    <div className="h-14 w-24 shrink-0 overflow-hidden rounded-lg border border-border-subtle bg-base">
                      <CoverImage
                        src={task.coverImageUrl}
                        alt={task.gameTitle}
                        fallbackTitle={task.gameTitle}
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <div>
                      <h2 className="text-sm font-semibold text-ink-primary">
                        {task.gameTitle}{' '}
                        <span className="font-mono text-xs text-ink-muted">v{task.versionNumber}</span>
                      </h2>
                      <p className="mt-0.5 font-mono text-xs text-ink-secondary tabular-nums">
                        {task.state} • {formatBytes(task.downloadedBytes)} / {formatBytes(task.totalBytes)} •{' '}
                        {formatSpeed(task.speedBytesPerSec)}
                      </p>
                      <p className="mt-0.5 font-mono text-[11px] text-ink-muted">
                        SHA-256 attendu : {task.expectedSha256.slice(0, 24)}...
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {task.state === 'Downloading' ? (
                      <button
                        type="button"
                        onClick={() => void pauseDownload(task.taskId, task.gameId)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-border-subtle bg-elevated px-3 py-1.5 text-xs font-medium text-ink-primary hover:bg-surface-hover"
                      >
                        <Pause className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                        <span>Pause</span>
                      </button>
                    ) : task.state === 'Paused' || task.state === 'Failed' ? (
                      <button
                        type="button"
                        onClick={() => void resumeDownload(task.taskId, task.gameId)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-accent-contrast"
                      >
                        <Play className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                        <span>Reprendre</span>
                      </button>
                    ) : null}

                    {task.state !== 'Installed' ? (
                      <button
                        type="button"
                        onClick={() => void cancelDownload(task.taskId, task.gameId)}
                        aria-label={`Annuler le téléchargement de ${task.gameTitle}`}
                        className="inline-flex items-center gap-1 rounded-lg border border-red-500/30 bg-red-500/10 px-2.5 py-1.5 text-xs text-red-300 hover:bg-red-500/20"
                      >
                        <X className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                        <span>Annuler</span>
                      </button>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/15 px-2.5 py-1 text-xs font-medium text-emerald-300">
                        <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                        Vérifié & Installé
                      </span>
                    )}
                  </div>
                </div>

                <div className="space-y-1">
                  <div
                    role="progressbar"
                    aria-valuenow={pct}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-label={`Progression de ${task.gameTitle}`}
                    className="h-2 w-full overflow-hidden rounded-full bg-base"
                  >
                    <div
                      className="h-full bg-accent transition-[width] duration-200"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  {task.errorMessage ? (
                    <p className="text-xs text-red-300">{task.errorMessage}</p>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function InstalledGamesPage() {
  const user = useAuthStore((s) => s.user);
  const accessToken = useAuthStore((s) => s.accessToken);
  const isDesktop = useDesktopStore((s) => s.isDesktop);
  const installations = useDesktopStore((s) => s.installations);
  const runningGames = useDesktopStore((s) => s.runningGames);
  const isLoading = useDesktopStore((s) => s.isLoadingInstallations);
  const refreshInstallations = useDesktopStore((s) => s.refreshInstallations);
  const requestNativeLaunch = useDesktopStore((s) => s.requestNativeLaunch);
  const verifyOrRepair = useDesktopStore((s) => s.verifyOrRepair);
  const uninstall = useDesktopStore((s) => s.uninstall);

  const [uninstallTarget, setUninstallTarget] = useState<GameInstallationDto | null>(null);

  useEffect(() => {
    void refreshInstallations(Boolean(user && accessToken));
  }, [refreshInstallations, user, accessToken]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink-primary">Jeux installés</h1>
          <p className="mt-1 text-sm text-ink-secondary">
            Inventaire synchronisé avec contrôle d'intégrité SHA-256, détection de mises à jour et lancement supervisé.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void refreshInstallations(Boolean(user && accessToken))}
          className="inline-flex items-center gap-2 rounded-lg border border-border-subtle bg-surface px-3.5 py-2 text-xs font-medium text-ink-primary hover:bg-elevated"
        >
          <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
          <span>Vérifier les mises à jour</span>
        </button>
      </div>

      {!isDesktop ? (
        <div className="flex items-start gap-3 rounded-xl border border-border-subtle bg-surface p-4 text-xs text-ink-secondary">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-accent-hover" strokeWidth={1.75} aria-hidden="true" />
          <span>
            Mode Web actif : vous visualisez ici les installations synchronisées sur votre compte.
            Pour lancer, réparer ou désinstaller un exécutable local, utilisez le client Desktop Tauri 2.
          </span>
        </div>
      ) : null}

      {isLoading ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }).map((_, idx) => (
            <div key={idx} className="h-24 animate-pulse rounded-xl bg-surface border border-border-subtle" />
          ))}
        </div>
      ) : installations.length === 0 ? (
        <div className="rounded-2xl border border-border-subtle bg-surface p-12 text-center space-y-3">
          <HardDrive className="mx-auto h-8 w-8 text-ink-muted" strokeWidth={1.75} aria-hidden="true" />
          <h2 className="text-sm font-semibold text-ink-primary">Aucun jeu installé localement</h2>
          <p className="text-xs text-ink-secondary">
            Vos jeux installés via GameLauncher Desktop apparaîtront automatiquement dans cette liste.
          </p>
          <Link
            to="/discover"
            className="mt-2 inline-flex items-center gap-2 rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-accent-contrast"
          >
            Parcourir la bibliothèque
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {installations.map((inst) => {
            const proc = runningGames[inst.gameId];
            const isRunning = Boolean(proc?.isRunning);

            return (
              <div
                key={inst.id || inst.gameId}
                className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border-subtle bg-surface p-4"
              >
                <div className="flex items-center gap-4 min-w-0">
                  <div className="h-16 w-28 shrink-0 overflow-hidden rounded-lg border border-border-subtle bg-base">
                    <CoverImage
                      src={inst.coverImageUrl}
                      alt={inst.gameTitle}
                      fallbackTitle={inst.gameTitle}
                      className="h-full w-full object-cover"
                    />
                  </div>

                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="truncate text-sm font-semibold text-ink-primary">
                        {inst.gameTitle}
                      </h2>
                      <span className="font-mono text-xs text-ink-muted">
                        v{inst.installedVersion}
                      </span>
                      <RuntimeBadge runtime={inst.runtime} />
                      <PlatformBadges platforms={[inst.platform]} />
                      {inst.updateAvailable ? (
                        <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/35 bg-amber-500/15 px-2 py-0.5 text-[11px] font-medium text-amber-300">
                          <ArrowUpCircle className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                          Mise à jour disponible (v{inst.latestVersion})
                        </span>
                      ) : null}
                      {isRunning ? (
                        <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/35 bg-emerald-500/15 px-2 py-0.5 text-[11px] font-medium text-emerald-300">
                          En cours d'exécution {proc?.pid ? `(PID ${proc.pid})` : ''}
                        </span>
                      ) : null}
                    </div>

                    <p className="truncate font-mono text-[11px] text-ink-muted">
                      {inst.installPath} • {formatBytes(inst.sizeBytes)} • Installé le{' '}
                      {formatDate(inst.installedAt)}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {isDesktop ? (
                    <>
                      <button
                        type="button"
                        disabled={isRunning}
                        onClick={() => void requestNativeLaunch(inst)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-accent-contrast hover:bg-accent-hover disabled:opacity-50"
                      >
                        <Play className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                        <span>{isRunning ? 'En cours' : 'Jouer'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => void verifyOrRepair(inst)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-border-subtle bg-elevated px-3 py-2 text-xs font-medium text-ink-primary hover:bg-surface-hover"
                      >
                        <Wrench className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                        <span>Vérifier SHA-256</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setUninstallTarget(inst)}
                        aria-label={`Désinstaller ${inst.gameTitle}`}
                        className="inline-flex items-center gap-1 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs font-medium text-red-300 hover:bg-red-500/20"
                      >
                        <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                        <span>Désinstaller</span>
                      </button>
                    </>
                  ) : (
                    <Link
                      to="/discover"
                      className="rounded-lg border border-border-subtle bg-elevated px-3 py-1.5 text-xs text-ink-primary"
                    >
                      Ouvrir le catalogue
                    </Link>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(uninstallTarget)}
        onClose={() => setUninstallTarget(null)}
        onConfirm={async () => {
          if (!uninstallTarget) return;
          await uninstall(uninstallTarget, Boolean(user && accessToken));
          setUninstallTarget(null);
        }}
        destructive
        title="Désinstaller ce jeu ?"
        description={
          uninstallTarget
            ? `Le dossier "${uninstallTarget.installPath}" sera supprimé du disque.`
            : ''
        }
        confirmLabel="Désinstaller"
      />
    </div>
  );
}
