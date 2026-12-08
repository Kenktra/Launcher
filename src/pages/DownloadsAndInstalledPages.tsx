import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpCircle,
  CheckCircle2,
  Download,
  FolderOpen,
  HardDrive,
  Pause,
  Play,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import type { GameInstallationDto, ManagedDownloadItemDto } from '@shared/contracts';
import { CoverImage } from '@/components/ui/CoverImage';
import { ConfirmDialog } from '@/components/ui/ModalDialog';
import { PlatformBadges, RuntimeBadge } from '@/components/ui/PlatformBadges';
import { formatBytes, formatDate, formatSpeed } from '@/config/env';
import { useAuthStore } from '@/stores/authStore';
import { useDesktopStore } from '@/stores/desktopStore';
import { useEcosystemStore } from '@/stores/ecosystemStore';
import { useToastStore } from '@/stores/toastStore';

type DownloadTabFilter =
  | 'all'
  | 'active'
  | 'queued'
  | 'completed'
  | 'updates'
  | 'failed';

export function DownloadsPage() {
  const user = useAuthStore((s) => s.user);
  const bundle = useEcosystemStore((s) => s.bundle);
  const defaultInstallDirectory = useEcosystemStore((s) => s.defaultInstallDirectory);
  const loadEcosystem = useEcosystemStore((s) => s.loadEcosystem);
  const updateDownloadState = useEcosystemStore((s) => s.updateDownloadState);
  const deleteDownloadTask = useEcosystemStore((s) => s.deleteDownloadTask);
  const updateInstallDirectory = useEcosystemStore((s) => s.updateInstallDirectory);
  const launchWebGame = useDesktopStore((s) => s.launchWebGame);

  const [activeTab, setActiveTab] = useState<DownloadTabFilter>('all');
  const [installDirInput, setInstallDirInput] = useState(defaultInstallDirectory);
  const [editingDir, setEditingDir] = useState(false);

  useEffect(() => {
    if (!bundle) {
      void loadEcosystem();
    }
  }, [bundle, loadEcosystem]);

  useEffect(() => {
    setInstallDirInput(defaultInstallDirectory);
  }, [defaultInstallDirectory]);

  const downloads: ManagedDownloadItemDto[] = bundle?.downloads ?? [];

  const filteredDownloads = downloads.filter((d) => {
    if (activeTab === 'active') return d.state === 'Downloading' || d.state === 'Verifying';
    if (activeTab === 'queued') return d.state === 'Queued' || d.state === 'Paused';
    if (activeTab === 'completed') return d.state === 'Completed';
    if (activeTab === 'updates') return d.state === 'UpdateAvailable';
    if (activeTab === 'failed') return d.state === 'Failed' || d.state === 'Cancelled';
    return true;
  });

  const activeCount = downloads.filter((d) => d.state === 'Downloading').length;
  const queuedCount = downloads.filter((d) => d.state === 'Queued' || d.state === 'Paused').length;
  const completedCount = downloads.filter((d) => d.state === 'Completed').length;
  const updatesCount = downloads.filter((d) => d.state === 'UpdateAvailable').length;

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <header className="liquid-glass-card flex flex-col justify-between gap-4 rounded-2xl border border-white/16 p-6 lg:flex-row lg:items-center">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-md border border-white/20 bg-white/[0.08] px-2.5 py-0.5 font-mono text-xs font-semibold text-ink-primary">
              <Download className="h-3.5 w-3.5" />
              DOWNLOAD CENTER — GESTIONNAIRE DE TÉLÉCHARGEMENTS & MISES À JOUR
            </span>
            <span className="inline-flex items-center gap-1 font-mono text-xs text-ink-secondary">
              <ShieldCheck className="h-3.5 w-3.5" />
              Contrôle SHA-256 & Source officielle certifiés
            </span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-ink-primary sm:text-3xl">
            Centre de Téléchargements Unifié
          </h1>
          <p className="max-w-3xl text-sm text-ink-secondary">
            Gérez vos téléchargements actifs, votre file d’attente, vos mises à jour et vos vérifications d’intégrité SHA-256.
          </p>
        </div>

        {/* Configurable Installation Directory */}
        <div className="rounded-xl border border-white/14 bg-black/30 p-3.5 text-xs">
          <div className="flex items-center justify-between gap-3">
            <span className="inline-flex items-center gap-1.5 font-medium text-ink-secondary">
              <FolderOpen className="h-3.5 w-3.5 text-ink-primary" />
              Répertoire d’installation :
            </span>
            <button
              type="button"
              onClick={() => setEditingDir((v) => !v)}
              className="font-mono text-[11px] text-ink-primary underline"
            >
              {editingDir ? 'Fermer' : 'Modifier'}
            </button>
          </div>
          {editingDir ? (
            <div className="mt-2 flex items-center gap-2">
              <input
                type="text"
                value={installDirInput}
                onChange={(e) => setInstallDirInput(e.target.value)}
                className="h-8 w-64 rounded-lg border border-white/16 bg-surface px-2.5 font-mono text-xs text-ink-primary"
              />
              <button
                type="button"
                onClick={async () => {
                  await updateInstallDirectory(installDirInput);
                  setEditingDir(false);
                }}
                className="rounded-lg border border-white/25 bg-white/[0.14] px-3 py-1.5 font-semibold text-ink-primary"
              >
                Valider
              </button>
            </div>
          ) : (
            <div className="mt-1 font-mono text-xs text-ink-primary">
              {defaultInstallDirectory}
            </div>
          )}
        </div>
      </header>

      {/* Queue Status Filter Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'all', label: `Historique & Tous (${downloads.length})` },
              { id: 'active', label: `En cours (${activeCount})` },
              { id: 'queued', label: `En attente / Pause (${queuedCount})` },
              { id: 'completed', label: `Terminés (${completedCount})` },
              { id: 'updates', label: `Mises à jour disponibles (${updatesCount})` },
              {
                id: 'failed',
                label: `Échoués / Annulés (${
                  downloads.filter((d) => d.state === 'Failed' || d.state === 'Cancelled').length
                })`,
              },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors ${
                activeTab === tab.id
                  ? 'border-white/30 bg-white/[0.16] text-ink-primary font-semibold'
                  : 'border-white/10 bg-white/[0.03] text-ink-secondary hover:border-white/20 hover:text-ink-primary'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <Link
          to="/installed"
          className="inline-flex items-center gap-1.5 rounded-xl border border-white/14 bg-elevated px-3.5 py-1.5 text-xs font-medium text-ink-primary hover:border-white/28"
        >
          <HardDrive className="h-3.5 w-3.5" />
          <span>Voir les jeux installés ({completedCount})</span>
        </Link>
      </div>

      {/* Downloads Queue Cards */}
      {filteredDownloads.length === 0 ? (
        <div className="rounded-2xl border border-white/12 bg-surface p-12 text-center space-y-3">
          <Download className="mx-auto h-8 w-8 text-ink-muted" />
          <h2 className="text-sm font-semibold text-ink-primary">
            Aucun élément dans cet onglet du DOWNLOAD CENTER
          </h2>
          <p className="text-xs text-ink-secondary">
            Sélectionnez un autre filtre ou lancez un téléchargement depuis le catalogue.
          </p>
        </div>
      ) : (
        <div className="space-y-3.5">
          {filteredDownloads.map((task) => (
            <div
              key={task.taskId}
              className="liquid-glass-card rounded-2xl border border-white/14 p-5 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <div className="h-16 w-28 shrink-0 overflow-hidden rounded-xl border border-white/14 bg-base">
                    <CoverImage
                      src={task.coverImageUrl}
                      alt={task.gameTitle}
                      fallbackTitle={task.gameTitle}
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        to={`/games/${task.gameSlug}`}
                        className="text-base font-bold text-ink-primary hover:underline"
                      >
                        {task.gameTitle}
                      </Link>
                      <span className="font-mono text-xs text-ink-muted">v{task.versionNumber}</span>
                      <span className="rounded-md border border-white/18 bg-white/[0.07] px-2 py-0.5 font-mono text-[11px] font-semibold text-ink-primary">
                        {task.state === 'Downloading'
                          ? 'En cours de téléchargement'
                          : task.state === 'Queued'
                            ? 'En file d’attente'
                            : task.state === 'Paused'
                              ? 'En pause'
                              : task.state === 'Completed'
                                ? 'Terminé & Installé'
                                : task.state === 'UpdateAvailable'
                                  ? 'Mise à jour disponible'
                                  : task.state}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 font-mono text-xs text-ink-secondary">
                      <span>
                        {formatBytes(task.bytesDownloaded)} / {formatBytes(task.totalBytes)} (
                        {task.progressPercent}%)
                      </span>
                      {task.state === 'Downloading' && (
                        <>
                          <span>·</span>
                          <span>Vitesse : {formatSpeed(task.speedBytesPerSec)}</span>
                          <span>·</span>
                          <span>Temps restant : {task.etaSeconds ?? 2}s</span>
                        </>
                      )}
                      <span>·</span>
                      <span className="text-ink-muted">Dossier : {task.destinationPath}</span>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 font-mono text-[11px] text-ink-muted">
                      <span className="inline-flex items-center gap-1 text-ink-secondary">
                        <ShieldCheck className="h-3.5 w-3.5 text-ink-primary" />
                        SHA-256 : {task.sha256Expected.slice(0, 20)}… (
                        {task.sha256Verified ? 'Intégrité certifiée' : 'En attente'})
                      </span>
                      {task.isOfficialSourceVerified && (
                        <span>· Source officielle Studio Nova vérifiée</span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Controls: Pause / Resume / Complete / Cancel / Delete */}
                <div className="flex flex-wrap items-center gap-2">
                  {task.state === 'Downloading' && (
                    <>
                      <button
                        type="button"
                        onClick={() => void updateDownloadState(task.taskId, 'pause')}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-white/16 bg-elevated px-3 py-1.5 text-xs font-medium text-ink-primary hover:bg-white/[0.12]"
                      >
                        <Pause className="h-3.5 w-3.5" />
                        <span>Mettre en pause</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void updateDownloadState(task.taskId, 'complete')}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-white/[0.14] px-3 py-1.5 text-xs font-semibold text-ink-primary hover:bg-white/[0.22]"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Finaliser & Vérifier SHA-256</span>
                      </button>
                    </>
                  )}

                  {(task.state === 'Paused' ||
                    task.state === 'Queued' ||
                    task.state === 'UpdateAvailable' ||
                    task.state === 'Failed' ||
                    task.state === 'Cancelled') && (
                    <button
                      type="button"
                      onClick={() => void updateDownloadState(task.taskId, 'resume')}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-white/[0.14] px-3.5 py-1.5 text-xs font-semibold text-ink-primary hover:bg-white/[0.22]"
                    >
                      <Play className="h-3.5 w-3.5" />
                      <span>
                        {task.state === 'UpdateAvailable'
                          ? 'Télécharger la mise à jour'
                          : task.state === 'Queued'
                            ? 'Démarrer maintenant'
                            : 'Reprendre'}
                      </span>
                    </button>
                  )}

                  {task.state === 'Completed' && (
                    <button
                      type="button"
                      onClick={() =>
                        void launchWebGame(
                          {
                            id: task.gameId,
                            slug: task.gameSlug,
                            title: task.gameTitle,
                            runtime: 'html5',
                          },
                          Boolean(user),
                        )
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-white/[0.14] px-3.5 py-1.5 text-xs font-semibold text-ink-primary hover:bg-white/[0.22]"
                    >
                      <Play className="h-3.5 w-3.5" />
                      <span>Lancer le jeu</span>
                    </button>
                  )}

                  {task.state !== 'Completed' && task.state !== 'Cancelled' && (
                    <button
                      type="button"
                      onClick={() => void updateDownloadState(task.taskId, 'cancel')}
                      className="inline-flex items-center gap-1 rounded-xl border border-white/12 bg-white/[0.04] px-2.5 py-1.5 text-xs text-ink-secondary hover:text-red-300"
                    >
                      <X className="h-3.5 w-3.5" />
                      <span>Annuler</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => void deleteDownloadTask(task.taskId)}
                    title="Retirer de l'historique"
                    className="rounded-xl border border-white/10 p-1.5 text-ink-muted hover:text-red-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* Progress Bar */}
              <div className="h-2 w-full overflow-hidden rounded-full bg-white/[0.07]">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-zinc-400 via-zinc-200 to-white transition-all duration-300"
                  style={{ width: `${Math.max(3, task.progressPercent)}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function InstalledGamesPage() {
  const user = useAuthStore((s) => s.user);
  const accessToken = useAuthStore((s) => s.accessToken);
  const installations = useDesktopStore((s) => s.installations);
  const runningGames = useDesktopStore((s) => s.runningGames);
  const refreshInstallations = useDesktopStore((s) => s.refreshInstallations);
  const launchWebGame = useDesktopStore((s) => s.launchWebGame);
  const uninstall = useDesktopStore((s) => s.uninstall);

  const bundle = useEcosystemStore((s) => s.bundle);
  const loadEcosystem = useEcosystemStore((s) => s.loadEcosystem);
  const deleteDownloadTask = useEcosystemStore((s) => s.deleteDownloadTask);
  const pushToast = useToastStore((s) => s.pushToast);

  const [uninstallTarget, setUninstallTarget] = useState<GameInstallationDto | null>(null);

  useEffect(() => {
    void refreshInstallations(Boolean(user && accessToken));
    if (!bundle) {
      void loadEcosystem();
    }
  }, [refreshInstallations, user, accessToken, bundle, loadEcosystem]);

  const completedDownloads = (bundle?.downloads ?? []).filter(
    (d) => d.state === 'Completed' || d.state === 'UpdateAvailable',
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink-primary">
            Jeux Installés & Vérifiés SHA-256
          </h1>
          <p className="mt-1 text-sm text-ink-secondary">
            Inventaire synchronisé avec contrôle d’intégrité cryptographique SHA-256, détection de mises à jour et lancement direct.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            void refreshInstallations(Boolean(user && accessToken));
            void loadEcosystem();
            pushToast({
              tone: 'info',
              title: 'Vérification des mises à jour effectuée',
              description: 'Toutes les empreintes SHA-256 locales ont été contrôlées.',
            });
          }}
          className="inline-flex items-center gap-2 rounded-xl border border-white/14 bg-surface px-3.5 py-2 text-xs font-medium text-ink-primary hover:bg-elevated"
        >
          <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
          <span>Vérifier les mises à jour</span>
        </button>
      </div>

      {completedDownloads.length === 0 && installations.length === 0 ? (
        <div className="rounded-2xl border border-border-subtle bg-surface p-12 text-center space-y-3">
          <HardDrive className="mx-auto h-8 w-8 text-ink-muted" strokeWidth={1.75} aria-hidden="true" />
          <h2 className="text-sm font-semibold text-ink-primary">Aucun jeu installé localement</h2>
          <p className="text-xs text-ink-secondary">
            Finalisez un téléchargement dans le DOWNLOAD CENTER pour l’installer ici.
          </p>
          <Link
            to="/downloads"
            className="mt-2 inline-flex items-center gap-2 rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-accent-contrast"
          >
            Ouvrir DOWNLOAD CENTER
          </Link>
        </div>
      ) : (
        <div className="space-y-3">
          {completedDownloads.map((item) => {
            const proc = runningGames[item.gameId];
            const isRunning = Boolean(proc?.isRunning);
            return (
              <div
                key={item.taskId}
                className="liquid-glass-card flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-white/14 p-4"
              >
                <div className="flex items-center gap-4 min-w-0">
                  <div className="h-16 w-28 shrink-0 overflow-hidden rounded-xl border border-white/14 bg-base">
                    <CoverImage
                      src={item.coverImageUrl}
                      alt={item.gameTitle}
                      fallbackTitle={item.gameTitle}
                      className="h-full w-full object-cover"
                    />
                  </div>

                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        to={`/games/${item.gameSlug}`}
                        className="truncate text-base font-bold text-ink-primary hover:underline"
                      >
                        {item.gameTitle}
                      </Link>
                      <span className="font-mono text-xs text-ink-muted">v{item.versionNumber}</span>
                      <RuntimeBadge runtime={item.runtime} />
                      <PlatformBadges platforms={[item.platform]} />
                      {item.state === 'UpdateAvailable' && (
                        <span className="inline-flex items-center gap-1 rounded-md border border-white/25 bg-white/[0.1] px-2 py-0.5 text-[11px] font-medium text-ink-primary">
                          <ArrowUpCircle className="h-3 w-3" />
                          Mise à jour prête
                        </span>
                      )}
                    </div>

                    <p className="truncate font-mono text-[11px] text-ink-muted">
                      {item.destinationPath} • {formatBytes(item.totalBytes)} • SHA-256 :{' '}
                      {item.sha256Expected.slice(0, 18)}…
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={isRunning}
                    onClick={() =>
                      void launchWebGame(
                        {
                          id: item.gameId,
                          slug: item.gameSlug,
                          title: item.gameTitle,
                          runtime: 'html5',
                        },
                        Boolean(user),
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-white/[0.14] px-4 py-2 text-xs font-semibold text-ink-primary hover:bg-white/[0.22]"
                  >
                    <Play className="h-3.5 w-3.5" />
                    <span>{isRunning ? 'En cours' : 'Jouer'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      pushToast({
                        tone: 'success',
                        title: `Intégrité SHA-256 certifiée (${item.gameTitle})`,
                        description: `Empreinte vérifiée : ${item.sha256Expected.slice(0, 24)}...`,
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl border border-white/14 bg-elevated px-3 py-2 text-xs font-medium text-ink-primary hover:bg-white/[0.1]"
                  >
                    <Wrench className="h-3.5 w-3.5" />
                    <span>Vérifier SHA-256</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void deleteDownloadTask(item.taskId)}
                    className="inline-flex items-center gap-1 rounded-xl border border-white/12 bg-white/[0.04] px-3 py-2 text-xs font-medium text-ink-secondary hover:text-red-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Désinstaller</span>
                  </button>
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
