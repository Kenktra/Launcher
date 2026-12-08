import { useMemo, useState } from 'react';
import {
  Activity,
  CheckCircle2,
  Edit3,
  Eye,
  KeyRound,
  Lock,
  Plus,
  RefreshCw,
  Search,
  Shield,
  Trash2,
  UserCheck,
  UserPlus,
  UserX,
  Users,
  X,
} from 'lucide-react';
import type {
  AuthUserDto,
  GameSummaryDto,
  UserActivityInspectorDto,
} from '@shared/contracts';
import type { UserRoleName } from '@shared/types';
import {
  adminApi,
  rbacApi,
  type PermissionDefinitionDto,
  type RoleDefinitionDto,
} from '@/api/endpoints';
import { formatDate, formatDateTime } from '@/config/env';
import { AdminUserInspectorModal } from '@/components/admin/AdminUserInspectorModal';

const ROLE_OPTIONS: UserRoleName[] = [
  'Visitor',
  'Member',
  'Developer',
  'Moderator',
  'Administrator',
  'SuperAdmin',
];

const ADMIN_SECTION_LABELS: Array<{ key: string; label: string }> = [
  { key: 'dashboard', label: 'Centre de Contrôle' },
  { key: 'users', label: 'Utilisateurs & Sessions' },
  { key: 'rbac', label: 'Rôles & Permissions RBAC' },
  { key: 'games', label: 'Jeux & Catalogue' },
  { key: 'system-health', label: 'Système, Santé & Backups' },
  { key: 'audit', label: 'Logs d’Audit & Diffs' },
  { key: 'settings', label: 'Configuration Globale' },
];

export function AdminUsersSection({
  users,
  roles,
  permissions,
  games,
  onRefresh,
  pushToast,
}: {
  users: AuthUserDto[];
  roles: RoleDefinitionDto[];
  permissions: PermissionDefinitionDto[];
  games: GameSummaryDto[];
  onRefresh: () => Promise<void>;
  pushToast: (t: {
    type: 'success' | 'error' | 'info' | 'warning';
    title: string;
    message?: string;
  }) => void;
}) {
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'SUSPENDED'>('ALL');
  const [showCreateModal, setShowCreateModal] = useState(false);

  // Create user form state
  const [newUserName, setNewUserName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newDisplayName, setNewDisplayName] = useState('');
  const [newBio, setNewBio] = useState('');
  const [newTempPassword, setNewTempPassword] = useState('');
  const [newRole, setNewRole] = useState<string>('Member');
  const [allowedGameIds, setAllowedGameIds] = useState<string[]>([]);
  const [generatedPasswordBanner, setGeneratedPasswordBanner] = useState<{
    userName: string;
    password: string;
  } | null>(null);

  // Edit user modal state
  const [editingUser, setEditingUser] = useState<AuthUserDto | null>(null);
  const [editDisplayName, setEditDisplayName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editBio, setEditBio] = useState('');
  const [editRole, setEditRole] = useState<string>('Member');
  const [editActive, setEditActive] = useState(true);

  // Delete confirmation modal state
  const [deletingUser, setDeletingUser] = useState<AuthUserDto | null>(null);

  // Individual permissions editor modal
  const [selectedUserForPerms, setSelectedUserForPerms] = useState<AuthUserDto | null>(null);
  const [userPermsDraft, setUserPermsDraft] = useState<string[]>([]);

  // User Activity & Sessions Inspector modal
  const [activityInspector, setActivityInspector] = useState<UserActivityInspectorDto | null>(null);
  const [loadingActivityFor, setLoadingActivityFor] = useState<string | null>(null);
  const [inspectingUser, setInspectingUser] = useState<AuthUserDto | null>(null);

  const availableRoleNames = useMemo(() => {
    const names = new Set<string>(ROLE_OPTIONS);
    for (const r of roles) {
      if (r.name) names.add(String(r.name));
    }
    return Array.from(names);
  }, [roles]);

  const filteredUsers = useMemo(() => {
    return users.filter((u) => {
      const q = search.trim().toLowerCase();
      const matchSearch =
        !q ||
        u.userName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.displayName.toLowerCase().includes(q);
      const matchRole =
        roleFilter === 'ALL' || u.roles.includes(roleFilter as UserRoleName);
      const isUserActive = u.isActive !== false;
      const matchStatus =
        statusFilter === 'ALL' ||
        (statusFilter === 'ACTIVE' && isUserActive) ||
        (statusFilter === 'SUSPENDED' && !isUserActive);
      return matchSearch && matchRole && matchStatus;
    });
  }, [users, search, roleFilter, statusFilter]);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUserName.trim() || !newEmail.trim()) return;
    try {
      const res = await adminApi.createUser({
        userName: newUserName.trim(),
        email: newEmail.trim(),
        displayName: newDisplayName.trim() || newUserName.trim(),
        bio: newBio.trim() || undefined,
        temporaryPassword: newTempPassword.trim() || undefined,
        role: newRole,
        allowedGameIds: allowedGameIds.length > 0 ? allowedGameIds : undefined,
        isActive: true,
      });
      if (res?.generatedTemporaryPassword) {
        setGeneratedPasswordBanner({
          userName: newUserName.trim(),
          password: res.generatedTemporaryPassword,
        });
      }
      pushToast({
        type: 'success',
        title: 'Utilisateur créé',
        message: `Le compte @${newUserName} (${newRole}) est actif.`,
      });
      setNewUserName('');
      setNewEmail('');
      setNewDisplayName('');
      setNewBio('');
      setNewTempPassword('');
      setAllowedGameIds([]);
      setShowCreateModal(false);
      await onRefresh();
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Échec de création',
        message: err instanceof Error ? err.message : 'Erreur serveur',
      });
    }
  };

  const openEditUserModal = (u: AuthUserDto) => {
    setEditingUser(u);
    setEditDisplayName(u.displayName || u.userName);
    setEditEmail(u.email);
    setEditBio(u.bio || '');
    setEditRole(u.roles[0] ?? 'Member');
    setEditActive(u.isActive !== false);
  };

  const handleSaveEditUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    try {
      await adminApi.updateUser(editingUser.id, {
        displayName: editDisplayName.trim(),
        email: editEmail.trim(),
        bio: editBio.trim() || null,
        role: editRole,
        roles: [editRole],
        isActive: editActive,
      });
      pushToast({
        type: 'success',
        title: 'Fiche utilisateur mise à jour',
        message: `Les modifications sur @${editingUser.userName} ont été enregistrées.`,
      });
      setEditingUser(null);
      await onRefresh();
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Modification refusée',
        message: err instanceof Error ? err.message : 'Erreur serveur',
      });
    }
  };

  const handleConfirmDeleteUser = async () => {
    if (!deletingUser) return;
    try {
      await adminApi.deleteUser(deletingUser.id);
      pushToast({
        type: 'info',
        title: 'Compte supprimé',
        message: `L'utilisateur @${deletingUser.userName} a été retiré de la plateforme.`,
      });
      setDeletingUser(null);
      await onRefresh();
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Suppression impossible',
        message: err instanceof Error ? err.message : 'Protection SuperAdmin active',
      });
    }
  };

  const handleToggleUserStatus = async (u: AuthUserDto) => {
    const nextActive = !(u.isActive ?? true);
    try {
      await adminApi.setUserStatus(u.id, nextActive);
      pushToast({
        type: 'info',
        title: nextActive ? 'Compte réactivé' : 'Compte suspendu',
        message: `@${u.userName} est désormais ${nextActive ? 'actif' : 'suspendu'}.`,
      });
      await onRefresh();
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Action bloquée',
        message: err instanceof Error ? err.message : 'Protection SuperAdmin active',
      });
    }
  };

  const handleChangeRole = async (u: AuthUserDto, role: string) => {
    try {
      await adminApi.setUserRole(u.id, role);
      pushToast({
        type: 'success',
        title: 'Rôle mis à jour',
        message: `@${u.userName} dispose désormais du rôle ${role}.`,
      });
      await onRefresh();
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Changement de rôle refusé',
        message: err instanceof Error ? err.message : 'Protection SuperAdmin active',
      });
    }
  };

  const handleResetAccess = async (u: AuthUserDto) => {
    try {
      const res = await adminApi.resetUserAccess(u.id);
      if (res?.temporaryPassword) {
        setGeneratedPasswordBanner({
          userName: u.userName,
          password: res.temporaryPassword,
        });
      }
      pushToast({
        type: 'success',
        title: 'Accès réinitialisés',
        message: `Un mot de passe temporaire a été généré pour @${u.userName}.`,
      });
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Échec de réinitialisation',
        message: err instanceof Error ? err.message : 'Erreur serveur',
      });
    }
  };

  const handleInspectActivity = async (u: AuthUserDto) => {
    setLoadingActivityFor(u.id);
    try {
      const data = await adminApi.getUserActivity(u.id);
      setActivityInspector(data);
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Inspection indisponible',
        message: err instanceof Error ? err.message : 'Erreur serveur',
      });
    } finally {
      setLoadingActivityFor(null);
    }
  };

  const handleSaveUserPermissions = async () => {
    if (!selectedUserForPerms) return;
    try {
      await rbacApi.assignUserPermissions(selectedUserForPerms.id, userPermsDraft);
      pushToast({
        type: 'success',
        title: 'Permissions individuelles enregistrées',
        message: `${userPermsDraft.length} permissions appliquées à @${selectedUserForPerms.userName}.`,
      });
      setSelectedUserForPerms(null);
      await onRefresh();
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Erreur RBAC',
        message: err instanceof Error ? err.message : 'Erreur serveur',
      });
    }
  };

  return (
    <div className="space-y-5">
      {/* Header & Primary Action */}
      <div className="glass-tier-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border-subtle p-5">
        <div>
          <h2 className="text-base font-semibold text-ink-primary">
            Gestion des Utilisateurs, Rôles &amp; Sessions ({users.length})
          </h2>
          <p className="text-xs text-ink-secondary">
            Création, édition complète, suspension, attribution des rôles RBAC, inspection des
            sessions actives et protection anti-verrouillage SuperAdmin.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreateModal(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-xs font-semibold text-accent-contrast hover:bg-accent-hover"
        >
          <UserPlus className="h-4 w-4" />
          Ajouter un utilisateur
        </button>
      </div>

      {generatedPasswordBanner && (
        <div className="glass-tier-4 flex items-center justify-between rounded-2xl p-4 text-xs">
          <div>
            <span className="font-semibold text-ink-primary">
              Mot de passe temporaire généré pour @{generatedPasswordBanner.userName} :{' '}
            </span>
            <code className="ml-2 rounded-lg bg-black/40 px-2.5 py-1 font-mono text-sm font-bold text-accent">
              {generatedPasswordBanner.password}
            </code>
          </div>
          <button
            type="button"
            onClick={() => setGeneratedPasswordBanner(null)}
            className="text-ink-secondary hover:text-ink-primary"
          >
            Fermer
          </button>
        </div>
      )}

      {/* Search & Multi-Filters Bar */}
      <div className="glass-tier-2 flex flex-col gap-3 rounded-2xl border border-border-subtle p-4 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-ink-muted" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Rechercher par pseudo (@user), nom affiché ou adresse e-mail..."
            aria-label="Rechercher un utilisateur"
            className="w-full rounded-xl py-2 pr-4 pl-10 text-xs text-ink-primary placeholder:text-ink-muted"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            aria-label="Filtrer par rôle"
            className="rounded-xl px-3 py-2 text-xs text-ink-primary"
          >
            <option value="ALL">Tous les rôles</option>
            {availableRoleNames.map((r) => (
              <option key={r} value={r}>
                Rôle : {r}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'ALL' | 'ACTIVE' | 'SUSPENDED')}
            aria-label="Filtrer par statut"
            className="rounded-xl px-3 py-2 text-xs text-ink-primary"
          >
            <option value="ALL">Tous les statuts</option>
            <option value="ACTIVE">Comptes actifs</option>
            <option value="SUSPENDED">Comptes suspendus</option>
          </select>
        </div>
      </div>

      {/* Responsive Users Table (Desktop) + Cards (Mobile) */}
      <div className="glass-tier-3 overflow-hidden rounded-2xl border border-border-subtle">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-border-subtle bg-base/70 text-[11px] tracking-wider text-ink-muted uppercase">
              <tr>
                <th className="px-4 py-3.5">Utilisateur</th>
                <th className="px-4 py-3.5">Rôle Principal</th>
                <th className="px-4 py-3.5">Permissions</th>
                <th className="px-4 py-3.5">Statut</th>
                <th className="px-4 py-3.5">Création</th>
                <th className="px-4 py-3.5 text-right">Actions de Gouvernance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {filteredUsers.map((u) => {
                const isActive = u.isActive !== false;
                const primaryRole = u.roles[0] ?? 'Member';
                const isProtectedSuperAdmin =
                  u.userName === 'Kenktra_7003' || u.roles.includes('SuperAdmin');

                return (
                  <tr key={u.id} className="transition-colors hover:bg-elevated/40">
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-2">
                        <div className="font-semibold text-ink-primary">{u.displayName}</div>
                        {isProtectedSuperAdmin && (
                          <span
                            title="Protection anti-blocage SuperAdmin active"
                            className="inline-flex items-center gap-1 rounded-md border border-accent/40 bg-accent-soft px-1.5 py-0.5 font-mono text-[10px] font-semibold text-accent"
                          >
                            <Shield className="h-3 w-3" /> Protégé
                          </span>
                        )}
                      </div>
                      <div className="font-mono text-[11px] text-ink-muted">
                        @{u.userName} · {u.email}
                      </div>
                    </td>

                    <td className="px-4 py-3.5">
                      <select
                        value={primaryRole}
                        disabled={isProtectedSuperAdmin}
                        onChange={(e) => void handleChangeRole(u, e.target.value)}
                        aria-label={`Rôle de ${u.userName}`}
                        className="rounded-lg px-2.5 py-1.5 font-mono text-xs text-ink-primary disabled:opacity-60"
                      >
                        {availableRoleNames.map((r) => (
                          <option key={r} value={r}>
                            {r}
                          </option>
                        ))}
                      </select>
                    </td>

                    <td className="px-4 py-3.5">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedUserForPerms(u);
                          setUserPermsDraft(u.permissions ?? []);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-border-subtle bg-elevated px-2.5 py-1 font-mono text-[11px] text-ink-secondary hover:border-accent hover:text-ink-primary"
                      >
                        <KeyRound className="h-3 w-3 text-accent" />
                        {(u.permissions ?? []).length} permissions
                      </button>
                    </td>

                    <td className="px-4 py-3.5">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 font-mono text-[11px] ${
                          isActive
                            ? 'bg-emerald-500/15 text-emerald-300'
                            : 'bg-rose-500/15 text-rose-300'
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            isActive ? 'bg-emerald-400' : 'bg-rose-400'
                          }`}
                        />
                        {isActive ? 'Actif' : 'Suspendu'}
                      </span>
                    </td>

                    <td className="px-4 py-3.5 font-mono text-[11px] text-ink-muted">
                      {formatDate(u.createdAt)}
                    </td>

                    <td className="px-4 py-3.5 text-right">
                      <div className="inline-flex flex-wrap justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setInspectingUser(u)}
                          title="Ouvrir la fiche complète : bibliothèque, stats, studios et droits effectifs"
                          className="inline-flex items-center gap-1 rounded-lg border border-border-subtle bg-elevated px-2.5 py-1 text-[11px] font-medium text-ink-secondary hover:border-accent hover:text-ink-primary"
                        >
                          <Eye className="h-3 w-3 text-accent" />
                          Fiche
                        </button>

                        <button
                          type="button"
                          onClick={() => void handleInspectActivity(u)}
                          disabled={loadingActivityFor === u.id}
                          title="Inspecter l'historique d'activité et les sessions"
                          className="inline-flex items-center gap-1 rounded-lg border border-border-subtle bg-elevated px-2.5 py-1 text-[11px] font-medium text-ink-secondary hover:border-accent hover:text-ink-primary"
                        >
                          <Activity className="h-3 w-3 text-accent" />
                          Activité
                        </button>

                        <button
                          type="button"
                          onClick={() => openEditUserModal(u)}
                          title="Modifier les informations de l'utilisateur"
                          className="inline-flex items-center gap-1 rounded-lg border border-border-subtle bg-elevated px-2.5 py-1 text-[11px] font-medium text-ink-secondary hover:border-accent hover:text-ink-primary"
                        >
                          <Edit3 className="h-3 w-3" />
                          Éditer
                        </button>

                        <button
                          type="button"
                          onClick={() => void handleResetAccess(u)}
                          title="Réinitialiser le mot de passe"
                          className="inline-flex items-center gap-1 rounded-lg border border-border-subtle bg-elevated px-2.5 py-1 text-[11px] font-medium text-ink-secondary hover:border-accent hover:text-ink-primary"
                        >
                          <RefreshCw className="h-3 w-3" />
                          Reset MDP
                        </button>

                        <button
                          type="button"
                          disabled={isProtectedSuperAdmin}
                          onClick={() => void handleToggleUserStatus(u)}
                          className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-medium ${
                            isActive
                              ? 'border border-amber-500/30 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20'
                              : 'border border-emerald-500/30 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20'
                          } disabled:opacity-35`}
                        >
                          {isActive ? (
                            <>
                              <UserX className="h-3 w-3" /> Suspendre
                            </>
                          ) : (
                            <>
                              <UserCheck className="h-3 w-3" /> Réactiver
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          disabled={isProtectedSuperAdmin}
                          onClick={() => setDeletingUser(u)}
                          title={
                            isProtectedSuperAdmin
                              ? 'Compte SuperAdmin protégé contre la suppression'
                              : 'Supprimer ce compte'
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2 py-1 text-[11px] font-medium text-rose-300 hover:bg-rose-500/20 disabled:opacity-35"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal 1: Create User */}
      {showCreateModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Créer un compte utilisateur"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
        >
          <form
            onSubmit={handleCreateUser}
            className="glass-tier-3 w-full max-w-lg space-y-4 rounded-2xl border border-border-strong p-6"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-ink-primary">
                Créer un compte utilisateur
              </h3>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="rounded-lg p-1 text-ink-muted hover:text-ink-primary"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-ink-secondary">
                  Nom d’utilisateur (@pseudo) *
                </label>
                <input
                  type="text"
                  required
                  value={newUserName}
                  onChange={(e) => setNewUserName(e.target.value)}
                  placeholder="ex: studio_zenith"
                  className="w-full rounded-xl px-3 py-2 text-xs text-ink-primary"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-ink-secondary">
                  Nom d’affichage
                </label>
                <input
                  type="text"
                  value={newDisplayName}
                  onChange={(e) => setNewDisplayName(e.target.value)}
                  placeholder="ex: Studio Zenith"
                  className="w-full rounded-xl px-3 py-2 text-xs text-ink-primary"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-ink-secondary">
                  Adresse e-mail *
                </label>
                <input
                  type="email"
                  required
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="contact@zenith.local"
                  className="w-full rounded-xl px-3 py-2 text-xs text-ink-primary"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-ink-secondary">
                  Rôle RBAC initial
                </label>
                <select
                  value={newRole}
                  onChange={(e) => setNewRole(e.target.value)}
                  className="w-full rounded-xl px-3 py-2 text-xs text-ink-primary"
                >
                  {availableRoleNames.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-ink-secondary">
                  Mot de passe temporaire (auto-généré si laissé vide)
                </label>
                <input
                  type="text"
                  value={newTempPassword}
                  onChange={(e) => setNewTempPassword(e.target.value)}
                  placeholder="Laisser vide pour génération sécurisée"
                  className="w-full rounded-xl px-3 py-2 font-mono text-xs text-ink-primary"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-ink-secondary">
                  Biographie / Notes administratives
                </label>
                <input
                  type="text"
                  value={newBio}
                  onChange={(e) => setNewBio(e.target.value)}
                  placeholder="Développeur partenaire / Modérateur..."
                  className="w-full rounded-xl px-3 py-2 text-xs text-ink-primary"
                />
              </div>
            </div>

            <div>
              <div className="mb-1.5 text-xs font-medium text-ink-secondary">
                Accès jeux autorisés (optionnel — tous les jeux publics par défaut)
              </div>
              <div className="grid max-h-32 grid-cols-2 gap-1.5 overflow-y-auto rounded-xl border border-border-subtle bg-base/70 p-2.5">
                {games.map((g) => {
                  const checked = allowedGameIds.includes(g.id);
                  return (
                    <label
                      key={g.id}
                      className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1 text-xs text-ink-secondary hover:bg-elevated"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setAllowedGameIds((prev) =>
                            checked ? prev.filter((id) => id !== g.id) : [...prev, g.id],
                          )
                        }
                      />
                      <span className="truncate">{g.title}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="rounded-xl border border-border-subtle bg-elevated px-4 py-2 text-xs font-medium text-ink-secondary"
              >
                Annuler
              </button>
              <button
                type="submit"
                className="rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-accent-contrast"
              >
                Créer le compte
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal 2: Edit User Info */}
      {editingUser && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Modifier l'utilisateur"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
        >
          <form
            onSubmit={handleSaveEditUser}
            className="glass-tier-3 w-full max-w-lg space-y-4 rounded-2xl border border-border-strong p-6"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-ink-primary">
                  Modifier @{editingUser.userName}
                </h3>
                <p className="text-xs text-ink-secondary">
                  Édition directe des informations, du rôle et du statut du compte.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="rounded-lg p-1 text-ink-muted hover:text-ink-primary"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-medium text-ink-secondary">
                  Nom d’affichage *
                </label>
                <input
                  type="text"
                  required
                  value={editDisplayName}
                  onChange={(e) => setEditDisplayName(e.target.value)}
                  className="w-full rounded-xl px-3 py-2 text-xs text-ink-primary"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-ink-secondary">
                  Adresse e-mail *
                </label>
                <input
                  type="email"
                  required
                  value={editEmail}
                  onChange={(e) => setEditEmail(e.target.value)}
                  className="w-full rounded-xl px-3 py-2 text-xs text-ink-primary"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-ink-secondary">
                  Rôle RBAC
                </label>
                <select
                  value={editRole}
                  disabled={editingUser.userName === 'Kenktra_7003'}
                  onChange={(e) => setEditRole(e.target.value)}
                  className="w-full rounded-xl px-3 py-2 text-xs text-ink-primary disabled:opacity-50"
                >
                  {availableRoleNames.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-ink-secondary">
                  Statut du compte
                </label>
                <select
                  value={editActive ? 'active' : 'suspended'}
                  disabled={editingUser.userName === 'Kenktra_7003'}
                  onChange={(e) => setEditActive(e.target.value === 'active')}
                  className="w-full rounded-xl px-3 py-2 text-xs text-ink-primary disabled:opacity-50"
                >
                  <option value="active">Actif (Autorisé)</option>
                  <option value="suspended">Suspendu (Verrouillé)</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs font-medium text-ink-secondary">
                  Biographie / Description
                </label>
                <textarea
                  rows={2}
                  value={editBio}
                  onChange={(e) => setEditBio(e.target.value)}
                  className="w-full rounded-xl px-3 py-2 text-xs text-ink-primary"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="rounded-xl border border-border-subtle bg-elevated px-4 py-2 text-xs font-medium text-ink-secondary"
              >
                Annuler
              </button>
              <button
                type="submit"
                className="rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-accent-contrast"
              >
                Enregistrer les modifications
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Modal 3: Delete User Confirmation */}
      {deletingUser && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Confirmer la suppression de l'utilisateur"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
        >
          <div className="glass-tier-3 w-full max-w-md space-y-4 rounded-2xl border border-rose-500/40 p-6">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-500/15 text-rose-400">
                <Trash2 className="h-5 w-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-ink-primary">
                  Supprimer @{deletingUser.userName} ?
                </h3>
                <p className="text-xs text-ink-secondary">{deletingUser.email}</p>
              </div>
            </div>
            <p className="text-xs leading-relaxed text-ink-secondary">
              Cette action supprimera le compte utilisateur et révoquera ses sessions actives. Une
              entrée critique sera consignée dans le journal d’audit avec l’état complet avant
              suppression.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeletingUser(null)}
                className="rounded-xl border border-border-subtle bg-elevated px-4 py-2 text-xs font-medium text-ink-secondary"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmDeleteUser()}
                className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-500"
              >
                Confirmer la suppression
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal 4: User Individual Permissions Editor */}
      {selectedUserForPerms && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Permissions individuelles"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
        >
          <div className="glass-tier-3 w-full max-w-lg space-y-4 rounded-2xl border border-border-strong p-6">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-ink-primary">
                  Permissions RBAC — @{selectedUserForPerms.userName}
                </h3>
                <p className="text-xs text-ink-secondary">
                  Activez ou révoquez les permissions fines associées à ce compte.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedUserForPerms(null)}
                className="rounded-lg p-1 text-ink-muted hover:text-ink-primary"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid max-h-72 grid-cols-1 gap-2 overflow-y-auto sm:grid-cols-2">
              {permissions.map((perm) => {
                const checked = userPermsDraft.includes(perm.key);
                return (
                  <label
                    key={perm.key}
                    className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-2.5 text-xs transition-colors ${
                      checked
                        ? 'border-accent/40 bg-accent-soft text-ink-primary'
                        : 'border-border-subtle bg-base/60 text-ink-secondary'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setUserPermsDraft((prev) =>
                          checked ? prev.filter((k) => k !== perm.key) : [...prev, perm.key],
                        )
                      }
                      className="mt-0.5"
                    />
                    <div>
                      <div className="font-mono text-[11px] font-semibold">{perm.key}</div>
                      <div className="text-[11px] text-ink-muted">
                        {perm.description || perm.name}
                      </div>
                    </div>
                  </label>
                );
              })}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setSelectedUserForPerms(null)}
                className="rounded-xl border border-border-subtle bg-elevated px-4 py-2 text-xs font-medium text-ink-secondary"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={() => void handleSaveUserPermissions()}
                className="rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-accent-contrast"
              >
                Enregistrer les permissions
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal 5: User Activity History & Active Sessions Inspector */}
      {activityInspector && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Inspecteur d'activité et de sessions utilisateur"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
        >
          <div className="glass-tier-3 w-full max-w-2xl space-y-4 rounded-2xl border border-border-strong p-6">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-ink-primary">
                  Activité &amp; Sessions — {activityInspector.displayName} (@
                  {activityInspector.userName})
                </h3>
                <p className="text-xs text-ink-secondary">
                  Dernière connexion : {formatDateTime(activityInspector.lastLoginAt)} · Total
                  connexions : {activityInspector.totalConnectionsCount}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActivityInspector(null)}
                className="rounded-lg p-1 text-ink-muted hover:text-ink-primary"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div>
              <h4 className="mb-2 text-xs font-semibold tracking-wider text-ink-muted uppercase">
                Sessions Actives ({activityInspector.activeSessions.length})
              </h4>
              <div className="space-y-2">
                {activityInspector.activeSessions.map((sess) => (
                  <div
                    key={sess.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border-subtle bg-base/70 p-3 text-xs"
                  >
                    <div>
                      <div className="font-semibold text-ink-primary">{sess.deviceName}</div>
                      <div className="font-mono text-[11px] text-ink-muted">
                        {sess.platform} · IP {sess.ipAddress} · Vue {formatDateTime(sess.lastSeenAt)}
                      </div>
                    </div>
                    <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-300">
                      Session Active
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <h4 className="mb-2 text-xs font-semibold tracking-wider text-ink-muted uppercase">
                Historique d’Audit Associé ({activityInspector.recentAuditEvents.length})
              </h4>
              <div className="max-h-56 space-y-2 overflow-y-auto">
                {activityInspector.recentAuditEvents.length === 0 ? (
                  <p className="text-xs text-ink-muted">Aucun événement récent pour ce compte.</p>
                ) : (
                  activityInspector.recentAuditEvents.map((ev) => (
                    <div
                      key={ev.id}
                      className="rounded-xl border border-border-subtle bg-base/60 p-2.5 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-[11px] font-semibold text-accent">
                          {ev.action}
                        </span>
                        <span className="font-mono text-[10px] text-ink-muted">
                          {formatDateTime(ev.createdAt)}
                        </span>
                      </div>
                      <p className="mt-1 text-ink-secondary">{ev.summary}</p>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setActivityInspector(null)}
                className="rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-accent-contrast"
              >
                Fermer l’inspecteur
              </button>
            </div>
          </div>
        </div>
      )}

      {inspectingUser && (
        <AdminUserInspectorModal
          userId={inspectingUser.id}
          userName={inspectingUser.userName}
          onClose={() => setInspectingUser(null)}
          pushToast={pushToast}
        />
      )}
    </div>
  );
}

/* ============================================================================
   ROLES & PERMISSIONS RBAC SECTION (Create, Edit, Delete, Section Access, Users)
   ============================================================================ */
export function AdminRbacSection({
  roles,
  permissions,
  isSuperAdmin,
  onRefresh,
  pushToast,
}: {
  roles: RoleDefinitionDto[];
  permissions: PermissionDefinitionDto[];
  isSuperAdmin: boolean;
  onRefresh: () => Promise<void>;
  pushToast: (t: {
    type: 'success' | 'error' | 'info' | 'warning';
    title: string;
    message?: string;
  }) => void;
}) {
  const [selectedRoleName, setSelectedRoleName] = useState<string>(
    String(roles[0]?.name ?? 'Developer'),
  );
  const selectedRole = useMemo(
    () => roles.find((r) => String(r.name) === selectedRoleName) ?? roles[0],
    [roles, selectedRoleName],
  );

  const [draftPerms, setDraftPerms] = useState<string[]>(selectedRole?.permissions ?? []);
  const [draftDescription, setDraftDescription] = useState<string>(
    selectedRole?.description ?? '',
  );
  const [draftSections, setDraftSections] = useState<string[]>(
    selectedRole?.allowedSections ?? ['dashboard', 'moderation'],
  );

  // Create Role Modal
  const [showCreateRoleModal, setShowCreateRoleModal] = useState(false);
  const [newRoleName, setNewRoleName] = useState('');
  const [newRoleDesc, setNewRoleDesc] = useState('');
  const [newRolePerms, setNewRolePerms] = useState<string[]>(['catalog.read', 'games.launch']);

  const handleSelectRole = (role: RoleDefinitionDto) => {
    setSelectedRoleName(String(role.name));
    setDraftPerms(role.permissions ?? []);
    setDraftDescription(role.description ?? '');
    setDraftSections(role.allowedSections ?? ['dashboard', 'moderation']);
  };

  const handleSaveRole = async () => {
    if (!selectedRole) return;
    try {
      await rbacApi.updateRole(String(selectedRole.name), {
        description: draftDescription,
        permissions: draftPerms,
        allowedSections: draftSections,
      });
      pushToast({
        type: 'success',
        title: 'Matrice RBAC mise à jour',
        message: `Le rôle ${selectedRole.name} dispose désormais de ${draftPerms.length} permissions.`,
      });
      await onRefresh();
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Mise à jour RBAC refusée',
        message: err instanceof Error ? err.message : 'Erreur serveur',
      });
    }
  };

  const handleCreateCustomRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRoleName.trim()) return;
    try {
      const created = await rbacApi.createRole({
        name: newRoleName.trim(),
        description: newRoleDesc.trim() || 'Rôle personnalisé',
        permissions: newRolePerms,
      });
      pushToast({
        type: 'success',
        title: 'Rôle créé',
        message: `Le rôle personnalisé « ${created.name} » a été ajouté à la matrice RBAC.`,
      });
      setNewRoleName('');
      setNewRoleDesc('');
      setShowCreateRoleModal(false);
      await onRefresh();
      setSelectedRoleName(String(created.name));
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Création impossible',
        message: err instanceof Error ? err.message : 'Erreur serveur',
      });
    }
  };

  const handleDeleteRole = async (role: RoleDefinitionDto) => {
    try {
      await rbacApi.deleteRole(String(role.name));
      pushToast({
        type: 'info',
        title: 'Rôle supprimé',
        message: `Le rôle « ${role.name} » a été retiré.`,
      });
      await onRefresh();
      if (roles[0]) handleSelectRole(roles[0]);
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Suppression refusée',
        message: err instanceof Error ? err.message : 'Rôle système protégé ou en cours d’utilisation',
      });
    }
  };

  const isSystemProtected = Boolean(selectedRole?.isSystem || selectedRole?.isSystemRole);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="glass-tier-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border-subtle p-5">
        <div>
          <h2 className="text-base font-semibold text-ink-primary">
            Gouvernance des Rôles &amp; Permissions RBAC ({roles.length} rôles · {permissions.length}{' '}
            permissions)
          </h2>
          <p className="text-xs text-ink-secondary">
            Création de rôles sur-mesure, attribution granulaire des permissions, accès aux sections
            du Control Center et consultation des utilisateurs rattachés.
          </p>
        </div>
        {isSuperAdmin && (
          <button
            type="button"
            onClick={() => setShowCreateRoleModal(true)}
            className="inline-flex items-center gap-2 rounded-xl bg-accent px-4 py-2.5 text-xs font-semibold text-accent-contrast"
          >
            <Plus className="h-4 w-4" />
            Créer un rôle personnalisé
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left column: Role cards list */}
        <div className="space-y-2.5 lg:col-span-4">
          {roles.map((r) => {
            const active = String(r.name) === String(selectedRole?.name);
            const isSys = Boolean(r.isSystem || r.isSystemRole);
            return (
              <div
                key={String(r.name)}
                onClick={() => handleSelectRole(r)}
                className={`cursor-pointer rounded-2xl border p-4 transition-all ${
                  active
                    ? 'glass-tier-4 text-ink-primary'
                    : 'glass-tier-2 border-border-subtle text-ink-secondary hover:border-border-strong'
                }`}
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-ink-primary">{r.name}</span>
                    <span
                      className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] ${
                        isSys
                          ? 'bg-base/80 text-ink-muted'
                          : 'bg-accent-soft text-accent font-semibold'
                      }`}
                    >
                      {isSys ? 'Système' : 'Custom'}
                    </span>
                  </div>
                  <span className="rounded-md bg-base px-2 py-0.5 font-mono text-[11px] text-ink-muted">
                    {r.permissions.length} perms
                  </span>
                </div>
                {r.description && (
                  <p className="mt-1.5 text-xs text-ink-secondary">{r.description}</p>
                )}
                <div className="mt-2.5 flex items-center justify-between text-[11px] text-ink-muted">
                  <span className="inline-flex items-center gap-1">
                    <Users className="h-3 w-3" /> {r.usersCount ?? r.associatedUsers?.length ?? 0}{' '}
                    utilisateur(s)
                  </span>
                  {!isSys && isSuperAdmin && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleDeleteRole(r);
                      }}
                      className="inline-flex items-center gap-1 rounded-md border border-rose-500/30 bg-rose-500/10 px-2 py-0.5 text-[10px] text-rose-300 hover:bg-rose-500/20"
                    >
                      <Trash2 className="h-3 w-3" /> Supprimer
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Right column: Selected role permissions, description, section access & associated users */}
        <div className="space-y-5 lg:col-span-8">
          <div className="glass-tier-3 rounded-2xl border border-border-subtle p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border-subtle pb-4">
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-bold text-ink-primary">
                    Configuration du rôle : {selectedRole?.name}
                  </h3>
                  {isSystemProtected && (
                    <span className="inline-flex items-center gap-1 rounded-md border border-border-subtle bg-base px-2 py-0.5 font-mono text-[10px] text-ink-muted">
                      <Lock className="h-3 w-3" /> Rôle natif protégé
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-xs text-ink-secondary">
                  {isSuperAdmin
                    ? 'Modifiez la description, les permissions actives et les sections accessibles.'
                    : 'Mode lecture seule : seul le rôle SuperAdmin peut modifier la matrice RBAC.'}
                </p>
              </div>
              {isSuperAdmin && (
                <button
                  type="button"
                  onClick={() => void handleSaveRole()}
                  className="inline-flex items-center gap-2 rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-accent-contrast"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  Enregistrer le rôle
                </button>
              )}
            </div>

            {/* Role Description */}
            <div className="mt-4">
              <label className="mb-1 block text-xs font-medium text-ink-secondary">
                Description fonctionnelle du rôle
              </label>
              <input
                type="text"
                disabled={!isSuperAdmin}
                value={draftDescription}
                onChange={(e) => setDraftDescription(e.target.value)}
                className="w-full rounded-xl px-3.5 py-2 text-xs text-ink-primary"
              />
            </div>

            {/* Granular Permissions Matrix */}
            <div className="mt-5">
              <div className="mb-2.5 flex items-center justify-between">
                <span className="text-xs font-semibold tracking-wider text-ink-muted uppercase">
                  Permissions attribuées ({draftPerms.length} / {permissions.length})
                </span>
              </div>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {permissions.map((perm) => {
                  const checked = draftPerms.includes(perm.key);
                  return (
                    <label
                      key={perm.key}
                      className={`flex items-start gap-2.5 rounded-xl border p-3 text-xs transition-colors ${
                        checked
                          ? 'border-accent/40 bg-accent-soft text-ink-primary'
                          : 'border-border-subtle bg-base/60 text-ink-secondary'
                      } ${isSuperAdmin ? 'cursor-pointer' : 'cursor-not-allowed opacity-75'}`}
                    >
                      <input
                        type="checkbox"
                        disabled={!isSuperAdmin}
                        checked={checked}
                        onChange={() =>
                          setDraftPerms((prev) =>
                            checked ? prev.filter((k) => k !== perm.key) : [...prev, perm.key],
                          )
                        }
                        className="mt-0.5"
                      />
                      <div>
                        <div className="font-mono text-xs font-semibold">{perm.key}</div>
                        <div className="mt-0.5 text-[11px] text-ink-muted">
                          {perm.description || perm.name}
                        </div>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>

            {/* Allowed Control Center Sections */}
            <div className="mt-5 border-t border-border-subtle pt-4">
              <div className="mb-2.5 text-xs font-semibold tracking-wider text-ink-muted uppercase">
                Sections du Control Center accessibles à ce rôle
              </div>
              <div className="flex flex-wrap gap-2">
                {ADMIN_SECTION_LABELS.map((sec) => {
                  const active = draftSections.includes(sec.key);
                  return (
                    <button
                      key={sec.key}
                      type="button"
                      disabled={!isSuperAdmin}
                      onClick={() =>
                        setDraftSections((prev) =>
                          active ? prev.filter((k) => k !== sec.key) : [...prev, sec.key],
                        )
                      }
                      className={`rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors ${
                        active
                          ? 'border-accent bg-accent-soft text-ink-primary'
                          : 'border-border-subtle bg-base/50 text-ink-muted'
                      }`}
                    >
                      {sec.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Associated Users for Selected Role */}
          <div className="glass-tier-3 rounded-2xl border border-border-subtle p-5">
            <h4 className="text-xs font-semibold tracking-wider text-ink-muted uppercase">
              Utilisateurs associés au rôle « {selectedRole?.name} » (
              {selectedRole?.associatedUsers?.length ?? 0})
            </h4>
            <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {(selectedRole?.associatedUsers ?? []).length === 0 ? (
                <p className="text-xs text-ink-muted">
                  Aucun utilisateur n’est actuellement rattaché à ce rôle.
                </p>
              ) : (
                (selectedRole?.associatedUsers ?? []).map((u) => (
                  <div
                    key={u.id}
                    className="flex items-center justify-between rounded-xl border border-border-subtle bg-base/60 px-3.5 py-2.5 text-xs"
                  >
                    <div className="truncate">
                      <div className="font-semibold text-ink-primary">{u.displayName}</div>
                      <div className="font-mono text-[11px] text-ink-muted">
                        @{u.userName} · {u.email}
                      </div>
                    </div>
                    <span
                      className={`rounded-md px-2 py-0.5 font-mono text-[10px] ${
                        u.isActive
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : 'bg-rose-500/15 text-rose-300'
                      }`}
                    >
                      {u.isActive ? 'Actif' : 'Suspendu'}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Create Custom Role Modal */}
      {showCreateRoleModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Créer un rôle personnalisé"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
        >
          <form
            onSubmit={handleCreateCustomRole}
            className="glass-tier-3 w-full max-w-lg space-y-4 rounded-2xl border border-border-strong p-6"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-ink-primary">
                Créer un nouveau rôle RBAC
              </h3>
              <button
                type="button"
                onClick={() => setShowCreateRoleModal(false)}
                className="rounded-lg p-1 text-ink-muted hover:text-ink-primary"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-ink-secondary">
                Nom technique du rôle *
              </label>
              <input
                type="text"
                required
                value={newRoleName}
                onChange={(e) => setNewRoleName(e.target.value)}
                placeholder="ex: QAEngineer, ReleaseManager, SupportLead..."
                className="w-full rounded-xl px-3.5 py-2 text-xs text-ink-primary"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-ink-secondary">
                Description du rôle *
              </label>
              <input
                type="text"
                required
                value={newRoleDesc}
                onChange={(e) => setNewRoleDesc(e.target.value)}
                placeholder="ex: Équipe QA habilitée à tester les builds et valider les manifestes."
                className="w-full rounded-xl px-3.5 py-2 text-xs text-ink-primary"
              />
            </div>

            <div>
              <div className="mb-1.5 text-xs font-medium text-ink-secondary">
                Permissions initiales ({newRolePerms.length})
              </div>
              <div className="grid max-h-48 grid-cols-1 gap-2 overflow-y-auto rounded-xl border border-border-subtle bg-base/70 p-3 sm:grid-cols-2">
                {permissions.map((perm) => {
                  const checked = newRolePerms.includes(perm.key);
                  return (
                    <label
                      key={perm.key}
                      className="flex cursor-pointer items-center gap-2 text-xs text-ink-secondary"
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setNewRolePerms((prev) =>
                            checked ? prev.filter((k) => k !== perm.key) : [...prev, perm.key],
                          )
                        }
                      />
                      <span className="font-mono text-[11px]">{perm.key}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowCreateRoleModal(false)}
                className="rounded-xl border border-border-subtle bg-elevated px-4 py-2 text-xs font-medium text-ink-secondary"
              >
                Annuler
              </button>
              <button
                type="submit"
                className="rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-accent-contrast"
              >
                Créer le rôle
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
