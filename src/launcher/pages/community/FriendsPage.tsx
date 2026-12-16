import { useEffect, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Check, Clock, Search, UserPlus, Users, X } from 'lucide-react';
import { EmptyState, PageHeader } from '@/launcher/components';
import { useCommunityStore } from '@/launcher/community/store';
import type { PublicProfile } from '@/launcher/community/types';
import {
  Pagination,
  SearchInput,
  SectionCard,
  Tabs,
  matchesSearch,
} from '@/launcher/community/ui';
import { PlayerRow } from './PlayerRow';

const FRIEND_TABS = ['friends', 'incoming', 'outgoing', 'discover'] as const;
type FriendTab = (typeof FRIEND_TABS)[number];

const PAGE_SIZE = 8;

function useEnsureCommunity(): void {
  const loaded = useCommunityStore((state) => state.loaded);
  const loading = useCommunityStore((state) => state.loading);
  const load = useCommunityStore((state) => state.load);
  useEffect(() => {
    if (!loaded && !loading) void load();
  }, [loaded, loading, load]);
}

export function FriendsPage() {
  useEnsureCommunity();
  const snapshot = useCommunityStore((state) => state.snapshot);
  const actor = useCommunityStore((state) => state.actor);
  const friendRequest = useCommunityStore((state) => state.friendRequest);
  const friendRespond = useCommunityStore((state) => state.friendRespond);
  const friendCancel = useCommunityStore((state) => state.friendCancel);
  const friendRemove = useCommunityStore((state) => state.friendRemove);
  const [searchParams, setSearchParams] = useSearchParams();
  const rawTab = searchParams.get('tab');
  const tab: FriendTab = FRIEND_TABS.includes(rawTab as FriendTab) ? (rawTab as FriendTab) : 'friends';
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);
  const [busyId, setBusyId] = useState<string | null>(null);

  const setTab = (next: FriendTab) => {
    const params = new URLSearchParams(searchParams);
    if (next === 'friends') params.delete('tab');
    else params.set('tab', next);
    setSearchParams(params, { replace: true });
    setQuery('');
    setPage(0);
  };

  useEffect(() => {
    setPage(0);
  }, [query, tab]);

  if (!snapshot) {
    return (
      <PageHeader
        title="Amis"
        description="Tes amis, les demandes en attente et les joueurs à découvrir."
      />
    );
  }

  const me = snapshot.me;
  const friends = snapshot.profiles.filter((profile) => profile.friendship === 'friends');
  const incoming = snapshot.profiles.filter((profile) => profile.friendship === 'incoming');
  const outgoing = snapshot.profiles.filter((profile) => profile.friendship === 'outgoing');
  const discoverable = snapshot.profiles.filter(
    (profile) => profile.friendship === 'none' || profile.friendship === 'incoming',
  );

  const run = async (profileId: string, action: () => Promise<boolean>) => {
    if (!actor) return;
    setBusyId(profileId);
    try {
      await action();
    } finally {
      setBusyId(null);
    }
  };

  const filterList = (list: PublicProfile[]) =>
    list
      .filter((profile) => matchesSearch(`${profile.displayName} ${profile.username}`, query))
      .sort((left, right) => {
        const onlineDiff = Number(right.online === true) - Number(left.online === true);
        if (onlineDiff !== 0) return onlineDiff;
        return left.displayName.localeCompare(right.displayName, 'fr');
      });

  const renderList = (
    list: PublicProfile[],
    renderActions: (profile: PublicProfile) => ReactNode,
    emptyLabel: string,
  ) => {
    const filtered = filterList(list);
    const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    const safePage = Math.min(page, pageCount - 1);
    const visible = filtered.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);
    if (list.length === 0) {
      return (
        <p className="rounded-xl border border-dashed border-white/12 bg-white/[0.02] px-3 py-8 text-center text-xs text-ink-muted">
          {emptyLabel}
        </p>
      );
    }
    if (filtered.length === 0) {
      return (
        <p className="rounded-xl border border-dashed border-white/12 px-3 py-8 text-center text-xs text-ink-muted">
          Aucun joueur ne correspond à « {query} ».
        </p>
      );
    }
    return (
      <>
        <ul className="space-y-2">
          {visible.map((profile) => (
            <PlayerRow key={profile.id} profile={profile} me={me}>
              {renderActions(profile)}
            </PlayerRow>
          ))}
        </ul>
        <Pagination page={safePage} pageCount={pageCount} onChange={setPage} />
      </>
    );
  };

  const viewProfile = (profile: PublicProfile) => (
    <Link
      to={`/profile/${encodeURIComponent(profile.username)}`}
      className="rounded-lg border border-white/12 bg-white/[0.04] px-2.5 py-1.5 text-[0.6875rem] font-medium text-ink-primary transition-colors hover:bg-white/[0.08]"
    >
      Voir le profil
    </Link>
  );

  return (
    <div className="space-y-5">
      <PageHeader
        title="Amis"
        description="Gère tes amis, réponds aux demandes et découvre les autres comptes locaux. Les jeux en commun sont comparés par identifiant unique."
        actions={
          <button
            type="button"
            onClick={() => setTab('discover')}
            className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-2 text-xs font-semibold text-accent-contrast transition-opacity hover:opacity-90"
          >
            <UserPlus className="h-3.5 w-3.5" strokeWidth={1.9} aria-hidden="true" />
            Ajouter un ami
          </button>
        }
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="liquid-glass-panel flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-3">
          <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-emerald-300/25 bg-emerald-300/10 text-emerald-100">
            <Users className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
          </span>
          <div>
            <p className="text-[0.625rem] font-semibold uppercase tracking-widest text-ink-muted">Amis</p>
            <p className="text-lg font-semibold text-ink-primary">{friends.length}</p>
          </div>
        </div>
        <div className="liquid-glass-panel flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-3">
          <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-amber-300/25 bg-amber-300/10 text-amber-100">
            <Clock className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
          </span>
          <div>
            <p className="text-[0.625rem] font-semibold uppercase tracking-widest text-ink-muted">Demandes reçues</p>
            <p className="text-lg font-semibold text-ink-primary">{incoming.length}</p>
          </div>
        </div>
        <div className="liquid-glass-panel flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-3">
          <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-sky-300/25 bg-sky-300/10 text-sky-100">
            <Search className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
          </span>
          <div>
            <p className="text-[0.625rem] font-semibold uppercase tracking-widest text-ink-muted">À découvrir</p>
            <p className="text-lg font-semibold text-ink-primary">{discoverable.length}</p>
          </div>
        </div>
      </div>

      <Tabs<FriendTab>
        ariaLabel="Sections des amis"
        active={tab}
        onChange={setTab}
        tabs={[
          { id: 'friends', label: 'Mes amis', count: friends.length },
          { id: 'incoming', label: 'Demandes reçues', count: incoming.length },
          { id: 'outgoing', label: 'Demandes envoyées', count: outgoing.length },
          { id: 'discover', label: 'Découvrir', count: discoverable.length },
        ]}
      />

      <SectionCard
        title={
          tab === 'friends'
            ? 'Mes amis'
            : tab === 'incoming'
              ? 'Demandes reçues'
              : tab === 'outgoing'
                ? 'Demandes envoyées'
                : 'Trouver des joueurs'
        }
        description={
          tab === 'friends'
            ? 'Les sections réservées aux amis (bibliothèque, activité, badges) sont visibles selon leurs réglages de confidentialité.'
            : tab === 'incoming'
              ? 'Accepte une demande pour débloquer les sections réservées aux amis. Refuser supprime la demande.'
              : tab === 'outgoing'
                ? 'Tu peux annuler une demande en attente à tout moment.'
                : 'Recherche un compte local par pseudo unique ou pseudo d’affichage, puis envoie une demande d’ami.'
        }
        actions={
          tab !== 'discover' ? (
            <SearchInput
              value={query}
              onChange={setQuery}
              placeholder="Filtrer…"
              label="Filtrer les joueurs"
              className="w-full sm:w-56"
            />
          ) : null
        }
      >
        {tab === 'friends'
          ? renderList(
              friends,
              (profile) => (
                <>
                  {viewProfile(profile)}
                  <button
                    type="button"
                    disabled={busyId === profile.id}
                    onClick={() => void run(profile.id, () => friendRemove(actor!, profile.id))}
                    className="rounded-lg border border-white/12 bg-white/[0.04] px-2.5 py-1.5 text-[0.6875rem] font-medium text-ink-secondary transition-colors hover:bg-white/[0.08] hover:text-ink-primary disabled:opacity-50"
                  >
                    Retirer
                  </button>
                </>
              ),
              'Aucun ami pour le moment. Ouvre « Découvrir » pour envoyer une première demande.',
            )
          : null}

        {tab === 'incoming'
          ? renderList(
              incoming,
              (profile) => (
                <>
                  <button
                    type="button"
                    disabled={busyId === profile.id}
                    onClick={() => void run(profile.id, () => friendRespond(actor!, profile.id, true))}
                    className="inline-flex items-center gap-1 rounded-lg bg-accent px-2.5 py-1.5 text-[0.6875rem] font-semibold text-accent-contrast disabled:opacity-50"
                  >
                    <Check className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                    Accepter
                  </button>
                  <button
                    type="button"
                    disabled={busyId === profile.id}
                    onClick={() => void run(profile.id, () => friendRespond(actor!, profile.id, false))}
                    className="inline-flex items-center gap-1 rounded-lg border border-white/12 bg-white/[0.04] px-2.5 py-1.5 text-[0.6875rem] font-medium text-ink-secondary hover:bg-white/[0.08] hover:text-ink-primary disabled:opacity-50"
                  >
                    <X className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                    Refuser
                  </button>
                </>
              ),
              'Aucune demande d’ami en attente.',
            )
          : null}

        {tab === 'outgoing'
          ? renderList(
              outgoing,
              (profile) => (
                <>
                  {viewProfile(profile)}
                  <button
                    type="button"
                    disabled={busyId === profile.id}
                    onClick={() => void run(profile.id, () => friendCancel(actor!, profile.id))}
                    className="rounded-lg border border-white/12 bg-white/[0.04] px-2.5 py-1.5 text-[0.6875rem] font-medium text-ink-secondary transition-colors hover:bg-white/[0.08] hover:text-ink-primary disabled:opacity-50"
                  >
                    Annuler la demande
                  </button>
                </>
              ),
              'Aucune demande envoyée en attente.',
            )
          : null}

        {tab === 'discover' ? (
          <>
            <SearchInput
              value={query}
              onChange={setQuery}
              placeholder="Rechercher par pseudo unique ou pseudo d’affichage…"
              label="Rechercher un joueur à ajouter"
              className="w-full sm:max-w-md"
            />
            <div className="mt-3">
              {discoverable.length === 0 && snapshot.profiles.length > 0 ? (
                <p className="rounded-xl border border-dashed border-white/12 bg-white/[0.02] px-3 py-8 text-center text-xs text-ink-muted">
                  {friends.length > 0
                    ? 'Tous les autres comptes locaux sont déjà tes amis ou ont une demande en attente.'
                    : 'Aucun autre compte local à découvrir pour le moment.'}
                </p>
              ) : snapshot.profiles.length === 0 ? (
                <EmptyState
                  title="Aucun autre compte local"
                  description="La communauté fonctionne avec les comptes locaux de cet appareil. Ajoute un compte depuis l’écran de connexion, puis reviens ici pour envoyer une demande d’ami."
                  action={
                    <Link
                      to="/welcome?add=1"
                      className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-2 text-sm font-semibold text-accent-contrast"
                    >
                      <UserPlus className="h-4 w-4" strokeWidth={1.9} aria-hidden="true" />
                      Ajouter un compte local
                    </Link>
                  }
                />
              ) : (
                renderList(
                  discoverable,
                  (profile) =>
                    profile.friendship === 'incoming' ? (
                      <>
                        <button
                          type="button"
                          disabled={busyId === profile.id}
                          onClick={() =>
                            void run(profile.id, () => friendRespond(actor!, profile.id, true))
                          }
                          className="inline-flex items-center gap-1 rounded-lg bg-accent px-2.5 py-1.5 text-[0.6875rem] font-semibold text-accent-contrast disabled:opacity-50"
                        >
                          <Check className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                          Accepter
                        </button>
                        {viewProfile(profile)}
                      </>
                    ) : (
                      <>
                        {viewProfile(profile)}
                        <button
                          type="button"
                          disabled={busyId === profile.id}
                          onClick={() => void run(profile.id, () => friendRequest(actor!, profile.id))}
                          className="inline-flex items-center gap-1 rounded-lg bg-accent px-2.5 py-1.5 text-[0.6875rem] font-semibold text-accent-contrast disabled:opacity-50"
                        >
                          <UserPlus className="h-3.5 w-3.5" strokeWidth={1.9} aria-hidden="true" />
                          Ajouter
                        </button>
                      </>
                    ),
                  'Aucun joueur à découvrir.',
                )
              )}
            </div>
          </>
        ) : null}
      </SectionCard>
    </div>
  );
}
