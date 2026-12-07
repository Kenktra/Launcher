import { type ChangeEvent, type FormEvent, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Code2, Save, Share2, Upload, UserCheck } from 'lucide-react';
import type { PublicProfileDto } from '@shared/contracts';
import { developersApi, uploadsApi, usersApi } from '@/api/endpoints';
import { GameCard } from '@/components/game/GameCard';
import { CoverImage } from '@/components/ui/CoverImage';
import { formatDate, formatPlayTime } from '@/config/env';
import { useAuthStore } from '@/stores/authStore';
import { useToastStore } from '@/stores/toastStore';

export function ProfilePage() {
  const { username } = useParams<{ username?: string }>();
  const navigate = useNavigate();
  const currentUser = useAuthStore((s) => s.user);
  const updateProfile = useAuthStore((s) => s.updateProfile);
  const refreshMe = useAuthStore((s) => s.refreshMe);
  const hasAnyRole = useAuthStore((s) => s.hasAnyRole);
  const pushToast = useToastStore((s) => s.pushToast);

  const targetUserName = username || currentUser?.userName || '';
  const isOwnProfile = Boolean(
    currentUser && (!username || username.toLowerCase() === currentUser.userName.toLowerCase()),
  );

  const [profile, setProfile] = useState<PublicProfileDto | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Edit profile state
  const [displayName, setDisplayName] = useState('');
  const [bio, setBio] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);

  // Become developer form
  const [studioName, setStudioName] = useState('');
  const [studioBio, setStudioBio] = useState('');
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [creatingStudio, setCreatingStudio] = useState(false);

  useEffect(() => {
    if (!targetUserName) {
      navigate('/login');
      return;
    }
    let cancelled = false;
    async function load() {
      setIsLoading(true);
      setError(null);
      try {
        const data = await usersApi.getPublicProfile(targetUserName);
        if (cancelled) return;
        setProfile(data);
        setDisplayName(data.displayName || data.userName);
        setBio(data.bio ?? '');
        setAvatarUrl(data.avatarUrl ?? '');
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Profil introuvable');
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, [targetUserName, navigate]);

  const handleAvatarUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingAvatar(true);
    try {
      const uploaded = await uploadsApi.uploadImage(file, 'avatars');
      setAvatarUrl(uploaded.url);
      pushToast({
        tone: 'success',
        title: 'Avatar téléversé',
        description: 'Cliquez sur Enregistrer le profil pour appliquer ce nouvel avatar.',
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Échec de téléversement',
        description: err instanceof Error ? err.message : 'Format PNG/JPEG/WEBP requis (max 10 Mo)',
      });
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const updated = await updateProfile({
        displayName: displayName.trim(),
        bio: bio.trim() || null,
        avatarUrl: avatarUrl.trim() || null,
      });
      setProfile((prev) =>
        prev
          ? {
              ...prev,
              displayName: updated.displayName,
              bio: updated.bio,
              avatarUrl: updated.avatarUrl,
            }
          : prev,
      );
      pushToast({ tone: 'success', title: 'Profil mis à jour' });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Mise à jour refusée',
        description: err instanceof Error ? err.message : 'Erreur serveur',
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleBecomeDeveloper = async (e: FormEvent) => {
    e.preventDefault();
    setCreatingStudio(true);
    try {
      const studio = await developersApi.becomeDeveloper({
        studioName: studioName.trim(),
        bio: studioBio.trim(),
        websiteUrl: websiteUrl.trim() || undefined,
      });
      await refreshMe();
      setProfile((prev) => (prev ? { ...prev, developerStudio: studio } : prev));
      pushToast({
        tone: 'success',
        title: `Studio ${studio.studioName} activé`,
        description: 'Vous avez désormais accès à l’Espace Développeur.',
      });
      navigate('/developer');
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Activation impossible',
        description: err instanceof Error ? err.message : 'Erreur API',
      });
    } finally {
      setCreatingStudio(false);
    }
  };

  const handleShareProfile = async () => {
    if (!profile) return;
    const shareUrl = `${window.location.origin}/u/${encodeURIComponent(profile.userName)}`;
    try {
      await navigator.clipboard?.writeText(shareUrl);
      pushToast({
        tone: 'info',
        title: 'Lien du profil copié',
        description: shareUrl,
      });
    } catch {
      pushToast({ tone: 'info', title: 'URL publique', description: shareUrl });
    }
  };

  if (isLoading) {
    return <div className="h-72 animate-pulse rounded-2xl border border-border-subtle bg-surface" />;
  }

  if (error || !profile) {
    return (
      <div className="rounded-xl border border-red-500/30 bg-surface p-8 text-center">
        <p className="text-sm text-ink-primary">{error || 'Ce profil utilisateur est introuvable.'}</p>
      </div>
    );
  }

  const isAlreadyDev = hasAnyRole(['Developer', 'Administrator', 'SuperAdmin']) || Boolean(profile.developerStudio);

  return (
    <div className="space-y-8">
      {/* Header Card */}
      <section className="rounded-2xl border border-border-strong bg-surface p-6 sm:p-8">
        <div className="flex flex-wrap items-start justify-between gap-6">
          <div className="flex items-center gap-5">
            <div className="h-20 w-20 shrink-0 overflow-hidden rounded-2xl border border-border-strong bg-elevated">
              <CoverImage
                src={avatarUrl || profile.avatarUrl}
                alt={profile.displayName}
                fallbackTitle={profile.displayName || profile.userName}
                className="h-full w-full object-cover"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-2xl font-semibold text-ink-primary">
                  {profile.displayName || profile.userName}
                </h1>
                {profile.roles?.map((r) => (
                  <span
                    key={r}
                    className="rounded-md border border-accent/35 bg-accent-soft px-2 py-0.5 font-mono text-[11px] font-medium text-accent-hover"
                  >
                    {r}
                  </span>
                ))}
              </div>
              <p className="font-mono text-xs text-ink-muted">
                @{profile.userName} • Membre depuis {formatDate(profile.joinedAt)}
              </p>
              {profile.bio ? (
                <p className="max-w-2xl pt-1 text-sm text-ink-secondary">{profile.bio}</p>
              ) : null}
            </div>
          </div>

          <button
            type="button"
            onClick={() => void handleShareProfile()}
            className="inline-flex items-center gap-2 rounded-lg border border-border-subtle bg-elevated px-3.5 py-2 text-xs font-medium text-ink-primary hover:bg-surface-hover"
          >
            <Share2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            <span>Partager le profil</span>
          </button>
        </div>

        {/* Stats Row */}
        <dl className="mt-6 grid grid-cols-2 gap-4 border-t border-border-subtle pt-6 sm:grid-cols-4">
          <div className="rounded-xl border border-border-subtle bg-base p-4">
            <dt className="text-xs text-ink-muted">Lancements enregistrés</dt>
            <dd className="mt-1 text-xl font-semibold text-ink-primary tabular-nums">
              {profile.totalLaunchesCount}
            </dd>
          </div>
          <div className="rounded-xl border border-border-subtle bg-base p-4">
            <dt className="text-xs text-ink-muted">Temps de jeu cumulé</dt>
            <dd className="mt-1 text-xl font-semibold text-ink-primary tabular-nums">
              {formatPlayTime(profile.totalPlayTimeMinutes)}
            </dd>
          </div>
          <div className="rounded-xl border border-border-subtle bg-base p-4">
            <dt className="text-xs text-ink-muted">Jeux favoris</dt>
            <dd className="mt-1 text-xl font-semibold text-ink-primary tabular-nums">
              {profile.favoriteGamesCount}
            </dd>
          </div>
          <div className="rounded-xl border border-border-subtle bg-base p-4">
            <dt className="text-xs text-ink-muted">Avis publiés</dt>
            <dd className="mt-1 text-xl font-semibold text-ink-primary tabular-nums">
              {profile.reviewsCount}
            </dd>
          </div>
        </dl>
      </section>

      {/* Studio Banner if exists */}
      {profile.developerStudio ? (
        <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border-subtle bg-surface p-5">
          <div>
            <div className="flex items-center gap-2">
              <Code2 className="h-4 w-4 text-accent-hover" strokeWidth={1.75} aria-hidden="true" />
              <h2 className="text-sm font-semibold text-ink-primary">
                Studio développeur : {profile.developerStudio.studioName}
              </h2>
              {profile.developerStudio.isVerified ? (
                <span className="inline-flex items-center gap-1 rounded bg-emerald-500/15 px-2 py-0.5 text-[11px] text-emerald-300">
                  <UserCheck className="h-3 w-3" strokeWidth={1.75} aria-hidden="true" />
                  Vérifié
                </span>
              ) : null}
            </div>
            <p className="mt-1 text-xs text-ink-secondary">{profile.developerStudio.bio}</p>
          </div>
          {isOwnProfile ? (
            <Link
              to="/developer"
              className="rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-accent-contrast"
            >
              Ouvrir l'Espace Développeur
            </Link>
          ) : null}
        </section>
      ) : null}

      {/* Own Profile Editing & Developer Upgrade */}
      {isOwnProfile ? (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <form
            onSubmit={(e) => void handleSaveProfile(e)}
            className="rounded-xl border border-border-subtle bg-surface p-6 space-y-4 lg:col-span-7"
          >
            <h2 className="text-base font-semibold text-ink-primary">Modifier mon profil</h2>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="prof-displayname" className="block text-xs font-medium text-ink-secondary mb-1">
                  Nom d'affichage
                </label>
                <input
                  id="prof-displayname"
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="h-9 w-full rounded-lg border border-border-subtle bg-base px-3 text-sm text-ink-primary"
                />
              </div>

              <div>
                <label htmlFor="prof-avatar-upload" className="block text-xs font-medium text-ink-secondary mb-1">
                  Téléverser un avatar (PNG/JPEG/WEBP)
                </label>
                <label
                  htmlFor="prof-avatar-upload"
                  className="flex h-9 cursor-pointer items-center justify-center gap-2 rounded-lg border border-border-subtle bg-elevated px-3 text-xs font-medium text-ink-primary hover:bg-surface-hover"
                >
                  <Upload className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                  <span>{uploadingAvatar ? 'Envoi S3...' : 'Choisir une image'}</span>
                  <input
                    id="prof-avatar-upload"
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(e) => void handleAvatarUpload(e)}
                    className="sr-only"
                  />
                </label>
              </div>
            </div>

            <div>
              <label htmlFor="prof-bio" className="block text-xs font-medium text-ink-secondary mb-1">
                Biographie publique
              </label>
              <textarea
                id="prof-bio"
                rows={3}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Présentez vos genres favoris ou vos créations..."
                className="w-full rounded-lg border border-border-subtle bg-base p-3 text-sm text-ink-primary"
              />
            </div>

            <button
              type="submit"
              disabled={savingProfile}
              className="inline-flex items-center gap-2 rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-accent-contrast hover:bg-accent-hover disabled:opacity-50"
            >
              <Save className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
              <span>{savingProfile ? 'Enregistrement...' : 'Enregistrer le profil'}</span>
            </button>
          </form>

          {!isAlreadyDev ? (
            <form
              onSubmit={(e) => void handleBecomeDeveloper(e)}
              className="rounded-xl border border-border-subtle bg-surface p-6 space-y-4 lg:col-span-5"
            >
              <div className="flex items-center gap-2">
                <Code2 className="h-4 w-4 text-accent-hover" strokeWidth={1.75} aria-hidden="true" />
                <h2 className="text-base font-semibold text-ink-primary">
                  Passer au statut Développeur
                </h2>
              </div>
              <p className="text-xs text-ink-secondary">
                Activez gratuitement votre profil studio pour soumettre vos jeux Web ou Desktop au
                workflow de modération.
              </p>

              <div>
                <label htmlFor="dev-studio" className="block text-xs font-medium text-ink-secondary mb-1">
                  Nom du studio ou créateur
                </label>
                <input
                  id="dev-studio"
                  type="text"
                  required
                  value={studioName}
                  onChange={(e) => setStudioName(e.target.value)}
                  placeholder="Ex: Atelier Orbital"
                  className="h-9 w-full rounded-lg border border-border-subtle bg-base px-3 text-sm text-ink-primary"
                />
              </div>

              <div>
                <label htmlFor="dev-bio" className="block text-xs font-medium text-ink-secondary mb-1">
                  Présentation du studio
                </label>
                <textarea
                  id="dev-bio"
                  rows={2}
                  required
                  value={studioBio}
                  onChange={(e) => setStudioBio(e.target.value)}
                  className="w-full rounded-lg border border-border-subtle bg-base p-2.5 text-sm text-ink-primary"
                />
              </div>

              <div>
                <label htmlFor="dev-site" className="block text-xs font-medium text-ink-secondary mb-1">
                  Site web (optionnel)
                </label>
                <input
                  id="dev-site"
                  type="url"
                  value={websiteUrl}
                  onChange={(e) => setWebsiteUrl(e.target.value)}
                  placeholder="https://..."
                  className="h-9 w-full rounded-lg border border-border-subtle bg-base px-3 text-sm text-ink-primary"
                />
              </div>

              <button
                type="submit"
                disabled={creatingStudio}
                className="w-full rounded-lg border border-accent/40 bg-accent-soft px-4 py-2 text-xs font-semibold text-accent-hover hover:bg-accent hover:text-accent-contrast"
              >
                {creatingStudio ? 'Activation...' : 'Activer mon compte Développeur'}
              </button>
            </form>
          ) : null}
        </div>
      ) : null}

      {/* Favorite games on public profile */}
      {profile.favoriteGames?.length ? (
        <section className="space-y-4">
          <h2 className="text-lg font-semibold text-ink-primary">Jeux favoris</h2>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {profile.favoriteGames.map((g) => (
              <GameCard key={g.id} game={g} />
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
