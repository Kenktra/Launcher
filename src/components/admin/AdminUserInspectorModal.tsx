import { useEffect, useState } from 'react';
import {
  Activity,
  BadgeCheck,
  Boxes,
  ExternalLink,
  Eye,
  Gamepad2,
  Library,
  Loader2,
  Plus,
  ShieldCheck,
  Store,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import type { AdminUserInspectorDto } from '@shared/contracts';
import { controlCenterApi } from '@/api/controlCenterApi';
import { gamesApi } from '@/api/endpoints';
import { formatBytes, formatDateTime } from '@/config/env';

type Toast = (t: {
  type: 'success' | 'error' | 'info' | 'warning';
  title: string;
  message?: string;
}) => void;

const TABS = ['Vue d’ensemble', 'Bibliothèque', 'Accès & permissions'] as const;

export function AdminUserInspectorModal({
  userId,
  userName,
  onClose,
  pushToast,
}: {
  userId: string;
  userName: string;
  onClose: () => void;
  pushToast: Toast;
}) {
  const [data, setData] = useState<AdminUserInspectorDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<(typeof TABS)[number]>('Vue d’ensemble');
  const [catalog, setCatalog] = useState<Array<{ id: string; title: string }>>([]);
  const [selectedGameId, setSelectedGameId] = useState('');
  const [mutating, setMutating] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [showPreview, setShowPreview] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    void controlCenterApi
      .userInspector(userId)
      .then((result) => {
        if (!cancelled) setData(result);
      })
      .catch((err) => {
        if (!cancelled) {
          pushToast({
            type: 'error',
            title: 'Fiche indisponible',
            message: err instanceof Error ? err.message : 'Erreur serveur.',
          });
          onClose();
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, reloadKey]);

  useEffect(() => {
    void gamesApi
      .list({ page: 1, pageSize: 60, sort: 'newest' })
      .then((result) => setCatalog(result.items.map((game) => ({ id: game.id, title: game.title }))))
      .catch(() => setCatalog([]));
  }, []);

  const addGame = async () => {
    if (!selectedGameId || !data) return;
    setMutating(true);
    try {
      const result = await controlCenterApi.addUserLibraryGame(data.user.id, {
        gameId: selectedGameId,
      });
      setData({ ...data, library: result.library });
      setSelectedGameId('');
      setReloadKey((key) => key + 1);
      pushToast({
        type: 'success',
        title: 'Jeu ajouté à la bibliothèque',
        message: 'L’ajout est audité. L’installation locale n’est pas modifiée.',
      });
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Ajout refusé',
        message: err instanceof Error ? err.message : 'Erreur serveur.',
      });
    } finally {
      setMutating(false);
    }
  };

  const removeGame = async (gameId: string, title: string) => {
    if (!data) return;
    if (!window.confirm(`Retirer « ${title} » de la bibliothèque de ce compte ? L’action est auditée.`)) {
      return;
    }
    setMutating(true);
    try {
      const result = await controlCenterApi.removeUserLibraryGame(data.user.id, gameId);
      setData({ ...data, library: result.library });
      setReloadKey((key) => key + 1);
      pushToast({
        type: 'info',
        title: 'Jeu retiré de la bibliothèque',
        message: 'Les données de jeu et l’installation locale ne sont pas supprimées.',
      });
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Retrait refusé',
        message: err instanceof Error ? err.message : 'Erreur serveur.',
      });
    } finally {
      setMutating(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Fiche complète de ${userName}`}
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/80 p-4 backdrop-blur-md"
    >
      <div className="glass-tier-3 my-5 w-full max-w-5xl space-y-4 rounded-2xl border border-border-strong p-6">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-full bg-accent text-sm font-bold text-accent-contrast">
              {(data?.user.displayName || userName).slice(0, 1).toUpperCase()}
            </div>
            <div>
              <h3 className="text-base font-bold text-ink-primary">
                {data?.user.displayName ?? userName}{' '}
                <span className="font-mono text-xs text-ink-muted">@{data?.user.userName ?? userName}</span>
              </h3>
              <p className="text-xs text-ink-secondary">
                {data?.user.email ?? '—'} · {data?.user.roles.join(', ') ?? '—'}
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Fermer la fiche"
            onClick={onClose}
            className="rounded-lg p-1 text-ink-muted hover:text-ink-primary"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {loading || !data ? (
          <div className="flex items-center gap-2 rounded-xl border border-border-subtle bg-base/60 p-6 text-xs text-ink-secondary">
            <Loader2 className="h-4 w-4 animate-spin" /> Chargement de la fiche complète…
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
              {[
                { label: 'Temps de jeu', value: `${data.stats.totalPlaytimeMinutes} min` },
                { label: 'Jeux suivis', value: data.stats.gamesInLibrary },
                { label: 'Builds téléchargés', value: data.stats.downloadedBuilds },
                { label: 'Favoris', value: data.stats.favorites },
                { label: 'Collections', value: data.stats.collections },
                { label: 'Niveau', value: data.stats.level },
                { label: 'Badges', value: data.stats.badges },
              ].map((stat) => (
                <div key={stat.label} className="rounded-xl border border-border-subtle bg-base/60 p-2.5">
                  <div className="text-[10px] uppercase tracking-wide text-ink-muted">{stat.label}</div>
                  <div className="mt-0.5 font-mono text-sm font-semibold text-ink-primary">{stat.value}</div>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap gap-1">
              {TABS.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setTab(item)}
                  className={`rounded-lg px-3 py-1.5 text-xs ${
                    tab === item
                      ? 'bg-accent font-semibold text-accent-contrast'
                      : 'border border-border-subtle text-ink-secondary hover:text-ink-primary'
                  }`}
                >
                  {item}
                </button>
              ))}
            </div>

            {tab === 'Vue d’ensemble' && (
              <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                <section className="rounded-xl border border-border-subtle bg-base/50 p-4">
                  <h4 className="flex items-center gap-1.5 text-xs font-semibold text-ink-primary">
                    <Activity className="h-3.5 w-3.5 text-accent" /> Sessions &amp; connexions
                  </h4>
                  <p className="mt-1 text-[11px] text-ink-muted">
                    Dernière connexion : {data.lastLoginAt ? formatDateTime(data.lastLoginAt) : 'jamais'} ·{' '}
                    {data.activeSessions.length} session(s) active(s)
                  </p>
                  <div className="mt-2 max-h-44 space-y-1.5 overflow-y-auto">
                    {data.activeSessions.length === 0 ? (
                      <p className="text-[11px] text-ink-muted">Aucune session active.</p>
                    ) : (
                      data.activeSessions.map((session) => (
                        <div
                          key={session.id}
                          className="rounded-lg border border-border-subtle bg-elevated/50 px-2.5 py-2 text-[11px]"
                        >
                          <div className="font-medium text-ink-primary">{session.deviceName}</div>
                          <div className="font-mono text-[10px] text-ink-muted">
                            {session.platform} · {session.ipAddress ?? 'IP inconnue'} ·{' '}
                            {formatDateTime(session.lastSeenAt)}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </section>

                <section className="rounded-xl border border-border-subtle bg-base/50 p-4">
                  <h4 className="flex items-center gap-1.5 text-xs font-semibold text-ink-primary">
                    <Store className="h-3.5 w-3.5 text-accent" /> Studios &amp; projets
                  </h4>
                  <div className="mt-2 space-y-1.5">
                    {data.studios.length === 0 && data.projects.length === 0 ? (
                      <p className="text-[11px] text-ink-muted">Aucun studio ni projet.</p>
                    ) : (
                      <>
                        {data.studios.map((studio) => (
                          <div key={studio.id} className="flex items-center justify-between text-[11px]">
                            <span className="text-ink-primary">{studio.name}</span>
                            <span className="text-ink-muted">
                              {studio.role} · {studio.status}
                            </span>
                          </div>
                        ))}
                        {data.projects.map((project) => (
                          <div key={project.id} className="flex items-center justify-between text-[11px]">
                            <span className="text-ink-secondary">{project.title}</span>
                            <span className="font-mono text-[10px] text-ink-muted">{project.status}</span>
                          </div>
                        ))}
                      </>
                    )}
                  </div>
                </section>

                <section className="rounded-xl border border-border-subtle bg-base/50 p-4">
                  <h4 className="flex items-center gap-1.5 text-xs font-semibold text-ink-primary">
                    <ShieldCheck className="h-3.5 w-3.5 text-accent" /> Signalements associés
                  </h4>
                  <div className="mt-2 max-h-32 space-y-1.5 overflow-y-auto">
                    {data.reports.length === 0 ? (
                      <p className="text-[11px] text-ink-muted">Aucun signalement émis par ce compte.</p>
                    ) : (
                      data.reports.map((report) => (
                        <div key={report.id} className="text-[11px] text-ink-secondary">
                          <span className="font-mono text-[10px] text-accent">{report.status}</span> ·{' '}
                          {report.reason} · {formatDateTime(report.createdAt)}
                        </div>
                      ))
                    )}
                  </div>
                </section>

                <section className="rounded-xl border border-border-subtle bg-base/50 p-4">
                  <h4 className="flex items-center gap-1.5 text-xs font-semibold text-ink-primary">
                    <Activity className="h-3.5 w-3.5 text-accent" /> Audit récent
                  </h4>
                  <div className="mt-2 max-h-44 space-y-1.5 overflow-y-auto">
                    {data.recentAuditEvents.length === 0 ? (
                      <p className="text-[11px] text-ink-muted">Aucun événement associé.</p>
                    ) : (
                      data.recentAuditEvents.map((event) => (
                        <div key={event.id} className="text-[11px] text-ink-secondary">
                          <span className="font-mono text-[10px] text-accent">{event.action}</span> ·{' '}
                          {event.summary}
                        </div>
                      ))
                    )}
                  </div>
                </section>
              </div>
            )}

            {tab === 'Bibliothèque' && (
              <div className="space-y-3">
                <div className="rounded-xl border border-amber-500/25 bg-amber-500/5 p-3 text-[11px] text-amber-100/90">
                  <strong>Ajout et retrait réels, audités.</strong> Aucun inventaire local fiable n’est
                  disponible : « build téléchargé » ne signifie pas « installé ». Ajouter un jeu à la
                  bibliothèque ne l’installe jamais sur l’appareil ; le retrait conserve les statistiques.
                </div>
                <div className="flex flex-wrap items-end gap-2 rounded-xl border border-border-subtle bg-base/50 p-3">
                  <label className="min-w-[220px] flex-1 text-[11px] text-ink-secondary">
                    Ajouter un jeu publié au compte
                    <select
                      value={selectedGameId}
                      onChange={(event) => setSelectedGameId(event.target.value)}
                      className="mt-1 w-full rounded-lg px-2.5 py-1.5 text-xs text-ink-primary"
                    >
                      <option value="">Sélectionner un jeu…</option>
                      {catalog.map((game) => (
                        <option key={game.id} value={game.id}>
                          {game.title}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button
                    type="button"
                    disabled={!selectedGameId || mutating}
                    onClick={() => void addGame()}
                    className="inline-flex items-center gap-1 rounded-lg bg-accent px-3 py-1.5 text-[11px] font-semibold text-accent-contrast disabled:opacity-40"
                  >
                    {mutating ? <Loader2 className="h-3 w-3 animate-spin" /> : <Plus className="h-3 w-3" />}
                    Ajouter
                  </button>
                </div>
                <div className="overflow-x-auto rounded-xl border border-border-subtle">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-base/70 text-[10px] uppercase tracking-wide text-ink-muted">
                      <tr>
                        <th className="px-3 py-2">Jeu</th>
                        <th className="px-3 py-2">Suivi</th>
                        <th className="px-3 py-2">Build téléchargé</th>
                        <th className="px-3 py-2">Version téléchargée</th>
                        <th className="px-3 py-2">Temps</th>
                        <th className="px-3 py-2">Dernière session</th>
                        <th className="px-3 py-2">Favori</th>
                        <th className="px-3 py-2">Source</th>
                        <th className="px-3 py-2">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.library.map((item) => (
                        <tr key={item.gameId} className="border-t border-border-subtle">
                          <td className="px-3 py-2 text-ink-primary">{item.title}</td>
                          <td className="px-3 py-2">{item.inLibrary ? 'Oui' : 'Non'}</td>
                          <td className="px-3 py-2">
                            {item.downloadedBuild ? (
                              <span className="inline-flex items-center gap-1 text-sky-300">
                                <BadgeCheck className="h-3 w-3" /> Oui (serveur)
                              </span>
                            ) : (
                              <span className="text-ink-muted">Non</span>
                            )}
                          </td>
                          <td className="px-3 py-2 font-mono text-[10px]">{item.downloadedVersion ?? '—'}</td>
                          <td className="px-3 py-2 font-mono text-[10px]">{item.playtimeMinutes} min</td>
                          <td className="px-3 py-2 text-[10px] text-ink-muted">
                            {item.lastPlayedAt ? formatDateTime(item.lastPlayedAt) : '—'}
                          </td>
                          <td className="px-3 py-2">{item.isFavorite ? 'Oui' : '—'}</td>
                          <td className="px-3 py-2 text-[10px] text-ink-muted">
                            {item.manuallyAdded ? `Admin · ${item.addedBy ?? '—'}` : 'Activité / collection'}
                          </td>
                          <td className="px-3 py-2">
                            <button
                              type="button"
                              disabled={mutating}
                              onClick={() => void removeGame(item.gameId, item.title)}
                              title="Retirer ce jeu de la bibliothèque"
                              className="inline-flex items-center gap-1 rounded-lg border border-red-500/30 bg-red-500/10 px-2 py-1 text-[10px] text-red-200 disabled:opacity-40"
                            >
                              <Trash2 className="h-3 w-3" /> Retirer
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="text-[11px] text-ink-secondary">
                  Collections :{' '}
                  {data.collections.length === 0
                    ? 'aucune'
                    : data.collections.map((collection) => `${collection.name} (${collection.gameIds.length})`).join(' · ')}
                </div>
                <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                  <section className="rounded-xl border border-border-subtle bg-base/50 p-3">
                    <h4 className="text-xs font-semibold text-ink-primary">
                      Téléchargements ({data.downloads.length})
                    </h4>
                    {data.downloads.length === 0 ? (
                      <p className="mt-1 text-[11px] text-ink-muted">Aucun téléchargement enregistré.</p>
                    ) : (
                      <ul className="mt-2 space-y-1.5 text-[11px]">
                        {data.downloads.slice(0, 6).map((download) => (
                          <li key={download.taskId} className="flex items-center justify-between gap-2">
                            <span className="truncate text-ink-secondary">{download.gameTitle}</span>
                            <span className="shrink-0 font-mono text-[10px] text-ink-muted">
                              {download.state} · {formatBytes(download.bytesDownloaded)} /{' '}
                              {formatBytes(download.totalBytes)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                  <section className="rounded-xl border border-border-subtle bg-base/50 p-3">
                    <h4 className="text-xs font-semibold text-ink-primary">
                      Succès &amp; badges débloqués
                    </h4>
                    {data.badges.filter((badge) => badge.isUnlocked).length === 0 ? (
                      <p className="mt-1 text-[11px] text-ink-muted">Aucun badge débloqué.</p>
                    ) : (
                      <ul className="mt-2 flex flex-wrap gap-1.5">
                        {data.badges
                          .filter((badge) => badge.isUnlocked)
                          .slice(0, 12)
                          .map((badge) => (
                            <li
                              key={badge.id}
                              className="rounded-lg border border-border-subtle px-2 py-1 text-[10px] text-ink-secondary"
                              title={badge.description}
                            >
                              {badge.title}
                            </li>
                          ))}
                      </ul>
                    )}
                  </section>
                </div>
              </div>
            )}

            {tab === 'Accès & permissions' && (
              <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                <section className="rounded-xl border border-border-subtle bg-base/50 p-4">
                  <h4 className="flex items-center gap-1.5 text-xs font-semibold text-ink-primary">
                    <Eye className="h-3.5 w-3.5 text-accent" /> Vue utilisateur — lecture seule
                  </h4>
                  <p className="mt-1 text-[11px] text-ink-muted">
                    Aperçu des droits effectifs et du thème résolu. Aucun jeton d’usurpation n’est créé
                    et aucune action n’est exécutée au nom de ce compte.
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowPreview((value) => !value)}
                    className="mt-2 inline-flex items-center gap-1 rounded-lg border border-border-subtle px-2.5 py-1 text-[11px] text-ink-secondary hover:text-ink-primary"
                  >
                    <Eye className="h-3 w-3" />
                    {showPreview ? 'Masquer la prévisualisation' : 'Prévisualiser son interface'}
                  </button>
                  <div className="mt-3 space-y-1.5 text-[11px]">
                    <div className="flex justify-between">
                      <span className="text-ink-muted">Rôles</span>
                      <span className="text-ink-primary">{data.user.roles.join(', ') || '—'}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-ink-muted">Thème effectif</span>
                      <span className="font-mono text-accent">{data.effectiveAccess.themeId}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-ink-muted">Permissions</span>
                      <span className="text-ink-primary">{data.user.permissions.length}</span>
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-1">
                    {data.user.permissions.map((permission) => (
                      <span
                        key={permission}
                        className="rounded bg-base px-1.5 py-0.5 font-mono text-[10px] text-ink-secondary"
                      >
                        {permission}
                      </span>
                    ))}
                  </div>
                </section>

                <section className="rounded-xl border border-border-subtle bg-base/50 p-4">
                  <h4 className="flex items-center gap-1.5 text-xs font-semibold text-ink-primary">
                    <Boxes className="h-3.5 w-3.5 text-accent" /> Modules visibles pour ce compte
                  </h4>
                  <div className="mt-2 max-h-72 space-y-1 overflow-y-auto">
                    {data.effectiveAccess.modules.map((module) => (
                      <div
                        key={module.id}
                        className="flex items-center justify-between rounded-lg border border-border-subtle/60 px-2 py-1 text-[11px]"
                      >
                        <span className={module.visible ? 'text-ink-primary' : 'text-ink-muted'}>
                          {module.name}
                        </span>
                        <span
                          className={`font-mono text-[10px] ${
                            module.enabled ? 'text-emerald-300' : 'text-red-300'
                          }`}
                        >
                          {module.enabled ? (module.visible ? 'visible' : 'masqué') : module.reason}
                        </span>
                      </div>
                    ))}
                  </div>
                </section>

                {showPreview && (
                  <section className="rounded-xl border border-border-subtle p-4 lg:col-span-2">
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <h4 className="flex items-center gap-1.5 text-xs font-semibold text-ink-primary">
                        <Eye className="h-3.5 w-3.5 text-accent" /> Interface effective de{' '}
                        {data.user.displayName} — lecture seule
                      </h4>
                      <span className="rounded bg-amber-500/15 px-2 py-0.5 text-[10px] text-amber-200">
                        Thème : {data.effectiveAccess.theme.name} · aucun jeton d’accès
                      </span>
                    </div>
                    <div
                      className="overflow-hidden rounded-xl border"
                      style={{
                        background: data.effectiveAccess.theme.tokens.canvas,
                        borderColor: data.effectiveAccess.theme.tokens.borderSubtle,
                        color: data.effectiveAccess.theme.tokens.textPrimary,
                      }}
                    >
                      <div className="flex min-h-56">
                        <aside
                          className="w-40 shrink-0 border-r p-3"
                          style={{
                            background: data.effectiveAccess.theme.tokens.base,
                            borderColor: data.effectiveAccess.theme.tokens.borderSubtle,
                          }}
                        >
                          <div className="mb-3 text-[11px] font-bold">GameLauncher</div>
                          <nav className="space-y-1">
                            {data.effectiveAccess.modules
                              .filter((module) => module.visible)
                              .slice(0, 7)
                              .map((module) => (
                                <div
                                  key={module.id}
                                  className="truncate rounded px-2 py-1 text-[10px]"
                                  style={{
                                    background: data.effectiveAccess.theme.tokens.surface,
                                    color: data.effectiveAccess.theme.tokens.textSecondary,
                                  }}
                                >
                                  {module.name}
                                </div>
                              ))}
                          </nav>
                        </aside>
                        <main className="flex-1 space-y-3 p-4">
                          <div className="flex items-center justify-between">
                            <div>
                              <div className="text-sm font-bold">Bonjour, {data.user.displayName}</div>
                              <div
                                className="text-[10px]"
                                style={{ color: data.effectiveAccess.theme.tokens.textMuted }}
                              >
                                {data.effectiveAccess.roles.join(' · ') || 'Membre'} ·{' '}
                                {data.effectiveAccess.modules.filter((m) => m.visible).length} modules
                                visibles
                              </div>
                            </div>
                            <div
                              className="rounded px-2 py-1 text-[10px] font-bold"
                              style={{
                                background: data.effectiveAccess.theme.tokens.accentPrimary,
                                color: data.effectiveAccess.theme.tokens.accentContrast,
                              }}
                            >
                              Jouer
                            </div>
                          </div>
                          <div className="grid grid-cols-3 gap-2">
                            {data.library.slice(0, 3).map((item) => (
                              <div
                                key={item.gameId}
                                className="rounded-lg border p-2"
                                style={{
                                  background: data.effectiveAccess.theme.tokens.surface,
                                  borderColor: data.effectiveAccess.theme.tokens.borderSubtle,
                                  borderRadius: data.effectiveAccess.theme.tokens.radiusControl,
                                }}
                              >
                                <div className="truncate text-[10px] font-semibold">{item.title}</div>
                                <div
                                  className="mt-1 text-[9px]"
                                  style={{ color: data.effectiveAccess.theme.tokens.textMuted }}
                                >
                                  {item.playtimeMinutes} min
                                </div>
                              </div>
                            ))}
                          </div>
                        </main>
                      </div>
                    </div>
                    <p className="mt-2 text-[10px] text-ink-muted">
                      Aperçu fidèle aux tokens et modules effectifs. Il ne remplace pas une session
                      utilisateur et ne permet aucune action en son nom.
                    </p>
                  </section>
                )}

                <section className="rounded-xl border border-border-subtle bg-base/50 p-4 lg:col-span-2">
                  <h4 className="flex items-center gap-1.5 text-xs font-semibold text-ink-primary">
                    <Library className="h-3.5 w-3.5 text-accent" /> Bibliothèque &amp; collections
                  </h4>
                  <p className="mt-1 text-[11px] text-ink-secondary">
                    <Gamepad2 className="mr-1 inline h-3 w-3" />
                    {data.stats.gamesInLibrary} jeu(x) suivis · {data.stats.collections} collection(s) ·{' '}
                    {data.stats.downloadedBuilds} build(s) téléchargé(s), installation locale non vérifiée.
                  </p>
                  <div className="mt-2 flex items-center gap-2 text-[11px] text-ink-muted">
                    <Users className="h-3 w-3" /> Les données privées restent isolées par compte ; cette
                    fiche est une vue d’administration auditée.
                  </div>
                  <a
                    href={`/u/${encodeURIComponent(data.user.userName)}`}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-3 inline-flex items-center gap-1 text-[11px] font-medium text-accent hover:underline"
                  >
                    Ouvrir le profil public <ExternalLink className="h-3 w-3" />
                  </a>
                </section>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
