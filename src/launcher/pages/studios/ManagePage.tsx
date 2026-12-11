import { useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  Award,
  Bell,
  Building2,
  Check,
  Eye,
  Factory,
  Gamepad2,
  Mail,
  Palette,
  Settings2,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { ConfirmDialog, ModalDialog } from '@/components/ui/ModalDialog';
import { EmptyState } from '@/launcher/components';
import { useStudiosStore } from '@/launcher/studios/store';
import { can, STUDIO_PERMISSIONS, STUDIO_ROLES } from '@/launcher/studios/permissions';
import {
  aggregateStats,
  BADGE_DEFINITIONS,
  BANNER_STYLES,
  formatDate,
  formatNumber,
  levelProgress,
  STUDIO_COLORS,
  TASK_COLUMNS,
  relativeTime,
  roleLabel,
} from '@/launcher/studios/model';
import type { BannerStyle, Studio, StudioMember, StudioRoleId } from '@/launcher/studios/types';
import type { CreateStudioInput } from '@/launcher/studios/store';
import {
  BadgeCollection,
  BadgePill,
  EditorBadge,
  Field,
  GhostButton,
  LevelMeter,
  Metric,
  Panel,
  Pill,
  PrimaryButton,
  SectionHeading,
  StudioBanner,
  StudioLogo,
  Tabs,
  inputClass,
  selectClass,
  useActiveStudio,
  useRunStudioAction,
  useStudioActor,
} from './components';
import { RecruitmentTab } from './RecruitmentTab';
import { MessagesTab } from './MessagesTab';
import { ProjectsTab } from './ProjectsTab';
import { GamesTab } from './GamesTab';
import { AnalyticsTab } from './AnalyticsTab';

type TabId =
  | 'overview'
  | 'team'
  | 'recruitment'
  | 'projects'
  | 'messages'
  | 'games'
  | 'analytics'
  | 'identity'
  | 'notifications';

function Onboarding() {
  const actor = useStudioActor();
  const activateDeveloper = useStudiosStore((state) => state.activateDeveloper);
  const createStudio = useStudiosStore((state) => state.createStudio);
  const respondInvite = useStudiosStore((state) => state.respondInvite);
  const setActiveStudio = useStudiosStore((state) => state.setActiveStudio);
  const invites = useStudiosStore((state) => state.invites);
  const studios = useStudiosStore((state) => state.studios);
  const run = useRunStudioAction();
  const [form, setForm] = useState<CreateStudioInput>({
    name: '',
    tagline: '',
    description: '',
    logoInitial: '',
    color: STUDIO_COLORS[0],
    accent: STUDIO_COLORS[1],
    bannerStyle: 'aurora',
  });
  const patch = <K extends keyof CreateStudioInput>(key: K, value: CreateStudioInput[K]) =>
    setForm((current) => ({ ...current, [key]: value }));
  const pendingInvites = invites.filter(
    (invite) =>
      invite.status === 'pending' &&
      invite.pseudo.toLowerCase() === actor.pseudo.toLowerCase(),
  );

  return (
    <div className="space-y-4">
      <Panel className="p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-white/14 bg-accent/15 text-accent">
              <Factory className="h-6 w-6" strokeWidth={1.7} aria-hidden="true" />
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg font-semibold tracking-tight text-ink-primary">Ouvrir ton studio</h2>
                <EditorBadge />
              </div>
              <p className="mt-1 max-w-2xl text-xs leading-relaxed text-ink-secondary">
                Un studio est indépendant de ton compte personnel. Il peut gérer plusieurs jeux, recruter une
                équipe et publier après validation du Super Admin.
              </p>
            </div>
          </div>
          {actor.isDeveloper ? (
            <Pill tone="success">Compte développeur actif</Pill>
          ) : (
            <PrimaryButton onClick={() => run(() => activateDeveloper(actor.pseudo), 'Compte développeur activé')}>
              <Sparkles className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" /> Activer mon compte développeur
            </PrimaryButton>
          )}
        </div>
      </Panel>

      {pendingInvites.length > 0 ? (
        <Panel className="p-4">
          <SectionHeading title="Invitations reçues" icon={<Mail className="h-4 w-4" strokeWidth={1.8} />} />
          <div className="space-y-2">
            {pendingInvites.map((invite) => {
              const studio = studios.find((item) => item.id === invite.studioId);
              return (
                <div key={invite.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-black/15 p-3">
                  <div>
                    <p className="text-xs font-semibold text-ink-primary">{studio?.name ?? 'Studio'}</p>
                    <p className="text-[10px] text-ink-muted">
                      Invitation de {invite.invitedBy} · rôle {roleLabel(invite.role)}
                    </p>
                  </div>
                  <div className="flex gap-1.5">
                    <GhostButton
                      onClick={() =>
                        run(() => {
                          respondInvite(actor.pseudo, invite.id, false);
                        }, 'Invitation refusée')
                      }
                    >
                      Refuser
                    </GhostButton>
                    <PrimaryButton
                      onClick={() =>
                        run(() => {
                          respondInvite(actor.pseudo, invite.id, true);
                          setActiveStudio(invite.studioId);
                        }, 'Tu as rejoint le studio')
                      }
                    >
                      Accepter
                    </PrimaryButton>
                  </div>
                </div>
              );
            })}
          </div>
        </Panel>
      ) : null}

      {actor.isDeveloper ? (
        <Panel className="p-5">
          <SectionHeading
            title="Créer ton studio"
            description="Le nom doit être unique. Tu pourras changer le logo, la bannière, les couleurs et les liens plus tard."
            icon={<Building2 className="h-4 w-4" strokeWidth={1.8} />}
          />
          <form
            onSubmit={(event) => {
              event.preventDefault();
              run(() => {
                createStudio(actor.pseudo, form);
              }, 'Studio créé');
            }}
            className="grid gap-3 sm:grid-cols-2"
          >
            <Field label="Nom du studio">
              <input value={form.name} onChange={(event) => patch('name', event.target.value)} className={inputClass} required maxLength={50} />
            </Field>
            <Field label="Initiales du logo">
              <input value={form.logoInitial} onChange={(event) => patch('logoInitial', event.target.value)} className={inputClass} maxLength={3} placeholder="NF" />
            </Field>
            <Field label="Accroche" className="sm:col-span-2">
              <input value={form.tagline} onChange={(event) => patch('tagline', event.target.value)} className={inputClass} maxLength={120} placeholder="Des mondes lumineux, des courses impossibles." />
            </Field>
            <Field label="Description" className="sm:col-span-2">
              <textarea value={form.description} onChange={(event) => patch('description', event.target.value)} className={`${inputClass} min-h-24`} />
            </Field>
            <Field label="Couleur principale">
              <div className="flex flex-wrap gap-1.5">
                {STUDIO_COLORS.map((color) => (
                  <button
                    key={color}
                    type="button"
                    aria-label={`Couleur ${color}`}
                    aria-pressed={form.color === color}
                    onClick={() => patch('color', color)}
                    className={`h-7 w-7 rounded-full border-2 ${form.color === color ? 'border-white' : 'border-transparent'}`}
                    style={{ backgroundColor: color }}
                  />
                ))}
              </div>
            </Field>
            <Field label="Couleur secondaire">
              <div className="flex flex-wrap gap-1.5">
                {STUDIO_COLORS.map((color) => (
                  <button
                    key={color}
                    type="button"
                    aria-label={`Couleur secondaire ${color}`}
                    aria-pressed={form.accent === color}
                    onClick={() => patch('accent', color)}
                    className={`h-7 w-7 rounded-full border-2 ${form.accent === color ? 'border-white' : 'border-transparent'}`}
                    style={{ backgroundColor: color }}
                  />
                ))}
              </div>
            </Field>
            <Field label="Style de bannière">
              <select value={form.bannerStyle} onChange={(event) => patch('bannerStyle', event.target.value as BannerStyle)} className={`${selectClass} w-full`}>
                {BANNER_STYLES.map((style) => (
                  <option key={style.id} value={style.id}>{style.label}</option>
                ))}
              </select>
            </Field>
            <div className="sm:col-span-2">
              <div className="mb-2 overflow-hidden rounded-xl border border-white/10">
                <StudioBanner color={form.color} accent={form.accent} style={form.bannerStyle} className="h-24">
                  <div className="relative flex h-full items-end gap-2 p-3">
                    <StudioLogo initial={form.logoInitial || 'ST'} color={form.color} accent={form.accent} size="md" />
                    <div className="min-w-0 pb-0.5">
                      <p className="truncate text-sm font-semibold text-white">{form.name || 'Nom du studio'}</p>
                      <p className="truncate text-[10px] text-white/75">{form.tagline || 'Ton accroche ici'}</p>
                    </div>
                  </div>
                </StudioBanner>
              </div>
              <PrimaryButton type="submit">Créer le studio</PrimaryButton>
            </div>
          </form>
        </Panel>
      ) : null}

      {!actor.isDeveloper ? (
        <p className="text-[10px] text-ink-muted">
          Active ton compte développeur pour créer un studio. Cette activation reste locale à cet appareil.
        </p>
      ) : null}
    </div>
  );
}

function InviteDialog({ studio, actorPseudo, onClose }: { studio: Studio; actorPseudo: string; onClose: () => void }) {
  const inviteMember = useStudiosStore((state) => state.inviteMember);
  const run = useRunStudioAction();
  const [pseudo, setPseudo] = useState('');
  const [role, setRole] = useState<StudioRoleId>('developer');
  return (
    <ModalDialog open onClose={onClose} title="Inviter un membre" description="L’invitation apparaît sur le compte visé dans cet aperçu local." maxWidthClass="max-w-md">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          run(() => {
            inviteMember(actorPseudo, studio.id, pseudo, role);
            setPseudo('');
            onClose();
          }, 'Invitation envoyée');
        }}
        className="space-y-3"
      >
        <Field label="Pseudo du compte">
          <input value={pseudo} onChange={(event) => setPseudo(event.target.value)} className={inputClass} required />
        </Field>
        <Field label="Rôle proposé">
          <select value={role} onChange={(event) => setRole(event.target.value as StudioRoleId)} className={`${selectClass} w-full`}>
            {STUDIO_ROLES.filter((item) => item.id !== 'founder').map((item) => (
              <option key={item.id} value={item.id}>{item.label}</option>
            ))}
          </select>
        </Field>
        <div className="flex justify-end gap-2">
          <GhostButton onClick={onClose}>Annuler</GhostButton>
          <PrimaryButton type="submit">Envoyer l’invitation</PrimaryButton>
        </div>
      </form>
    </ModalDialog>
  );
}

function MemberDialog({
  studio,
  actorPseudo,
  member,
  onClose,
}: {
  studio: Studio;
  actorPseudo: string;
  member: StudioMember;
  onClose: () => void;
}) {
  const updateMemberProfile = useStudiosStore((state) => state.updateMemberProfile);
  const activity = useStudiosStore((state) => state.activity);
  const run = useRunStudioAction();
  const [title, setTitle] = useState(member.title);
  const [skills, setSkills] = useState(member.skills.join(', '));
  const [contributions, setContributions] = useState(member.contributions);
  const canEdit = member.pseudo === actorPseudo || can(studio, actorPseudo, 'members.roles');
  const memberActivity = activity
    .filter((entry) => entry.studioId === studio.id && entry.actor.toLowerCase() === member.pseudo.toLowerCase())
    .slice(0, 8);

  return (
    <ModalDialog open onClose={onClose} title={member.displayName} description={`@${member.pseudo} · ${roleLabel(member.role)} · arrivé ${formatDate(member.joinedAt)}`} maxWidthClass="max-w-xl">
      <div className="space-y-3">
        <div className="flex flex-wrap gap-1.5">
          <Pill tone="info">{roleLabel(member.role)}</Pill>
          <Pill>{member.skills.length} compétence(s)</Pill>
          <Pill>@{member.pseudo}</Pill>
        </div>
        {canEdit ? (
          <>
            <Field label="Intitulé du poste">
              <input value={title} onChange={(event) => setTitle(event.target.value)} className={inputClass} />
            </Field>
            <Field label="Compétences" hint="Séparées par des virgules.">
              <input value={skills} onChange={(event) => setSkills(event.target.value)} className={inputClass} />
            </Field>
            <Field label="Contributions">
              <textarea value={contributions} onChange={(event) => setContributions(event.target.value)} className={`${inputClass} min-h-20`} />
            </Field>
            <div className="flex justify-end">
              <PrimaryButton
                onClick={() =>
                  run(() => {
                    updateMemberProfile(actorPseudo, studio.id, member.pseudo, {
                      title,
                      skills: skills.split(',').map((item) => item.trim()),
                      contributions,
                    });
                    onClose();
                  }, 'Profil mis à jour')
                }
              >
                Enregistrer le profil
              </PrimaryButton>
            </div>
          </>
        ) : (
          <div className="space-y-2 text-[11px] text-ink-secondary">
            <p>{member.contributions}</p>
            {member.skills.length > 0 ? <p className="text-ink-muted">{member.skills.join(' · ')}</p> : null}
          </div>
        )}
        <div>
          <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-ink-muted">Activité dans le studio</p>
          {memberActivity.length === 0 ? (
            <p className="text-[10px] text-ink-muted">Aucune activité enregistrée.</p>
          ) : (
            <ul className="space-y-1">
              {memberActivity.map((entry) => (
                <li key={entry.id} className="rounded-lg border border-white/8 bg-white/[0.03] px-2 py-1.5 text-[10px] text-ink-secondary">
                  {entry.label}
                  {entry.detail ? <span className="text-ink-muted"> · {entry.detail}</span> : null}
                  <span className="ml-1 text-ink-muted">· {relativeTime(entry.at)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="flex justify-end">
          <GhostButton onClick={onClose}>Fermer</GhostButton>
        </div>
      </div>
    </ModalDialog>
  );
}

function TeamTab({ studio, actorPseudo }: { studio: Studio; actorPseudo: string }) {
  const allInvites = useStudiosStore((state) => state.invites);
  const invites = useMemo(
    () => allInvites.filter((invite) => invite.studioId === studio.id),
    [allInvites, studio.id],
  );
  const removeMember = useStudiosStore((state) => state.removeMember);
  const changeMemberRole = useStudiosStore((state) => state.changeMemberRole);
  const cancelInvite = useStudiosStore((state) => state.cancelInvite);
  const updateRolePermissions = useStudiosStore((state) => state.updateRolePermissions);
  const run = useRunStudioAction();
  const [inviting, setInviting] = useState(false);
  const [selectedMember, setSelectedMember] = useState<StudioMember | null>(null);
  const [removeTarget, setRemoveTarget] = useState<StudioMember | null>(null);
  const canInvite = can(studio, actorPseudo, 'members.invite');
  const canRemove = can(studio, actorPseudo, 'members.remove');
  const canChangeRole = can(studio, actorPseudo, 'members.roles');
  const canSettings = can(studio, actorPseudo, 'studio.settings');
  const pendingInvites = invites.filter((invite) => invite.status === 'pending');

  return (
    <div className="space-y-4">
      <Panel className="p-4">
        <SectionHeading
          title="Équipe"
          description={`${studio.members.length} membre(s). Chaque fiche présente le rôle, les compétences, l’arrivée et les contributions.`}
          icon={<Users className="h-4 w-4" strokeWidth={1.8} />}
          actions={canInvite ? <PrimaryButton onClick={() => setInviting(true)}><UserPlus className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" /> Inviter</PrimaryButton> : null}
        />
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {studio.members.map((member) => (
            <div key={member.pseudo} className="rounded-xl border border-white/10 bg-black/15 p-3">
              <div className="flex items-start gap-2.5">
                <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/[0.06] text-[11px] font-semibold text-ink-primary">
                  {member.displayName.slice(0, 1).toUpperCase()}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold text-ink-primary">{member.displayName}</p>
                  <p className="truncate text-[9px] text-ink-muted">@{member.pseudo} · {member.title}</p>
                  <Pill tone={member.role === 'founder' ? 'gold' : 'neutral'} className="mt-1">{roleLabel(member.role)}</Pill>
                </div>
              </div>
              {member.skills.length > 0 ? (
                <p className="mt-1.5 line-clamp-2 text-[10px] text-ink-secondary">{member.skills.join(' · ')}</p>
              ) : null}
              <p className="mt-1 text-[9px] text-ink-muted">Membre depuis {formatDate(member.joinedAt)}</p>
              <div className="mt-2 flex flex-wrap items-center gap-1 border-t border-white/8 pt-2">
                <GhostButton onClick={() => setSelectedMember(member)} className="px-2 py-1 text-[10px]">
                  <Eye className="h-3 w-3" strokeWidth={1.8} aria-hidden="true" /> Profil
                </GhostButton>
                {canChangeRole && member.role !== 'founder' ? (
                  <select
                    value={member.role}
                    onChange={(event) =>
                      run(() => changeMemberRole(actorPseudo, studio.id, member.pseudo, event.target.value as StudioRoleId), 'Rôle modifié')
                    }
                    className="rounded-md border border-white/12 bg-base px-1.5 py-1 text-[9px] text-ink-primary outline-none"
                    aria-label={`Rôle de ${member.displayName}`}
                  >
                    {STUDIO_ROLES.filter((role) => role.id !== 'founder').map((role) => (
                      <option key={role.id} value={role.id}>{role.label}</option>
                    ))}
                  </select>
                ) : null}
                {canRemove && member.role !== 'founder' && member.pseudo !== actorPseudo ? (
                  <button
                    type="button"
                    onClick={() => setRemoveTarget(member)}
                    className="ml-auto rounded p-1 text-ink-muted hover:bg-white/[0.06] hover:text-red-200"
                    aria-label={`Retirer ${member.displayName}`}
                  >
                    <Trash2 className="h-3 w-3" strokeWidth={1.8} aria-hidden="true" />
                  </button>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      </Panel>

      {pendingInvites.length > 0 ? (
        <Panel className="p-4">
          <SectionHeading title="Invitations en attente" icon={<Mail className="h-4 w-4" strokeWidth={1.8} />} />
          <div className="space-y-1.5">
            {pendingInvites.map((invite) => (
              <div key={invite.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/8 bg-white/[0.03] px-2.5 py-2">
                <div>
                  <p className="text-[11px] font-medium text-ink-primary">@{invite.pseudo}</p>
                  <p className="text-[9px] text-ink-muted">
                    {roleLabel(invite.role)} · invitée par {invite.invitedBy} · {relativeTime(invite.at)}
                  </p>
                </div>
                {canInvite ? (
                  <button
                    type="button"
                    onClick={() => run(() => cancelInvite(actorPseudo, studio.id, invite.id), 'Invitation annulée')}
                    className="rounded-md border border-white/12 px-2 py-0.5 text-[9px] text-ink-muted hover:text-red-200"
                  >
                    Annuler
                  </button>
                ) : null}
              </div>
            ))}
          </div>
        </Panel>
      ) : null}

      <Panel className="p-4">
        <SectionHeading
          title="Permissions des rôles"
          description="Le fondateur garde toujours toutes les permissions. Les autres rôles sont personnalisables."
          icon={<Settings2 className="h-4 w-4" strokeWidth={1.8} />}
        />
        {!canSettings ? (
          <p className="text-[10px] text-ink-muted">Seul le fondateur ou un rôle avec « Réglages du studio » peut modifier les permissions.</p>
        ) : (
          <div className="space-y-3">
            {STUDIO_ROLES.map((role) => (
              <details key={role.id} className="rounded-xl border border-white/10 bg-black/15">
                <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2 px-3 py-2">
                  <span className="inline-flex items-center gap-2 text-xs font-medium text-ink-primary">
                    <span className="h-2 w-2 rounded-full" style={{ backgroundColor: role.color }} />
                    {role.label}
                    <span className="text-[9px] text-ink-muted">{studio.members.filter((member) => member.role === role.id).length} membre(s)</span>
                  </span>
                  <span className="text-[9px] text-ink-muted">
                    {role.id === 'founder'
                      ? 'Toutes les permissions'
                      : `${studio.rolePermissions[role.id]?.length ?? 0} / ${STUDIO_PERMISSIONS.length} permissions`}
                  </span>
                </summary>
                <div className="grid gap-1 border-t border-white/8 p-3 sm:grid-cols-2 lg:grid-cols-3">
                  {STUDIO_PERMISSIONS.map((permission) => {
                    const checked =
                      role.id === 'founder' ||
                      (studio.rolePermissions[role.id] ?? []).includes(permission.id);
                    return (
                      <label key={permission.id} className="flex items-start gap-1.5 text-[10px] text-ink-secondary">
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={role.id === 'founder'}
                          onChange={(event) => {
                            const current = studio.rolePermissions[role.id] ?? [];
                            const next = event.target.checked
                              ? [...current, permission.id]
                              : current.filter((item) => item !== permission.id);
                            run(
                              () => updateRolePermissions(actorPseudo, studio.id, role.id, next),
                              'Permissions mises à jour',
                            );
                          }}
                          className="mt-0.5"
                        />
                        <span>
                          {permission.label}
                          <span className="block text-[9px] text-ink-muted">{permission.description}</span>
                        </span>
                      </label>
                    );
                  })}
                </div>
              </details>
            ))}
          </div>
        )}
      </Panel>

      {inviting ? <InviteDialog studio={studio} actorPseudo={actorPseudo} onClose={() => setInviting(false)} /> : null}
      {selectedMember ? (
        <MemberDialog key={selectedMember.pseudo} studio={studio} actorPseudo={actorPseudo} member={selectedMember} onClose={() => setSelectedMember(null)} />
      ) : null}
      <ConfirmDialog
        open={removeTarget !== null}
        onClose={() => setRemoveTarget(null)}
        onConfirm={() => {
          if (removeTarget) {
            run(() => {
              removeMember(actorPseudo, studio.id, removeTarget.pseudo);
              setRemoveTarget(null);
            }, 'Membre retiré');
          }
        }}
        title={`Retirer ${removeTarget?.displayName ?? 'ce membre'} ?`}
        description="Le membre perd l’accès aux données privées du studio. Les contributions et l’historique restent conservés."
        confirmLabel="Retirer"
        destructive
      />
    </div>
  );
}

function IdentityTab({ studio, actorPseudo }: { studio: Studio; actorPseudo: string }) {
  const updateStudio = useStudiosStore((state) => state.updateStudio);
  const run = useRunStudioAction();
  const [name, setName] = useState(studio.name);
  const [tagline, setTagline] = useState(studio.tagline);
  const [description, setDescription] = useState(studio.description);
  const [logoInitial, setLogoInitial] = useState(studio.logoInitial);
  const [color, setColor] = useState(studio.color);
  const [accent, setAccent] = useState(studio.accent);
  const [bannerStyle, setBannerStyle] = useState<BannerStyle>(studio.bannerStyle);
  const [socials, setSocials] = useState(studio.socials);
  const canEdit = can(studio, actorPseudo, 'studio.identity');

  const submit = (event: FormEvent) => {
    event.preventDefault();
    run(() => {
      updateStudio(actorPseudo, studio.id, {
        name,
        tagline,
        description,
        logoInitial,
        color,
        accent,
        bannerStyle,
        socials,
      });
    }, 'Identité du studio enregistrée');
  };

  return (
    <div className="space-y-4">
      <Panel className="overflow-hidden">
        <StudioBanner color={color} accent={accent} style={bannerStyle} className="h-32">
          <div className="relative flex h-full items-end gap-3 p-4">
            <StudioLogo initial={logoInitial || name.slice(0, 2)} color={color} accent={accent} size="lg" />
            <div className="min-w-0 pb-1">
              <p className="truncate text-lg font-semibold text-white">{name || 'Nom du studio'}</p>
              <p className="truncate text-[11px] text-white/75">{tagline || 'Accroche du studio'}</p>
            </div>
          </div>
        </StudioBanner>
        <div className="p-4">
          <SectionHeading
            title="Identité visuelle"
            description="Logo, bannière, couleurs, description et liens. La page publique se met à jour immédiatement."
            icon={<Palette className="h-4 w-4" strokeWidth={1.8} />}
          />
          {!canEdit ? (
            <p className="text-[10px] text-ink-muted">Ton rôle ne permet pas de modifier l’identité du studio.</p>
          ) : (
            <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
              <Field label="Nom du studio">
                <input value={name} onChange={(event) => setName(event.target.value)} className={inputClass} required maxLength={50} />
              </Field>
              <Field label="Initiales du logo">
                <input value={logoInitial} onChange={(event) => setLogoInitial(event.target.value)} className={inputClass} maxLength={3} />
              </Field>
              <Field label="Accroche" className="sm:col-span-2">
                <input value={tagline} onChange={(event) => setTagline(event.target.value)} className={inputClass} maxLength={120} />
              </Field>
              <Field label="Description" className="sm:col-span-2">
                <textarea value={description} onChange={(event) => setDescription(event.target.value)} className={`${inputClass} min-h-24`} maxLength={1600} />
              </Field>
              <Field label="Couleur principale">
                <div className="flex flex-wrap gap-1.5">
                  {STUDIO_COLORS.map((item) => (
                    <button key={item} type="button" aria-label={`Couleur ${item}`} aria-pressed={color === item} onClick={() => setColor(item)} className={`h-7 w-7 rounded-full border-2 ${color === item ? 'border-white' : 'border-transparent'}`} style={{ backgroundColor: item }} />
                  ))}
                </div>
              </Field>
              <Field label="Couleur secondaire">
                <div className="flex flex-wrap gap-1.5">
                  {STUDIO_COLORS.map((item) => (
                    <button key={item} type="button" aria-label={`Couleur secondaire ${item}`} aria-pressed={accent === item} onClick={() => setAccent(item)} className={`h-7 w-7 rounded-full border-2 ${accent === item ? 'border-white' : 'border-transparent'}`} style={{ backgroundColor: item }} />
                  ))}
                </div>
              </Field>
              <Field label="Bannière">
                <select value={bannerStyle} onChange={(event) => setBannerStyle(event.target.value as BannerStyle)} className={`${selectClass} w-full`}>
                  {BANNER_STYLES.map((style) => <option key={style.id} value={style.id}>{style.label}</option>)}
                </select>
              </Field>
              <Field label="Logo">
                <p className="rounded-lg border border-dashed border-white/14 px-2 py-1.5 text-[10px] text-ink-muted">
                  Le logo utilise les initiales et les couleurs. L’envoi d’image sera branché avec le stockage serveur.
                </p>
              </Field>
              <Field label="Site web">
                <input value={socials.website} onChange={(event) => setSocials({ ...socials, website: event.target.value })} className={inputClass} placeholder="https://…" />
              </Field>
              <Field label="Discord">
                <input value={socials.discord} onChange={(event) => setSocials({ ...socials, discord: event.target.value })} className={inputClass} />
              </Field>
              <Field label="X / Twitter">
                <input value={socials.x} onChange={(event) => setSocials({ ...socials, x: event.target.value })} className={inputClass} />
              </Field>
              <Field label="YouTube">
                <input value={socials.youtube} onChange={(event) => setSocials({ ...socials, youtube: event.target.value })} className={inputClass} />
              </Field>
              <div className="flex justify-end gap-2 sm:col-span-2">
                <Link to={`/studios/${studio.slug}`} className="inline-flex items-center gap-1 rounded-lg border border-white/14 px-3 py-2 text-xs text-ink-primary hover:bg-white/[0.06]">
                  <Eye className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" /> Voir la page publique
                </Link>
                <PrimaryButton type="submit">Enregistrer</PrimaryButton>
              </div>
            </form>
          )}
        </div>
      </Panel>
    </div>
  );
}

function OverviewTab({
  studio,
  actorPseudo,
  onNavigate,
}: {
  studio: Studio;
  actorPseudo: string;
  onNavigate: (tab: TabId) => void;
}) {
  const games = useStudiosStore((state) => state.games);
  const submissions = useStudiosStore((state) => state.submissions);
  const applications = useStudiosStore((state) => state.applications);
  const tasks = useStudiosStore((state) => state.tasks);
  const activity = useStudiosStore((state) => state.activity);
  const notifications = useStudiosStore((state) => state.notifications);
  const markNotificationsRead = useStudiosStore((state) => state.markNotificationsRead);
  const levels = useStudiosStore((state) => state.levels);
  const studioGames = games.filter((game) => game.studioId === studio.id);
  const stats = aggregateStats(studioGames);
  const pendingSubmissions = submissions.filter(
    (submission) => submission.studioId === studio.id && (submission.status === 'pending' || submission.status === 'reviewing'),
  );
  const newApplications = applications.filter(
    (application) => application.studioId === studio.id && application.status === 'new',
  );
  const openTasks = tasks.filter((task) => task.studioId === studio.id && task.status !== 'done');
  const studioActivity = activity.filter((entry) => entry.studioId === studio.id).slice(0, 5);
  const studioNotifications = notifications
    .filter((item) => item.studioId === studio.id || item.pseudo?.toLowerCase() === actorPseudo.toLowerCase())
    .slice(0, 4);
  const unread = studioNotifications.filter(
    (item) => !item.readBy.some((pseudo) => pseudo.toLowerCase() === actorPseudo.toLowerCase()),
  ).length;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
        <Metric label="Jeux publiés" value={String(stats.published.length)} detail={`${studioGames.length} fiche(s) au total`} icon={<Gamepad2 className="h-4 w-4" />} />
        <Metric label="Téléchargements" value={formatNumber(stats.downloads)} detail={`${formatNumber(stats.activePlayers)} joueurs actifs`} icon={<ArrowRight className="h-4 w-4" />} />
        <Metric label="Candidatures" value={String(newApplications.length)} detail={`${applications.filter((item) => item.studioId === studio.id).length} au total`} icon={<UserPlus className="h-4 w-4" />} />
        <Metric label="En validation" value={String(pendingSubmissions.length)} detail={`${openTasks.length} tâche(s) ouverte(s)`} icon={<ShieldCheck className="h-4 w-4" />} />
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <Panel className="p-4">
          <SectionHeading
            title="Progression du studio"
            description="L’XP vient uniquement des publications et mises à jour validées par le Super Admin."
            icon={<Award className="h-4 w-4" strokeWidth={1.8} />}
            actions={<Link to={`/studios/${studio.slug}`} className="text-[10px] text-ink-secondary hover:text-ink-primary">Page publique</Link>}
          />
          <LevelMeter xp={studio.xp} levels={levels} />
          <div className="mt-3">
            <BadgeCollection badges={studio.badges} />
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2 text-[10px] sm:grid-cols-3">
            <div className="rounded-lg border border-white/10 bg-black/15 p-2">
              <p className="text-ink-muted">Score</p>
              <p className="text-sm font-semibold text-ink-primary">{formatNumber(studio.metrics.monthlyScore)}</p>
            </div>
            <div className="rounded-lg border border-white/10 bg-black/15 p-2">
              <p className="text-ink-muted">Progression</p>
              <p className="text-sm font-semibold text-emerald-200">+{studio.metrics.growthPercent} %</p>
            </div>
            <div className="rounded-lg border border-white/10 bg-black/15 p-2">
              <p className="text-ink-muted">Abonnés</p>
              <p className="text-sm font-semibold text-ink-primary">{formatNumber(studio.metrics.followers)}</p>
            </div>
          </div>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {can(studio, actorPseudo, 'games.create') ? (
              <GhostButton onClick={() => onNavigate('games')} className="px-2 py-1 text-[10px]">Créer un jeu</GhostButton>
            ) : null}
            {can(studio, actorPseudo, 'members.invite') ? (
              <GhostButton onClick={() => onNavigate('team')} className="px-2 py-1 text-[10px]">Inviter un membre</GhostButton>
            ) : null}
            {can(studio, actorPseudo, 'recruitment.manage') ? (
              <GhostButton onClick={() => onNavigate('recruitment')} className="px-2 py-1 text-[10px]">Recruter</GhostButton>
            ) : null}
            <GhostButton onClick={() => onNavigate('analytics')} className="px-2 py-1 text-[10px]">Statistiques</GhostButton>
          </div>
        </Panel>

        <Panel className="p-4">
          <SectionHeading
            title="Notifications"
            description={unread > 0 ? `${unread} non lue(s).` : 'Tout est lu.'}
            icon={<Bell className="h-4 w-4" strokeWidth={1.8} />}
            actions={
              studioNotifications.length > 0 ? (
                <button
                  type="button"
                  onClick={() => markNotificationsRead(actorPseudo, { studioId: studio.id })}
                  className="text-[10px] text-ink-secondary hover:text-ink-primary"
                >
                  Tout lire
                </button>
              ) : null
            }
          />
          {studioNotifications.length === 0 ? (
            <p className="text-[11px] text-ink-muted">Aucune notification.</p>
          ) : (
            <div className="space-y-1.5">
              {studioNotifications.map((item) => {
                const read = item.readBy.some((pseudo) => pseudo.toLowerCase() === actorPseudo.toLowerCase());
                return (
                  <div key={item.id} className={`rounded-lg border px-2.5 py-2 ${read ? 'border-white/8 bg-white/[0.02]' : 'border-accent/20 bg-accent/[0.06]'}`}>
                    <p className="text-[10px] font-medium text-ink-primary">{item.title}</p>
                    <p className="mt-0.5 line-clamp-2 text-[10px] text-ink-secondary">{item.body}</p>
                    <p className="mt-0.5 text-[9px] text-ink-muted">{relativeTime(item.at)}</p>
                  </div>
                );
              })}
            </div>
          )}
          <button type="button" onClick={() => onNavigate('notifications')} className="mt-2 text-[10px] text-ink-secondary hover:text-ink-primary">
            Toutes les notifications →
          </button>
        </Panel>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel className="p-4">
          <SectionHeading title="Activité récente" icon={<Activity className="h-4 w-4" strokeWidth={1.8} />} />
          {studioActivity.length === 0 ? (
            <p className="text-[11px] text-ink-muted">Aucune activité.</p>
          ) : (
            <ul className="space-y-1.5">
              {studioActivity.map((entry) => (
                <li key={entry.id} className="rounded-lg border border-white/8 bg-white/[0.03] px-2.5 py-1.5">
                  <p className="text-[10px] text-ink-secondary">
                    <span className="font-medium text-ink-primary">{entry.actor}</span> · {entry.label}
                  </p>
                  {entry.detail ? <p className="text-[9px] text-ink-muted">{entry.detail}</p> : null}
                  <p className="text-[9px] text-ink-muted">{relativeTime(entry.at)}</p>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel className="p-4">
          <SectionHeading title="À traiter" icon={<Settings2 className="h-4 w-4" strokeWidth={1.8} />} />
          <div className="space-y-1.5 text-[10px]">
            {pendingSubmissions.map((submission) => (
              <div key={submission.id} className="rounded-lg border border-amber-300/15 bg-amber-300/[0.04] p-2">
                <p className="font-medium text-ink-primary">{submission.title}</p>
                <p className="text-ink-muted">En validation · {relativeTime(submission.submittedAt)}</p>
              </div>
            ))}
            {newApplications.slice(0, 3).map((application) => (
              <div key={application.id} className="rounded-lg border border-white/8 bg-white/[0.03] p-2">
                <p className="font-medium text-ink-primary">{application.displayName} a candidaté</p>
                <p className="text-ink-muted">{application.skills.join(' · ') || 'Profil à consulter'}</p>
              </div>
            ))}
            {openTasks.slice(0, 3).map((task) => (
              <div key={task.id} className="rounded-lg border border-white/8 bg-white/[0.03] p-2">
                <p className="font-medium text-ink-primary">{task.title}</p>
                <p className="text-ink-muted">
                  {task.assignees.length > 0 ? task.assignees.join(', ') : 'Non assignée'} ·{' '}
                  {TASK_COLUMNS.find((column) => column.id === task.status)?.label ?? task.status}
                </p>
              </div>
            ))}
            {pendingSubmissions.length === 0 && newApplications.length === 0 && openTasks.length === 0 ? (
              <p className="text-ink-muted">Rien à traiter pour le moment.</p>
            ) : null}
          </div>
        </Panel>
      </div>

      <Panel className="p-4">
        <SectionHeading title="Récompenses disponibles" description="Les badges sont attribués automatiquement selon les données du launcher, ou manuellement par le Super Admin. Les données affichées ici sont celles de la démo locale." icon={<Award className="h-4 w-4" strokeWidth={1.8} />} />
        <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
          {BADGE_DEFINITIONS.filter((badge) => !badge.manualOnly).map((badge) => (
            <div key={badge.id} className="flex items-start gap-2 rounded-lg border border-white/8 bg-white/[0.03] px-2 py-1.5">
              <BadgePill badgeId={badge.id} compact />
              <span className="text-[9px] text-ink-muted">{badge.condition}</span>
            </div>
          ))}
        </div>
      </Panel>
    </div>
  );
}

function NotificationsTab({ studio, actorPseudo }: { studio: Studio; actorPseudo: string }) {
  const notifications = useStudiosStore((state) => state.notifications);
  const markNotificationsRead = useStudiosStore((state) => state.markNotificationsRead);
  const list = useMemo(
    () =>
      notifications
        .filter(
          (item) =>
            item.studioId === studio.id || item.pseudo?.toLowerCase() === actorPseudo.toLowerCase(),
        )
        .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime()),
    [actorPseudo, notifications, studio.id],
  );
  const unread = list.filter(
    (item) => !item.readBy.some((pseudo) => pseudo.toLowerCase() === actorPseudo.toLowerCase()),
  ).length;

  return (
    <Panel className="p-4">
      <SectionHeading
        title="Notifications du studio"
        description={`${list.length} notification(s) · ${unread} non lue(s).`}
        icon={<Bell className="h-4 w-4" strokeWidth={1.8} />}
        actions={
          <GhostButton
            onClick={() => {
              markNotificationsRead(actorPseudo, { studioId: studio.id });
              markNotificationsRead(actorPseudo, {});
            }}
            className="px-2 py-1 text-[10px]"
          >
            <Check className="h-3 w-3" strokeWidth={2} aria-hidden="true" /> Tout marquer comme lu
          </GhostButton>
        }
      />
      {list.length === 0 ? (
        <EmptyState icon={<Bell className="h-5 w-5" strokeWidth={1.6} aria-hidden="true" />} title="Aucune notification" description="Les candidatures, décisions et activités importantes apparaîtront ici." />
      ) : (
        <div className="space-y-1.5">
          {list.map((item) => {
            const read = item.readBy.some((pseudo) => pseudo.toLowerCase() === actorPseudo.toLowerCase());
            return (
              <div key={item.id} className={`rounded-xl border px-3 py-2 ${read ? 'border-white/8 bg-white/[0.02]' : 'border-accent/25 bg-accent/[0.06]'}`}>
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <p className="text-[11px] font-medium text-ink-primary">{item.title}</p>
                  <span className="text-[9px] text-ink-muted">{relativeTime(item.at)}</span>
                </div>
                <p className="mt-0.5 text-[10px] text-ink-secondary">{item.body}</p>
              </div>
            );
          })}
        </div>
      )}
    </Panel>
  );
}

export function StudioManagePage() {
  const actor = useStudioActor();
  const { studio, memberships } = useActiveStudio();
  const setActiveStudio = useStudiosStore((state) => state.setActiveStudio);
  const allStudios = useStudiosStore((state) => state.studios);
  const invites = useStudiosStore((state) => state.invites);
  const respondInvite = useStudiosStore((state) => state.respondInvite);
  const run = useRunStudioAction();
  const [tab, setTab] = useState<TabId>('overview');
  const levels = useStudiosStore((state) => state.levels);

  if (!studio) {
    return (
      <div>
        <div className="mb-5">
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-ink-muted">Espace développeur</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink-primary">Mon studio</h1>
          <p className="mt-1 max-w-2xl text-sm text-ink-secondary">
            Crée ton studio, recrute une équipe et prépare ton premier jeu.
          </p>
        </div>
        <Onboarding />
      </div>
    );
  }

  const allowed = (permission: Parameters<typeof can>[2]) => can(studio, actor.pseudo, permission);
  const tabs: { id: TabId; label: string; visible: boolean }[] = [
    { id: 'overview', label: 'Vue d’ensemble', visible: true },
    { id: 'team', label: 'Équipe', visible: allowed('members.view') },
    { id: 'recruitment', label: 'Recrutement', visible: allowed('recruitment.manage') || allowed('recruitment.decide') },
    { id: 'projects', label: 'Projets', visible: allowed('tasks.manage') || allowed('projects.manage') },
    { id: 'messages', label: 'Messagerie', visible: true },
    { id: 'games', label: 'Jeux', visible: allowed('games.create') || allowed('games.edit') || allowed('games.submit') },
    { id: 'analytics', label: 'Statistiques', visible: allowed('analytics.view') },
    { id: 'identity', label: 'Identité', visible: allowed('studio.identity') },
    { id: 'notifications', label: 'Notifications', visible: true },
  ];
  const visibleTabs = tabs.filter((item) => item.visible);
  const activeTab = visibleTabs.some((item) => item.id === tab) ? tab : 'overview';
  const level = levelProgress(studio.xp, levels);
  const pendingInvites = invites.filter(
    (invite) =>
      invite.status === 'pending' &&
      invite.pseudo.toLowerCase() === actor.pseudo.toLowerCase() &&
      invite.studioId !== studio.id,
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-ink-muted">Espace développeur</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink-primary">Mon studio</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {memberships.length > 1 ? (
            <select
              value={studio.id}
              onChange={(event) => setActiveStudio(event.target.value)}
              className={selectClass}
              aria-label="Choisir le studio actif"
            >
              {memberships.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          ) : null}
          <Link to={`/studios/${studio.slug}`} className="inline-flex items-center gap-1.5 rounded-lg border border-white/14 bg-white/[0.04] px-3 py-2 text-xs font-medium text-ink-primary hover:bg-white/[0.08]">
            <Eye className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" /> Page publique
          </Link>
        </div>
      </div>

      {pendingInvites.length > 0 ? (
        <Panel className="p-3">
          <SectionHeading
            title="Autres invitations"
            description="Tu peux rejoindre plusieurs studios avec le même compte."
            icon={<Mail className="h-4 w-4" strokeWidth={1.8} />}
          />
          <div className="space-y-1.5">
            {pendingInvites.map((invite) => {
              const target = allStudios.find((item) => item.id === invite.studioId);
              return (
                <div key={invite.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/10 bg-black/15 px-2.5 py-2">
                  <p className="text-[10px] text-ink-secondary">
                    <span className="font-medium text-ink-primary">{target?.name ?? 'Studio'}</span> t’invite comme {roleLabel(invite.role)}.
                  </p>
                  <div className="flex gap-1.5">
                    <GhostButton
                      onClick={() => run(() => respondInvite(actor.pseudo, invite.id, false), 'Invitation refusée')}
                      className="px-2 py-1 text-[10px]"
                    >
                      Refuser
                    </GhostButton>
                    <PrimaryButton
                      onClick={() =>
                        run(() => {
                          respondInvite(actor.pseudo, invite.id, true);
                          setActiveStudio(invite.studioId);
                        }, 'Tu as rejoint le studio')
                      }
                      className="px-2 py-1 text-[10px]"
                    >
                      Accepter
                    </PrimaryButton>
                  </div>
                </div>
              );
            })}
          </div>
        </Panel>
      ) : null}

      <Panel className="overflow-hidden">
        <StudioBanner color={studio.color} accent={studio.accent} style={studio.bannerStyle} className="h-24">
          <div className="relative flex h-full items-center gap-3 px-4">
            <StudioLogo initial={studio.logoInitial} color={studio.color} accent={studio.accent} size="lg" />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <p className="truncate text-lg font-semibold text-white">{studio.name}</p>
                <Pill tone={studio.status === 'active' ? 'success' : 'danger'}>
                  {studio.status === 'active' ? 'Actif' : 'Suspendu'}
                </Pill>
              </div>
              <p className="line-clamp-2 text-[11px] text-white/75">{studio.tagline}</p>
            </div>
            <div className="hidden min-w-40 sm:block">
              <div className="rounded-lg bg-black/25 px-2.5 py-1.5 backdrop-blur">
                <p className="text-[9px] uppercase tracking-wider text-white/60">Niveau {level.level}</p>
                <p className="text-xs font-semibold text-white">{level.name}</p>
                <div className="mt-1 h-1 overflow-hidden rounded-full bg-white/20">
                  <div className="h-full rounded-full bg-white" style={{ width: `${level.progress}%` }} />
                </div>
              </div>
            </div>
          </div>
        </StudioBanner>
        {studio.status === 'suspended' ? (
          <div className="border-t border-red-300/20 bg-red-300/[0.06] px-4 py-2 text-[10px] text-red-100">
            Studio suspendu par le Super Admin{studio.suspensionReason ? ` · ${studio.suspensionReason}` : ''}. Les actions de gestion sont bloquées.
          </div>
        ) : null}
      </Panel>

      <Tabs
        tabs={visibleTabs.map((item) => ({ id: item.id, label: item.label }))}
        active={activeTab}
        onChange={setTab}
        ariaLabel="Sections de mon studio"
      />

      {activeTab === 'overview' ? <OverviewTab studio={studio} actorPseudo={actor.pseudo} onNavigate={setTab} /> : null}
      {activeTab === 'team' ? <TeamTab key={studio.id} studio={studio} actorPseudo={actor.pseudo} /> : null}
      {activeTab === 'recruitment' ? <RecruitmentTab key={studio.id} studio={studio} actorPseudo={actor.pseudo} /> : null}
      {activeTab === 'projects' ? <ProjectsTab key={studio.id} studio={studio} actorPseudo={actor.pseudo} /> : null}
      {activeTab === 'messages' ? <MessagesTab key={studio.id} studio={studio} actorPseudo={actor.pseudo} /> : null}
      {activeTab === 'games' ? <GamesTab key={studio.id} studio={studio} actorPseudo={actor.pseudo} /> : null}
      {activeTab === 'analytics' ? <AnalyticsTab key={studio.id} studio={studio} actorPseudo={actor.pseudo} /> : null}
      {activeTab === 'identity' ? <IdentityTab key={studio.id} studio={studio} actorPseudo={actor.pseudo} /> : null}
      {activeTab === 'notifications' ? <NotificationsTab studio={studio} actorPseudo={actor.pseudo} /> : null}

      {!actor.isAdmin ? (
        <p className="flex items-center gap-1.5 text-[10px] text-ink-muted">
          <Building2 className="h-3 w-3" strokeWidth={1.8} aria-hidden="true" />
          Le studio {studio.name} est indépendant de ton compte personnel @{actor.pseudo}.
        </p>
      ) : null}
    </div>
  );
}
