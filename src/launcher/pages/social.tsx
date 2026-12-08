import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  Check,
  Cloud,
  CloudOff,
  Copy,
  Loader2,
  Lock,
  RefreshCw,
  ShieldOff,
  Smartphone,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  UserX,
} from 'lucide-react';
import { ConfirmDialog } from '@/components/ui/ModalDialog';
import { CoverImage } from '@/components/ui/CoverImage';
import { useLauncherStore } from '../store';
import {
  EmptyState,
  LoadingScreen,
  PageHeader,
  PlatformBadge,
  ProfileAvatar,
  ProfileLink,
  formatDuration,
  formatRelativeDate,
} from '../components';
import type { FriendItem, Profile, PublicProfileResult, RemoteDevice, RemoteGame } from '../types';

const INPUT_CLASS =
  'w-full rounded-lg border border-white/14 bg-black/20 px-3 py-2.5 text-sm text-ink-primary outline-none placeholder:text-ink-muted focus:border-accent/60';
const LABEL_CLASS = 'mb-1.5 block text-xs font-medium text-ink-secondary';

function LoginForm({ onDone }: { onDone?: () => void }) {
  const login = useLauncherStore((state) => state.login);
  const [pseudo, setPseudo] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await login(pseudo.trim().toLowerCase(), password);
      onDone?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Connexion impossible.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={(event) => void submit(event)} className="space-y-4">
      <label className="block">
        <span className={LABEL_CLASS}>Pseudo</span>
        <input value={pseudo} onChange={(event) => setPseudo(event.target.value)} placeholder="alex" autoComplete="username" className={INPUT_CLASS} />
      </label>
      <label className="block">
        <span className={LABEL_CLASS}>Mot de passe</span>
        <input type="password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="10 caractères minimum" autoComplete="current-password" className={INPUT_CLASS} />
      </label>
      {error ? <p className="rounded-lg border border-red-300/20 bg-red-300/10 px-3 py-2 text-xs text-red-200">{error}</p> : null}
      <button type="submit" disabled={busy} className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-accent px-4 py-2.5 text-sm font-semibold text-accent-contrast disabled:opacity-50">
        {busy ? <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.8} aria-hidden="true" /> : null}
        Se connecter
      </button>
    </form>
  );
}

function RegisterForm({ onDone }: { onDone?: () => void }) {
  const register = useLauncherStore((state) => state.register);
  const [pseudo, setPseudo] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    if (password.length < 10) {
      setError('Le mot de passe doit contenir au moins 10 caractères.');
      return;
    }
    setBusy(true);
    try {
      await register(pseudo.trim().toLowerCase(), password, displayName.trim() || pseudo.trim());
      onDone?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Création impossible.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={(event) => void submit(event)} className="space-y-4">
      <label className="block">
        <span className={LABEL_CLASS}>Pseudo public</span>
        <input value={pseudo} onChange={(event) => setPseudo(event.target.value)} placeholder="alex" autoComplete="username" className={INPUT_CLASS} />
        <span className="mt-1 block text-[11px] text-ink-muted">3 à 32 caractères, lettres minuscules, chiffres, point, tiret ou underscore.</span>
      </label>
      <label className="block">
        <span className={LABEL_CLASS}>Nom affiché</span>
        <input value={displayName} onChange={(event) => setDisplayName(event.target.value)} placeholder="Alex" className={INPUT_CLASS} />
      </label>
      <label className="block">
        <span className={LABEL_CLASS}>Mot de passe</span>
        <input type="password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="10 caractères minimum" autoComplete="new-password" className={INPUT_CLASS} />
      </label>
      <div className="rounded-lg border border-amber-300/20 bg-amber-300/10 px-3 py-2 text-[11px] leading-relaxed text-amber-100">
        Aucun e-mail n’est demandé. Un code de récupération sera affiché une seule fois après la création.
      </div>
      {error ? <p className="rounded-lg border border-red-300/20 bg-red-300/10 px-3 py-2 text-xs text-red-200">{error}</p> : null}
      <button type="submit" disabled={busy} className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-accent px-4 py-2.5 text-sm font-semibold text-accent-contrast disabled:opacity-50">
        {busy ? <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.8} aria-hidden="true" /> : null}
        Créer mon compte
      </button>
    </form>
  );
}

function RecoverForm() {
  const recover = useLauncherStore((state) => state.recover);
  const [pseudo, setPseudo] = useState('');
  const [recoveryCode, setRecoveryCode] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    if (password.length < 10) {
      setError('Le nouveau mot de passe doit contenir au moins 10 caractères.');
      return;
    }
    setBusy(true);
    try {
      await recover(pseudo.trim().toLowerCase(), recoveryCode.trim(), password);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Récupération impossible.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={(event) => void submit(event)} className="space-y-4">
      <label className="block">
        <span className={LABEL_CLASS}>Pseudo</span>
        <input value={pseudo} onChange={(event) => setPseudo(event.target.value)} placeholder="alex" className={INPUT_CLASS} />
      </label>
      <label className="block">
        <span className={LABEL_CLASS}>Code de récupération</span>
        <input value={recoveryCode} onChange={(event) => setRecoveryCode(event.target.value)} placeholder="XXXX-XXXX-…" className={`${INPUT_CLASS} font-mono`} />
      </label>
      <label className="block">
        <span className={LABEL_CLASS}>Nouveau mot de passe</span>
        <input type="password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="10 caractères minimum" autoComplete="new-password" className={INPUT_CLASS} />
      </label>
      <div className="rounded-lg border border-white/10 bg-black/15 px-3 py-2 text-[11px] leading-relaxed text-ink-muted">
        Le code de récupération est à usage unique. Après réinitialisation, un nouveau code sera généré.
      </div>
      {error ? <p className="rounded-lg border border-red-300/20 bg-red-300/10 px-3 py-2 text-xs text-red-200">{error}</p> : null}
      <button type="submit" disabled={busy} className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-accent px-4 py-2.5 text-sm font-semibold text-accent-contrast disabled:opacity-50">
        {busy ? <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.8} aria-hidden="true" /> : null}
        Réinitialiser le mot de passe
      </button>
    </form>
  );
}

function RecoveryCodePanel() {
  const recoveryCode = useLauncherStore((state) => state.recoveryCode);
  const dismiss = useLauncherStore((state) => state.dismissRecoveryCode);
  const [copied, setCopied] = useState(false);

  if (!recoveryCode) return null;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(recoveryCode);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="mb-5 rounded-xl border border-amber-300/30 bg-amber-300/10 p-4">
      <div className="flex items-start gap-3">
        <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-200" strokeWidth={1.8} aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-amber-100">Note ce code de récupération maintenant</p>
          <p className="mt-1 text-xs leading-relaxed text-amber-100/80">
            Il ne sera plus jamais affiché. Sans lui et sans mot de passe, le compte ne peut pas être récupéré.
          </p>
          <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
            <code className="min-w-0 flex-1 overflow-x-auto rounded-lg border border-amber-200/20 bg-black/25 px-3 py-2 font-mono text-sm text-amber-50">
              {recoveryCode}
            </code>
            <button type="button" onClick={() => void copy()} className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-amber-200/25 bg-amber-200/10 px-3 py-2 text-xs font-medium text-amber-100">
              {copied ? <Check className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />}
              {copied ? 'Copié' : 'Copier'}
            </button>
            <button type="button" onClick={dismiss} className="rounded-lg border border-white/15 px-3 py-2 text-xs font-medium text-ink-secondary hover:bg-white/[0.06]">
              J’ai noté
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function AccountPage() {
  const account = useLauncherStore((state) => state.account);
  const supabaseConfigured = useLauncherStore((state) => state.supabaseConfigured);
  const logout = useLauncherStore((state) => state.logout);
  const syncNow = useLauncherStore((state) => state.syncNow);
  const updateSyncProfile = useLauncherStore((state) => state.updateSyncProfile);
  const deleteSyncAccount = useLauncherStore((state) => state.deleteSyncAccount);
  const [tab, setTab] = useState<'login' | 'register' | 'recover'>('login');
  const [displayName, setDisplayName] = useState(account?.profile.displayName ?? '');
  const [bio, setBio] = useState(account?.profile.bio ?? '');
  const [visibility, setVisibility] = useState<Profile['libraryVisibility']>(account?.profile.libraryVisibility ?? 'friends');
  const [saveBusy, setSaveBusy] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deletePassword, setDeletePassword] = useState('');
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    setDisplayName(account?.profile.displayName ?? '');
    setBio(account?.profile.bio ?? '');
    setVisibility(account?.profile.libraryVisibility ?? 'friends');
  }, [account]);

  const saveProfile = async (event: FormEvent) => {
    event.preventDefault();
    setSaveError(null);
    setSaveBusy(true);
    try {
      await updateSyncProfile({ displayName: displayName.trim(), bio: bio.trim(), libraryVisibility: visibility });
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Mise à jour impossible.');
    } finally {
      setSaveBusy(false);
    }
  };

  const confirmDelete = async () => {
    setDeleteError(null);
    setDeleteBusy(true);
    try {
      await deleteSyncAccount(deletePassword);
      setDeleteOpen(false);
      setDeletePassword('');
      navigate('/settings');
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Suppression impossible.');
    } finally {
      setDeleteBusy(false);
    }
  };

  if (account) {
    return (
      <div className="max-w-3xl">
        <PageHeader
          title="Compte de synchronisation"
          description="Ton compte relie tes appareils. Les chemins, exécutables et arguments ne quittent jamais cet appareil."
          actions={
            <button type="button" onClick={() => void syncNow()} className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-2 text-sm font-semibold text-accent-contrast">
              <RefreshCw className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
              Synchroniser
            </button>
          }
        />

        <RecoveryCodePanel />

        <section className="liquid-glass-panel rounded-2xl border border-white/12 bg-white/[0.045] p-5">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
            <ProfileAvatar profile={account.profile} size="lg" />
            <div className="min-w-0 flex-1">
              <h2 className="truncate text-lg font-semibold text-ink-primary">{account.profile.displayName}</h2>
              <p className="text-sm text-ink-secondary">@{account.profile.pseudo}</p>
              <p className="mt-1 text-xs text-ink-muted">
                Bibliothèque {account.profile.libraryVisibility === 'public' ? 'publique' : account.profile.libraryVisibility === 'friends' ? 'visible par les amis' : 'privée'}
              </p>
            </div>
            <button type="button" onClick={() => void logout()} className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/14 bg-white/[0.04] px-3 py-2 text-xs font-medium text-ink-secondary hover:text-ink-primary">
              <CloudOff className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
              Se déconnecter
            </button>
          </div>

          <form onSubmit={(event) => void saveProfile(event)} className="mt-6 space-y-4 border-t border-white/10 pt-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block">
                <span className={LABEL_CLASS}>Nom affiché</span>
                <input value={displayName} onChange={(event) => setDisplayName(event.target.value)} maxLength={60} className={INPUT_CLASS} />
              </label>
              <label className="block">
                <span className={LABEL_CLASS}>Visibilité de la bibliothèque</span>
                <select value={visibility} onChange={(event) => setVisibility(event.target.value as Profile['libraryVisibility'])} className={INPUT_CLASS}>
                  <option value="public">Publique</option>
                  <option value="friends">Amis uniquement</option>
                  <option value="private">Privée</option>
                </select>
              </label>
            </div>
            <label className="block">
              <span className={LABEL_CLASS}>Bio</span>
              <textarea value={bio} onChange={(event) => setBio(event.target.value)} rows={3} maxLength={280} placeholder="Quelques mots sur toi…" className={`${INPUT_CLASS} resize-y`} />
            </label>
            {saveError ? <p className="rounded-lg border border-red-300/20 bg-red-300/10 px-3 py-2 text-xs text-red-200">{saveError}</p> : null}
            <div className="flex justify-end">
              <button type="submit" disabled={saveBusy} className="inline-flex items-center gap-2 rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-accent-contrast disabled:opacity-50">
                {saveBusy ? <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.8} aria-hidden="true" /> : null}
                Enregistrer le profil
              </button>
            </div>
          </form>
        </section>

        <section className="mt-4 rounded-2xl border border-white/10 bg-white/[0.03] p-5">
          <h2 className="text-sm font-semibold text-ink-primary">Appareils et confidentialité</h2>
          <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
            Les autres appareils voient le temps de jeu, les favoris, les thèmes et les jaquettes. Ils ne voient jamais les chemins,
            les exécutables ni les arguments. Les bannis et ignorés restent propres à chaque appareil et sont visibles en lecture seule.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Link to="/devices" className="inline-flex items-center gap-1.5 rounded-lg border border-white/14 bg-white/[0.04] px-3 py-2 text-xs font-medium text-ink-primary">
              <Smartphone className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
              Gérer les appareils
            </Link>
            <Link to="/profile" className="inline-flex items-center gap-1.5 rounded-lg border border-white/14 bg-white/[0.04] px-3 py-2 text-xs font-medium text-ink-primary">
              <Users className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
              Voir mon profil public
            </Link>
          </div>
        </section>

        <section className="mt-4 rounded-2xl border border-red-300/15 bg-red-300/[0.04] p-5">
          <h2 className="text-sm font-semibold text-ink-primary">Supprimer le compte</h2>
          <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
            Le compte, les appareils, les jeux synchronisés et les amitiés sont supprimés définitivement. La bibliothèque locale
            sur cet appareil n’est pas supprimée.
          </p>
          <button type="button" onClick={() => setDeleteOpen(true)} className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-red-300/25 bg-red-300/10 px-3 py-2 text-xs font-medium text-red-200 hover:bg-red-300/15">
            <Trash2 className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
            Supprimer mon compte
          </button>
        </section>

        <ConfirmDialog
          open={deleteOpen}
          onClose={() => setDeleteOpen(false)}
          onConfirm={() => void confirmDelete()}
          title="Supprimer définitivement le compte ?"
          description="Cette action est irréversible. Saisis ton mot de passe pour confirmer."
          confirmLabel="Supprimer"
          destructive
          isBusy={deleteBusy}
        >
          <label className="block">
            <span className={LABEL_CLASS}>Mot de passe</span>
            <input type="password" value={deletePassword} onChange={(event) => setDeletePassword(event.target.value)} className={INPUT_CLASS} autoComplete="current-password" />
          </label>
          {deleteError ? <p className="mt-2 text-xs text-red-200">{deleteError}</p> : null}
        </ConfirmDialog>
      </div>
    );
  }

  return (
    <div className="max-w-3xl">
      <PageHeader
        title="Comptes"
        description="Un compte optionnel pour retrouver ta bibliothèque sur tes autres appareils et partager une sélection avec tes amis."
      />

      <div className="mb-5 rounded-xl border border-white/10 bg-white/[0.035] p-4">
        <div className="flex items-start gap-3">
          {supabaseConfigured ? (
            <Cloud className="mt-0.5 h-5 w-5 shrink-0 text-ink-secondary" strokeWidth={1.7} aria-hidden="true" />
          ) : (
            <CloudOff className="mt-0.5 h-5 w-5 shrink-0 text-amber-200" strokeWidth={1.7} aria-hidden="true" />
          )}
          <div>
            <p className="text-sm font-medium text-ink-primary">
              {supabaseConfigured ? 'Synchronisation optionnelle' : 'Backend de synchronisation non configuré'}
            </p>
            <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
              {supabaseConfigured
                ? 'Ton pseudo et ton mot de passe suffisent. Aucun e-mail n’est envoyé. Un code de récupération à usage unique est fourni à la création.'
                : 'Déploie le backend gratuit décrit dans docs/SUPABASE.md, puis configure VITE_SUPABASE_URL et VITE_SUPABASE_ANON_KEY dans le build. Tant que ce n’est pas fait, l’application reste entièrement locale.'}
            </p>
          </div>
        </div>
      </div>

      <RecoveryCodePanel />

      <div className="liquid-glass-panel rounded-2xl border border-white/12 bg-white/[0.045] p-5">
        <div className="mb-5 flex flex-wrap gap-1.5 rounded-lg border border-white/10 bg-black/15 p-1">
          {[
            { key: 'login' as const, label: 'Se connecter' },
            { key: 'register' as const, label: 'Créer un compte' },
            { key: 'recover' as const, label: 'Récupérer' },
          ].map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key)}
              className={`flex-1 rounded-md px-3 py-2 text-xs font-medium transition-colors ${tab === item.key ? 'bg-white/[0.12] text-ink-primary' : 'text-ink-secondary hover:text-ink-primary'}`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {tab === 'login' ? <LoginForm /> : null}
        {tab === 'register' ? <RegisterForm /> : null}
        {tab === 'recover' ? <RecoverForm /> : null}

        <p className="mt-4 flex items-start gap-1.5 border-t border-white/10 pt-3 text-[11px] leading-relaxed text-ink-muted">
          <Lock className="mt-0.5 h-3 w-3 shrink-0" strokeWidth={1.8} aria-hidden="true" />
          Le mot de passe n’est jamais stocké en clair. Les jetons de session sont conservés par le client natif, pas dans le JavaScript de l’interface.
        </p>
      </div>
    </div>
  );
}

function FriendRow({ item }: { item: FriendItem }) {
  const respondFriend = useLauncherStore((state) => state.respondFriend);
  const isIncoming = item.status === 'pending';
  return (
    <div className="flex items-center gap-2">
      <div className="min-w-0 flex-1">
        <ProfileLink profile={item.profile} />
      </div>
      {isIncoming ? (
        <div className="flex shrink-0 gap-1.5">
          <button type="button" onClick={() => void respondFriend(item.friendshipId, 'accept')} className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-accent text-accent-contrast" title="Accepter">
            <Check className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
          </button>
          <button type="button" onClick={() => void respondFriend(item.friendshipId, 'decline')} className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/12 text-ink-secondary hover:bg-white/[0.06]" title="Refuser">
            <UserX className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
          </button>
        </div>
      ) : (
        <span className="shrink-0 rounded-full border border-white/10 bg-white/[0.04] px-2 py-1 text-[10px] font-medium text-ink-muted">
          {item.status === 'accepted' ? 'Ami' : 'En attente'}
        </span>
      )}
    </div>
  );
}

export function FriendsPage() {
  const account = useLauncherStore((state) => state.account);
  const friends = useLauncherStore((state) => state.friends);
  const searchResults = useLauncherStore((state) => state.searchResults);
  const refreshFriends = useLauncherStore((state) => state.refreshFriends);
  const searchProfiles = useLauncherStore((state) => state.searchProfiles);
  const sendFriendRequest = useLauncherStore((state) => state.sendFriendRequest);
  const [query, setQuery] = useState('');
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    if (account) void refreshFriends();
  }, [account, refreshFriends]);

  if (!account) {
    return (
      <div>
        <PageHeader title="Amis" description="Partage une sélection de ta bibliothèque avec des personnes de confiance." />
        <EmptyState
          icon={<Users className="h-6 w-6" strokeWidth={1.6} aria-hidden="true" />}
          title="Les amis nécessitent un compte"
          description="Crée un compte pseudo + mot de passe pour rechercher des profils, envoyer des demandes et voir les bibliothèques partagées."
          action={<Link to="/account" className="rounded-lg bg-accent px-3 py-2 text-sm font-semibold text-accent-contrast">Créer ou connecter un compte</Link>}
        />
      </div>
    );
  }

  const submitSearch = async (event: FormEvent) => {
    event.preventDefault();
    setSearching(true);
    await searchProfiles(query);
    setSearching(false);
  };

  return (
    <div>
      <PageHeader
        title="Amis"
        description="Les profils sont publics, mais les bibliothèques ne sont visibles que selon la visibilité choisie par chaque personne."
        actions={
          <button type="button" onClick={() => void refreshFriends()} className="inline-flex items-center gap-1.5 rounded-lg border border-white/14 bg-white/[0.04] px-3 py-2 text-sm font-medium text-ink-primary">
            <RefreshCw className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
            Actualiser
          </button>
        }
      />

      <form onSubmit={(event) => void submitSearch(event)} className="mb-5 flex gap-2">
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Rechercher un pseudo…"
          className="min-w-0 flex-1 rounded-lg border border-white/12 bg-black/20 px-3 py-2 text-sm text-ink-primary outline-none placeholder:text-ink-muted focus:border-accent/60"
        />
        <button type="submit" disabled={searching || query.trim().length < 2} className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-2 text-sm font-semibold text-accent-contrast disabled:opacity-50">
          {searching ? <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.8} aria-hidden="true" /> : <Users className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />}
          Chercher
        </button>
      </form>

      {searchResults.length > 0 ? (
        <section className="mb-6">
          <h2 className="mb-2 text-sm font-semibold text-ink-primary">Résultats</h2>
          <div className="space-y-1.5">
            {searchResults.map((profile) => {
              const status = profile.friendshipStatus ?? 'none';
              return (
                <div key={profile.id} className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] p-2">
                  <div className="min-w-0 flex-1">
                    <ProfileLink profile={profile} />
                  </div>
                  {status === 'none' ? (
                    <button type="button" onClick={() => void sendFriendRequest(profile.pseudo)} className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-2.5 py-1.5 text-[11px] font-semibold text-accent-contrast">
                      <UserPlus className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
                      Ajouter
                    </button>
                  ) : (
                    <span className="rounded-full border border-white/10 bg-white/[0.04] px-2 py-1 text-[10px] text-ink-muted">
                      {status === 'accepted' ? 'Ami' : status === 'pending' ? 'En attente' : status === 'blocked' ? 'Bloqué' : 'Indisponible'}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="liquid-glass-panel rounded-2xl border border-white/10 bg-white/[0.035] p-4">
          <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold text-ink-primary">
            <UserCheck className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
            Mes amis ({friends.friends.length})
          </h2>
          {friends.friends.length === 0 ? (
            <p className="py-3 text-xs text-ink-muted">Aucun ami pour le moment. Cherche un pseudo pour commencer.</p>
          ) : (
            <div className="space-y-1.5">
              {friends.friends.map((item) => <FriendRow key={item.friendshipId} item={item} />)}
            </div>
          )}
        </section>

        <section className="liquid-glass-panel rounded-2xl border border-white/10 bg-white/[0.035] p-4">
          <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold text-ink-primary">
            <UserPlus className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
            Demandes reçues ({friends.incoming.length})
          </h2>
          {friends.incoming.length === 0 ? (
            <p className="py-3 text-xs text-ink-muted">Aucune demande en attente.</p>
          ) : (
            <div className="space-y-1.5">
              {friends.incoming.map((item) => <FriendRow key={item.friendshipId} item={item} />)}
            </div>
          )}
        </section>
      </div>

      {friends.outgoing.length > 0 ? (
        <section className="mt-4">
          <h2 className="mb-2 text-sm font-semibold text-ink-primary">Demandes envoyées</h2>
          <div className="space-y-1.5">
            {friends.outgoing.map((item) => <FriendRow key={item.friendshipId} item={item} />)}
          </div>
        </section>
      ) : null}
    </div>
  );
}

function RemoteGameCard({ game }: { game: RemoteGame }) {
  return (
    <div className="liquid-glass-panel overflow-hidden rounded-xl border border-white/10 bg-white/[0.03]">
      <div className="relative aspect-[16/9] bg-black/35">
        <CoverImage src={game.coverThumbUrl} alt={game.title} fallbackTitle={game.title} className="h-full w-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-t from-black/80 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 p-2.5">
          <p className="truncate text-xs font-semibold text-white">{game.title}</p>
          <div className="mt-1 flex items-center gap-2">
            <PlatformBadge platform={game.platform} />
            <span className="text-[10px] text-white/65">{formatDuration(game.playtimeSeconds)}</span>
            <span className="text-[10px] text-white/65">Lecture seule</span>
          </div>
        </div>
      </div>
    </div>
  );
}

export function ProfilePage() {
  const { pseudo } = useParams<{ pseudo?: string }>();
  const localProfile = useLauncherStore((state) => state.profile);
  const games = useLauncherStore((state) => state.games);
  const account = useLauncherStore((state) => state.account);
  const publicProfile = useLauncherStore((state) => state.publicProfile);
  const publicProfileLoading = useLauncherStore((state) => state.publicProfileLoading);
  const loadPublicProfile = useLauncherStore((state) => state.loadPublicProfile);
  const clearPublicProfile = useLauncherStore((state) => state.clearPublicProfile);
  const sendFriendRequest = useLauncherStore((state) => state.sendFriendRequest);
  const blockUser = useLauncherStore((state) => state.blockUser);
  const [blockOpen, setBlockOpen] = useState(false);
  const isSelf = Boolean(pseudo && pseudo === localProfile?.pseudo);

  useEffect(() => {
    if (pseudo && !isSelf) {
      void loadPublicProfile(pseudo);
    } else {
      clearPublicProfile();
    }
    return () => clearPublicProfile();
  }, [pseudo, isSelf, loadPublicProfile, clearPublicProfile]);

  if (!pseudo || isSelf) {
    const favorites = games.filter((game) => game.favorite);
    return (
      <div className="max-w-3xl">
        <PageHeader title="Mon profil" description="Le profil local identifie cet appareil. Le profil public est séparé et optionnel." />
        <section className="liquid-glass-panel rounded-2xl border border-white/12 bg-white/[0.045] p-5">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
            {localProfile ? <ProfileAvatar profile={localProfile} size="lg" /> : null}
            <div className="min-w-0 flex-1">
              <h2 className="text-lg font-semibold text-ink-primary">{localProfile?.displayName ?? 'Profil local'}</h2>
              <p className="text-sm text-ink-secondary">@{localProfile?.pseudo ?? '—'}</p>
              <p className="mt-1 text-xs text-ink-muted">Créé {localProfile ? formatRelativeDate(localProfile.createdAt) : '—'} sur cet appareil</p>
            </div>
            <Link to="/account" className="rounded-lg border border-white/14 bg-white/[0.04] px-3 py-2 text-xs font-medium text-ink-primary">
              {account ? 'Profil public et compte' : 'Créer un compte public'}
            </Link>
          </div>
          <div className="mt-5 grid gap-3 border-t border-white/10 pt-4 sm:grid-cols-3">
            <div><p className="text-[10px] uppercase tracking-wide text-ink-muted">Jeux</p><p className="mt-1 text-xl font-semibold text-ink-primary">{games.length}</p></div>
            <div><p className="text-[10px] uppercase tracking-wide text-ink-muted">Favoris</p><p className="mt-1 text-xl font-semibold text-ink-primary">{favorites.length}</p></div>
            <div><p className="text-[10px] uppercase tracking-wide text-ink-muted">Temps total</p><p className="mt-1 text-xl font-semibold text-ink-primary">{formatDuration(games.reduce((sum, game) => sum + game.playtimeSeconds, 0))}</p></div>
          </div>
        </section>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <Link to="/friends" className="liquid-glass-panel rounded-xl border border-white/10 bg-white/[0.035] p-4 transition-colors hover:bg-white/[0.06]">
            <Users className="h-4 w-4 text-ink-secondary" strokeWidth={1.8} aria-hidden="true" />
            <p className="mt-2 text-sm font-semibold text-ink-primary">Amis</p>
            <p className="text-xs text-ink-muted">Profils, demandes et bibliothèques partagées.</p>
          </Link>
          <Link to="/settings" className="liquid-glass-panel rounded-xl border border-white/10 bg-white/[0.035] p-4 transition-colors hover:bg-white/[0.06]">
            <Smartphone className="h-4 w-4 text-ink-secondary" strokeWidth={1.8} aria-hidden="true" />
            <p className="mt-2 text-sm font-semibold text-ink-primary">Cet appareil</p>
            <p className="text-xs text-ink-muted">Thème, confort et nom de l’appareil.</p>
          </Link>
        </div>
      </div>
    );
  }

  if (publicProfileLoading) {
    return <LoadingScreen label="Chargement du profil…" />;
  }

  if (!publicProfile) {
    return (
      <EmptyState
        icon={<UserX className="h-6 w-6" strokeWidth={1.6} aria-hidden="true" />}
        title="Profil indisponible"
        description="Ce profil n’existe pas, est bloqué ou la synchronisation n’est pas configurée."
        action={<Link to="/friends" className="rounded-lg bg-accent px-3 py-2 text-sm font-semibold text-accent-contrast">Retour aux amis</Link>}
      />
    );
  }

  const profile = publicProfile.profile;
  return (
    <div>
      <PageHeader
        title={profile.displayName}
        description={`@${profile.pseudo}`}
        actions={
          <div className="flex flex-wrap gap-2">
            {publicProfile.friendshipStatus === 'none' ? (
              <button type="button" onClick={() => void sendFriendRequest(profile.pseudo)} className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-2 text-sm font-semibold text-accent-contrast">
                <UserPlus className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
                Ajouter
              </button>
            ) : (
              <span className="rounded-lg border border-white/12 bg-white/[0.04] px-3 py-2 text-xs font-medium text-ink-secondary">
                {publicProfile.friendshipStatus === 'accepted' ? 'Ami' : publicProfile.friendshipStatus === 'pending' ? 'Demande en attente' : 'Indisponible'}
              </span>
            )}
            <button type="button" onClick={() => setBlockOpen(true)} className="inline-flex items-center gap-1.5 rounded-lg border border-white/14 bg-white/[0.04] px-3 py-2 text-xs font-medium text-ink-secondary hover:text-ink-primary">
              <ShieldOff className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
              Bloquer
            </button>
          </div>
        }
      />

      <section className="liquid-glass-panel mb-4 rounded-2xl border border-white/10 bg-white/[0.035] p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <ProfileAvatar profile={profile} size="lg" />
          <div className="min-w-0 flex-1">
            <h2 className="text-lg font-semibold text-ink-primary">{profile.displayName}</h2>
            <p className="text-sm text-ink-secondary">@{profile.pseudo}</p>
            {profile.bio ? <p className="mt-2 max-w-2xl text-sm text-ink-secondary">{profile.bio}</p> : null}
          </div>
          <span className="rounded-full border border-white/10 bg-white/[0.04] px-2.5 py-1 text-[10px] text-ink-muted">
            {profile.libraryVisibility === 'public' ? 'Bibliothèque publique' : profile.libraryVisibility === 'friends' ? 'Bibliothèque amis' : 'Bibliothèque privée'}
          </span>
        </div>
      </section>

      <h2 className="mb-2 text-sm font-semibold text-ink-primary">Bibliothèque partagée</h2>
      {!publicProfile.canViewLibrary ? (
        <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4 text-sm text-ink-secondary">
          <Lock className="mb-2 h-4 w-4" strokeWidth={1.7} aria-hidden="true" />
          Cette bibliothèque est privée ou réservée aux amis acceptés.
        </div>
      ) : publicProfile.library.length === 0 ? (
        <EmptyState title="Bibliothèque vide" description="Cette personne n’a encore partagé aucun jeu synchronisé." />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {publicProfile.library.map((game) => <RemoteGameCard key={game.id} game={game} />)}
        </div>
      )}

      <ConfirmDialog
        open={blockOpen}
        onClose={() => setBlockOpen(false)}
        onConfirm={() => {
          void blockUser(profile.id, true);
          setBlockOpen(false);
        }}
        title={`Bloquer @${profile.pseudo} ?`}
        description="Vous ne pourrez plus voir vos profils ni vos bibliothèques respectives. Tu peux débloquer plus tard depuis les paramètres du compte."
        confirmLabel="Bloquer"
        destructive
      />
    </div>
  );
}

export function DevicesPage() {
  const account = useLauncherStore((state) => state.account);
  const devices = useLauncherStore((state) => state.devices);
  const settings = useLauncherStore((state) => state.settings);
  const refreshDevices = useLauncherStore((state) => state.refreshDevices);
  const revokeDevice = useLauncherStore((state) => state.revokeDevice);
  const [revokeId, setRevokeId] = useState<string | null>(null);

  useEffect(() => {
    if (account) void refreshDevices();
  }, [account, refreshDevices]);

  if (!account) {
    return (
      <div>
        <PageHeader title="Appareils" description="Gère les appareils autorisés à synchroniser ce compte." />
        <EmptyState
          icon={<Smartphone className="h-6 w-6" strokeWidth={1.6} aria-hidden="true" />}
          title="Aucun compte connecté"
          description="Connecte un compte pour voir les appareils qui partagent ta bibliothèque et révoquer ceux que tu ne reconnais pas."
          action={<Link to="/account" className="rounded-lg bg-accent px-3 py-2 text-sm font-semibold text-accent-contrast">Ouvrir les comptes</Link>}
        />
      </div>
    );
  }

  return (
    <div className="max-w-3xl">
      <PageHeader
        title="Appareils"
        description="Chaque appareil a sa propre bibliothèque locale. La révocation coupe la synchronisation de cet appareil."
        actions={
          <button type="button" onClick={() => void refreshDevices()} className="inline-flex items-center gap-1.5 rounded-lg border border-white/14 bg-white/[0.04] px-3 py-2 text-sm font-medium text-ink-primary">
            <RefreshCw className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
            Actualiser
          </button>
        }
      />

      <div className="mb-4 rounded-xl border border-white/10 bg-white/[0.035] p-4">
        <p className="text-xs text-ink-secondary">Cet appareil</p>
        <p className="mt-1 text-sm font-semibold text-ink-primary">{settings.deviceName}</p>
        <p className="mt-1 text-[11px] text-ink-muted">La synchronisation ne transmet jamais les chemins, exécutables ou arguments.</p>
      </div>

      {devices.length === 0 ? (
        <EmptyState title="Aucun appareil synchronisé" description="Lance une synchronisation pour enregistrer cet appareil." />
      ) : (
        <div className="space-y-2">
          {devices.map((device) => (
            <DeviceRow key={device.id} device={device} onRevoke={() => setRevokeId(device.id)} />
          ))}
        </div>
      )}

      <ConfirmDialog
        open={revokeId !== null}
        onClose={() => setRevokeId(null)}
        onConfirm={() => {
          if (revokeId) void revokeDevice(revokeId);
          setRevokeId(null);
        }}
        title="Révoquer cet appareil ?"
        description="Cet appareil ne pourra plus pousser ni recevoir de données. Tu devras générer une nouvelle identité d’appareil pour le réenregistrer."
        confirmLabel="Révoquer"
        destructive
      />
    </div>
  );
}

function DeviceRow({ device, onRevoke }: { device: RemoteDevice; onRevoke: () => void }) {
  const revoked = Boolean(device.revokedAt);
  return (
    <div className="liquid-glass-panel flex flex-col gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-3 sm:flex-row sm:items-center">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className="truncate text-sm font-medium text-ink-primary">{device.name}</p>
          <PlatformBadge platform={device.platform} />
          {revoked ? <span className="rounded border border-red-300/20 bg-red-300/10 px-1.5 py-0.5 text-[10px] text-red-200">Révoqué</span> : null}
        </div>
        <p className="mt-1 text-[10px] text-ink-muted">
          Dernière activité : {formatRelativeDate(device.lastSeenAt)} · <span className="font-mono">{device.id.slice(0, 8)}…</span>
        </p>
      </div>
      {!revoked ? (
        <button type="button" onClick={onRevoke} className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg border border-white/14 px-2.5 py-1.5 text-[11px] font-medium text-ink-secondary hover:bg-white/[0.06] hover:text-ink-primary">
          <ShieldOff className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
          Révoquer
        </button>
      ) : null}
    </div>
  );
}
