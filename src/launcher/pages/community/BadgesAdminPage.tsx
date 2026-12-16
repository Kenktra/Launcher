import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Loader2, ShieldCheck, Trash2 } from 'lucide-react';
import { EmptyState, PageHeader, formatDuration } from '@/launcher/components';
import { BADGE_BY_ID, MANUAL_BADGES } from '@/launcher/community/badges';
import { useCommunityStore } from '@/launcher/community/store';
import type { BadgeAward, PublicProfile } from '@/launcher/community/types';
import {
  BadgeChip,
  BadgeIcon,
  ProfileAvatar,
  SectionCard,
  formatBadgeDate,
} from '@/launcher/community/ui';
import { NOTE_MAX } from '@/launcher/community/validation';

interface AdminTarget {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string | null;
  accent: string;
  role: string;
  isSelf: boolean;
  /** null quand les badges du profil ne sont pas visibles pour l’administrateur. */
  awards: BadgeAward[] | null;
}

function useEnsureCommunity(): void {
  const loaded = useCommunityStore((state) => state.loaded);
  const loading = useCommunityStore((state) => state.loading);
  const load = useCommunityStore((state) => state.load);
  useEffect(() => {
    if (!loaded && !loading) void load();
  }, [loaded, loading, load]);
}

export function BadgesAdminPage() {
  useEnsureCommunity();
  const snapshot = useCommunityStore((state) => state.snapshot);
  const actor = useCommunityStore((state) => state.actor);
  const awardBadge = useCommunityStore((state) => state.awardBadge);
  const revokeBadge = useCommunityStore((state) => state.revokeBadge);
  const [selectedId, setSelectedId] = useState<string>('');
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const targets = useMemo<AdminTarget[]>(() => {
    if (!snapshot) return [];
    const me = snapshot.me;
    const own: AdminTarget = {
      id: me.id,
      username: me.username,
      displayName: me.displayName,
      avatarUrl: me.avatarUrl,
      accent: me.accent,
      role: me.role,
      isSelf: true,
      awards: me.badges,
    };
    const others: AdminTarget[] = snapshot.profiles.map((profile: PublicProfile) => ({
      id: profile.id,
      username: profile.username,
      displayName: profile.displayName,
      avatarUrl: profile.avatarUrl,
      accent: profile.accent,
      role: profile.role,
      isSelf: false,
      awards: profile.badges,
    }));
    return [own, ...others];
  }, [snapshot]);

  useEffect(() => {
    if (targets.length === 0) return;
    if (!targets.some((target) => target.id === selectedId)) {
      const other = targets.find((target) => !target.isSelf);
      setSelectedId((other ?? targets[0]).id);
    }
  }, [targets, selectedId]);

  if (!snapshot) {
    return (
      <div className="flex min-h-[40vh] flex-col items-center justify-center gap-2 text-ink-secondary">
        <Loader2 className="h-5 w-5 animate-spin" strokeWidth={1.8} aria-hidden="true" />
        <p className="text-xs">Chargement de l’administration des badges…</p>
      </div>
    );
  }

  const me = snapshot.me;
  if (me.role !== 'super-admin') {
    return (
      <div className="space-y-4">
        <Link
          to="/profile?tab=badges"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-secondary hover:text-ink-primary"
        >
          <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
          Retour à mes badges
        </Link>
        <EmptyState
          title="Accès refusé"
          description="Seul un super administrateur autorisé peut attribuer ou retirer des badges manuels. Cette règle est aussi vérifiée côté backend à chaque action."
          action={
            <Link
              to="/profile?tab=badges"
              className="rounded-lg bg-accent px-3 py-2 text-sm font-semibold text-accent-contrast"
            >
              Retour à mon profil
            </Link>
          }
        />
      </div>
    );
  }

  const target = targets.find((item) => item.id === selectedId) ?? targets[0];
  const awards = target?.awards ?? null;
  const awardByBadge = new Map((awards ?? []).map((award) => [award.badgeId, award]));

  const run = async (badgeId: string, action: () => Promise<boolean>) => {
    if (!target) return;
    setBusyKey(badgeId);
    try {
      const ok = await action();
      if (ok) {
        setNotes((current) => ({ ...current, [badgeId]: '' }));
      }
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="space-y-5">
      <Link
        to="/control-center"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-secondary hover:text-ink-primary"
      >
        <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
        Centre de contrôle
      </Link>

      <PageHeader
        title="Administration des badges"
        description="Attribue ou retire les badges manuels. Les badges automatiques sont recalculés par le backend à partir de conditions réelles et ne peuvent pas être retirés manuellement."
        actions={
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-amber-300/25 bg-amber-300/10 px-3 py-2 text-xs font-medium text-amber-100">
            <ShieldCheck className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
            Super administrateur vérifié
          </span>
        }
      />

      <SectionCard
        title="Choisir le profil à gérer"
        description="Toutes les actions sont contrôlées côté backend : le rôle administrateur est relu depuis le compte local actif, jamais fourni par l’interface."
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <label className="block w-full sm:max-w-sm">
            <span className="mb-1 block text-[0.6875rem] font-medium text-ink-secondary">Profil</span>
            <select
              value={target?.id ?? ''}
              onChange={(event) => {
                setSelectedId(event.target.value);
                setNotes({});
              }}
              aria-label="Profil à gérer"
              className="w-full rounded-lg border border-white/14 bg-black/25 px-3 py-2 text-xs text-ink-primary outline-none focus:border-accent/60"
            >
              {targets.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.displayName} (@{item.username}){item.isSelf ? ' — moi' : ''}
                </option>
              ))}
            </select>
          </label>
          {target ? (
            <div className="flex min-w-0 items-center gap-3">
              <ProfileAvatar profile={target} size="lg" />
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-ink-primary">{target.displayName}</p>
                <p className="truncate text-[0.6875rem] text-ink-muted">@{target.username}</p>
                <div className="mt-1 flex flex-wrap gap-1">
                  {awards?.slice(0, 4).map((award) => (
                    <BadgeChip key={award.badgeId} badgeId={award.badgeId} featured={award.featured} />
                  ))}
                </div>
              </div>
            </div>
          ) : null}
        </div>
        {target && awards === null ? (
          <p className="mt-3 rounded-lg border border-amber-300/20 bg-amber-300/[0.06] px-3 py-2 text-[0.6875rem] leading-relaxed text-amber-100/90">
            Les badges de ce profil sont masqués par ses réglages de confidentialité. Tu peux tout de
            même attribuer un badge manuel : le backend refusera un doublon. Le retrait n’est
            proposé que pour les badges visibles.
          </p>
        ) : null}
      </SectionCard>

      <SectionCard
        title="Badges manuels"
        description="Chaque attribution est datée, signée par ton pseudo unique et visible dans l’activité du profil."
      >
        <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
          {MANUAL_BADGES.map((definition) => {
            const award = awardByBadge.get(definition.id);
            const isManualAward = Boolean(award && award.awardedBy);
            const busy = busyKey === definition.id;
            return (
              <article
                key={definition.id}
                className={`flex flex-col gap-2.5 rounded-xl border p-3 ${
                  award ? 'border-white/15 bg-white/[0.05]' : 'border-white/10 bg-black/15'
                }`}
              >
                <div className="flex items-start gap-2.5">
                  <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/12 bg-white/[0.05] text-ink-primary">
                    <BadgeIcon name={definition.icon} className="h-4 w-4" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <h3 className="text-xs font-semibold text-ink-primary">{definition.name}</h3>
                    <p className="text-[0.625rem] uppercase tracking-wide text-ink-muted">
                      {definition.category}
                    </p>
                  </div>
                  {award ? (
                    <span className="shrink-0 rounded-full border border-emerald-300/25 bg-emerald-300/10 px-2 py-0.5 text-[0.5625rem] font-semibold uppercase tracking-wide text-emerald-100">
                      Attribué
                    </span>
                  ) : (
                    <span className="shrink-0 rounded-full border border-white/12 bg-white/[0.04] px-2 py-0.5 text-[0.5625rem] font-semibold uppercase tracking-wide text-ink-muted">
                      Non attribué
                    </span>
                  )}
                </div>
                <p className="text-[0.6875rem] leading-relaxed text-ink-secondary">{definition.description}</p>
                {award ? (
                  <div className="space-y-0.5 text-[0.625rem] text-ink-muted">
                    <p>Attribué le {formatBadgeDate(award.awardedAt)}</p>
                    {award.awardedBy ? <p>Par @{award.awardedBy}</p> : null}
                    {award.note ? <p className="italic text-ink-secondary">« {award.note} »</p> : null}
                    {award.hidden ? <p>Masqué par le joueur sur son profil public.</p> : null}
                  </div>
                ) : null}
                {!award ? (
                  <div className="mt-auto space-y-1.5">
                    <label className="block">
                      <span className="mb-1 block text-[0.625rem] font-medium text-ink-secondary">
                        Note facultative (motif, événement…)
                      </span>
                      <input
                        value={notes[definition.id] ?? ''}
                        onChange={(event) =>
                          setNotes((current) => ({
                            ...current,
                            [definition.id]: event.target.value,
                          }))
                        }
                        maxLength={NOTE_MAX}
                        placeholder="Ex. Participation à la bêta 2026"
                        aria-label={`Note pour ${definition.name}`}
                        className="w-full rounded-lg border border-white/14 bg-black/20 px-2.5 py-1.5 text-[0.6875rem] text-ink-primary outline-none placeholder:text-ink-muted focus:border-accent/60"
                      />
                    </label>
                    <button
                      type="button"
                      disabled={busy || !actor || !target}
                      onClick={() =>
                        target &&
                        void run(definition.id, () =>
                          awardBadge(actor!, target.id, definition.id, notes[definition.id] ?? ''),
                        )
                      }
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-accent px-2.5 py-1.5 text-[0.6875rem] font-semibold text-accent-contrast transition-opacity hover:opacity-90 disabled:opacity-50"
                    >
                      {busy ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={2} aria-hidden="true" />
                      ) : null}
                      Attribuer ce badge
                    </button>
                  </div>
                ) : isManualAward ? (
                  <button
                    type="button"
                    disabled={busy || !actor || !target}
                    onClick={() =>
                      target &&
                      void run(definition.id, () => revokeBadge(actor!, target.id, definition.id))
                    }
                    className="mt-auto inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.04] px-2.5 py-1.5 text-[0.6875rem] font-medium text-ink-secondary transition-colors hover:bg-white/[0.08] hover:text-ink-primary disabled:opacity-50"
                  >
                    {busy ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={2} aria-hidden="true" />
                    ) : (
                      <Trash2 className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
                    )}
                    Retirer ce badge
                  </button>
                ) : null}
              </article>
            );
          })}
        </div>
      </SectionCard>

      <SectionCard
        title="Règles de fonctionnement"
        description="Rappel des règles appliquées par le moteur de badges."
      >
        <ul className="grid gap-2 text-[0.6875rem] leading-relaxed text-ink-secondary sm:grid-cols-2">
          <li className="rounded-lg border border-white/10 bg-black/15 px-3 py-2">
            Les {Object.keys(BADGE_BY_ID).length - MANUAL_BADGES.length} badges automatiques dépendent
            de conditions réelles : ancienneté du compte, jeux, temps de jeu ({formatDuration(36000)} et{' '}
            {formatDuration(360000)}), favoris, amis et profil complet.
          </li>
          <li className="rounded-lg border border-white/10 bg-black/15 px-3 py-2">
            Les {MANUAL_BADGES.length} badges manuels ne peuvent être attribués que par un compte
            local dont le rôle « super-admin » est relu côté backend.
          </li>
          <li className="rounded-lg border border-white/10 bg-black/15 px-3 py-2">
            Un badge automatique déjà obtenu ne peut pas être retiré : il reste acquis. Un badge
            manuel peut être retiré par un administrateur autorisé.
          </li>
          <li className="rounded-lg border border-white/10 bg-black/15 px-3 py-2">
            Le joueur reste maître de ce qui est public : il peut masquer un badge ou le retirer de
            sa vitrine sans perdre le badge.
          </li>
        </ul>
      </SectionCard>
    </div>
  );
}
