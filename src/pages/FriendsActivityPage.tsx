import { type FormEvent, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  BarChart2,
  Check,
  Lock,
  Shield,
  Sparkles,
  Trophy,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { CoverImage } from '@/components/ui/CoverImage';
import { useEcosystemStore } from '@/stores/ecosystemStore';

export function FriendsActivityPage() {
  const bundle = useEcosystemStore((s) => s.bundle);
  const isLoading = useEcosystemStore((s) => s.isLoading);
  const friendComparison = useEcosystemStore((s) => s.friendComparison);
  const isComparingFriend = useEcosystemStore((s) => s.isComparingFriend);
  const loadEcosystem = useEcosystemStore((s) => s.loadEcosystem);
  const sendFriendRequest = useEcosystemStore((s) => s.sendFriendRequest);
  const respondToFriend = useEcosystemStore((s) => s.respondToFriend);
  const compareWithFriend = useEcosystemStore((s) => s.compareWithFriend);

  const [friendInput, setFriendInput] = useState('');

  useEffect(() => {
    if (!bundle) {
      void loadEcosystem();
    }
  }, [bundle, loadEcosystem]);

  if (isLoading && !bundle) {
    return <div className="h-96 animate-pulse rounded-2xl border border-white/10 bg-surface" />;
  }
  if (!bundle) return null;

  const { friends, activityFeed, privacy } = bundle;
  const acceptedFriends = friends.filter((f) => f.status === 'accepted');
  const pendingFriends = friends.filter(
    (f) => f.status === 'pending_incoming' || f.status === 'pending_outgoing',
  );

  const handleAddFriend = async (e: FormEvent) => {
    e.preventDefault();
    if (!friendInput.trim()) return;
    await sendFriendRequest(friendInput.trim());
    setFriendInput('');
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <header className="liquid-glass-card flex flex-col justify-between gap-4 rounded-2xl border border-white/16 p-6 lg:flex-row lg:items-center">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-md border border-white/20 bg-white/[0.08] px-2.5 py-0.5 font-mono text-xs font-semibold text-ink-primary">
              <Users className="h-3.5 w-3.5" />
              FRIENDS ACTIVITY — RÉSEAU D’AMIS & COMPARAISON SOUS CONTRÔLE DE CONFIDENTIALITÉ
            </span>
            <span className="inline-flex items-center gap-1 font-mono text-xs text-ink-muted">
              <Shield className="h-3.5 w-3.5" />
              Filtrage serveur actif (Statut profil : {privacy.profileVisibility})
            </span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-ink-primary sm:text-3xl">
            Activité des Amis & Comparaison Statistique
          </h1>
          <p className="max-w-3xl text-sm text-ink-secondary">
            Suivez les découvertes, jeux complétés, badges et Easter Eggs de vos amis, et comparez vos statistiques en respectant strictement les préférences de confidentialité côté serveur.
          </p>
        </div>

        <form onSubmit={(e) => void handleAddFriend(e)} className="flex items-center gap-2">
          <input
            type="text"
            value={friendInput}
            onChange={(e) => setFriendInput(e.target.value)}
            placeholder="Ajouter un ami (@pseudo ou e-mail)..."
            className="h-9 w-64 rounded-xl border border-white/16 bg-surface px-3 text-xs text-ink-primary placeholder:text-ink-muted"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-white/[0.14] px-3.5 py-2 text-xs font-semibold text-ink-primary hover:bg-white/[0.22]"
          >
            <UserPlus className="h-3.5 w-3.5" />
            <span>Ajouter</span>
          </button>
        </form>
      </header>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Left Column: Friends List + Requests */}
        <section className="space-y-4 lg:col-span-6">
          <div className="liquid-glass-card space-y-4 rounded-2xl border border-white/14 p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-ink-primary">
                Mes Amis ({acceptedFriends.length})
              </h2>
              <Link
                to="/profile"
                className="inline-flex items-center gap-1 text-xs font-medium text-ink-secondary hover:text-ink-primary"
              >
                <Lock className="h-3 w-3" />
                <span>Gérer ma confidentialité</span>
              </Link>
            </div>

            <div className="space-y-3">
              {acceptedFriends.map((f) => (
                <div
                  key={f.userId}
                  className="flex flex-col justify-between gap-3 rounded-xl border border-white/12 bg-white/[0.03] p-4 sm:flex-row sm:items-center"
                >
                  <div className="flex items-center gap-3.5">
                    <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-xl border border-white/16 bg-elevated">
                      <CoverImage
                        src={f.avatarUrl}
                        alt={f.displayName}
                        fallbackTitle={f.displayName}
                        className="h-full w-full object-cover"
                      />
                      <span
                        className={`absolute right-1 bottom-1 h-2.5 w-2.5 rounded-full border border-black ${
                          f.isOnline ? 'bg-emerald-400' : 'bg-zinc-500'
                        }`}
                      />
                    </div>

                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-ink-primary">{f.displayName}</span>
                        <span className="font-mono text-xs text-ink-muted">@{f.userName}</span>
                        {f.level !== null && (
                          <span className="rounded-md border border-white/18 bg-white/[0.08] px-2 py-0.5 font-mono text-[10px] font-semibold text-ink-primary">
                            Niv. {f.level}
                          </span>
                        )}
                      </div>

                      <div className="mt-1 text-xs text-ink-secondary">
                        {f.currentActivity || (f.isOnline ? 'En ligne' : 'Hors ligne')}
                      </div>

                      <div className="mt-1.5 flex flex-wrap items-center gap-2 font-mono text-[11px] text-ink-muted">
                        <span>
                          Temps :{' '}
                          {f.totalPlayTimeHours !== null ? (
                            <strong className="text-ink-secondary">{f.totalPlayTimeHours} h</strong>
                          ) : (
                            <span className="inline-flex items-center gap-0.5 text-ink-muted">
                              <Lock className="h-3 w-3" /> Privé
                            </span>
                          )}
                        </span>
                        <span>·</span>
                        <span>
                          Jeux :{' '}
                          {f.reallyPlayedGamesCount !== null ? (
                            <strong className="text-ink-secondary">{f.reallyPlayedGamesCount}</strong>
                          ) : (
                            'Privé'
                          )}
                        </span>
                        <span>·</span>
                        <span>
                          Badges :{' '}
                          {f.badgesUnlockedCount !== null ? (
                            <strong className="text-ink-secondary">{f.badgesUnlockedCount}</strong>
                          ) : (
                            'Privé'
                          )}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void compareWithFriend(f.userName)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-white/22 bg-white/[0.1] px-3 py-1.5 text-xs font-semibold text-ink-primary hover:bg-white/[0.18]"
                    >
                      <BarChart2 className="h-3.5 w-3.5" />
                      <span>Comparer</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void respondToFriend(f.userId, 'remove')}
                      title="Retirer de la liste d'amis"
                      className="rounded-xl border border-white/12 p-1.5 text-ink-muted hover:text-red-300"
                    >
                      <UserMinus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {pendingFriends.length > 0 && (
              <div className="space-y-2 border-t border-white/10 pt-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                  Demandes d’amis en attente ({pendingFriends.length})
                </h3>
                {pendingFriends.map((req) => (
                  <div
                    key={req.userId}
                    className="flex items-center justify-between rounded-xl border border-white/12 bg-black/25 p-3 text-xs"
                  >
                    <div>
                      <span className="font-semibold text-ink-primary">{req.displayName}</span>{' '}
                      <span className="font-mono text-ink-muted">(@{req.userName})</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void respondToFriend(req.userId, 'accept')}
                        className="inline-flex items-center gap-1 rounded-lg border border-white/24 bg-white/[0.12] px-2.5 py-1 font-semibold text-ink-primary"
                      >
                        <Check className="h-3.5 w-3.5" />
                        <span>Accepter</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void respondToFriend(req.userId, 'decline')}
                        className="inline-flex items-center gap-1 rounded-lg border border-white/12 px-2 py-1 text-ink-muted hover:text-red-300"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Right Column: Live FRIENDS ACTIVITY Feed */}
        <section className="space-y-4 lg:col-span-6">
          <div className="liquid-glass-card space-y-4 rounded-2xl border border-white/14 p-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Activity className="h-4 w-4 text-ink-primary" />
                <h2 className="text-base font-bold text-ink-primary">
                  Fil d’Activité Social ({activityFeed.length})
                </h2>
              </div>
              <span className="font-mono text-[11px] text-ink-muted">
                Respecte la confidentialité serveur
              </span>
            </div>

            <div className="space-y-3">
              {activityFeed.map((ev) => (
                <div
                  key={ev.id}
                  className="flex items-start gap-3.5 rounded-xl border border-white/10 bg-black/25 p-3.5 text-xs"
                >
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/16 bg-white/[0.06] text-ink-primary">
                    {ev.eventType === 'easter_egg_discovered' ? (
                      <Sparkles className="h-4 w-4" />
                    ) : ev.eventType === 'badge_unlocked' || ev.eventType === 'game_completed' ? (
                      <Trophy className="h-4 w-4" />
                    ) : (
                      <UserCheck className="h-4 w-4" />
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-ink-primary">
                        {ev.actorDisplayName}{' '}
                        <span className="font-normal text-ink-secondary">{ev.title}</span>
                      </span>
                      <span className="font-mono text-[10px] text-ink-muted">
                        {new Date(ev.createdAt).toLocaleDateString('fr-FR')}
                      </span>
                    </div>
                    <p className="mt-1 text-ink-muted">{ev.description}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>

      {/* Statistical Comparison Modal / Panel */}
      {(friendComparison || isComparingFriend) && (
        <section className="liquid-glass-card space-y-5 rounded-2xl border border-white/22 bg-surface p-6 shadow-2xl">
          <div className="flex items-center justify-between border-b border-white/10 pb-4">
            <div>
              <span className="font-mono text-xs uppercase text-ink-muted">
                COMPARAISON STATISTIQUE BILATÉRALE (FILTRÉE CÔTÉ SERVEUR)
              </span>
              <h2 className="mt-1 text-lg font-bold text-ink-primary">
                Vous vs {friendComparison?.friendDisplayName || '...'}
              </h2>
            </div>

            <button
              type="button"
              onClick={() => void compareWithFriend(null)}
              className="rounded-xl border border-white/14 px-3 py-1.5 text-xs font-medium text-ink-secondary hover:text-ink-primary"
            >
              Fermer la comparaison
            </button>
          </div>

          {friendComparison && (
            <>
              {(!friendComparison.friendPlayTimeAllowed || !friendComparison.friendStatsAllowed) && (
                <div className="flex items-center gap-2.5 rounded-xl border border-white/14 bg-white/[0.04] p-3.5 text-xs text-ink-secondary">
                  <Lock className="h-4 w-4 shrink-0 text-ink-primary" />
                  <span>
                    Certaines statistiques de{' '}
                    <strong>{friendComparison.friendDisplayName}</strong> sont définies sur{' '}
                    <code className="text-ink-primary">Privé</code> et ont été masquées par le serveur.
                  </span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                <div className="rounded-xl border border-white/10 bg-black/25 p-3 text-xs">
                  <span className="block text-[10px] uppercase text-ink-muted">Niveau</span>
                  <span className="mt-1 block font-mono text-sm font-bold text-ink-primary">
                    Vous : {friendComparison.metrics.myLevel} · Ami :{' '}
                    {friendComparison.metrics.friendLevel ?? 'Privé'}
                  </span>
                </div>
                <div className="rounded-xl border border-white/10 bg-black/25 p-3 text-xs">
                  <span className="block text-[10px] uppercase text-ink-muted">Temps total</span>
                  <span className="mt-1 block font-mono text-sm font-bold text-ink-primary">
                    {friendComparison.metrics.myTotalPlayTimeHours}h vs{' '}
                    {friendComparison.metrics.friendTotalPlayTimeHours !== null
                      ? `${friendComparison.metrics.friendTotalPlayTimeHours}h`
                      : 'Privé'}
                  </span>
                </div>
                <div className="rounded-xl border border-white/10 bg-black/25 p-3 text-xs">
                  <span className="block text-[10px] uppercase text-ink-muted">
                    Jeux réellement joués
                  </span>
                  <span className="mt-1 block font-mono text-sm font-bold text-ink-primary">
                    {friendComparison.metrics.myReallyPlayedGames} vs{' '}
                    {friendComparison.metrics.friendReallyPlayedGames ?? 'Privé'}
                  </span>
                </div>
                <div className="rounded-xl border border-white/10 bg-black/25 p-3 text-xs">
                  <span className="block text-[10px] uppercase text-ink-muted">Jeux terminés</span>
                  <span className="mt-1 block font-mono text-sm font-bold text-ink-primary">
                    {friendComparison.metrics.myCompletedGames} vs{' '}
                    {friendComparison.metrics.friendCompletedGames ?? 'Privé'}
                  </span>
                </div>
                <div className="rounded-xl border border-white/10 bg-black/25 p-3 text-xs">
                  <span className="block text-[10px] uppercase text-ink-muted">Badges</span>
                  <span className="mt-1 block font-mono text-sm font-bold text-ink-primary">
                    {friendComparison.metrics.myBadgesCount} vs{' '}
                    {friendComparison.metrics.friendBadgesCount ?? 'Privé'}
                  </span>
                </div>
                <div className="rounded-xl border border-white/10 bg-black/25 p-3 text-xs">
                  <span className="block text-[10px] uppercase text-ink-muted">Easter Eggs</span>
                  <span className="mt-1 block font-mono text-sm font-bold text-ink-primary">
                    {friendComparison.metrics.myEasterEggsCount} vs{' '}
                    {friendComparison.metrics.friendEasterEggsCount ?? 'Privé'}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {friendComparison.sharedGamesComparison.map((g) => (
                  <div
                    key={g.gameId}
                    className="rounded-xl border border-white/10 bg-black/20 p-3.5 text-xs"
                  >
                    <div className="truncate font-semibold text-ink-primary">{g.gameTitle}</div>
                    <div className="mt-2 flex items-center justify-between font-mono text-[11px]">
                      <span className="text-ink-secondary">Vous : {g.myPlayTimeHours} h</span>
                      <span className="text-ink-muted">
                        Ami :{' '}
                        {g.friendPlayTimeHours !== null ? `${g.friendPlayTimeHours} h` : 'Privé'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </section>
      )}
    </div>
  );
}
