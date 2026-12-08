import { type FormEvent, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowUpRight,
  Bell,
  Building2,
  CheckCircle2,
  ChevronRight,
  CircleAlert,
  Clock3,
  Eye,
  Gamepad2,
  Loader2,
  Plus,
  Save,
  Settings,
  ShieldCheck,
  Store,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import type { PublicationStatusName, StudioProjectDto, StudioRoleName, StudioWorkspaceDto } from '@/api/platformApi';
import { platformApi } from '@/api/platformApi';
import { CoverImage } from '@/components/ui/CoverImage';
import { formatDate } from '@/config/env';
import { useAuthStore } from '@/stores/authStore';
import { useToastStore } from '@/stores/toastStore';

const STATUS_STYLE: Record<PublicationStatusName, string> = {
  Draft: 'border-white/15 bg-white/[0.06] text-ink-secondary',
  Preparing: 'border-sky-400/25 bg-sky-400/10 text-sky-200',
  Submitted: 'border-indigo-400/25 bg-indigo-400/10 text-indigo-200',
  PendingReview: 'border-amber-400/30 bg-amber-400/10 text-amber-200',
  ChangesRequested: 'border-orange-400/30 bg-orange-400/10 text-orange-200',
  Rejected: 'border-red-400/30 bg-red-400/10 text-red-200',
  Approved: 'border-emerald-400/30 bg-emerald-400/10 text-emerald-200',
  Scheduled: 'border-cyan-400/30 bg-cyan-400/10 text-cyan-200',
  Published: 'border-green-400/30 bg-green-400/10 text-green-200',
  Suspended: 'border-rose-400/30 bg-rose-400/10 text-rose-200',
  Archived: 'border-white/12 bg-white/[0.03] text-ink-muted',
};

const STATUS_LABEL: Record<PublicationStatusName, string> = {
  Draft: 'Brouillon',
  Preparing: 'En préparation',
  Submitted: 'Soumis',
  PendingReview: 'En attente de vérification',
  ChangesRequested: 'Modifications demandées',
  Rejected: 'Refusé',
  Approved: 'Approuvé',
  Scheduled: 'Programmé',
  Published: 'Publié',
  Suspended: 'Suspendu',
  Archived: 'Archivé',
};

const STUDIO_ROLE_LABEL: Record<StudioRoleName, string> = {
  Owner: 'Propriétaire',
  Manager: 'Responsable',
  Developer: 'Développeur',
  Designer: 'Designer',
  Tester: 'Testeur',
  Contributor: 'Collaborateur',
};

function StatusBadge({ status }: { status: PublicationStatusName }) {
  return (
    <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-medium ${STATUS_STYLE[status]}`}>
      {STATUS_LABEL[status]}
    </span>
  );
}

type Tab = 'projects' | 'members' | 'settings' | 'notifications';

export function StudioDashboardPage() {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const pushToast = useToastStore((s) => s.pushToast);

  const [studios, setStudios] = useState<StudioWorkspaceDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeStudioId, setActiveStudioId] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('projects');
  const [notifications, setNotifications] = useState<Array<{ id: string; title: string; message: string; tone: string; read: boolean; createdAt: string }>>([]);

  // Création de studio
  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [description, setDescription] = useState('');
  const [presentation, setPresentation] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [bannerUrl, setBannerUrl] = useState('');
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [creating, setCreating] = useState(false);

  // Nouveau projet
  const [showNewProject, setShowNewProject] = useState(false);
  const [projectTitle, setProjectTitle] = useState('');
  const [projectGenre, setProjectGenre] = useState('');
  const [projectCategory, setProjectCategory] = useState('action-arcade');
  const [creationBusy, setCreationBusy] = useState(false);

  // Membres
  const [memberIdentifier, setMemberIdentifier] = useState('');
  const [memberRole, setMemberRole] = useState<StudioRoleName>('Developer');
  const [memberBusy, setMemberBusy] = useState(false);

  // Paramètres
  const [editName, setEditName] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [editPresentation, setEditPresentation] = useState('');
  const [editLogo, setEditLogo] = useState('');
  const [editBanner, setEditBanner] = useState('');
  const [editWebsite, setEditWebsite] = useState('');
  const [editPublicMembers, setEditPublicMembers] = useState(true);
  const [savingStudio, setSavingStudio] = useState(false);

  const activeStudio = useMemo(
    () => studios.find((s) => s.id === activeStudioId) ?? studios[0] ?? null,
    [studios, activeStudioId],
  );

  const canManage = activeStudio ? ['Owner', 'Manager'].includes(activeStudio.myRole) : false;
  const canCreateProject = activeStudio ? ['Owner', 'Manager', 'Developer'].includes(activeStudio.myRole) : false;

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const [studioList, notifs] = await Promise.all([
        platformApi.myStudios(),
        platformApi.notifications().catch(() => []),
      ]);
      setStudios(studioList);
      setNotifications(notifs);
      if (studioList.length > 0) {
        const selected = studioList.find((s) => s.id === activeStudioId) ?? studioList[0];
        setActiveStudioId(selected.id);
        setEditName(selected.name);
        setEditDescription(selected.description);
        setEditPresentation(selected.presentation);
        setEditLogo(selected.logoUrl ?? '');
        setEditBanner(selected.bannerUrl ?? '');
        setEditWebsite(selected.websiteUrl ?? '');
        setEditPublicMembers(selected.isPublicMembers);
      } else {
        setShowCreate(true);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Espace studio indisponible');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!activeStudio) return;
    setEditName(activeStudio.name);
    setEditDescription(activeStudio.description);
    setEditPresentation(activeStudio.presentation);
    setEditLogo(activeStudio.logoUrl ?? '');
    setEditBanner(activeStudio.bannerUrl ?? '');
    setEditWebsite(activeStudio.websiteUrl ?? '');
    setEditPublicMembers(activeStudio.isPublicMembers);
  }, [activeStudio]);

  const handleCreateStudio = async (e: FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      const created = await platformApi.createStudio({
        name: name.trim(),
        slug: slug.trim() || undefined,
        description: description.trim(),
        presentation: presentation.trim(),
        logoUrl: logoUrl.trim() || null,
        bannerUrl: bannerUrl.trim() || null,
        websiteUrl: websiteUrl.trim() || null,
      });
      pushToast({ tone: 'success', title: `Studio ${created.name} créé`, description: 'Vous en êtes le propriétaire.' });
      setShowCreate(false);
      await load();
    } catch (err) {
      pushToast({ tone: 'error', title: 'Création impossible', description: err instanceof Error ? err.message : '' });
    } finally {
      setCreating(false);
    }
  };

  const handleCreateProject = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeStudio) return;
    setCreationBusy(true);
    try {
      const project = await platformApi.createProject(activeStudio.id, {
        title: projectTitle.trim(),
        genre: projectGenre.trim(),
        categorySlug: projectCategory,
        platforms: ['web'],
        technologies: [],
      });
      pushToast({ tone: 'success', title: 'Brouillon créé', description: 'Complétez l’assistant de publication.' });
      navigate(`/studio/projects/${project.id}/publish`);
    } catch (err) {
      pushToast({ tone: 'error', title: 'Création impossible', description: err instanceof Error ? err.message : '' });
    } finally {
      setCreationBusy(false);
    }
  };

  const handleAddMember = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeStudio) return;
    setMemberBusy(true);
    try {
      await platformApi.addStudioMember(activeStudio.id, {
        identifier: memberIdentifier.trim(),
        role: memberRole,
      });
      setMemberIdentifier('');
      pushToast({ tone: 'success', title: 'Membre ajouté' });
      await load();
    } catch (err) {
      pushToast({ tone: 'error', title: 'Ajout impossible', description: err instanceof Error ? err.message : '' });
    } finally {
      setMemberBusy(false);
    }
  };

  const handleRoleChange = async (userId: string, role: StudioRoleName) => {
    if (!activeStudio) return;
    try {
      await platformApi.updateStudioMember(activeStudio.id, userId, role);
      await load();
      pushToast({ tone: 'success', title: 'Rôle mis à jour' });
    } catch (err) {
      pushToast({ tone: 'error', title: 'Modification refusée', description: err instanceof Error ? err.message : '' });
    }
  };

  const handleRemoveMember = async (userId: string) => {
    if (!activeStudio) return;
    try {
      await platformApi.removeStudioMember(activeStudio.id, userId);
      await load();
      pushToast({ tone: 'info', title: 'Membre retiré' });
    } catch (err) {
      pushToast({ tone: 'error', title: 'Retrait impossible', description: err instanceof Error ? err.message : '' });
    }
  };

  const handleSaveStudio = async (e: FormEvent) => {
    e.preventDefault();
    if (!activeStudio) return;
    setSavingStudio(true);
    try {
      await platformApi.updateStudio(activeStudio.id, {
        name: editName.trim(),
        description: editDescription.trim(),
        presentation: editPresentation.trim(),
        logoUrl: editLogo.trim() || null,
        bannerUrl: editBanner.trim() || null,
        websiteUrl: editWebsite.trim() || null,
        isPublicMembers: editPublicMembers,
      });
      pushToast({ tone: 'success', title: 'Studio mis à jour' });
      await load();
    } catch (err) {
      pushToast({ tone: 'error', title: 'Enregistrement refusé', description: err instanceof Error ? err.message : '' });
    } finally {
      setSavingStudio(false);
    }
  };

  if (loading && studios.length === 0) {
    return (
      <div className="space-y-4">
        <div className="h-32 animate-pulse rounded-2xl border border-white/10 bg-white/[0.04]" />
        <div className="h-64 animate-pulse rounded-2xl border border-white/10 bg-white/[0.04]" />
      </div>
    );
  }

  if (showCreate && studios.length === 0) {
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <header>
          <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-ink-muted">Studios</p>
          <h1 className="mt-2 text-2xl font-semibold tracking-tight">Créer votre studio</h1>
          <p className="mt-1 text-sm text-ink-secondary">
            Le studio est l’espace où votre équipe gère ses projets, ses versions et ses soumissions.
            Vous en devenez propriétaire.
          </p>
        </header>
        <form onSubmit={(e) => void handleCreateStudio(e)} className="glass-card space-y-4 rounded-2xl p-5">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="st-name" className="mb-1.5 block text-xs font-medium text-ink-secondary">Nom du studio</label>
              <input id="st-name" required value={name} onChange={(e) => setName(e.target.value)} className="h-10 w-full rounded-xl border border-white/14 bg-black/20 px-3 text-sm" />
            </div>
            <div>
              <label htmlFor="st-slug" className="mb-1.5 block text-xs font-medium text-ink-secondary">Identifiant unique</label>
              <input id="st-slug" value={slug} onChange={(e) => setSlug(e.target.value)} placeholder="genere automatiquement" className="h-10 w-full rounded-xl border border-white/14 bg-black/20 px-3 font-mono text-xs" />
            </div>
          </div>
          <div>
            <label htmlFor="st-desc" className="mb-1.5 block text-xs font-medium text-ink-secondary">Description courte</label>
            <input id="st-desc" maxLength={500} value={description} onChange={(e) => setDescription(e.target.value)} className="h-10 w-full rounded-xl border border-white/14 bg-black/20 px-3 text-sm" />
          </div>
          <div>
            <label htmlFor="st-pres" className="mb-1.5 block text-xs font-medium text-ink-secondary">Présentation</label>
            <textarea id="st-pres" rows={4} value={presentation} onChange={(e) => setPresentation(e.target.value)} className="w-full rounded-xl border border-white/14 bg-black/20 px-3 py-2 text-sm" />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {[
              ['Logo', logoUrl, setLogoUrl, 'st-logo'],
              ['Bannière', bannerUrl, setBannerUrl, 'st-banner'],
              ['Site web (facultatif)', websiteUrl, setWebsiteUrl, 'st-site'],
            ].map(([label, value, setter, id]) => (
              <div key={id as string}>
                <label htmlFor={id as string} className="mb-1.5 block text-xs font-medium text-ink-secondary">{label as string}</label>
                <input
                  id={id as string}
                  value={value as string}
                  onChange={(e) => (setter as (v: string) => void)(e.target.value)}
                  placeholder="/assets/covers/… ou https://…"
                  className="h-10 w-full rounded-xl border border-white/14 bg-black/20 px-3 text-xs"
                />
              </div>
            ))}
          </div>
          <button type="submit" disabled={creating} className="inline-flex h-10 items-center gap-2 rounded-xl bg-accent px-4 text-xs font-semibold text-accent-contrast disabled:opacity-50">
            {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Store className="h-4 w-4" />} Créer le studio
          </button>
        </form>
      </div>
    );
  }

  if (!activeStudio) {
    return (
      <div className="glass-card rounded-2xl px-6 py-12 text-center">
        <Building2 className="mx-auto h-6 w-6 text-ink-muted" />
        <p className="mt-3 text-sm font-medium">Aucun studio accessible</p>
        <p className="mt-1 text-xs text-ink-muted">{error ?? 'Créez votre studio pour commencer.'}</p>
        <button type="button" onClick={() => setShowCreate(true)} className="mt-4 rounded-xl bg-accent px-4 py-2 text-xs font-semibold text-accent-contrast">
          Créer un studio
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <header className="glass-frame overflow-hidden rounded-[26px] p-1.5">
        <div className="relative overflow-hidden rounded-[20px] px-5 py-5 sm:px-6">
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(120%_140%_at_10%_0%,var(--accent-soft),transparent_55%)]" />
          <div className="relative flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3.5">
              <span className="flex h-14 w-14 items-center justify-center overflow-hidden rounded-2xl border border-white/22 bg-white/[0.06]">
                <CoverImage src={activeStudio.logoUrl} alt={activeStudio.name} fallbackTitle={activeStudio.name} className="h-full w-full object-cover" />
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="truncate text-xl font-semibold tracking-tight">{activeStudio.name}</h1>
                  <span className="rounded-full border border-white/16 bg-white/[0.06] px-2 py-0.5 font-mono text-[10px] text-ink-secondary">
                    {STUDIO_ROLE_LABEL[activeStudio.myRole]}
                  </span>
                </div>
                <p className="mt-0.5 font-mono text-[11px] text-ink-muted">@{activeStudio.slug}</p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Link
                to={`/studios/${activeStudio.slug}`}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/16 bg-white/[0.06] px-3 text-xs hover:bg-white/[0.12]"
              >
                <Eye className="h-3.5 w-3.5" /> Page publique
              </Link>
              {canCreateProject ? (
                <button
                  type="button"
                  onClick={() => setShowNewProject(true)}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-accent px-3.5 text-xs font-semibold text-accent-contrast"
                >
                  <Plus className="h-3.5 w-3.5" /> Nouveau projet
                </button>
              ) : null}
            </div>
          </div>

          {studios.length > 1 ? (
            <div className="relative mt-4 flex flex-wrap gap-1.5">
              {studios.map((studio) => (
                <button
                  key={studio.id}
                  type="button"
                  onClick={() => setActiveStudioId(studio.id)}
                  className={`rounded-full border px-3 py-1.5 text-[11px] ${
                    studio.id === activeStudio.id
                      ? 'border-white/30 bg-white/90 font-semibold text-black'
                      : 'border-white/14 bg-white/[0.04] text-ink-secondary hover:bg-white/[0.08]'
                  }`}
                >
                  {studio.name}
                </button>
              ))}
            </div>
          ) : null}
        </div>
      </header>

      <div className="glass-pill flex w-fit max-w-full items-center gap-1 overflow-x-auto rounded-full border border-white/16 p-1">
        {[
          ['projects', 'Projets', Gamepad2],
          ['members', 'Membres', Users],
          ['settings', 'Paramètres', Settings],
          ['notifications', 'Notifications', Bell],
        ].map(([key, label, Icon]) => {
          const TabIcon = Icon as typeof Gamepad2;
          const active = tab === key;
          return (
            <button
              key={key as string}
              type="button"
              onClick={() => setTab(key as Tab)}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-medium ${
                active ? 'bg-white text-black' : 'text-ink-secondary hover:bg-white/[0.08] hover:text-ink-primary'
              }`}
            >
              <TabIcon className="h-3.5 w-3.5" /> {label as string}
            </button>
          );
        })}
      </div>

      {showNewProject && canCreateProject ? (
        <form onSubmit={(e) => void handleCreateProject(e)} className="glass-card space-y-3 rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">Nouveau projet</h2>
            <button type="button" onClick={() => setShowNewProject(false)} className="text-[11px] text-ink-muted hover:text-ink-primary">Fermer</button>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <input required value={projectTitle} onChange={(e) => setProjectTitle(e.target.value)} placeholder="Nom du jeu" className="h-10 rounded-xl border border-white/14 bg-black/20 px-3 text-sm" />
            <input value={projectGenre} onChange={(e) => setProjectGenre(e.target.value)} placeholder="Genre (ex: puzzle)" className="h-10 rounded-xl border border-white/14 bg-black/20 px-3 text-sm" />
            <select value={projectCategory} onChange={(e) => setProjectCategory(e.target.value)} className="h-10 rounded-xl border border-white/14 bg-black/20 px-3 text-sm">
              <option value="action-arcade">Action &amp; Arcade</option>
              <option value="puzzle-cyber">Puzzle &amp; Cyber</option>
              <option value="strategie-tactique">Stratégie &amp; Tactique</option>
              <option value="course-vitesse">Course &amp; Vitesse</option>
              <option value="aventure-scifi">Aventure Sci-Fi</option>
              <option value="inde-experimental">Indé &amp; Expérimental</option>
            </select>
          </div>
          <button type="submit" disabled={creationBusy} className="inline-flex h-10 items-center gap-2 rounded-xl bg-accent px-4 text-xs font-semibold text-accent-contrast disabled:opacity-50">
            {creationBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />} Créer le brouillon
          </button>
        </form>
      ) : null}

      {tab === 'projects' ? (
        <section className="glass-card rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">Projets du studio</h2>
            <span className="font-mono text-[10px] text-ink-muted">{activeStudio.privateProjects.length}</span>
          </div>
          {activeStudio.privateProjects.length === 0 ? (
            <div className="mt-4 rounded-xl border border-dashed border-white/12 px-4 py-10 text-center">
              <Gamepad2 className="mx-auto h-5 w-5 text-ink-muted" />
              <p className="mt-2 text-xs text-ink-secondary">Aucun projet</p>
              <p className="mt-1 text-[11px] text-ink-muted">Créez un brouillon puis complétez l’assistant en 7 étapes.</p>
            </div>
          ) : (
            <ul className="mt-3 space-y-2.5">
              {activeStudio.privateProjects.map((project) => (
                <li key={project.id}>
                  <Link
                    to={`/studio/projects/${project.id}/publish`}
                    className="group flex flex-col gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-3.5 transition-colors hover:bg-white/[0.06] sm:flex-row sm:items-center"
                  >
                    <span className="h-12 w-16 shrink-0 overflow-hidden rounded-lg border border-white/12">
                      <CoverImage src={project.coverImageUrl} alt="" fallbackTitle={project.title} className="h-full w-full object-cover" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="truncate text-sm font-medium">{project.title}</p>
                        <StatusBadge status={project.status} />
                      </div>
                      <p className="mt-1 flex items-center gap-2 text-[10px] text-ink-muted">
                        <Clock3 className="h-3 w-3" /> Mis à jour {formatDate(project.updatedAt)}
                        {project.missingCount > 0 ? (
                          <span className="inline-flex items-center gap-1 text-amber-300/90">
                            <CircleAlert className="h-3 w-3" /> {project.missingCount} élément(s) manquant(s)
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-emerald-300/90">
                            <CheckCircle2 className="h-3 w-3" /> Dossier complet
                          </span>
                        )}
                      </p>
                    </div>
                    <ChevronRight className="hidden h-4 w-4 text-ink-muted transition-transform group-hover:translate-x-0.5 sm:block" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}

      {tab === 'members' ? (
        <section className="glass-card rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">Équipe</h2>
            <span className="font-mono text-[10px] text-ink-muted">{activeStudio.membersDetailed.length} membre(s)</span>
          </div>

          <ul className="mt-3 space-y-2">
            {activeStudio.membersDetailed.map((member) => (
              <li key={member.userId} className="flex flex-wrap items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2.5">
                <span className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-full border border-white/15 bg-white/[0.06] text-[10px] font-semibold">
                  {member.avatarUrl ? <CoverImage src={member.avatarUrl} alt="" fallbackTitle={member.displayName} className="h-full w-full object-cover" /> : member.displayName.slice(0, 2).toUpperCase()}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-medium">{member.displayName}</p>
                  <p className="truncate font-mono text-[10px] text-ink-muted">@{member.userName}</p>
                </div>
                {member.role === 'Owner' ? (
                  <span className="rounded-full border border-amber-300/25 bg-amber-400/10 px-2 py-0.5 text-[10px] text-amber-200">Propriétaire</span>
                ) : canManage && activeStudio.myRole === 'Owner' ? (
                  <div className="flex items-center gap-1.5">
                    <select
                      value={member.role}
                      onChange={(e) => void handleRoleChange(member.userId, e.target.value as StudioRoleName)}
                      className="h-8 rounded-lg border border-white/14 bg-black/25 px-2 text-[11px]"
                    >
                      {(['Manager', 'Developer', 'Designer', 'Tester', 'Contributor'] as StudioRoleName[]).map((role) => (
                        <option key={role} value={role}>{STUDIO_ROLE_LABEL[role]}</option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => void handleRemoveMember(member.userId)}
                      aria-label={`Retirer ${member.userName}`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-red-400/20 text-red-300 hover:bg-red-500/10"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ) : (
                  <span className="rounded-full border border-white/14 px-2 py-0.5 text-[10px] text-ink-secondary">
                    {STUDIO_ROLE_LABEL[member.role]}
                  </span>
                )}
              </li>
            ))}
          </ul>

          {canManage ? (
            <form onSubmit={(e) => void handleAddMember(e)} className="mt-4 flex flex-col gap-2 rounded-xl border border-white/10 bg-white/[0.02] p-3 sm:flex-row">
              <input
                required
                value={memberIdentifier}
                onChange={(e) => setMemberIdentifier(e.target.value)}
                placeholder="Pseudo ou e-mail du membre"
                className="h-9 flex-1 rounded-lg border border-white/14 bg-black/20 px-3 text-xs"
              />
              <select value={memberRole} onChange={(e) => setMemberRole(e.target.value as StudioRoleName)} className="h-9 rounded-lg border border-white/14 bg-black/25 px-2 text-xs">
                {(['Manager', 'Developer', 'Designer', 'Tester', 'Contributor'] as StudioRoleName[]).map((role) => (
                  <option key={role} value={role}>{STUDIO_ROLE_LABEL[role]}</option>
                ))}
              </select>
              <button type="submit" disabled={memberBusy} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-accent px-3 text-xs font-semibold text-accent-contrast disabled:opacity-50">
                {memberBusy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <UserPlus className="h-3.5 w-3.5" />} Ajouter
              </button>
            </form>
          ) : null}

          <p className="mt-3 flex items-start gap-1.5 text-[10px] leading-relaxed text-ink-muted">
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            Les rôles internes de studio ne donnent aucun pouvoir administratif global. Seul le Super
            Admin attribue les rôles de plateforme.
          </p>
        </section>
      ) : null}

      {tab === 'settings' ? (
        <form onSubmit={(e) => void handleSaveStudio(e)} className="glass-card space-y-4 rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">Informations du studio</h2>
            {!canManage ? <span className="text-[10px] text-ink-muted">Lecture seule</span> : null}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-ink-secondary" htmlFor="edit-name">Nom</label>
              <input id="edit-name" disabled={!canManage} value={editName} onChange={(e) => setEditName(e.target.value)} className="h-10 w-full rounded-xl border border-white/14 bg-black/20 px-3 text-sm" />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-ink-secondary" htmlFor="edit-site">Site web</label>
              <input id="edit-site" disabled={!canManage} value={editWebsite} onChange={(e) => setEditWebsite(e.target.value)} className="h-10 w-full rounded-xl border border-white/14 bg-black/20 px-3 text-sm" />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-ink-secondary" htmlFor="edit-logo">Logo</label>
              <input id="edit-logo" disabled={!canManage} value={editLogo} onChange={(e) => setEditLogo(e.target.value)} className="h-10 w-full rounded-xl border border-white/14 bg-black/20 px-3 text-xs" />
            </div>
            <div>
              <label className="mb-1.5 block text-xs font-medium text-ink-secondary" htmlFor="edit-banner">Bannière</label>
              <input id="edit-banner" disabled={!canManage} value={editBanner} onChange={(e) => setEditBanner(e.target.value)} className="h-10 w-full rounded-xl border border-white/14 bg-black/20 px-3 text-xs" />
            </div>
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-ink-secondary" htmlFor="edit-desc">Description</label>
            <input id="edit-desc" disabled={!canManage} value={editDescription} onChange={(e) => setEditDescription(e.target.value)} className="h-10 w-full rounded-xl border border-white/14 bg-black/20 px-3 text-sm" />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-medium text-ink-secondary" htmlFor="edit-pres">Présentation</label>
            <textarea id="edit-pres" disabled={!canManage} rows={5} value={editPresentation} onChange={(e) => setEditPresentation(e.target.value)} className="w-full rounded-xl border border-white/14 bg-black/20 px-3 py-2 text-sm" />
          </div>
          <label className="flex items-center gap-2 text-xs text-ink-secondary">
            <input type="checkbox" checked={editPublicMembers} disabled={!canManage} onChange={(e) => setEditPublicMembers(e.target.checked)} className="h-4 w-4 rounded" />
            Afficher publiquement la composition de l’équipe
          </label>
          {canManage ? (
            <button type="submit" disabled={savingStudio} className="inline-flex h-10 items-center gap-2 rounded-xl bg-accent px-4 text-xs font-semibold text-accent-contrast disabled:opacity-50">
              {savingStudio ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />} Enregistrer
            </button>
          ) : null}
        </form>
      ) : null}

      {tab === 'notifications' ? (
        <section className="glass-card rounded-2xl p-5">
          <h2 className="text-sm font-semibold">Notifications du studio</h2>
          {notifications.length === 0 ? (
            <p className="mt-3 text-xs text-ink-muted">Aucune notification pour le moment.</p>
          ) : (
            <ul className="mt-3 space-y-2">
              {notifications.map((notification) => (
                <li key={notification.id} className="rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-medium">{notification.title}</p>
                    <span className="font-mono text-[10px] text-ink-muted">{formatDate(notification.createdAt)}</span>
                  </div>
                  <p className="mt-1 text-[11px] text-ink-secondary">{notification.message}</p>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.02] px-3.5 py-2.5 text-[10px] text-ink-muted">
        <span className="inline-flex items-center gap-1.5">
          <ShieldCheck className="h-3.5 w-3.5" /> Toutes les actions studio sont vérifiées côté serveur.
        </span>
        <Link to="/discover" className="inline-flex items-center gap-1 text-accent hover:underline">
          Voir le catalogue <ArrowUpRight className="h-3 w-3" />
        </Link>
      </div>
    </div>
  );
}

export { STATUS_LABEL };
