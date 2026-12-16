import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Download, PackagePlus, RefreshCw, ShieldAlert, Trash2, TriangleAlert } from 'lucide-react';
import type { StudioGame } from '../studios/types';
import { useLauncherStore } from '../store';
import { useToastStore } from '@/stores/toastStore';
import { usePlatformStore } from './store';
import {
  DLC_STATUS_CLASSES,
  DLC_STATUS_LABELS,
  checkDlcCompatibility,
  dlcTypeLabel,
  installationsForActor,
  type DlcContent,
} from './dlc';
import { anonymousRef, compareSemver, formatDateTime } from './utils';

/**
 * Section « Contenus additionnels » de la fiche d’un jeu publié.
 * Seuls les DLC approuvés (ou déjà installés par l’utilisateur) sont visibles.
 */
export function GameDlcSection({ game, compact = false }: { game: StudioGame; compact?: boolean }) {
  const dlcs = usePlatformStore((state) => state.dlcs);
  const installations = usePlatformStore((state) => state.installations);
  const installDlc = usePlatformStore((state) => state.installDlc);
  const updateDlcInstallation = usePlatformStore((state) => state.updateDlcInstallation);
  const uninstallDlc = usePlatformStore((state) => state.uninstallDlc);
  const profile = useLauncherStore((state) => state.profile);
  const pushToast = useToastStore((state) => state.pushToast);
  const actor = profile?.pseudo?.trim() ?? '';
  const ownerRef = actor ? anonymousRef(actor) : '';
  const mine = useMemo(
    () => (actor ? installationsForActor(actor, installations, ownerRef) : []),
    [actor, installations, ownerRef],
  );
  const installedIds = mine.map((installation) => installation.dlcId);
  const installedKey = installedIds.join('|');

  const visible = useMemo(
    () =>
      dlcs
        .filter(
          (dlc) =>
            dlc.gameId === game.id &&
            (dlc.status === 'approved' || installedKey.split('|').includes(dlc.id)),
        )
        .sort((left, right) => left.name.localeCompare(right.name, 'fr')),
    [dlcs, game.id, installedKey],
  );

  const install = (dlc: DlcContent) => {
    try {
      installDlc(actor, dlc.id, game.version);
      pushToast({
        tone: 'success',
        title: 'Contenu additionnel installé',
        description: `${dlc.name} v${dlc.version} rejoint ${game.name}.`,
      });
    } catch (error) {
      pushToast({
        tone: 'error',
        title: 'Installation impossible',
        description: error instanceof Error ? error.message : 'Erreur inconnue.',
      });
    }
  };

  const update = (dlc: DlcContent) => {
    try {
      updateDlcInstallation(actor, dlc.id, game.version);
      pushToast({
        tone: 'success',
        title: 'Contenu additionnel mis à jour',
        description: `${dlc.name} passe en version ${dlc.version}.`,
      });
    } catch (error) {
      pushToast({
        tone: 'error',
        title: 'Mise à jour impossible',
        description: error instanceof Error ? error.message : 'Erreur inconnue.',
      });
    }
  };

  const remove = (dlc: DlcContent) => {
    try {
      uninstallDlc(actor, dlc.id);
      pushToast({ tone: 'success', title: 'Contenu additionnel désinstallé', description: dlc.name });
    } catch (error) {
      pushToast({
        tone: 'error',
        title: 'Désinstallation impossible',
        description: error instanceof Error ? error.message : 'Erreur inconnue.',
      });
    }
  };

  return (
    <section
      data-testid="game-dlc-section"
      className={`liquid-glass-panel rounded-2xl border border-white/10 bg-white/[0.03] ${compact ? 'mt-4 p-3.5' : 'mt-6 p-5'}`}
      aria-label={`Contenus additionnels de ${game.name}`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-1.5 text-base font-semibold tracking-tight text-ink-primary">
            <PackagePlus className="h-4 w-4 text-accent" strokeWidth={1.8} aria-hidden="true" />
            Contenus additionnels
          </h2>
          <p className="mt-1 text-xs text-ink-secondary">
            DLC et contenus additionnels approuvés pour {game.name}. Compatibilité vérifiée avant chaque
            installation.
          </p>
        </div>
        <Link
          to="/dlcs"
          className="rounded-lg border border-white/12 bg-white/[0.04] px-2.5 py-1.5 text-[0.6875rem] font-medium text-ink-primary hover:bg-white/[0.08]"
        >
          Gérer les DLC
        </Link>
      </div>

      {visible.length === 0 ? (
        <p className="mt-3 rounded-xl border border-dashed border-white/12 bg-black/10 p-3 text-xs text-ink-muted">
          Aucun contenu additionnel approuvé pour ce jeu pour le moment.
        </p>
      ) : (
        <ul className="mt-4 space-y-3">
          {visible.map((dlc) => {
            const installation = mine.find((item) => item.dlcId === dlc.id);
            const displayCompatibility = checkDlcCompatibility({
              game,
              dlc,
              allDlcs: dlcs,
              installedDlcIds: installedIds,
              mode: installation ? 'installed' : 'install',
            });
            const installCompatibility = checkDlcCompatibility({
              game,
              dlc,
              allDlcs: dlcs,
              installedDlcIds: installedIds,
              mode: 'install',
            });
            const hasUpdate = installation ? compareSemver(dlc.version, installation.version) > 0 : false;
            const installBlockers = installCompatibility.issues
              .filter((issue) => issue.blocking)
              .map((issue) => issue.message);
            const differentFromInstalled =
              installation !== undefined && compareSemver(dlc.version, installation.version) !== 0;
            const dependencies = dlc.prerequisites.requiredDlcIds
              .map((id) => dlcs.find((item) => item.id === id)?.name ?? id)
              .filter(Boolean);
            const cover = dlc.coverUrl || dlc.logoUrl;
            return (
              <li
                key={dlc.id}
                data-testid={`dlc-${dlc.id}`}
                className="rounded-xl border border-white/10 bg-black/15 p-3"
              >
                <div className="flex flex-col gap-3 sm:flex-row">
                  <div
                    className="relative h-24 w-full shrink-0 overflow-hidden rounded-lg border border-white/10 sm:h-20 sm:w-32"
                    style={{
                      background: `linear-gradient(135deg, ${game.color}, ${game.accent})`,
                    }}
                    aria-hidden="true"
                  >
                    {cover ? (
                      <img src={cover} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <span className="flex h-full w-full items-center justify-center text-lg font-bold text-white/80">
                        {dlc.name.slice(0, 2).toUpperCase()}
                      </span>
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="text-sm font-semibold text-ink-primary">{dlc.name}</p>
                      <span className="rounded-full border border-white/12 bg-white/[0.05] px-1.5 py-0.5 text-[0.5625rem] font-medium text-ink-secondary">
                        {dlcTypeLabel(dlc)}
                      </span>
                      <span className="rounded border border-white/10 bg-white/[0.04] px-1.5 py-0.5 text-[0.5625rem] text-ink-secondary">
                        v{dlc.version}
                      </span>
                      <span className={`rounded-full border px-1.5 py-0.5 text-[0.5625rem] font-semibold ${DLC_STATUS_CLASSES[dlc.status]}`}>
                        {DLC_STATUS_LABELS[dlc.status]}
                      </span>
                      {installation ? (
                        <span className="rounded-full border border-accent/35 bg-accent/10 px-1.5 py-0.5 text-[0.5625rem] font-semibold text-accent">
                          Installé · v{installation.version}
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-ink-secondary">{dlc.description}</p>
                    <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-[0.625rem] text-ink-muted">
                      <span>
                        Compatibilité : jeu {dlc.compatibility.minGameVersion}
                        {dlc.compatibility.maxGameVersion
                          ? ` → ${dlc.compatibility.maxGameVersion}`
                          : ' et plus'}
                      </span>
                      <span>Sortie : {formatDateTime(dlc.publishDate)}</span>
                      {dependencies.length > 0 ? (
                        <span>Requiert : {dependencies.join(', ')}</span>
                      ) : null}
                      {dlc.prerequisites.technical.length > 0 ? (
                        <span>Technique : {dlc.prerequisites.technical.join(', ')}</span>
                      ) : null}
                    </div>

                    {displayCompatibility.issues.length > 0 ? (
                      <ul className="mt-2 space-y-1">
                        {displayCompatibility.issues.map((issue, index) => (
                          <li
                            key={`${issue.code}-${index}`}
                            className={`flex items-start gap-1.5 rounded-lg border px-2 py-1 text-[0.625rem] leading-snug ${
                              issue.blocking
                                ? 'border-rose-300/25 bg-rose-300/[0.06] text-rose-100'
                                : 'border-amber-300/25 bg-amber-300/[0.06] text-amber-100'
                            }`}
                          >
                            {issue.blocking ? (
                              <ShieldAlert className="mt-0.5 h-3 w-3 shrink-0" strokeWidth={1.8} aria-hidden="true" />
                            ) : (
                              <TriangleAlert className="mt-0.5 h-3 w-3 shrink-0" strokeWidth={1.8} aria-hidden="true" />
                            )}
                            <span>
                              {issue.message}
                              {installation && !issue.blocking ? ' L’installation est conservée.' : ''}
                            </span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="mt-2 text-[0.625rem] text-emerald-200/90">
                        Compatible avec la version {game.version} de {game.name}.
                      </p>
                    )}

                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                      {!installation ? (
                        <button
                          type="button"
                          onClick={() => install(dlc)}
                          disabled={!actor || !installCompatibility.ok}
                          title={
                            !actor
                              ? 'Connecte-toi pour installer ce contenu.'
                              : !installCompatibility.ok
                                ? installBlockers.join(' ')
                                : undefined
                          }
                          className="inline-flex items-center gap-1 rounded-lg bg-accent px-2.5 py-1.5 text-[0.6875rem] font-semibold text-accent-contrast transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          <Download className="h-3.5 w-3.5" strokeWidth={1.9} aria-hidden="true" />
                          Installer
                        </button>
                      ) : (
                        <>
                          {hasUpdate ? (
                            <button
                              type="button"
                              onClick={() => update(dlc)}
                              disabled={!actor || !installCompatibility.ok}
                              title={
                                !installCompatibility.ok ? installBlockers.join(' ') : undefined
                              }
                              className="inline-flex items-center gap-1 rounded-lg bg-accent px-2.5 py-1.5 text-[0.6875rem] font-semibold text-accent-contrast transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
                            >
                              <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.9} aria-hidden="true" />
                              Mettre à jour vers v{dlc.version}
                            </button>
                          ) : null}
                          {differentFromInstalled && !hasUpdate ? (
                            <span className="text-[0.625rem] text-ink-muted">
                              Version installée plus récente que la version publiée.
                            </span>
                          ) : null}
                          <button
                            type="button"
                            onClick={() => remove(dlc)}
                            className="inline-flex items-center gap-1 rounded-lg border border-white/12 bg-white/[0.04] px-2.5 py-1.5 text-[0.6875rem] font-medium text-ink-secondary hover:bg-white/[0.08] hover:text-ink-primary"
                          >
                            <Trash2 className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
                            Désinstaller
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
