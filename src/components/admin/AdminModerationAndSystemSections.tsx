import { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Archive,
  CheckCircle2,
  Cpu,
  Database,
  Eye,
  FileCode2,
  HardDrive,
  History,
  Play,
  PlugZap,
  RefreshCw,
  Save,
  Search,
  Server,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react';
import type {
  AuditLogDto,
  IntegrationPluginDto,
  ReportDto,
  SystemHealthOverviewDto,
} from '@shared/contracts';
import {
  adminApi,
  integrationsApi,
  type PendingPublicationItemDto,
} from '@/api/endpoints';
import { formatBytes, formatDateTime } from '@/config/env';

/* ============================================================================
   1. MODERATION QUEUE SECTION
   ============================================================================ */
export function AdminModerationSection({
  pendingPubs,
  onRefresh,
  pushToast,
}: {
  pendingPubs: PendingPublicationItemDto[];
  onRefresh: () => Promise<void>;
  pushToast: (t: {
    type: 'success' | 'error' | 'info' | 'warning';
    title: string;
    message?: string;
  }) => void;
}) {
  const [notesByVersion, setNotesByVersion] = useState<Record<string, string>>({});

  const handleApprove = async (item: PendingPublicationItemDto) => {
    const versionId = item.versionId || item.id || '';
    if (!versionId) return;
    try {
      await adminApi.approvePublication(versionId, {
        notes: notesByVersion[versionId] || 'Manifeste et empreinte SHA-256 validés.',
        publishImmediately: true,
      });
      pushToast({
        type: 'success',
        title: 'Publication approuvée',
        message: `La version ${item.versionNumber} est désormais en ligne.`,
      });
      await onRefresh();
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Échec de validation',
        message: err instanceof Error ? err.message : 'Erreur serveur',
      });
    }
  };

  const handleReject = async (item: PendingPublicationItemDto) => {
    const versionId = item.versionId || item.id || '';
    if (!versionId) return;
    const reason =
      notesByVersion[versionId]?.trim() ||
      'Manifeste incomplet ou point d’entrée exécutable manquant.';
    try {
      await adminApi.rejectPublication(versionId, reason);
      pushToast({
        type: 'warning',
        title: 'Publication rejetée',
        message: `Version ${item.versionNumber} renvoyée au studio avec motif.`,
      });
      await onRefresh();
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Erreur',
        message: err instanceof Error ? err.message : 'Erreur serveur',
      });
    }
  };

  return (
    <div className="space-y-4">
      <div className="glass-tier-3 rounded-2xl border border-border-subtle p-5">
        <h2 className="text-base font-semibold text-ink-primary">
          File de Modération des Publications ({pendingPubs.length})
        </h2>
        <p className="text-xs text-ink-secondary">
          Vérifiez la conformité du manifeste `game.manifest.json` et les sommes de contrôle SHA-256
          avant mise en ligne dans le catalogue public.
        </p>
      </div>

      {pendingPubs.length === 0 ? (
        <div className="glass-tier-2 rounded-2xl border border-border-subtle p-8 text-center">
          <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-400" />
          <p className="mt-2 text-sm font-medium text-ink-primary">
            Aucune soumission en attente de modération.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {pendingPubs.map((item) => {
            const vId = item.versionId || item.id || item.versionNumber;
            return (
              <div
                key={vId}
                className="glass-tier-3 space-y-3 rounded-2xl border border-border-subtle p-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-base font-bold text-ink-primary">
                        {item.gameTitle || item.gameSlug || 'Jeu soumis'}
                      </span>
                      <span className="rounded-md bg-accent-soft px-2 py-0.5 font-mono text-xs font-semibold text-accent">
                        v{item.versionNumber}
                      </span>
                      <span className="rounded-md bg-amber-500/15 px-2 py-0.5 font-mono text-[11px] text-amber-300">
                        {item.status}
                      </span>
                    </div>
                    <div className="mt-0.5 text-xs text-ink-muted">
                      Studio : {item.developerName || 'Studio partenaire'} · Soumis le{' '}
                      {formatDateTime(item.submittedAt || item.createdAt)}
                    </div>
                  </div>
                </div>

                <p className="rounded-xl border border-border-subtle bg-base/70 p-3 text-xs text-ink-secondary">
                  <strong className="text-ink-primary">Notes de version :</strong> {item.changelog}
                </p>

                {item.manifest && (
                  <details className="rounded-xl border border-border-subtle bg-base/70 p-3 text-xs">
                    <summary className="cursor-pointer font-mono text-xs font-medium text-ink-secondary">
                      Inspecter game.manifest.json
                    </summary>
                    <pre className="mt-2 overflow-x-auto font-mono text-[11px] text-ink-muted">
                      {JSON.stringify(item.manifest, null, 2)}
                    </pre>
                  </details>
                )}

                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <input
                    type="text"
                    value={notesByVersion[vId] ?? ''}
                    onChange={(e) =>
                      setNotesByVersion((prev) => ({ ...prev, [vId]: e.target.value }))
                    }
                    placeholder="Notes de modération ou motif de rejet..."
                    className="flex-1 rounded-xl px-3.5 py-2 text-xs text-ink-primary placeholder:text-ink-muted"
                  />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => void handleApprove(item)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Approuver &amp; Publier
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleReject(item)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-rose-500/30 bg-rose-500/15 px-3.5 py-2 text-xs font-semibold text-rose-300 hover:bg-rose-500/25"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      Rejeter
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ============================================================================
   2. REPORTS SECTION
   ============================================================================ */
export function AdminReportsSection({
  reports,
  onRefresh,
  pushToast,
}: {
  reports: ReportDto[];
  onRefresh: () => Promise<void>;
  pushToast: (t: {
    type: 'success' | 'error' | 'info' | 'warning';
    title: string;
    message?: string;
  }) => void;
}) {
  const [notes, setNotes] = useState<Record<string, string>>({});

  const handleResolve = async (r: ReportDto, status: 'Investigating' | 'Resolved' | 'Dismissed') => {
    try {
      await adminApi.resolveReport(r.id, {
        status,
        resolutionNotes: notes[r.id] || `Traité par la modération (${status}).`,
      });
      pushToast({
        type: 'success',
        title: 'Signalement mis à jour',
        message: `Statut changé en ${status}.`,
      });
      await onRefresh();
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Erreur',
        message: err instanceof Error ? err.message : 'Erreur serveur',
      });
    }
  };

  return (
    <div className="space-y-4">
      <div className="glass-tier-3 rounded-2xl border border-border-subtle p-5">
        <h2 className="text-base font-semibold text-ink-primary">
          Signalements Communauté ({reports.length})
        </h2>
        <p className="text-xs text-ink-secondary">
          Traitement des signalements sur les jeux, avis et commentaires utilisateurs.
        </p>
      </div>

      {reports.length === 0 ? (
        <div className="glass-tier-2 rounded-2xl border border-border-subtle p-8 text-center text-xs text-ink-muted">
          Aucun signalement enregistré.
        </div>
      ) : (
        <div className="space-y-3">
          {reports.map((r) => (
            <div
              key={r.id}
              className="glass-tier-3 space-y-3 rounded-2xl border border-border-subtle p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="rounded-md bg-rose-500/15 px-2 py-0.5 font-mono text-xs font-semibold text-rose-300">
                    {r.targetType}
                  </span>
                  <span className="text-sm font-semibold text-ink-primary">{r.reason}</span>
                  <span className="font-mono text-xs text-ink-muted">
                    par @{r.reporterUserName}
                  </span>
                </div>
                <span className="rounded-md bg-elevated px-2 py-0.5 font-mono text-[11px] text-ink-secondary">
                  {r.status}
                </span>
              </div>
              <p className="text-xs text-ink-secondary">{r.details}</p>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <input
                  type="text"
                  value={notes[r.id] ?? r.resolutionNotes ?? ''}
                  onChange={(e) => setNotes((prev) => ({ ...prev, [r.id]: e.target.value }))}
                  placeholder="Note de résolution..."
                  className="flex-1 rounded-xl px-3 py-1.5 text-xs text-ink-primary"
                />
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => void handleResolve(r, 'Investigating')}
                    className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs font-medium text-amber-300"
                  >
                    En examen
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleResolve(r, 'Resolved')}
                    className="rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    Résoudre
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleResolve(r, 'Dismissed')}
                    className="rounded-xl border border-border-subtle bg-elevated px-3 py-1.5 text-xs text-ink-secondary"
                  >
                    Classer sans suite
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ============================================================================
   3. SYSTEM HEALTH, SERVICES, TASKS & BACKUPS SECTION (NEW)
   ============================================================================ */
export function AdminSystemHealthSection({
  systemHealth,
  settingsMap,
  onRefresh,
  pushToast,
}: {
  systemHealth: SystemHealthOverviewDto | null;
  settingsMap: Record<string, string>;
  onRefresh: () => Promise<void>;
  pushToast: (t: {
    type: 'success' | 'error' | 'info' | 'warning';
    title: string;
    message?: string;
  }) => void;
}) {
  const [backupLabel, setBackupLabel] = useState('');
  const [creatingBackup, setCreatingBackup] = useState(false);
  const [runningTaskId, setRunningTaskId] = useState<string | null>(null);

  const handleCreateBackup = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreatingBackup(true);
    try {
      const bkp = await adminApi.createSystemBackup(backupLabel.trim() || undefined);
      pushToast({
        type: 'success',
        title: 'Sauvegarde système vérifiée SHA-256',
        message: `Snapshot « ${bkp.label} » (${formatBytes(bkp.sizeBytes)}) enregistré.`,
      });
      setBackupLabel('');
      await onRefresh();
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Échec de sauvegarde',
        message: err instanceof Error ? err.message : 'Erreur serveur',
      });
    } finally {
      setCreatingBackup(false);
    }
  };

  const handleRunTask = async (taskId: string) => {
    setRunningTaskId(taskId);
    try {
      const task = await adminApi.runSystemTask(taskId);
      pushToast({
        type: 'success',
        title: 'Tâche exécutée',
        message: `${task.name} terminée en ${task.durationMs} ms.`,
      });
      await onRefresh();
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Échec de tâche',
        message: err instanceof Error ? err.message : 'Erreur serveur',
      });
    } finally {
      setRunningTaskId(null);
    }
  };

  const uptimeHours = ((systemHealth?.uptimeSeconds ?? 0) / 3600).toFixed(1);
  const storagePercent = systemHealth?.storageQuotaBytes
    ? Math.min(
        100,
        Math.round((systemHealth.storageUsedBytes / systemHealth.storageQuotaBytes) * 100),
      )
    : 0;

  return (
    <div className="space-y-6">
      {/* System Overview Header */}
      <div className="glass-tier-3 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-border-subtle p-5">
        <div>
          <h2 className="text-base font-semibold text-ink-primary">
            Supervision Système, Services, Tâches &amp; Sauvegardes
          </h2>
          <p className="text-xs text-ink-secondary">
            État réel du processus Node.js, du store JSON local et des fichiers téléversés.
            Aucun service externe n’est requis.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <span className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 font-mono text-xs font-semibold text-emerald-300">
            Uptime : {uptimeHours} h · {systemHealth?.overallStatus ?? 'Operational'}
          </span>
        </div>
      </div>

      {/* Resource Gauges */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="liquid-glass-card rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-ink-secondary">
            <span className="flex items-center gap-1.5">
              <Cpu className="h-4 w-4 text-accent" /> Charge CPU Serveur
            </span>
            <span className="font-mono font-bold text-ink-primary">
              {systemHealth?.cpuUsagePercent ?? 0}%
            </span>
          </div>
          <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-base">
            <div
              className="h-full rounded-full"
              style={{
                width: `${systemHealth?.cpuUsagePercent ?? 0}%`,
                backgroundColor: 'var(--chart-primary)',
              }}
            />
          </div>
          <p className="mt-2 text-[11px] text-ink-muted">
            Charge moyenne du processus Node.js / Express
          </p>
        </div>

        <div className="liquid-glass-card rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-ink-secondary">
            <span className="flex items-center gap-1.5">
              <Database className="h-4 w-4 text-accent" /> Mémoire Vive (RAM)
            </span>
            <span className="font-mono font-bold text-ink-primary">
              {systemHealth?.memoryUsedMb ?? 0} / {systemHealth?.memoryTotalMb ?? 0} Mo
            </span>
          </div>
          <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-base">
            <div
              className="h-full rounded-full"
              style={{
                width: `${Math.min(100, Math.round(((systemHealth?.memoryUsedMb ?? 0) / Math.max(1, systemHealth?.memoryTotalMb ?? 0)) * 100))}%`,
                backgroundColor: 'var(--chart-secondary)',
              }}
            />
          </div>
          <p className="mt-2 text-[11px] text-ink-muted">
            Mémoire résidente du processus (RSS) et mémoire système disponible
          </p>
        </div>

        <div className="liquid-glass-card rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-ink-secondary">
            <span className="flex items-center gap-1.5">
              <HardDrive className="h-4 w-4 text-accent" /> Stockage local
            </span>
            <span className="font-mono font-bold text-ink-primary">
              {formatBytes(systemHealth?.storageUsedBytes ?? 0)}
            </span>
          </div>
          <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-base">
            <div
              className="h-full rounded-full"
              style={{
                width: `${storagePercent}%`,
                backgroundColor: 'var(--chart-primary)',
              }}
            />
          </div>
          <p className="mt-2 text-[11px] text-ink-muted">
            Dossier data/ et installateurs · Plafond upload : {settingsMap.maxUploadSizeMb ?? '512'} Mo
          </p>
        </div>
      </div>

      {/* Services Matrix & Active Background Tasks */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="glass-tier-3 rounded-2xl border border-border-subtle p-5 lg:col-span-7">
          <h3 className="text-sm font-semibold text-ink-primary">
            État des Services &amp; Micro-modules ({systemHealth?.services.length ?? 5})
          </h3>
          <div className="mt-4 space-y-2.5">
            {(systemHealth?.services ?? []).map((svc) => (
              <div
                key={svc.key}
                className="flex flex-col justify-between gap-2 rounded-xl border border-border-subtle bg-base/60 p-3.5 sm:flex-row sm:items-center"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                    <span className="text-xs font-semibold text-ink-primary">{svc.name}</span>
                    <span className="rounded bg-elevated px-1.5 py-0.5 font-mono text-[10px] text-ink-muted">
                      {svc.category}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-ink-secondary">{svc.details}</p>
                </div>
                <div className="flex shrink-0 items-center gap-2 font-mono text-xs">
                  <span className="text-ink-muted">{svc.latencyMs} ms</span>
                  <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-300">
                    {svc.uptimePercent}%
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Active Tasks Runner */}
        <div className="glass-tier-3 rounded-2xl border border-border-subtle p-5 lg:col-span-5">
          <h3 className="text-sm font-semibold text-ink-primary">
            Tâches Système &amp; Maintenance ({systemHealth?.activeTasks.length ?? 3})
          </h3>
          <div className="mt-4 space-y-3">
            {(systemHealth?.activeTasks ?? []).map((task) => (
              <div
                key={task.id}
                className="rounded-xl border border-border-subtle bg-base/60 p-3.5 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-semibold text-ink-primary">{task.name}</div>
                    <div className="mt-0.5 font-mono text-[11px] text-ink-muted">
                      {task.category} · Dernière exécution :{' '}
                      {task.lastRunAt ? formatDateTime(task.lastRunAt) : 'jamais'} ·{' '}
                      {task.durationMs} ms
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={runningTaskId === task.id}
                    onClick={() => void handleRunTask(task.id)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-border-subtle bg-elevated px-2.5 py-1 text-[11px] font-semibold text-ink-primary hover:border-accent"
                  >
                    <Play className="h-3 w-3 text-accent" />
                    {runningTaskId === task.id ? 'En cours...' : 'Exécuter'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* System Backups Management */}
      <div className="glass-tier-3 rounded-2xl border border-border-subtle p-5">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h3 className="text-sm font-semibold text-ink-primary">
              Sauvegardes locales &amp; empreintes SHA-256
            </h3>
            <p className="text-xs text-ink-secondary">
              Copiez le store JSON local (comptes, RBAC, studios, projets, audits) dans data/backups.
            </p>
          </div>

          <form onSubmit={handleCreateBackup} className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={backupLabel}
              onChange={(e) => setBackupLabel(e.target.value)}
              placeholder="Libellé du snapshot (ex: Avant mise à jour v1.4)..."
              className="w-64 rounded-xl px-3 py-2 text-xs text-ink-primary"
            />
            <button
              type="submit"
              disabled={creatingBackup}
              className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-accent-contrast"
            >
              <Archive className="h-3.5 w-3.5" />
              {creatingBackup ? 'Création...' : 'Créer une sauvegarde'}
            </button>
          </form>
        </div>

        <div className="mt-4 space-y-2.5">
          {(systemHealth?.backups ?? []).map((bkp) => (
            <div
              key={bkp.id}
              className="flex flex-col justify-between gap-2 rounded-xl border border-border-subtle bg-base/60 p-3.5 text-xs sm:flex-row sm:items-center"
            >
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-ink-primary">{bkp.label}</span>
                  <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-300">
                    {bkp.status}
                  </span>
                  <span className="font-mono text-[11px] text-ink-muted">
                    {formatBytes(bkp.sizeBytes)}
                  </span>
                </div>
                <div className="mt-1 font-mono text-[11px] text-ink-muted">
                  SHA-256 : {bkp.sha256.slice(0, 32)}… · Par @{bkp.createdBy} ·{' '}
                  {formatDateTime(bkp.createdAt)}
                </div>
              </div>
              <div className="flex flex-wrap gap-1">
                {bkp.tablesIncluded.map((tbl) => (
                  <span
                    key={tbl}
                    className="rounded border border-border-subtle bg-elevated px-1.5 py-0.5 font-mono text-[10px] text-ink-secondary"
                  >
                    {tbl}
                  </span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ============================================================================
   4. AUDIT LOGS SECTION WITH BEFORE / AFTER STATE DIFF INSPECTOR
   ============================================================================ */
export function AdminAuditSection({ auditLogs }: { auditLogs: AuditLogDto[] }) {
  const [search, setSearch] = useState('');
  const [entityFilter, setEntityFilter] = useState<string>('ALL');
  const [selectedDiffLog, setSelectedDiffLog] = useState<AuditLogDto | null>(null);

  const entityTypes = useMemo(() => {
    const set = new Set<string>();
    for (const log of auditLogs) {
      if (log.entityType) set.add(log.entityType);
    }
    return Array.from(set);
  }, [auditLogs]);

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return auditLogs.filter((log) => {
      const matchSearch =
        !q ||
        log.action.toLowerCase().includes(q) ||
        log.actorUserName.toLowerCase().includes(q) ||
        log.summary.toLowerCase().includes(q) ||
        log.entityId.toLowerCase().includes(q);
      const matchEntity = entityFilter === 'ALL' || log.entityType === entityFilter;
      return matchSearch && matchEntity;
    });
  }, [auditLogs, search, entityFilter]);

  const formatJsonPretty = (raw?: string | null) => {
    if (!raw) return 'Aucun état enregistré (null)';
    try {
      return JSON.stringify(JSON.parse(raw), null, 2);
    } catch {
      return raw;
    }
  };

  return (
    <div className="space-y-4">
      <div className="glass-tier-3 flex flex-col justify-between gap-3 rounded-2xl border border-border-subtle p-5 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-base font-semibold text-ink-primary">
            Journal d’Audit &amp; Traçabilité d’États Avant / Après ({filteredLogs.length})
          </h2>
          <p className="text-xs text-ink-secondary">
            Chaque action administrative enregistre l’opérateur, la cible, l’horodatage, l’état
            précédent (`previousState`) et le nouvel état (`newState`).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-ink-muted" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filtrer par action, @acteur..."
              className="rounded-xl py-1.5 pr-3 pl-8 text-xs text-ink-primary"
            />
          </div>
          <select
            value={entityFilter}
            onChange={(e) => setEntityFilter(e.target.value)}
            aria-label="Filtrer par type d'entité"
            className="rounded-xl px-3 py-1.5 text-xs text-ink-primary"
          >
            <option value="ALL">Toutes les entités</option>
            {entityTypes.map((et) => (
              <option key={et} value={et}>
                {et}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="glass-tier-3 overflow-hidden rounded-2xl border border-border-subtle">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-border-subtle bg-base/70 text-[11px] tracking-wider text-ink-muted uppercase">
              <tr>
                <th className="px-4 py-3.5">Date &amp; Heure</th>
                <th className="px-4 py-3.5">Opérateur</th>
                <th className="px-4 py-3.5">Action</th>
                <th className="px-4 py-3.5">Entité Cible</th>
                <th className="px-4 py-3.5">Détails</th>
                <th className="px-4 py-3.5 text-right">État A/B</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {filteredLogs.map((log) => (
                <tr key={log.id} className="hover:bg-elevated/40">
                  <td className="px-4 py-3 font-mono text-[11px] whitespace-nowrap text-ink-muted">
                    {formatDateTime(log.createdAt)}
                  </td>
                  <td className="px-4 py-3 font-mono text-xs font-medium text-ink-primary">
                    @{log.actorUserName}
                  </td>
                  <td className="px-4 py-3">
                    <span className="rounded-md bg-accent-soft px-2 py-0.5 font-mono text-[11px] font-semibold text-accent">
                      {log.action}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-mono text-[11px] text-ink-secondary">
                    {log.entityType} ({log.entityId})
                  </td>
                  <td className="px-4 py-3 text-ink-secondary">{log.summary}</td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => setSelectedDiffLog(log)}
                      className="inline-flex items-center gap-1 rounded-lg border border-border-subtle bg-elevated px-2.5 py-1 font-mono text-[11px] text-ink-primary hover:border-accent"
                    >
                      <Eye className="h-3 w-3 text-accent" />
                      Inspecter Diff
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* State Diff Inspector Modal */}
      {selectedDiffLog && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Inspecteur de différentiel d'audit"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
        >
          <div className="glass-tier-3 w-full max-w-2xl space-y-4 rounded-2xl border border-border-strong p-6">
            <div className="flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <span className="rounded-md bg-accent-soft px-2 py-0.5 font-mono text-xs font-semibold text-accent">
                    {selectedDiffLog.action}
                  </span>
                  <span className="font-mono text-xs text-ink-muted">
                    {formatDateTime(selectedDiffLog.createdAt)}
                  </span>
                </div>
                <h3 className="mt-1 text-base font-bold text-ink-primary">
                  {selectedDiffLog.summary}
                </h3>
                <p className="font-mono text-xs text-ink-muted">
                  Opérateur : @{selectedDiffLog.actorUserName} · Entité :{' '}
                  {selectedDiffLog.entityType} ({selectedDiffLog.entityId}) · IP :{' '}
                  {selectedDiffLog.ipAddress || '127.0.0.1'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedDiffLog(null)}
                className="rounded-lg p-1 text-ink-muted hover:text-ink-primary"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-xl border border-rose-500/25 bg-base/80 p-3.5">
                <div className="mb-2 text-[11px] font-semibold tracking-wider text-rose-300 uppercase">
                  État Précédent (previousState)
                </div>
                <pre className="max-h-60 overflow-auto font-mono text-[11px] text-ink-secondary">
                  {formatJsonPretty(selectedDiffLog.previousState)}
                </pre>
              </div>

              <div className="rounded-xl border border-emerald-500/25 bg-base/80 p-3.5">
                <div className="mb-2 text-[11px] font-semibold tracking-wider text-emerald-300 uppercase">
                  Nouvel État (newState)
                </div>
                <pre className="max-h-60 overflow-auto font-mono text-[11px] text-ink-primary">
                  {formatJsonPretty(selectedDiffLog.newState)}
                </pre>
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setSelectedDiffLog(null)}
                className="rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-accent-contrast"
              >
                Fermer
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ============================================================================
   5. INTEGRATIONS SECTION
   ============================================================================ */
export function AdminIntegrationsSection({
  integrations,
  onRefresh,
  pushToast,
}: {
  integrations: IntegrationPluginDto[];
  onRefresh: () => Promise<void>;
  pushToast: (t: {
    type: 'success' | 'error' | 'info' | 'warning';
    title: string;
    message?: string;
  }) => void;
}) {
  const handleToggle = async (plugin: IntegrationPluginDto) => {
    try {
      await integrationsApi.toggle(plugin.providerKey, !plugin.isEnabled);
      pushToast({
        type: 'info',
        title: !plugin.isEnabled ? 'Plugin activé' : 'Plugin désactivé',
        message: `${plugin.displayName} a été mis à jour.`,
      });
      await onRefresh();
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Erreur plugin',
        message: err instanceof Error ? err.message : 'Erreur serveur',
      });
    }
  };

  const handleSync = async (plugin: IntegrationPluginDto) => {
    try {
      const res = await integrationsApi.sync(plugin.providerKey);
      pushToast({
        type: 'success',
        title: 'Synchronisation terminée',
        message: res?.message || res?.summary || `${plugin.displayName} synchronisé.`,
      });
      await onRefresh();
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Échec de synchronisation',
        message: err instanceof Error ? err.message : 'Erreur serveur',
      });
    }
  };

  return (
    <div className="space-y-4">
      <div className="glass-tier-3 rounded-2xl border border-border-subtle p-5">
        <h2 className="text-base font-semibold text-ink-primary">
          Architecture Extensible d’Intégrations ({integrations.length})
        </h2>
        <p className="text-xs text-ink-secondary">
          Connecteurs modulaires (`IExternalIntegrationPlugin`) pour Google Drive IA Skills,
          stockage serveur local et télémétrie temps réel.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {integrations.map((p) => (
          <div
            key={p.providerKey}
            className="glass-tier-3 flex flex-col justify-between rounded-2xl border border-border-subtle p-5"
          >
            <div>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <PlugZap className="h-4 w-4 text-accent" />
                  <h3 className="text-sm font-bold text-ink-primary">{p.displayName}</h3>
                </div>
                <span className="rounded-md bg-elevated px-2 py-0.5 font-mono text-[10px] text-ink-muted">
                  {p.category}
                </span>
              </div>
              <p className="mt-2 text-xs text-ink-secondary">{p.description}</p>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {(p.capabilities ?? []).map((cap) => (
                  <span
                    key={cap}
                    className="rounded border border-border-subtle bg-base px-2 py-0.5 font-mono text-[10px] text-ink-muted"
                  >
                    {cap}
                  </span>
                ))}
              </div>
            </div>

            <div className="mt-4 flex items-center justify-between border-t border-border-subtle pt-3 text-xs">
              <span className="font-mono text-[11px] text-ink-muted">
                Sync : {p.lastSyncedAt ? formatDateTime(p.lastSyncedAt) : 'Jamais'}
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => void handleSync(p)}
                  className="inline-flex items-center gap-1 rounded-xl border border-border-subtle bg-elevated px-2.5 py-1 text-xs text-ink-secondary hover:text-ink-primary"
                >
                  <RefreshCw className="h-3 w-3" />
                  Sync
                </button>
                <button
                  type="button"
                  onClick={() => void handleToggle(p)}
                  className={`rounded-xl px-3 py-1 text-xs font-semibold ${
                    p.isEnabled
                      ? 'bg-emerald-500/15 text-emerald-300'
                      : 'bg-elevated text-ink-muted'
                  }`}
                >
                  {p.isEnabled ? 'Activé' : 'Désactivé'}
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ============================================================================
   6. PLATFORM SETTINGS SECTION
   ============================================================================ */
export function AdminSettingsSection({
  settingsMap,
  setSettingsMap,
  onRefresh,
  pushToast,
}: {
  settingsMap: Record<string, string>;
  setSettingsMap: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  onRefresh: () => Promise<void>;
  pushToast: (t: {
    type: 'success' | 'error' | 'info' | 'warning';
    title: string;
    message?: string;
  }) => void;
}) {
  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await adminApi.updateSettings(settingsMap);
      pushToast({
        type: 'success',
        title: 'Paramètres globaux enregistrés',
        message: 'La configuration de la plateforme a été synchronisée et auditée.',
      });
      await onRefresh();
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Erreur de sauvegarde',
        message: err instanceof Error ? err.message : 'Erreur serveur',
      });
    }
  };

  return (
    <form
      onSubmit={handleSave}
      className="glass-tier-3 space-y-5 rounded-2xl border border-border-subtle p-6"
    >
      <div>
        <h2 className="text-base font-semibold text-ink-primary">
          Configuration Globale de la Plateforme
        </h2>
        <p className="text-xs text-ink-secondary">
          Paramètres généraux d’inscription, de modération obligatoire, de sécurité et de limites de
          téléversement S3.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-xs font-medium text-ink-secondary">
            Nom de la plateforme
          </label>
          <input
            type="text"
            value={settingsMap.platformName ?? 'GameLauncher'}
            onChange={(e) => setSettingsMap((p) => ({ ...p, platformName: e.target.value }))}
            className="w-full rounded-xl px-3.5 py-2 text-xs text-ink-primary"
          />
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-ink-secondary">
            Taille maximale d’archive de build (Mo)
          </label>
          <input
            type="number"
            value={settingsMap.maxUploadSizeMb ?? '512'}
            onChange={(e) => setSettingsMap((p) => ({ ...p, maxUploadSizeMb: e.target.value }))}
            className="w-full rounded-xl px-3.5 py-2 font-mono text-xs text-ink-primary"
          />
        </div>

        <div className="sm:col-span-2">
          <label className="mb-1 block text-xs font-medium text-ink-secondary">
            Bannière d’annonce système
          </label>
          <input
            type="text"
            value={settingsMap.announcementBanner ?? ''}
            onChange={(e) =>
              setSettingsMap((p) => ({ ...p, announcementBanner: e.target.value }))
            }
            className="w-full rounded-xl px-3.5 py-2 text-xs text-ink-primary"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        {[
          { key: 'allowPublicRegistration', label: 'Autoriser les inscriptions publiques' },
          {
            key: 'requireModerationBeforePublish',
            label: 'Modération requise avant publication',
          },
          { key: 'maintenanceMode', label: 'Mode maintenance global' },
        ].map((toggle) => {
          const checked = settingsMap[toggle.key] === 'true';
          return (
            <label
              key={toggle.key}
              className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-border-subtle bg-base/70 p-3.5 text-xs text-ink-primary"
            >
              <input
                type="checkbox"
                checked={checked}
                onChange={(e) =>
                  setSettingsMap((p) => ({
                    ...p,
                    [toggle.key]: e.target.checked ? 'true' : 'false',
                  }))
                }
              />
              <span>{toggle.label}</span>
            </label>
          );
        })}
      </div>

      <div className="flex justify-end">
        <button
          type="submit"
          className="inline-flex items-center gap-2 rounded-xl bg-accent px-5 py-2.5 text-xs font-semibold text-accent-contrast hover:bg-accent-hover"
        >
          <Save className="h-4 w-4" />
          Enregistrer la configuration
        </button>
      </div>
    </form>
  );
}
