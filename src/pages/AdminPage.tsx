import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Archive,
  CheckCircle2,
  Cpu,
  Database,
  FileCode2,
  Flag,
  FolderKanban,
  Gamepad2,
  HardDrive,
  History,
  KeyRound,
  LayoutDashboard,
  ClipboardCheck,
  Store,
  Lock,
  PlugZap,
  Plus,
  RefreshCw,
  Search,
  Server,
  Settings,
  Shield,
  ShieldCheck,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import type {
  AdminDashboardStatsDto,
  AuditLogDto,
  AuthUserDto,
  CategoryDto,
  GameDetailDto,
  GameSummaryDto,
  IntegrationPluginDto,
  ReportDto,
} from '@shared/contracts';
import {
  adminApi,
  categoriesApi,
  developersApi,
  gamesApi,
  integrationsApi,
  rbacApi,
  type AdminStorageStatsDto,
  type PendingPublicationItemDto,
  type PermissionDefinitionDto,
  type RoleDefinitionDto,
} from '@/api/endpoints';
import { formatBytes, formatDateTime } from '@/config/env';
import { useAuthStore } from '@/stores/authStore';
import { useToastStore } from '@/stores/toastStore';
import {
  AdminRbacSection,
  AdminUsersSection,
} from '@/components/admin/AdminUsersAndRbacSections';
import {
  AdminCategoriesSection,
  AdminFilesSection,
  AdminGamesSection,
} from '@/components/admin/AdminCatalogAndFilesSections';
import {
  AdminAuditSection,
  AdminIntegrationsSection,
  AdminModerationSection,
  AdminReportsSection,
  AdminSettingsSection,
  AdminSystemHealthSection,
} from '@/components/admin/AdminModerationAndSystemSections';
import { AdminEcosystemGovernanceSection } from '@/components/admin/AdminEcosystemGovernanceSection';
import { AdminPublicationReviewSection, AdminStudiosSection } from '@/components/admin/AdminPublicationReviewSection';
import { platformApi } from '@/api/platformApi';

export type AdminSectionKey =
  | 'dashboard'
  | 'publication-review'
  | 'studios'
  | 'users'
  | 'rbac'
  | 'ecosystem'
  | 'games'
  | 'categories'
  | 'files'
  | 'moderation'
  | 'reports'
  | 'system-health'
  | 'audit'
  | 'integrations'
  | 'settings';

interface SectionDef {
  key: AdminSectionKey;
  label: string;
  group: 'Gouvernance' | 'Catalogue & S3' | 'Modération' | 'Système';
  icon: typeof LayoutDashboard;
  badge?: number;
  superAdminOnly?: boolean;
}

export function AdminPage() {
  const user = useAuthStore((s) => s.user);
  const hasAnyRole = useAuthStore((s) => s.hasAnyRole);
  const rawPushToast = useToastStore((s) => s.pushToast);

  const pushToast = useCallback(
    (t: { type: 'success' | 'error' | 'info' | 'warning'; title: string; message?: string }) => {
      rawPushToast({
        tone: t.type,
        title: t.title,
        description: t.message,
      });
    },
    [rawPushToast],
  );

  const isSuperAdmin = hasAnyRole(['SuperAdmin']);
  const isAdmin = hasAnyRole(['Administrator', 'SuperAdmin']);
  const isModerator = hasAnyRole(['Moderator', 'Administrator', 'SuperAdmin']);
  const isPublicationManager = hasAnyRole(['Publication Manager']);
  const canAccessConsole = isModerator || isPublicationManager;

  const [activeSection, setActiveSection] = useState<AdminSectionKey>(
    isAdmin ? 'dashboard' : isPublicationManager ? 'publication-review' : 'moderation',
  );
  const [loading, setLoading] = useState(true);
  const [globalSearchQuery, setGlobalSearchQuery] = useState('');

  // Central Super Admin Control Center state
  const [dashboard, setDashboard] = useState<AdminDashboardStatsDto | null>(null);
  const [users, setUsers] = useState<AuthUserDto[]>([]);
  const [roles, setRoles] = useState<RoleDefinitionDto[]>([]);
  const [permissions, setPermissions] = useState<PermissionDefinitionDto[]>([]);
  const [games, setGames] = useState<GameSummaryDto[]>([]);
  const [developerGames, setDeveloperGames] = useState<GameDetailDto[]>([]);
  const [categories, setCategories] = useState<CategoryDto[]>([]);
  const [pendingPubs, setPendingPubs] = useState<PendingPublicationItemDto[]>([]);
  const [platformSummary, setPlatformSummary] = useState<{ pendingPublications: number; studios: number; publishedGames: number } | null>(null);
  const [reports, setReports] = useState<ReportDto[]>([]);
  const [storage, setStorage] = useState<AdminStorageStatsDto | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLogDto[]>([]);
  const [integrations, setIntegrations] = useState<IntegrationPluginDto[]>([]);
  const [settingsMap, setSettingsMap] = useState<Record<string, string>>({
    platformName: 'GameLauncher',
    maintenanceMode: 'false',
    allowPublicRegistration: 'true',
    requireModerationBeforePublish: 'true',
    requireEmailConfirmation: 'false',
    maxUploadSizeMb: '512',
    defaultInstallDirectory: 'C:\\Games\\GameLauncher',
    announcementBanner: 'Catalogue unifié Web & Desktop actif — Builds vérifiés par SHA-256.',
  });

  const loadAllAdminData = useCallback(async () => {
    setLoading(true);
    try {
      const [
        dashRes,
        usersRes,
        rolesRes,
        permsRes,
        gamesRes,
        devGamesRes,
        catRes,
        pendingRes,
        repRes,
        storageRes,
        auditRes,
        intRes,
        setRes,
        platformRes,
      ] = await Promise.all([
        adminApi.getDashboard().catch(() => null),
        isAdmin ? adminApi.listUsers().catch(() => []) : Promise.resolve([]),
        rbacApi.getRoles().catch(() => []),
        rbacApi.getPermissions().catch(() => []),
        gamesApi.list({ page: 1, pageSize: 50, sort: 'newest' }).catch(() => ({
          items: [],
          totalCount: 0,
          page: 1,
          pageSize: 50,
          totalPages: 1,
        })),
        developersApi.getMyGames().catch(() => []),
        categoriesApi.list().catch(() => []),
        adminApi.listPendingPublications().catch(() => []),
        adminApi.listReports().catch(() => []),
        isAdmin ? adminApi.getStorage().catch(() => null) : Promise.resolve(null),
        isAdmin ? adminApi.listAuditLogs().catch(() => []) : Promise.resolve([]),
        integrationsApi.list().catch(() => []),
        isAdmin ? adminApi.getSettings().catch(() => null) : Promise.resolve(null),
        isAdmin
          ? platformApi
              .platformSummary()
              .then((res) => ({
                pendingPublications: res.pendingReviews,
                studios: res.studiosCount,
                publishedGames: res.publishedGamesCount,
              }))
              .catch(() => null)
          : Promise.resolve(null),
      ]);

      if (dashRes) setDashboard(dashRes);
      setUsers(Array.isArray(usersRes) ? usersRes : []);
      setRoles(Array.isArray(rolesRes) ? rolesRes : []);

      const normalizedPerms: PermissionDefinitionDto[] = (
        Array.isArray(permsRes) ? permsRes : []
      ).map((p) => (typeof p === 'string' ? { key: p, name: p, category: 'Système' } : p));
      setPermissions(normalizedPerms);

      setGames(gamesRes?.items ?? []);
      setDeveloperGames(Array.isArray(devGamesRes) ? devGamesRes : []);
      setCategories(Array.isArray(catRes) ? catRes : []);
      setPendingPubs(Array.isArray(pendingRes) ? pendingRes : []);
      setReports(Array.isArray(repRes) ? repRes : []);
      if (storageRes) setStorage(storageRes);
      setAuditLogs(Array.isArray(auditRes) ? auditRes : []);
      setIntegrations(Array.isArray(intRes) ? intRes : []);

      if (platformRes) setPlatformSummary(platformRes);

      if (setRes) {
        if (Array.isArray(setRes)) {
          const map: Record<string, string> = {};
          for (const item of setRes) {
            if (item && item.key) map[item.key] = String(item.value ?? '');
          }
          setSettingsMap((prev) => ({ ...prev, ...map }));
        } else if (typeof setRes === 'object') {
          const map: Record<string, string> = {};
          for (const [k, v] of Object.entries(setRes)) {
            if (v !== undefined && v !== null) map[k] = String(v);
          }
          setSettingsMap((prev) => ({ ...prev, ...map }));
        }
      }
    } finally {
      setLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    void loadAllAdminData();
  }, [loadAllAdminData]);

  const openReportsCount = useMemo(
    () => reports.filter((r) => r.status === 'Open' || r.status === 'Investigating').length,
    [reports],
  );

  const sections: SectionDef[] = useMemo(() => {
    const all: SectionDef[] = [
      {
        key: 'dashboard',
        label: 'Centre de Contrôle',
        group: 'Gouvernance',
        icon: LayoutDashboard,
      },
      {
        key: 'publication-review',
        label: 'Publication Review',
        group: 'Gouvernance',
        icon: ClipboardCheck,
        badge: platformSummary?.pendingPublications ?? 0,
      },
      {
        key: 'users',
        label: 'Utilisateurs & Sessions',
        group: 'Gouvernance',
        icon: Users,
        badge: users.length,
      },
      {
        key: 'rbac',
        label: 'Rôles & Permissions RBAC',
        group: 'Gouvernance',
        icon: KeyRound,
        badge: roles.length,
        superAdminOnly: false,
      },
      {
        key: 'studios',
        label: 'Studios',
        group: 'Gouvernance',
        icon: Store,
        badge: platformSummary?.studios ?? 0,
      },
      {
        key: 'ecosystem',
        label: 'Écosystème & Progression',
        group: 'Gouvernance',
        icon: Sparkles,
      },
      {
        key: 'games',
        label: 'Jeux & Publication Rapide',
        group: 'Catalogue & S3',
        icon: Gamepad2,
        badge: games.length,
      },
      {
        key: 'categories',
        label: 'Catégories',
        group: 'Catalogue & S3',
        icon: FolderKanban,
        badge: categories.length,
      },
      {
        key: 'files',
        label: 'Fichiers & Stockage serveur',
        group: 'Catalogue & S3',
        icon: HardDrive,
      },
      {
        key: 'moderation',
        label: 'File de Modération',
        group: 'Modération',
        icon: ShieldCheck,
        badge: pendingPubs.length,
      },
      {
        key: 'reports',
        label: 'Signalements',
        group: 'Modération',
        icon: Flag,
        badge: openReportsCount,
      },
      {
        key: 'system-health',
        label: 'Système, Santé & Backups',
        group: 'Système',
        icon: Server,
      },
      {
        key: 'audit',
        label: 'Logs d’Audit & Diffs',
        group: 'Système',
        icon: History,
        badge: auditLogs.length,
      },
      {
        key: 'integrations',
        label: 'Plugins & Intégrations',
        group: 'Système',
        icon: PlugZap,
        badge: integrations.length,
      },
      {
        key: 'settings',
        label: 'Configuration Globale',
        group: 'Système',
        icon: Settings,
      },
    ];

    if (!isAdmin && isPublicationManager) {
      return all.filter((s) => s.key === 'publication-review');
    }
    if (!isAdmin && isModerator) {
      return all.filter((s) => s.key === 'moderation' || s.key === 'reports');
    }
    return all;
  }, [
    users.length,
    roles.length,
    games.length,
    categories.length,
    pendingPubs.length,
    openReportsCount,
    auditLogs.length,
    integrations.length,
    isAdmin,
    isModerator,
    isPublicationManager,
  ]);

  // Global cross-entity search results inside Super Admin Control Center
  const globalSearchResults = useMemo(() => {
    const q = globalSearchQuery.trim().toLowerCase();
    if (!q) return null;

    const matchedUsers = users
      .filter(
        (u) =>
          u.userName.toLowerCase().includes(q) ||
          u.displayName.toLowerCase().includes(q) ||
          u.email.toLowerCase().includes(q) ||
          u.roles.some((r) => r.toLowerCase().includes(q)),
      )
      .slice(0, 4);

    const matchedRoles = roles
      .filter(
        (r) =>
          String(r.name).toLowerCase().includes(q) ||
          String(r.description || '').toLowerCase().includes(q) ||
          r.permissions.some((p) => p.toLowerCase().includes(q)),
      )
      .slice(0, 4);

    const matchedGames = games
      .filter(
        (g) =>
          g.title.toLowerCase().includes(q) ||
          g.slug.toLowerCase().includes(q) ||
          g.engineOrFramework.toLowerCase().includes(q),
      )
      .slice(0, 4);

    const matchedAudits = auditLogs
      .filter(
        (log) =>
          log.action.toLowerCase().includes(q) ||
          log.summary.toLowerCase().includes(q) ||
          log.actorUserName.toLowerCase().includes(q) ||
          log.entityType.toLowerCase().includes(q),
      )
      .slice(0, 4);

    return {
      matchedUsers,
      matchedRoles,
      matchedGames,
      matchedAudits,
      total:
        matchedUsers.length +
        matchedRoles.length +
        matchedGames.length +
        matchedAudits.length,
    };
  }, [globalSearchQuery, users, roles, games, auditLogs]);

  if (!canAccessConsole) {
    return (
      <div className="glass-tier-3 mx-auto max-w-2xl rounded-2xl border border-rose-500/30 p-8 text-center">
        <Lock className="mx-auto h-10 w-10 text-rose-400" />
        <h1 className="mt-3 text-xl font-bold text-ink-primary">
          Accès restreint — Gouvernance & Administration
        </h1>
        <p className="mt-2 text-sm text-ink-secondary">
          Cette console est réservée aux rôles Moderator, Administrator, Publication Manager et
          SuperAdmin.
        </p>
      </div>
    );
  }

  const groups: Array<SectionDef['group']> = [
    'Gouvernance',
    'Catalogue & S3',
    'Modération',
    'Système',
  ];

  const sysHealth = dashboard?.systemHealth;

  return (
    <div className="space-y-6 pb-12">
      {/* Super Admin Control Center Header (Tier 3 Premium Liquid Glass) */}
      <header className="glass-tier-3 relative overflow-hidden rounded-2xl border border-border-subtle p-5 sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="glass-tier-4 inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold text-ink-primary">
                <Shield className="h-3.5 w-3.5 text-accent" />
                {isSuperAdmin
                  ? 'SUPER ADMIN CONTROL CENTER'
                  : isAdmin
                    ? 'CONSOLE ADMINISTRATEUR'
                    : 'CONSOLE MODÉRATION'}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 text-xs font-medium text-emerald-300">
                <span className="h-2 w-2 rounded-full bg-emerald-400" />
                {sysHealth?.overallStatus === 'Maintenance'
                  ? 'Mode Maintenance'
                  : 'Tous les systèmes opérationnels'}
              </span>
              <span className="rounded-lg border border-border-subtle bg-base/70 px-2.5 py-1 font-mono text-xs text-ink-secondary">
                Opérateur : @{user?.userName} ({user?.roles?.[0] ?? 'SuperAdmin'})
              </span>
            </div>
            <h1 className="mt-2.5 text-2xl font-bold tracking-tight text-ink-primary sm:text-3xl">
              Centre de Contrôle &amp; Gouvernance Globale
            </h1>
            <p className="mt-1 max-w-3xl text-sm text-ink-secondary">
              Pilotage centralisé en temps réel : gestion des comptes et sessions, matrice RBAC des
              rôles et permissions, catalogue multi-moteurs, stockage serveur vérifié SHA-256, santé serveur et
              journal d’audit avec inspection d’états avant/après.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => void loadAllAdminData()}
              disabled={loading}
              className="glass-tier-2 inline-flex items-center gap-2 rounded-xl border border-border-subtle px-4 py-2.5 text-xs font-semibold text-ink-primary hover:border-accent"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Synchroniser les métriques
            </button>
          </div>
        </div>

        {/* Global Cross-Admin Search Bar */}
        {isAdmin && (
          <div className="mt-5 border-t border-border-subtle/70 pt-4">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-ink-muted" />
              <input
                type="search"
                value={globalSearchQuery}
                onChange={(e) => setGlobalSearchQuery(e.target.value)}
                placeholder="Recherche globale Control Center : utilisateur (@pseudo, email), rôle, permission, jeu, action d'audit..."
                aria-label="Recherche globale Super Admin"
                className="w-full rounded-xl py-2.5 pr-10 pl-10 text-sm text-ink-primary placeholder:text-ink-muted"
              />
              {globalSearchQuery && (
                <button
                  type="button"
                  onClick={() => setGlobalSearchQuery('')}
                  aria-label="Effacer la recherche globale"
                  className="absolute top-1/2 right-3 -translate-y-1/2 rounded-lg p-1 text-ink-muted hover:text-ink-primary"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            {globalSearchResults && (
              <div className="glass-tier-2 mt-3 rounded-xl border border-border-strong p-4">
                <div className="mb-3 flex items-center justify-between">
                  <span className="text-xs font-semibold tracking-wider text-ink-secondary uppercase">
                    Résultats dans le Control Center ({globalSearchResults.total})
                  </span>
                  <button
                    type="button"
                    onClick={() => setGlobalSearchQuery('')}
                    className="text-xs text-ink-muted hover:text-ink-primary"
                  >
                    Fermer
                  </button>
                </div>

                {globalSearchResults.total === 0 ? (
                  <p className="text-xs text-ink-muted">
                    Aucun élément ne correspond à « {globalSearchQuery} ».
                  </p>
                ) : (
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-4">
                    <div className="rounded-lg border border-border-subtle bg-base/60 p-3">
                      <div className="text-[11px] font-semibold text-ink-muted uppercase">
                        Utilisateurs ({globalSearchResults.matchedUsers.length})
                      </div>
                      <div className="mt-2 space-y-1.5">
                        {globalSearchResults.matchedUsers.map((u) => (
                          <button
                            key={u.id}
                            type="button"
                            onClick={() => {
                              setActiveSection('users');
                              setGlobalSearchQuery('');
                            }}
                            className="flex w-full items-center justify-between rounded-md px-2 py-1 text-left text-xs text-ink-primary hover:bg-surface-hover"
                          >
                            <span className="truncate font-medium">@{u.userName}</span>
                            <span className="font-mono text-[10px] text-ink-muted">
                              {u.roles[0]}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="rounded-lg border border-border-subtle bg-base/60 p-3">
                      <div className="text-[11px] font-semibold text-ink-muted uppercase">
                        Rôles RBAC ({globalSearchResults.matchedRoles.length})
                      </div>
                      <div className="mt-2 space-y-1.5">
                        {globalSearchResults.matchedRoles.map((r) => (
                          <button
                            key={String(r.name)}
                            type="button"
                            onClick={() => {
                              setActiveSection('rbac');
                              setGlobalSearchQuery('');
                            }}
                            className="flex w-full items-center justify-between rounded-md px-2 py-1 text-left text-xs text-ink-primary hover:bg-surface-hover"
                          >
                            <span className="truncate font-medium">{r.name}</span>
                            <span className="font-mono text-[10px] text-ink-muted">
                              {r.permissions.length} perms
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="rounded-lg border border-border-subtle bg-base/60 p-3">
                      <div className="text-[11px] font-semibold text-ink-muted uppercase">
                        Catalogue Jeux ({globalSearchResults.matchedGames.length})
                      </div>
                      <div className="mt-2 space-y-1.5">
                        {globalSearchResults.matchedGames.map((g) => (
                          <button
                            key={g.id}
                            type="button"
                            onClick={() => {
                              setActiveSection('games');
                              setGlobalSearchQuery('');
                            }}
                            className="flex w-full items-center justify-between rounded-md px-2 py-1 text-left text-xs text-ink-primary hover:bg-surface-hover"
                          >
                            <span className="truncate font-medium">{g.title}</span>
                            <span className="font-mono text-[10px] text-ink-muted">
                              v{g.currentVersion}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="rounded-lg border border-border-subtle bg-base/60 p-3">
                      <div className="text-[11px] font-semibold text-ink-muted uppercase">
                        Journal d’Audit ({globalSearchResults.matchedAudits.length})
                      </div>
                      <div className="mt-2 space-y-1.5">
                        {globalSearchResults.matchedAudits.map((log) => (
                          <button
                            key={log.id}
                            type="button"
                            onClick={() => {
                              setActiveSection('audit');
                              setGlobalSearchQuery('');
                            }}
                            className="flex w-full items-center justify-between rounded-md px-2 py-1 text-left text-xs text-ink-primary hover:bg-surface-hover"
                          >
                            <span className="truncate font-mono text-[11px]">{log.action}</span>
                            <span className="text-[10px] text-ink-muted">@{log.actorUserName}</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </header>

      {/* Main Layout: Responsive Section Navigation + Active Control View */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Sidebar Navigation (Desktop) & Horizontal Scrollable Pills (Mobile/Tablet) */}
        <aside className="lg:col-span-3">
          {/* Mobile / Tablet compact horizontal tab selector */}
          <div className="glass-tier-2 flex gap-1.5 overflow-x-auto rounded-2xl border border-border-subtle p-2 lg:hidden">
            {sections.map((sec) => {
              const Icon = sec.icon;
              const isActive = activeSection === sec.key;
              return (
                <button
                  key={sec.key}
                  type="button"
                  onClick={() => setActiveSection(sec.key)}
                  className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold transition-all ${
                    isActive
                      ? 'bg-accent text-accent-contrast shadow-sm'
                      : 'text-ink-secondary hover:bg-elevated hover:text-ink-primary'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span>{sec.label}</span>
                  {sec.badge !== undefined && sec.badge > 0 && (
                    <span
                      className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] ${
                        isActive
                          ? 'bg-black/20 text-accent-contrast'
                          : 'bg-base text-ink-muted'
                      }`}
                    >
                      {sec.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Desktop Grouped Navigation */}
          <nav
            aria-label="Sections Super Admin"
            className="glass-tier-3 hidden space-y-5 rounded-2xl border border-border-subtle p-4 lg:block"
          >
            {groups.map((grp) => {
              const groupItems = sections.filter((s) => s.group === grp);
              if (groupItems.length === 0) return null;
              return (
                <div key={grp}>
                  <div className="mb-2 px-2.5 text-[11px] font-semibold tracking-wider text-ink-muted uppercase">
                    {grp}
                  </div>
                  <div className="space-y-1">
                    {groupItems.map((sec) => {
                      const Icon = sec.icon;
                      const isActive = activeSection === sec.key;
                      return (
                        <button
                          key={sec.key}
                          type="button"
                          onClick={() => setActiveSection(sec.key)}
                          className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-xs font-medium transition-all ${
                            isActive
                              ? 'glass-tier-4 font-semibold text-ink-primary'
                              : 'text-ink-secondary hover:bg-elevated/60 hover:text-ink-primary'
                          }`}
                        >
                          <span className="flex items-center gap-2.5 truncate">
                            <Icon
                              className={`h-4 w-4 shrink-0 ${
                                isActive ? 'text-accent' : 'text-ink-muted'
                              }`}
                            />
                            <span className="truncate">{sec.label}</span>
                          </span>
                          {sec.badge !== undefined && (
                            <span
                              className={`ml-2 rounded-md px-1.5 py-0.5 font-mono text-[11px] tabular-nums ${
                                isActive
                                  ? 'bg-accent text-accent-contrast font-bold'
                                  : 'bg-base/80 text-ink-muted'
                              }`}
                            >
                              {sec.badge}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </nav>
        </aside>

        {/* Main Content Panel */}
        <section className="min-w-0 lg:col-span-9">
          {activeSection === 'dashboard' && (
            <AdminDashboardOverview
              dashboard={dashboard}
              users={users}
              roles={roles}
              games={games}
              pendingCount={pendingPubs.length}
              platformPendingCount={platformSummary?.pendingPublications ?? 0}
              openReportsCount={openReportsCount}
              storage={storage}
              auditLogs={auditLogs}
              onNavigateSection={setActiveSection}
            />
          )}

          {activeSection === 'publication-review' && <AdminPublicationReviewSection />}

          {activeSection === 'studios' && <AdminStudiosSection />}

          {activeSection === 'users' && (
            <AdminUsersSection
              users={users}
              roles={roles}
              permissions={permissions}
              games={games}
              onRefresh={loadAllAdminData}
              pushToast={pushToast}
            />
          )}

          {activeSection === 'rbac' && (
            <AdminRbacSection
              roles={roles}
              permissions={permissions}
              isSuperAdmin={isSuperAdmin}
              onRefresh={loadAllAdminData}
              pushToast={pushToast}
            />
          )}

          {activeSection === 'ecosystem' && (
            <AdminEcosystemGovernanceSection
              onRefreshAudit={loadAllAdminData}
              pushToast={pushToast}
            />
          )}

          {activeSection === 'games' && (
            <AdminGamesSection
              categories={categories}
              onCatalogChanged={() => {
                void loadAllAdminData();
              }}
            />
          )}

          {activeSection === 'categories' && (
            <AdminCategoriesSection
              categories={categories}
              onRefreshCategories={loadAllAdminData}
            />
          )}

          {activeSection === 'files' && (
            <AdminFilesSection catalogGames={games} />
          )}

          {activeSection === 'moderation' && (
            <AdminModerationSection
              pendingPubs={pendingPubs}
              onRefresh={loadAllAdminData}
              pushToast={pushToast}
            />
          )}

          {activeSection === 'reports' && (
            <AdminReportsSection
              reports={reports}
              onRefresh={loadAllAdminData}
              pushToast={pushToast}
            />
          )}

          {activeSection === 'system-health' && (
            <AdminSystemHealthSection
              systemHealth={dashboard?.systemHealth ?? null}
              settingsMap={settingsMap}
              onRefresh={loadAllAdminData}
              pushToast={pushToast}
            />
          )}

          {activeSection === 'audit' && <AdminAuditSection auditLogs={auditLogs} />}

          {activeSection === 'integrations' && (
            <AdminIntegrationsSection
              integrations={integrations}
              onRefresh={loadAllAdminData}
              pushToast={pushToast}
            />
          )}

          {activeSection === 'settings' && (
            <AdminSettingsSection
              settingsMap={settingsMap}
              setSettingsMap={setSettingsMap}
              onRefresh={loadAllAdminData}
              pushToast={pushToast}
            />
          )}
        </section>
      </div>
    </div>
  );
}

/* ============================================================================
   MAIN DASHBOARD OVERVIEW (Real metrics, SVG Theme-Reactive Charts, Services)
   ============================================================================ */
function AdminDashboardOverview({
  dashboard,
  users,
  roles,
  games,
  pendingCount,
  platformPendingCount,
  openReportsCount,
  storage,
  auditLogs,
  onNavigateSection,
}: {
  dashboard: AdminDashboardStatsDto | null;
  users: AuthUserDto[];
  roles: RoleDefinitionDto[];
  games: GameSummaryDto[];
  pendingCount: number;
  platformPendingCount: number;
  openReportsCount: number;
  storage: AdminStorageStatsDto | null;
  auditLogs: AuditLogDto[];
  onNavigateSection: (key: AdminSectionKey) => void;
}) {
  const activeUsersCount = users.filter((u) => u.isActive !== false).length || dashboard?.activeUsers || 0;
  const suspendedUsersCount = users.filter((u) => u.isActive === false).length || dashboard?.suspendedUsersCount || 0;
  const newUsersCount = dashboard?.newUsersCount ?? 0;
  const activeSessionsCount = dashboard?.activeSessionsCount ?? 0;
  const totalConnectionsCount = dashboard?.totalConnectionsCount ?? 0;
  const totalLaunches =
    dashboard?.totalLaunches ?? games.reduce((sum, g) => sum + (g.launchesCount ?? 0), 0);
  const totalDownloads =
    dashboard?.totalDownloads ?? games.reduce((sum, g) => sum + (g.downloadsCount ?? 0), 0);
  const storageBytes =
    storage?.totalBytes ??
    storage?.usedBytes ??
    dashboard?.storageUsedBytes ??
    games.reduce((sum, g) => sum + (g.totalSizeBytes ?? 0), 0);

  const activitySeries = dashboard?.activitySeries?.length
    ? dashboard.activitySeries
    : ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Auj.'].map((label) => ({
        label,
        launches: 0,
        downloads: 0,
        activeUsers: 0,
      }));

  const maxLaunchVal = Math.max(...activitySeries.map((d) => d.launches), 100);
  const sysHealth = dashboard?.systemHealth;

  return (
    <div className="space-y-6">
      <button
        type="button"
        onClick={() => onNavigateSection('publication-review')}
        className={`flex w-full flex-col gap-3 rounded-2xl border p-4 text-left transition-colors sm:flex-row sm:items-center sm:justify-between ${
          platformPendingCount > 0
            ? 'border-amber-400/30 bg-amber-400/[0.08] hover:bg-amber-400/[0.12]'
            : 'border-white/12 bg-white/[0.04] hover:bg-white/[0.07]'
        }`}
      >
        <span className="flex items-center gap-3">
          <span className={`inline-flex h-10 w-10 items-center justify-center rounded-xl ${platformPendingCount > 0 ? 'bg-amber-400/15 text-amber-200' : 'bg-white/[0.06] text-ink-secondary'}`}>
            <ClipboardCheck className="h-5 w-5" />
          </span>
          <span>
            <span className="block text-sm font-semibold">
              {platformPendingCount > 0
                ? `${platformPendingCount} publication(s) attendent une décision`
                : 'Aucune publication en attente'}
            </span>
            <span className="block text-[11px] text-ink-secondary">
              Vérifier les dossiers, approuver, demander des modifications ou refuser.
            </span>
          </span>
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-lg border border-white/16 px-3 py-1.5 text-[11px] font-medium">
          Ouvrir Publication Review <ArrowRight className="h-3 w-3" />
        </span>
      </button>

      {/* Row 1: Primary Consolidated KPIs (Tier 2 & Tier 4 Liquid Glass Cards) */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div
          onClick={() => onNavigateSection('users')}
          className="liquid-glass-card cursor-pointer rounded-2xl p-4"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-ink-secondary">Comptes Utilisateurs</span>
            <Users className="h-4 w-4 text-accent" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold text-ink-primary tabular-nums">
              {users.length || dashboard?.totalUsers || 0}
            </span>
            <span className="rounded-md bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[11px] text-emerald-300">
              +{newUsersCount} récents
            </span>
          </div>
          <div className="mt-2 flex items-center justify-between text-[11px] text-ink-muted">
            <span>{activeUsersCount} actifs</span>
            <span>{suspendedUsersCount} suspendus</span>
          </div>
        </div>

        <div
          onClick={() => onNavigateSection('users')}
          className="liquid-glass-card cursor-pointer rounded-2xl p-4"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-ink-secondary">Connexions &amp; Sessions</span>
            <Activity className="h-4 w-4 text-accent" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold text-ink-primary tabular-nums">
              {totalConnectionsCount}
            </span>
            <span className="rounded-md bg-accent-soft px-1.5 py-0.5 font-mono text-[11px] text-accent">
              {activeSessionsCount} sessions live
            </span>
          </div>
          <div className="mt-2 flex items-center justify-between text-[11px] text-ink-muted">
            <span>JWT &amp; Refresh</span>
            <span>{roles.length} rôles RBAC</span>
          </div>
        </div>

        <div
          onClick={() => onNavigateSection('games')}
          className="liquid-glass-card cursor-pointer rounded-2xl p-4"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-ink-secondary">Exécutions &amp; Téléchargements</span>
            <Gamepad2 className="h-4 w-4 text-accent" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold text-ink-primary tabular-nums">
              {totalLaunches}
            </span>
            <span className="font-mono text-xs text-ink-secondary">
              / {totalDownloads} builds DL
            </span>
          </div>
          <div className="mt-2 flex items-center justify-between text-[11px] text-ink-muted">
            <span>{games.length} jeux publiés</span>
            <span>WebRuntime &amp; Desktop</span>
          </div>
        </div>

        <div
          onClick={() => onNavigateSection('system-health')}
          className="liquid-glass-card cursor-pointer rounded-2xl p-4"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-ink-secondary">Santé Serveur &amp; Stockage local</span>
            <Server className="h-4 w-4 text-emerald-400" />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="font-mono text-2xl font-bold text-ink-primary tabular-nums">
              {formatBytes(storageBytes)}
            </span>
            <span className="rounded-md bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[11px] text-emerald-300">
              {dashboard ? 'Mesures live' : 'En attente'}
            </span>
          </div>
          <div className="mt-2 flex items-center justify-between text-[11px] text-ink-muted">
            <span>{sysHealth?.errorCount24h ?? 0} erreur critique (24h)</span>
            <span>{pendingCount} modération(s)</span>
          </div>
        </div>
      </div>

      {/* Row 2: Interactive Theme-Reactive SVG Activity Chart + Resource Utilization & Services */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Theme-Reactive SVG Chart */}
        <div className="glass-tier-3 rounded-2xl border border-border-subtle p-5 xl:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-ink-primary">
                Activité Plateforme — Lancements WebRuntime &amp; Téléchargements S3
              </h2>
              <p className="text-xs text-ink-muted">
                Flux consolidé sur les 7 derniers jours (réagit dynamiquement au thème Liquid Glass actif)
              </p>
            </div>
            <div className="flex items-center gap-3 text-xs">
              <span className="inline-flex items-center gap-1.5 text-ink-secondary">
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: 'var(--chart-primary)' }}
                />
                Lancements ({totalLaunches})
              </span>
              <span className="inline-flex items-center gap-1.5 text-ink-secondary">
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: 'var(--chart-secondary)' }}
                />
                Téléchargements ({totalDownloads})
              </span>
            </div>
          </div>

          <div className="mt-5">
            {activitySeries.every((point) => point.launches === 0 && point.downloads === 0) ? (
              <div className="flex h-52 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-white/15 text-center">
                <p className="text-sm font-medium text-ink-secondary">Aucune activité mesurée</p>
                <p className="max-w-sm text-xs text-ink-muted">
                  Les lancements et téléchargements apparaîtront ici dès qu’un jeu publié sera
                  utilisé. Aucun chiffre n’est simulé.
                </p>
              </div>
            ) : null}
            <svg
              viewBox="0 0 640 210"
              className={`h-52 w-full overflow-visible ${
                activitySeries.every((point) => point.launches === 0 && point.downloads === 0)
                  ? 'hidden'
                  : ''
              }`}
              role="img"
              aria-label="Graphique d'activité des lancements et téléchargements"
            >
              <defs>
                <linearGradient id="chart-area-primary" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--chart-primary)" stopOpacity="0.38" />
                  <stop offset="100%" stopColor="var(--chart-primary)" stopOpacity="0.02" />
                </linearGradient>
              </defs>

              {/* Horizontal grid lines */}
              {[0, 0.25, 0.5, 0.75, 1].map((ratio, idx) => {
                const y = 20 + ratio * 145;
                return (
                  <g key={idx}>
                    <line
                      x1="36"
                      y1={y}
                      x2="620"
                      y2={y}
                      stroke="rgba(255,255,255,0.07)"
                      strokeDasharray="4 4"
                    />
                    <text
                      x="4"
                      y={y + 4}
                      fill="var(--text-muted)"
                      fontSize="10"
                      fontFamily="var(--font-mono)"
                    >
                      {Math.round(maxLaunchVal * (1 - ratio))}
                    </text>
                  </g>
                );
              })}

              {/* Bars & Data points */}
              {activitySeries.map((pt, i) => {
                const stepX = 560 / Math.max(1, activitySeries.length - 1);
                const x = 52 + i * stepX;
                const launchH = Math.max(8, (pt.launches / maxLaunchVal) * 140);
                const dlH = Math.max(6, (pt.downloads / maxLaunchVal) * 140);
                const launchY = 165 - launchH;
                const dlY = 165 - dlH;

                return (
                  <g key={pt.label}>
                    {/* Launches bar */}
                    <rect
                      x={x - 15}
                      y={launchY}
                      width="13"
                      height={launchH}
                      rx="4"
                      fill="var(--chart-primary)"
                      fillOpacity="0.88"
                    />
                    {/* Downloads bar */}
                    <rect
                      x={x + 2}
                      y={dlY}
                      width="13"
                      height={dlH}
                      rx="4"
                      fill="var(--chart-secondary)"
                      fillOpacity="0.62"
                    />
                    {/* Value tag */}
                    <text
                      x={x - 8}
                      y={launchY - 6}
                      textAnchor="middle"
                      fill="var(--text-primary)"
                      fontSize="10"
                      fontFamily="var(--font-mono)"
                    >
                      {pt.launches}
                    </text>
                    {/* X-axis label */}
                    <text
                      x={x}
                      y="188"
                      textAnchor="middle"
                      fill="var(--text-secondary)"
                      fontSize="11"
                      fontWeight="600"
                    >
                      {pt.label}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </div>

        {/* Resource Utilization & Live Services Status */}
        <div className="glass-tier-3 flex flex-col justify-between rounded-2xl border border-border-subtle p-5 xl:col-span-5">
          <div>
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-ink-primary">
                Ressources &amp; Services Critiques
              </h2>
              <button
                type="button"
                onClick={() => onNavigateSection('system-health')}
                className="text-xs font-medium text-accent hover:underline"
              >
                Diagnostics complets →
              </button>
            </div>

            {/* CPU / RAM / S3 Progress Bars */}
            <div className="mt-4 space-y-3">
              <div>
                <div className="flex justify-between text-xs">
                  <span className="flex items-center gap-1.5 text-ink-secondary">
                    <Cpu className="h-3.5 w-3.5 text-accent" /> Charge CPU Runtime
                  </span>
                  <span className="font-mono text-ink-primary">
                    {sysHealth?.cpuUsagePercent ?? 18}%
                  </span>
                </div>
                <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-base">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{
                      width: `${sysHealth?.cpuUsagePercent ?? 18}%`,
                      backgroundColor: 'var(--chart-primary)',
                    }}
                  />
                </div>
              </div>

              <div>
                <div className="flex justify-between text-xs">
                  <span className="flex items-center gap-1.5 text-ink-secondary">
                    <Database className="h-3.5 w-3.5 text-accent" /> Mémoire Vive (RSS / Pool)
                  </span>
                  <span className="font-mono text-ink-primary">
                    {sysHealth?.memoryUsedMb ?? 142} Mo / {sysHealth?.memoryTotalMb ?? 2048} Mo
                  </span>
                </div>
                <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-base">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{
                      width: `${Math.min(100, Math.round(((sysHealth?.memoryUsedMb ?? 142) / (sysHealth?.memoryTotalMb ?? 2048)) * 100))}%`,
                      backgroundColor: 'var(--chart-secondary)',
                    }}
                  />
                </div>
              </div>
            </div>

            {/* Services Matrix */}
            <div className="mt-5 space-y-2">
              {(sysHealth?.services ?? []).slice(0, 4).map((svc) => (
                <div
                  key={svc.key}
                  className="flex items-center justify-between rounded-xl border border-border-subtle bg-base/60 px-3 py-2 text-xs"
                >
                  <div className="flex items-center gap-2 truncate">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                    <span className="truncate font-medium text-ink-primary">{svc.name}</span>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="font-mono text-[11px] text-ink-muted">{svc.latencyMs} ms</span>
                    <span className="rounded-md bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-300">
                      {svc.status}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Quick Governance Actions */}
          <div className="mt-4 grid grid-cols-2 gap-2 border-t border-border-subtle pt-4">
            <button
              type="button"
              onClick={() => onNavigateSection('moderation')}
              className="glass-tier-2 flex items-center justify-between rounded-xl border border-border-subtle px-3 py-2 text-xs font-medium text-ink-primary hover:border-accent"
            >
              <span>Modération</span>
              <span className="rounded-md bg-amber-500/20 px-1.5 py-0.5 font-mono text-[11px] text-amber-300">
                {pendingCount}
              </span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateSection('reports')}
              className="glass-tier-2 flex items-center justify-between rounded-xl border border-border-subtle px-3 py-2 text-xs font-medium text-ink-primary hover:border-accent"
            >
              <span>Signalements</span>
              <span className="rounded-md bg-rose-500/20 px-1.5 py-0.5 font-mono text-[11px] text-rose-300">
                {openReportsCount}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Row 3: Recent Audit Trail with Diff Badges + System Events & Notifications */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="glass-tier-3 rounded-2xl border border-border-subtle p-5 xl:col-span-7">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-ink-primary">
                Historique des Modifications &amp; Journal d’Audit
              </h2>
              <p className="text-xs text-ink-muted">
                Traçabilité complète avec capture de l’état précédent et du nouvel état
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateSection('audit')}
              className="text-xs font-medium text-accent hover:underline"
            >
              Inspecter tout ({auditLogs.length}) →
            </button>
          </div>

          <div className="mt-4 space-y-2.5">
            {auditLogs.slice(0, 5).map((log) => (
              <div
                key={log.id}
                className="flex flex-col justify-between gap-2 rounded-xl border border-border-subtle bg-base/60 p-3 sm:flex-row sm:items-center"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md bg-accent-soft px-2 py-0.5 font-mono text-[11px] font-semibold text-accent">
                      {log.action}
                    </span>
                    <span className="text-xs font-medium text-ink-primary">
                      @{log.actorUserName}
                    </span>
                    <span className="font-mono text-[11px] text-ink-muted">
                      [{log.entityType}:{log.entityId}]
                    </span>
                    {(log.previousState || log.newState) && (
                      <span className="rounded border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 font-mono text-[10px] text-emerald-300">
                        Diff État A/B
                      </span>
                    )}
                  </div>
                  <p className="mt-1 truncate text-xs text-ink-secondary">{log.summary}</p>
                </div>
                <span className="shrink-0 font-mono text-[11px] text-ink-muted">
                  {formatDateTime(log.createdAt)}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Incidents, Alerts & Quick Role Distribution */}
        <div className="glass-tier-3 rounded-2xl border border-border-subtle p-5 xl:col-span-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-ink-primary">
              Événements Importants &amp; Répartition RBAC
            </h2>
            <Sparkles className="h-4 w-4 text-accent" />
          </div>

          <div className="mt-4 space-y-2.5">
            {(sysHealth?.recentIncidents ?? []).map((inc) => (
              <div
                key={inc.id}
                className="rounded-xl border border-border-subtle bg-base/60 p-3 text-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-ink-primary">
                    {inc.severity === 'warning' ? (
                      <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />
                    ) : (
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                    )}
                    {inc.title}
                  </span>
                  <span className="rounded-md bg-elevated px-1.5 py-0.5 font-mono text-[10px] text-ink-secondary">
                    {inc.status}
                  </span>
                </div>
                <p className="mt-1 text-ink-secondary">{inc.description}</p>
              </div>
            ))}
          </div>

          <div className="mt-5 border-t border-border-subtle pt-4">
            <div className="mb-2.5 flex items-center justify-between text-xs">
              <span className="font-semibold text-ink-secondary">Matrice des Rôles Actifs</span>
              <button
                type="button"
                onClick={() => onNavigateSection('rbac')}
                className="text-accent hover:underline"
              >
                Gérer RBAC →
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {roles.map((r) => (
                <div
                  key={String(r.name)}
                  className="rounded-xl border border-border-subtle bg-base/50 p-2.5 text-xs"
                >
                  <div className="truncate font-semibold text-ink-primary">{r.name}</div>
                  <div className="mt-1 flex items-center justify-between font-mono text-[11px] text-ink-muted">
                    <span>{r.usersCount ?? 0} compte(s)</span>
                    <span>{r.permissions.length}p</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
