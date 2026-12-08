import { useEffect, useMemo, useState } from 'react';
import {
  Boxes,
  CheckCircle2,
  ChevronRight,
  EyeOff,
  GitBranch,
  Lock,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import type {
  ControlModuleDto,
  CreateModulePayloadDto,
  ModuleScope,
  UpdateModulePayloadDto,
} from '@shared/contracts';
import { controlCenterApi } from '@/api/controlCenterApi';
import { useThemeStore } from '@/stores/themeStore';
import type { PermissionDefinitionDto } from '@/api/endpoints';

type RoleOption = { name: string; description?: string };
type UserOption = { id: string; userName: string; displayName: string; roles: string[] };

const SCOPES: Array<{ value: ModuleScope; label: string; hint: string }> = [
  { value: 'public', label: 'Public', hint: 'Tous les utilisateurs et visiteurs autorisés.' },
  { value: 'private', label: 'Privé Super Admin', hint: 'Uniquement le propriétaire de la plateforme.' },
  { value: 'selected-users', label: 'Utilisateurs sélectionnés', hint: 'Liste explicite de comptes.' },
  { value: 'roles', label: 'Rôles sélectionnés', hint: 'Administrateurs, modérateurs ou rôles personnalisés.' },
  { value: 'beta', label: 'Bêta / expérimental', hint: 'Groupe restreint de testeurs.' },
];

const CATEGORIES = ['Toutes', 'Catalogue', 'Progression', 'Social', 'Création', 'Système', 'Personnalisation'];

export function AdminModulesSection({
  permissions,
  pushToast,
  onRefresh,
}: {
  permissions: PermissionDefinitionDto[];
  pushToast: (t: {
    type: 'success' | 'error' | 'info' | 'warning';
    title: string;
    message?: string;
  }) => void;
  onRefresh: () => Promise<void>;
}) {
  const [modules, setModules] = useState<ControlModuleDto[]>([]);
  const [roles, setRoles] = useState<RoleOption[]>([]);
  const [users, setUsers] = useState<UserOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('Toutes');
  const [statusFilter, setStatusFilter] = useState<'all' | 'enabled' | 'disabled' | 'unimplemented'>('all');
  const [editing, setEditing] = useState<ControlModuleDto | null>(null);
  const [draft, setDraft] = useState<UpdateModulePayloadDto>({});
  const [configText, setConfigText] = useState('{}');
  const [saving, setSaving] = useState(false);
  const [userSearch, setUserSearch] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [newModule, setNewModule] = useState<CreateModulePayloadDto>({
    id: '',
    name: '',
    description: '',
  });

  const load = async () => {
    setLoading(true);
    try {
      const res = await controlCenterApi.adminModules();
      setModules(res.modules);
      setRoles(res.roles);
      setUsers(res.users);
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Modules indisponibles',
        message: err instanceof Error ? err.message : 'Accès Super Admin requis.',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return modules.filter((module) => {
      const matchesSearch =
        !q ||
        module.name.toLowerCase().includes(q) ||
        module.id.toLowerCase().includes(q) ||
        module.description.toLowerCase().includes(q);
      const matchesCategory = category === 'Toutes' || module.category === category;
      const matchesStatus =
        statusFilter === 'all' ||
        (statusFilter === 'enabled' && module.enabled) ||
        (statusFilter === 'disabled' && !module.enabled) ||
        (statusFilter === 'unimplemented' && !module.implemented);
      return matchesSearch && matchesCategory && matchesStatus;
    });
  }, [modules, search, category, statusFilter]);

  const openEditor = (module: ControlModuleDto) => {
    setEditing(module);
    setDraft({
      enabled: module.enabled,
      scope: module.scope,
      hidden: module.hidden,
      roles: [...module.roles],
      userIds: [...module.userIds],
      permissions: [...module.permissions],
      config: { ...module.config },
    });
    setConfigText(JSON.stringify(module.config, null, 2));
    setUserSearch('');
  };

  const saveDraft = async () => {
    if (!editing) return;
    setSaving(true);
    try {
      let config: Record<string, string | number | boolean> | undefined;
      if (configText.trim()) {
        const parsed = JSON.parse(configText) as unknown;
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          throw new Error('La configuration doit être un objet JSON.');
        }
        config = parsed as Record<string, string | number | boolean>;
      }
      const updated = await controlCenterApi.updateModule(editing.id, { ...draft, config });
      setEditing(updated);
      setModules((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
      pushToast({
        type: 'success',
        title: `Module « ${updated.name} » mis à jour`,
        message: `${updated.enabled ? 'Actif' : 'Inactif'} · portée ${updated.scope} · action auditée.`,
      });
      await useThemeStore.getState().loadAppearance();
      await onRefresh();
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Configuration refusée',
        message: err instanceof Error ? err.message : 'Erreur serveur.',
      });
    } finally {
      setSaving(false);
    }
  };

  const toggleEnabled = async (module: ControlModuleDto) => {
    try {
      const updated = await controlCenterApi.updateModule(module.id, {
        enabled: !module.enabled,
      });
      setModules((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
      pushToast({
        type: updated.enabled ? 'success' : 'info',
        title: updated.enabled ? `Module « ${updated.name} » activé` : `Module « ${module.name} » désactivé`,
        message: updated.enabled
          ? 'La navigation et les API autorisées sont appliquées immédiatement.'
          : 'Les données sont conservées ; le module et ses API sont bloqués.',
      });
      await useThemeStore.getState().loadAppearance();
      await onRefresh();
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Action refusée',
        message: err instanceof Error ? err.message : 'Erreur serveur.',
      });
    }
  };

  const createModule = async () => {
    setSaving(true);
    try {
      const created = await controlCenterApi.createModule(newModule);
      setModules((prev) => [...prev, created]);
      setShowCreate(false);
      setNewModule({ id: '', name: '', description: '' });
      pushToast({
        type: 'info',
        title: 'Définition enregistrée',
        message: 'Le module reste désactivé jusqu’à son implémentation et sa validation.',
      });
      await onRefresh();
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Enregistrement refusé',
        message: err instanceof Error ? err.message : 'Erreur serveur.',
      });
    } finally {
      setSaving(false);
    }
  };

  const resetAll = async () => {
    if (
      !window.confirm(
        'Restaurer la configuration par défaut de tous les modules ? Les données des joueurs, bibliothèques et thèmes ne sont pas supprimées. Action auditée.',
      )
    ) {
      return;
    }
    setSaving(true);
    try {
      const result = await controlCenterApi.resetModules();
      setModules(result.modules);
      await useThemeStore.getState().loadAppearance();
      await onRefresh();
      pushToast({
        type: 'warning',
        title: 'Modules restaurés',
        message: 'Configuration par défaut rétablie ; aucune donnée métier supprimée.',
      });
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Restauration refusée',
        message: err instanceof Error ? err.message : 'Erreur serveur.',
      });
    } finally {
      setSaving(false);
    }
  };

  const enabledCount = modules.filter((module) => module.enabled).length;
  const restrictedCount = modules.filter((module) => module.scope !== 'public').length;
  const hiddenCount = modules.filter((module) => module.hidden).length;

  return (
    <div className="space-y-5">
      <header className="glass-tier-3 rounded-2xl border border-border-subtle p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <Boxes className="mt-0.5 h-5 w-5 text-accent" />
            <div>
              <h2 className="text-base font-semibold text-ink-primary">Modules &amp; visibilité</h2>
              <p className="mt-1 max-w-3xl text-xs text-ink-secondary">
                Un module désactivé est bloqué côté backend, pas seulement masqué. Les modules non
                implémentés ne peuvent pas être activés : aucune exécution de code arbitraire.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void load()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-border-subtle bg-base px-3 py-2 text-xs text-ink-secondary hover:text-ink-primary"
            >
              <RefreshCw className="h-3.5 w-3.5" /> Actualiser
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void resetAll()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200 disabled:opacity-40"
            >
              <RotateCcw className="h-3.5 w-3.5" /> Restaurer les défauts
            </button>
            <button
              type="button"
              onClick={() => setShowCreate(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-3 py-2 text-xs font-semibold text-accent-contrast"
            >
              <Plus className="h-3.5 w-3.5" /> Enregistrer un futur module
            </button>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[
            { label: 'Modules', value: modules.length },
            { label: 'Actifs', value: enabledCount },
            { label: 'Portée restreinte', value: restrictedCount },
            { label: 'Masqués', value: hiddenCount },
          ].map((stat) => (
            <div key={stat.label} className="rounded-xl border border-border-subtle bg-base/60 p-3">
              <div className="text-[11px] uppercase tracking-wide text-ink-muted">{stat.label}</div>
              <div className="mt-1 font-mono text-lg font-semibold text-ink-primary">{stat.value}</div>
            </div>
          ))}
        </div>
      </header>

      <div className="glass-tier-2 flex flex-wrap items-center gap-2 rounded-2xl border border-border-subtle p-3">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-ink-muted" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Rechercher un module, un identifiant…"
            className="w-full rounded-xl py-2 pl-9 pr-3 text-xs"
          />
        </div>
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="rounded-xl px-3 py-2 text-xs"
        >
          {CATEGORIES.map((item) => (
            <option key={item} value={item}>
              {item}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
          className="rounded-xl px-3 py-2 text-xs"
        >
          <option value="all">Tous les états</option>
          <option value="enabled">Actifs</option>
          <option value="disabled">Inactifs</option>
          <option value="unimplemented">Non implémentés</option>
        </select>
      </div>

      {loading ? (
        <p className="rounded-2xl border border-border-subtle bg-base/60 p-6 text-xs text-ink-secondary">
          Chargement des modules…
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
          {filtered.map((module) => (
            <article
              key={module.id}
              className="glass-tier-2 flex flex-col justify-between gap-3 rounded-2xl border border-border-subtle p-4"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="truncate text-sm font-semibold text-ink-primary">{module.name}</h3>
                      <span className="rounded-md bg-base px-1.5 py-0.5 font-mono text-[10px] text-ink-muted">
                        {module.id} · v{module.version}
                      </span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-xs text-ink-secondary">{module.description}</p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={module.enabled}
                    aria-label={`Activer ${module.name}`}
                    disabled={!module.implemented}
                    onClick={() => void toggleEnabled(module)}
                    title={!module.implemented ? 'Implémentation requise avant activation' : undefined}
                    className={`relative h-6 w-11 shrink-0 rounded-full border transition-colors ${
                      module.enabled
                        ? 'border-emerald-400/40 bg-emerald-500/80'
                        : 'border-border-strong bg-base'
                    } disabled:opacity-40`}
                  >
                    <span
                      className={`absolute top-0.5 h-[18px] w-[18px] rounded-full bg-white shadow transition-transform ${
                        module.enabled ? 'translate-x-5' : 'translate-x-0.5'
                      }`}
                    />
                  </button>
                </div>

                <div className="mt-3 flex flex-wrap gap-1.5 text-[10px] font-medium">
                  <span className="rounded-md border border-border-subtle bg-base px-2 py-0.5 text-ink-secondary">
                    {module.category}
                  </span>
                  <span className="rounded-md border border-border-subtle bg-base px-2 py-0.5 text-ink-secondary">
                    Portée : {SCOPES.find((s) => s.value === module.scope)?.label ?? module.scope}
                  </span>
                  {module.hidden && (
                    <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/10 px-2 py-0.5 text-amber-200">
                      <EyeOff className="h-3 w-3" /> Masqué
                    </span>
                  )}
                  {!module.implemented && (
                    <span className="inline-flex items-center gap-1 rounded-md bg-red-500/10 px-2 py-0.5 text-red-200">
                      <Lock className="h-3 w-3" /> Non implémenté
                    </span>
                  )}
                  {module.dependencies.length > 0 && (
                    <span className="inline-flex items-center gap-1 rounded-md bg-base px-2 py-0.5 text-ink-muted">
                      <GitBranch className="h-3 w-3" /> {module.dependencies.join(', ')}
                    </span>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between border-t border-border-subtle pt-2.5">
                <span className="text-[11px] text-ink-muted">
                  {module.enabled ? 'API autorisée' : 'Backend bloqué'}
                  {module.updatedAt ? ` · ${new Date(module.updatedAt).toLocaleDateString('fr-FR')}` : ''}
                </span>
                <button
                  type="button"
                  onClick={() => openEditor(module)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-accent hover:underline"
                >
                  Configurer <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </article>
          ))}
          {filtered.length === 0 && (
            <p className="rounded-2xl border border-border-subtle bg-base/60 p-6 text-xs text-ink-secondary xl:col-span-2">
              Aucun module ne correspond à ces filtres.
            </p>
          )}
        </div>
      )}

      {editing && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Configurer le module ${editing.name}`}
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/75 p-4 backdrop-blur-md"
        >
          <div className="glass-tier-3 my-6 w-full max-w-3xl space-y-4 rounded-2xl border border-border-strong p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-ink-primary">
                  {editing.name} <span className="font-mono text-xs text-ink-muted">({editing.id})</span>
                </h3>
                <p className="mt-1 text-xs text-ink-secondary">{editing.description}</p>
              </div>
              <button
                type="button"
                aria-label="Fermer"
                onClick={() => setEditing(null)}
                className="rounded-lg p-1 text-ink-muted hover:text-ink-primary"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <label className="flex items-center gap-2 rounded-xl border border-border-subtle bg-base/60 p-3 text-xs">
                <input
                  type="checkbox"
                  checked={Boolean(draft.enabled)}
                  disabled={!editing.implemented}
                  onChange={(e) => setDraft((prev) => ({ ...prev, enabled: e.target.checked }))}
                />
                <span>Module activé</span>
              </label>
              <label className="flex items-center gap-2 rounded-xl border border-border-subtle bg-base/60 p-3 text-xs">
                <input
                  type="checkbox"
                  checked={Boolean(draft.hidden)}
                  onChange={(e) => setDraft((prev) => ({ ...prev, hidden: e.target.checked }))}
                />
                <span className="inline-flex items-center gap-1">
                  <EyeOff className="h-3.5 w-3.5" /> Masqué dans la navigation
                </span>
              </label>
              <div className="rounded-xl border border-border-subtle bg-base/60 p-3 text-xs">
                <div className="text-ink-muted">Implémentation</div>
                <div className={`mt-1 font-semibold ${editing.implemented ? 'text-emerald-300' : 'text-amber-200'}`}>
                  {editing.implemented ? 'Validée' : 'Requise avant activation'}
                </div>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-ink-secondary">Portée d’application</label>
              <select
                value={draft.scope ?? editing.scope}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, scope: e.target.value as ModuleScope }))
                }
                className="w-full rounded-xl px-3 py-2 text-xs"
              >
                {SCOPES.map((scope) => (
                  <option key={scope.value} value={scope.value}>
                    {scope.label} — {scope.hint}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <div>
                <div className="mb-1 text-xs font-medium text-ink-secondary">Rôles autorisés</div>
                <div className="max-h-44 space-y-1 overflow-y-auto rounded-xl border border-border-subtle p-2">
                  {roles.map((role) => {
                    const checked = (draft.roles ?? editing.roles).includes(role.name);
                    return (
                      <label key={role.name} className="flex items-center gap-2 rounded-lg px-1.5 py-1 text-xs">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setDraft((prev) => {
                              const current = prev.roles ?? editing.roles;
                              return {
                                ...prev,
                                roles: checked
                                  ? current.filter((name) => name !== role.name)
                                  : [...current, role.name],
                              };
                            })
                          }
                        />
                        <span>{role.name}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
              <div>
                <div className="mb-1 text-xs font-medium text-ink-secondary">
                  Comptes autorisés ({ (draft.userIds ?? editing.userIds).length })
                </div>
                <input
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Filtrer les comptes…"
                  className="mb-1 w-full rounded-xl px-3 py-2 text-xs"
                />
                <div className="max-h-36 space-y-1 overflow-y-auto rounded-xl border border-border-subtle p-2">
                  {users
                    .filter((user) => {
                      const q = userSearch.toLowerCase();
                      return (
                        !q ||
                        user.userName.toLowerCase().includes(q) ||
                        user.displayName.toLowerCase().includes(q)
                      );
                    })
                    .map((user) => {
                      const checked = (draft.userIds ?? editing.userIds).includes(user.id);
                      return (
                        <label key={user.id} className="flex items-center gap-2 rounded-lg px-1.5 py-1 text-xs">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setDraft((prev) => {
                                const current = prev.userIds ?? editing.userIds;
                                return {
                                  ...prev,
                                  userIds: checked
                                    ? current.filter((id) => id !== user.id)
                                    : [...current, user.id],
                                };
                              })
                            }
                          />
                          <span className="truncate">
                            @{user.userName} <span className="text-ink-muted">({user.displayName})</span>
                          </span>
                        </label>
                      );
                    })}
                </div>
              </div>
            </div>

            <div>
              <div className="mb-1 flex items-center gap-1.5 text-xs font-medium text-ink-secondary">
                <ShieldCheck className="h-3.5 w-3.5" /> Permissions requises en plus de la portée
              </div>
              <div className="grid max-h-36 grid-cols-1 gap-1 overflow-y-auto rounded-xl border border-border-subtle p-2 sm:grid-cols-2">
                {permissions.map((permission) => {
                  const checked = (draft.permissions ?? editing.permissions).includes(permission.key);
                  return (
                    <label key={permission.key} className="flex items-center gap-2 rounded-lg px-1.5 py-1 text-[11px]">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setDraft((prev) => {
                            const current = prev.permissions ?? editing.permissions;
                            return {
                              ...prev,
                              permissions: checked
                                ? current.filter((key) => key !== permission.key)
                                : [...current, permission.key],
                            };
                          })
                        }
                      />
                      <span className="font-mono">{permission.key}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-ink-secondary">
                Configuration du module (JSON, données uniquement)
              </label>
              <textarea
                value={configText}
                onChange={(e) => setConfigText(e.target.value)}
                rows={5}
                spellCheck={false}
                className="w-full rounded-xl px-3 py-2 font-mono text-xs"
              />
            </div>

            <div className="rounded-xl border border-border-subtle bg-base/50 p-3">
              <div className="text-xs font-semibold text-ink-primary">Historique des changements</div>
              <div className="mt-2 max-h-32 space-y-1.5 overflow-y-auto">
                {editing.history.length === 0 ? (
                  <p className="text-[11px] text-ink-muted">Aucun changement enregistré.</p>
                ) : (
                  editing.history.map((entry, index) => (
                    <div key={`${entry.at}-${index}`} className="text-[11px] text-ink-secondary">
                      <span className="font-mono text-accent">{entry.action}</span> · {entry.summary}
                      <span className="ml-2 text-ink-muted">{new Date(entry.at).toLocaleString('fr-FR')}</span>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="rounded-xl border border-border-subtle bg-base px-4 py-2 text-xs text-ink-secondary"
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void saveDraft()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-accent-contrast disabled:opacity-50"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                {saving ? 'Enregistrement…' : 'Enregistrer dans l’audit'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showCreate && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Enregistrer un futur module"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
        >
          <div className="glass-tier-3 w-full max-w-lg space-y-4 rounded-2xl border border-border-strong p-6">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-base font-bold text-ink-primary">Enregistrer un futur module</h3>
                <p className="mt-1 text-xs text-ink-secondary">
                  Crée une définition inactive. Aucun code n’est chargé : l’implémentation et la
                  validation restent obligatoires avant activation.
                </p>
              </div>
              <button type="button" aria-label="Fermer" onClick={() => setShowCreate(false)}>
                <X className="h-4 w-4 text-ink-muted" />
              </button>
            </div>
            <div className="grid gap-3">
              <input
                value={newModule.id}
                onChange={(e) =>
                  setNewModule((prev) => ({ ...prev, id: e.target.value.toLowerCase() }))
                }
                placeholder="identifiant-du-module"
                className="rounded-xl px-3 py-2 font-mono text-xs"
              />
              <input
                value={newModule.name}
                onChange={(e) => setNewModule((prev) => ({ ...prev, name: e.target.value }))}
                placeholder="Nom du module"
                className="rounded-xl px-3 py-2 text-xs"
              />
              <textarea
                value={newModule.description}
                onChange={(e) => setNewModule((prev) => ({ ...prev, description: e.target.value }))}
                placeholder="Description et périmètre fonctionnel"
                rows={3}
                className="rounded-xl px-3 py-2 text-xs"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCreate(false)}
                className="rounded-xl border border-border-subtle bg-base px-4 py-2 text-xs text-ink-secondary"
              >
                Annuler
              </button>
              <button
                type="button"
                disabled={saving || !newModule.id || !newModule.name}
                onClick={() => void createModule()}
                className="rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-accent-contrast disabled:opacity-50"
              >
                Enregistrer la définition
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
