import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Globe2, UserPlus, Users } from 'lucide-react';
import { PageHeader } from '@/launcher/components';
import { useCommunityStore } from '@/launcher/community/store';
import type { ActivityEvent } from '@/launcher/community/types';
import {
  BadgeChip,
  ProfileAvatar,
  SearchInput,
  SectionCard,
  Tabs,
  formatMemberSince,
  matchesSearch,
} from '@/launcher/community/ui';
import { useCatalogEntries, catalogMap } from '@/launcher/catalog/lookup';
import { ActivityList } from './ActivityRow';
import { PlayerRow } from './PlayerRow';

type FeedFilter = 'all' | 'friends' | 'me';

function useEnsureCommunity(): void {
  const loaded = useCommunityStore((state) => state.loaded);
  const loading = useCommunityStore((state) => state.loading);
  const load = useCommunityStore((state) => state.load);
  useEffect(() => {
    if (!loaded && !loading) void load();
  }, [loaded, loading, load]);
}

export function CommunityPage() {
  useEnsureCommunity();
  const snapshot = useCommunityStore((state) => state.snapshot);
  const actor = useCommunityStore((state) => state.actor);
  const friendRequest = useCommunityStore((state) => state.friendRequest);
  const [query, setQuery] = useState('');
  const [feedFilter, setFeedFilter] = useState<FeedFilter>('all');
  const [feedLimit, setFeedLimit] = useState(15);
  const [busyId, setBusyId] = useState<string | null>(null);
  const catalog = useCatalogEntries();
  const catalogById = useMemo(() => catalogMap(catalog), [catalog]);

  useEffect(() => {
    setFeedLimit(15);
  }, [feedFilter]);

  if (!snapshot) {
    return (
      <PageHeader
        title="Communauté"
        description="Recherche des joueurs, consulte leurs profils et retrouve l’activité de tes amis."
      />
    );
  }

  const me = snapshot.me;
  const profilesById = new Map(snapshot.profiles.map((profile) => [profile.id, profile]));
  const searchResults = query.trim()
    ? snapshot.profiles
        .filter((profile) => matchesSearch(`${profile.displayName} ${profile.username}`, query))
        .sort((left, right) => left.displayName.localeCompare(right.displayName, 'fr'))
    : [];
  const suggestions = [...snapshot.profiles]
    .filter((profile) => profile.friendship === 'none' || profile.friendship === 'incoming')
    .sort((left, right) => {
      const onlineDiff = Number(right.online === true) - Number(left.online === true);
      if (onlineDiff !== 0) return onlineDiff;
      return left.displayName.localeCompare(right.displayName, 'fr');
    })
    .slice(0, 5);
  const feedEvents: ActivityEvent[] = snapshot.activity.filter((event) => {
    if (feedFilter === 'me') return event.profileId === me.id;
    if (feedFilter === 'friends') {
      if (event.profileId === me.id) return false;
      const actorProfile = profilesById.get(event.profileId);
      return actorProfile?.friendship === 'friends';
    }
    return true;
  });
  const featured = me.badges.filter((award) => award.featured && !award.hidden).slice(0, 4);

  const addFriend = async (profileId: string) => {
    if (!actor) return;
    setBusyId(profileId);
    try {
      await friendRequest(actor, profileId);
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Communauté"
        description="Les profils réels des comptes locaux de cet appareil : identité, bibliothèque, badges et activité, filtrés selon leur confidentialité."
        actions={
          <Link
            to="/friends"
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/14 bg-white/[0.05] px-3 py-2 text-xs font-medium text-ink-primary transition-colors hover:bg-white/[0.09]"
          >
            <Users className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
            Gérer mes amis
          </Link>
        }
      />

      <SectionCard
        title="Rechercher un joueur"
        description="Cherche par pseudo unique (@username) ou par pseudo d’affichage. Un pseudo unique identifie un seul compte."
      >
        <SearchInput
          value={query}
          onChange={setQuery}
          placeholder="Rechercher un joueur…"
          label="Rechercher un joueur"
          className="w-full sm:max-w-md"
        />
        {query.trim() ? (
          searchResults.length === 0 ? (
            <p className="mt-3 rounded-xl border border-dashed border-white/12 px-3 py-5 text-center text-xs text-ink-muted">
              Aucun joueur ne correspond à « {query} ». La communauté regroupe uniquement les
              comptes locaux créés sur cet appareil.
            </p>
          ) : (
            <ul className="mt-3 space-y-2">
              {searchResults.slice(0, 8).map((profile) => (
                <PlayerRow key={profile.id} profile={profile} me={me}>
                  <Link
                    to={`/profile/${encodeURIComponent(profile.username)}`}
                    className="rounded-lg border border-white/12 bg-white/[0.04] px-2.5 py-1.5 text-[0.6875rem] font-medium text-ink-primary hover:bg-white/[0.08]"
                  >
                    Voir le profil
                  </Link>
                  {profile.friendship === 'none' ? (
                    <button
                      type="button"
                      disabled={busyId === profile.id}
                      onClick={() => void addFriend(profile.id)}
                      className="inline-flex items-center gap-1 rounded-lg bg-accent px-2.5 py-1.5 text-[0.6875rem] font-semibold text-accent-contrast disabled:opacity-50"
                    >
                      <UserPlus className="h-3.5 w-3.5" strokeWidth={1.9} aria-hidden="true" />
                      Ajouter
                    </button>
                  ) : null}
                </PlayerRow>
              ))}
            </ul>
          )
        ) : (
          <p className="mt-3 text-[0.6875rem] text-ink-muted">
            {snapshot.profiles.length} autre(s) compte(s) local(aux) dans la communauté.
          </p>
        )}
      </SectionCard>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-4">
          <Tabs<FeedFilter>
            ariaLabel="Filtres du flux d’activité"
            active={feedFilter}
            onChange={setFeedFilter}
            tabs={[
              { id: 'all', label: 'Toute l’activité' },
              { id: 'friends', label: 'Mes amis' },
              { id: 'me', label: 'Mon activité' },
            ]}
          />
          <SectionCard
            title="Flux d’activité"
            description="Chaque événement affiché est réel et déjà filtré côté backend selon la confidentialité des profils."
          >
            <ActivityList
              events={feedEvents.slice(0, feedLimit)}
              emptyLabel={
                feedFilter === 'friends' && snapshot.profiles.every((profile) => profile.friendship !== 'friends')
                  ? 'Ajoute des amis pour voir leur activité ici.'
                  : 'Aucune activité visible pour le moment.'
              }
              gameTitleFor={(gameId) => catalogById.get(gameId)?.title}
            />
            {feedEvents.length > feedLimit ? (
              <div className="mt-3 flex justify-center">
                <button
                  type="button"
                  onClick={() => setFeedLimit((value) => value + 15)}
                  className="rounded-lg border border-white/12 bg-white/[0.04] px-3 py-1.5 text-[0.6875rem] font-medium text-ink-secondary hover:bg-white/[0.08] hover:text-ink-primary"
                >
                  Afficher plus ({feedEvents.length - feedLimit} restants)
                </button>
              </div>
            ) : null}
          </SectionCard>
        </div>

        <div className="min-w-0 space-y-4">
          <SectionCard title="Ma carte de profil">
            <div className="flex items-center gap-3">
              <ProfileAvatar profile={me} size="lg" />
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-ink-primary">{me.displayName}</p>
                <p className="truncate text-[0.6875rem] text-ink-muted">@{me.username}</p>
                <p className="mt-0.5 text-[0.625rem] text-ink-muted">
                  Niveau {me.stats.level} · Membre depuis {formatMemberSince(me.createdAt)}
                </p>
              </div>
            </div>
            {featured.length > 0 ? (
              <div className="mt-3 flex flex-wrap gap-1">
                {featured.map((award) => (
                  <BadgeChip key={award.badgeId} badgeId={award.badgeId} featured />
                ))}
              </div>
            ) : null}
            <div className="mt-3 grid grid-cols-3 gap-1.5 text-center">
              <div className="rounded-lg border border-white/10 bg-black/15 px-1.5 py-2">
                <p className="text-sm font-semibold text-ink-primary">{me.stats.libraryCount}</p>
                <p className="text-[0.5625rem] uppercase tracking-wide text-ink-muted">Jeux</p>
              </div>
              <div className="rounded-lg border border-white/10 bg-black/15 px-1.5 py-2">
                <p className="text-sm font-semibold text-ink-primary">{me.stats.friendsCount}</p>
                <p className="text-[0.5625rem] uppercase tracking-wide text-ink-muted">Amis</p>
              </div>
              <div className="rounded-lg border border-white/10 bg-black/15 px-1.5 py-2">
                <p className="text-sm font-semibold text-ink-primary">{me.badges.length}</p>
                <p className="text-[0.5625rem] uppercase tracking-wide text-ink-muted">Badges</p>
              </div>
            </div>
            <Link
              to="/profile"
              className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-accent px-3 py-2 text-xs font-semibold text-accent-contrast transition-opacity hover:opacity-90"
            >
              Ouvrir mon profil
              <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.9} aria-hidden="true" />
            </Link>
          </SectionCard>

          <SectionCard
            title="Suggestions"
            description="Comptes locaux que tu peux ajouter en ami."
            actions={
              <Link to="/friends?tab=discover" className="text-[0.6875rem] font-medium text-accent hover:underline">
                Tout voir
              </Link>
            }
          >
            {suggestions.length === 0 ? (
              <p className="text-xs leading-relaxed text-ink-muted">
                {snapshot.profiles.length === 0
                  ? 'Aucun autre compte local pour le moment. Crée un second compte local depuis l’écran de connexion pour tester la communauté.'
                  : 'Aucune suggestion : tu as déjà ajouté ou invité tous les comptes locaux.'}
              </p>
            ) : (
              <ul className="space-y-2">
                {suggestions.map((profile) => (
                  <li key={profile.id} className="flex items-center gap-2.5">
                    <Link to={`/profile/${encodeURIComponent(profile.username)}`} className="shrink-0">
                      <ProfileAvatar
                        profile={profile}
                        size="sm"
                        online={profile.online}
                        showStatus={profile.online !== null}
                      />
                    </Link>
                    <div className="min-w-0 flex-1">
                      <Link
                        to={`/profile/${encodeURIComponent(profile.username)}`}
                        className="block truncate text-xs font-medium text-ink-primary hover:underline"
                      >
                        {profile.displayName}
                      </Link>
                      <p className="truncate text-[0.625rem] text-ink-muted">@{profile.username}</p>
                    </div>
                    {profile.friendship === 'none' ? (
                      <button
                        type="button"
                        disabled={busyId === profile.id}
                        onClick={() => void addFriend(profile.id)}
                        aria-label={`Ajouter ${profile.displayName} en ami`}
                        className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/12 bg-white/[0.04] text-ink-secondary transition-colors hover:bg-white/[0.09] hover:text-ink-primary disabled:opacity-50"
                      >
                        <UserPlus className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
                      </button>
                    ) : (
                      <span className="shrink-0 rounded-md border border-white/10 bg-white/[0.03] px-1.5 py-0.5 text-[0.625rem] text-ink-muted">
                        Demande reçue
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>

          <SectionCard title="Périmètre de la communauté">
            <p className="flex items-start gap-2 text-[0.6875rem] leading-relaxed text-ink-muted">
              <Globe2 className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.8} aria-hidden="true" />
              Tous les profils, badges et activités affichés proviennent des comptes locaux réels de
              cet appareil. Aucun utilisateur fictif n’est créé. Les réglages de confidentialité sont
              appliqués dans le backend avant l’envoi des données.
            </p>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {me.badges.length > 0 ? (
                <Link
                  to="/profile?tab=badges"
                  className="rounded-lg border border-white/12 bg-white/[0.04] px-2.5 py-1.5 text-[0.6875rem] font-medium text-ink-secondary hover:bg-white/[0.08] hover:text-ink-primary"
                >
                  Gérer mes badges
                </Link>
              ) : null}
              {me.role === 'super-admin' ? (
                <Link
                  to="/admin/badges"
                  className="rounded-lg border border-amber-300/25 bg-amber-300/10 px-2.5 py-1.5 text-[0.6875rem] font-medium text-amber-100 hover:bg-amber-300/15"
                >
                  Administration des badges
                </Link>
              ) : null}
            </div>
          </SectionCard>
        </div>
      </div>
    </div>
  );
}
