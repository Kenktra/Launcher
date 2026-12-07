import { type FormEvent, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { CheckCircle2, Eye, EyeOff, KeyRound, LogIn, MailCheck, Terminal, UserPlus } from 'lucide-react';
import { authApi } from '@/api/endpoints';
import { IS_DEV } from '@/config/env';
import { useAuthStore } from '@/stores/authStore';
import { useToastStore } from '@/stores/toastStore';

const DEV_ACCOUNTS = [
  { label: 'SuperAdmin', identifier: 'superadmin@gamelauncher.local', pass: 'Admin!Game2026#' },
  { label: 'Admin', identifier: 'admin@gamelauncher.local', pass: 'Admin!Game2026#' },
  { label: 'Modérateur', identifier: 'mod@gamelauncher.local', pass: 'Mod!Game2026#' },
  { label: 'Développeur', identifier: 'dev@gamelauncher.local', pass: 'Dev!Game2026#' },
  { label: 'Membre', identifier: 'player@gamelauncher.local', pass: 'Player!Game2026#' },
];

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const login = useAuthStore((s) => s.login);
  const isLoading = useAuthStore((s) => s.isLoading);
  const error = useAuthStore((s) => s.error);
  const clearError = useAuthStore((s) => s.clearError);
  const pushToast = useToastStore((s) => s.pushToast);

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  const redirectTo = (location.state as { from?: string } | null)?.from || '/';

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    clearError();
    setValidationError(null);

    if (!identifier.trim() || !password) {
      setValidationError('Veuillez renseigner votre identifiant et votre mot de passe.');
      return;
    }

    try {
      const res = await login({ identifier: identifier.trim(), password });
      pushToast({
        tone: 'success',
        title: `Connexion réussie`,
        description: `Session ouverte pour ${res.user.displayName || res.user.userName}`,
      });
      navigate(redirectTo, { replace: true });
    } catch {
      // Error stored in authStore
    }
  };

  const handleDevQuickLogin = async (devIdentifier: string, devPass: string) => {
    setIdentifier(devIdentifier);
    setPassword(devPass);
    clearError();
    try {
      const res = await login({ identifier: devIdentifier, password: devPass });
      pushToast({
        tone: 'info',
        title: `Compte dev [DÉMO] connecté`,
        description: `${res.user.userName} (${res.user.roles.join(', ')})`,
      });
      navigate(redirectTo, { replace: true });
    } catch {
      // Displayed via store error
    }
  };

  return (
    <div className="mx-auto my-6 max-w-md space-y-6">
      <div className="liquid-glass-panel rounded-2xl border border-white/14 bg-surface p-6 sm:p-8 space-y-6">
        <div className="flex flex-col items-center text-center space-y-2">
          <div className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-xl border border-white/20 bg-white/[0.06] shadow-[inset_0_1px_0_0_rgba(255,255,255,0.2)]">
            <img
              src="/assets/covers/logo-mark.png"
              alt="Emblème GameLauncher"
              className="h-full w-full object-cover grayscale contrast-125"
            />
          </div>
          <h1 className="text-xl font-semibold text-ink-primary">Connexion à GameLauncher</h1>
          <p className="text-xs text-ink-secondary">
            Connectez-vous pour accéder à votre bibliothèque synchronisée Web et Desktop.
          </p>
        </div>

        {validationError || error ? (
          <div
            role="alert"
            className="rounded-lg border border-white/25 bg-white/[0.08] p-3 text-xs text-ink-primary"
          >
            {validationError || error}
          </div>
        ) : null}

        <form onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-4">
          <div>
            <label htmlFor="login-identifier" className="block text-xs font-medium text-ink-secondary mb-1.5">
              Adresse e-mail ou nom d'utilisateur
            </label>
            <input
              id="login-identifier"
              type="text"
              autoComplete="username"
              required
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="pseudo ou adresse@domaine.fr"
              className="h-10 w-full rounded-lg border border-border-subtle bg-base px-3 text-sm text-ink-primary"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label htmlFor="login-password" className="text-xs font-medium text-ink-secondary">
                Mot de passe
              </label>
              <Link to="/forgot-password" className="text-xs text-accent-hover hover:underline">
                Mot de passe oublié ?
              </Link>
            </div>
            <div className="relative">
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Votre mot de passe"
                className="h-10 w-full rounded-lg border border-border-subtle bg-base pr-10 pl-3 text-sm text-ink-primary"
              />
              <button
                type="button"
                onClick={() => setShowPassword((s) => !s)}
                aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-1 text-ink-muted hover:text-ink-primary"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={isLoading}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-accent px-4 py-2.5 text-sm font-semibold text-accent-contrast transition-colors hover:bg-accent-hover disabled:opacity-50"
          >
            <LogIn className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
            <span>{isLoading ? 'Authentification...' : 'Se connecter'}</span>
          </button>
        </form>

        <div className="flex items-center justify-between border-t border-white/10 pt-4 text-xs text-ink-secondary">
          <span>Nouveau sur la plateforme ?</span>
          <Link to="/register" className="font-medium text-accent-hover hover:underline">
            Créer un compte
          </Link>
        </div>
      </div>

      {IS_DEV ? (
        <div className="liquid-glass-panel rounded-xl border border-white/14 bg-surface/80 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Terminal className="h-4 w-4 text-ink-secondary" strokeWidth={1.75} aria-hidden="true" />
              <span className="text-xs font-semibold text-ink-primary">
                Comptes de test dev [DÉMO]
              </span>
            </div>
            <span className="font-mono text-[10px] text-ink-muted">Mode développement</span>
          </div>
          <p className="text-[11px] text-ink-secondary">
            Accès rapide aux comptes du seeder local pour tester les 6 rôles RBAC :
          </p>
          <div className="flex flex-wrap gap-1.5">
            {DEV_ACCOUNTS.map((acc) => (
              <button
                key={acc.label}
                type="button"
                disabled={isLoading}
                onClick={() => void handleDevQuickLogin(acc.identifier, acc.pass)}
                className="liquid-glass-button rounded-md border border-white/15 bg-base px-2.5 py-1 text-xs font-medium text-ink-primary transition-colors hover:border-white/30 hover:bg-elevated"
              >
                {acc.label}
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function RegisterPage() {
  const navigate = useNavigate();
  const register = useAuthStore((s) => s.register);
  const isLoading = useAuthStore((s) => s.isLoading);
  const error = useAuthStore((s) => s.error);
  const clearError = useAuthStore((s) => s.clearError);
  const pushToast = useToastStore((s) => s.pushToast);

  const [userName, setUserName] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);
  const [confirmationPreview, setConfirmationPreview] = useState<{
    userId: string;
    token: string;
  } | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    clearError();
    setLocalError(null);

    if (userName.trim().length < 3) {
      setLocalError("Le nom d'utilisateur doit contenir au moins 3 caractères.");
      return;
    }
    if (!email.includes('@')) {
      setLocalError('Veuillez saisir une adresse e-mail valide.');
      return;
    }
    if (password.length < 8) {
      setLocalError('Le mot de passe doit contenir au moins 8 caractères.');
      return;
    }
    if (password !== confirmPassword) {
      setLocalError('La confirmation du mot de passe ne correspond pas.');
      return;
    }

    try {
      const res = await register({
        userName: userName.trim(),
        email: email.trim(),
        password,
        displayName: displayName.trim() || userName.trim(),
      });

      if (res.emailConfirmationTokenPreview) {
        setConfirmationPreview({
          userId: res.user.id,
          token: res.emailConfirmationTokenPreview,
        });
      } else {
        pushToast({
          tone: 'success',
          title: 'Compte créé',
          description: `Bienvenue sur GameLauncher, ${res.user.displayName}`,
        });
        navigate('/');
      }
    } catch {
      // Handled via authStore.error
    }
  };

  const handleInstantConfirm = async () => {
    if (!confirmationPreview) return;
    try {
      await authApi.confirmEmail(confirmationPreview);
      await useAuthStore.getState().refreshMe();
      pushToast({
        tone: 'success',
        title: 'Adresse e-mail confirmée',
        description: 'Votre compte est pleinement activé.',
      });
      navigate('/');
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Échec de confirmation',
        description: err instanceof Error ? err.message : 'Jeton invalide',
      });
    }
  };

  return (
    <div className="mx-auto my-6 max-w-md rounded-2xl border border-border-strong bg-surface p-6 sm:p-8 space-y-6">
      <div className="space-y-1.5">
        <h1 className="text-xl font-semibold text-ink-primary">Créer un compte GameLauncher</h1>
        <p className="text-xs text-ink-secondary">
          Un seul compte pour jouer, noter, installer et publier vos créations.
        </p>
      </div>

      {confirmationPreview ? (
        <div className="space-y-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-xs text-emerald-100">
          <div className="flex items-center gap-2 font-semibold">
            <MailCheck className="h-4 w-4 text-emerald-400" strokeWidth={1.75} aria-hidden="true" />
            <span>Inscription enregistrée — Confirmez votre e-mail</span>
          </div>
          <p className="text-ink-secondary">
            Un jeton de confirmation a été généré par le serveur :
          </p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void handleInstantConfirm()}
              className="rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-accent-contrast"
            >
              Confirmer mon e-mail maintenant
            </button>
            <button
              type="button"
              onClick={() => navigate('/')}
              className="rounded-lg border border-border-subtle bg-elevated px-3 py-2 text-xs text-ink-primary"
            >
              Continuer vers l'accueil
            </button>
          </div>
        </div>
      ) : (
        <form onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-4">
          {localError || error ? (
            <div
              role="alert"
              className="rounded-lg border border-red-500/35 bg-red-500/10 p-3 text-xs text-red-200"
            >
              {localError || error}
            </div>
          ) : null}

          <div>
            <label htmlFor="reg-username" className="block text-xs font-medium text-ink-secondary mb-1">
              Nom d'utilisateur (unique)
            </label>
            <input
              id="reg-username"
              type="text"
              autoComplete="username"
              required
              value={userName}
              onChange={(e) => setUserName(e.target.value)}
              placeholder="ex: studio_nova"
              className="h-10 w-full rounded-lg border border-border-subtle bg-base px-3 text-sm text-ink-primary"
            />
          </div>

          <div>
            <label htmlFor="reg-displayname" className="block text-xs font-medium text-ink-secondary mb-1">
              Nom d'affichage
            </label>
            <input
              id="reg-displayname"
              type="text"
              autoComplete="nickname"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder="Pseudo affiché publiquement"
              className="h-10 w-full rounded-lg border border-border-subtle bg-base px-3 text-sm text-ink-primary"
            />
          </div>

          <div>
            <label htmlFor="reg-email" className="block text-xs font-medium text-ink-secondary mb-1">
              Adresse e-mail
            </label>
            <input
              id="reg-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="contact@domaine.fr"
              className="h-10 w-full rounded-lg border border-border-subtle bg-base px-3 text-sm text-ink-primary"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="reg-password" className="block text-xs font-medium text-ink-secondary mb-1">
                Mot de passe
              </label>
              <input
                id="reg-password"
                type="password"
                autoComplete="new-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="8+ caractères"
                className="h-10 w-full rounded-lg border border-border-subtle bg-base px-3 text-sm text-ink-primary"
              />
            </div>

            <div>
              <label htmlFor="reg-confirm" className="block text-xs font-medium text-ink-secondary mb-1">
                Confirmation
              </label>
              <input
                id="reg-confirm"
                type="password"
                autoComplete="new-password"
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Répéter le mot de passe"
                className="h-10 w-full rounded-lg border border-border-subtle bg-base px-3 text-sm text-ink-primary"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={isLoading}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-accent px-4 py-2.5 text-sm font-semibold text-accent-contrast transition-colors hover:bg-accent-hover disabled:opacity-50"
          >
            <UserPlus className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
            <span>{isLoading ? 'Création...' : 'Créer mon compte'}</span>
          </button>
        </form>
      )}

      <div className="flex items-center justify-between border-t border-border-subtle pt-4 text-xs text-ink-secondary">
        <span>Déjà inscrit ?</span>
        <Link to="/login" className="font-medium text-accent-hover hover:underline">
          Se connecter
        </Link>
      </div>
    </div>
  );
}

export function AccountRecoveryPage() {
  const [searchParams] = useSearchParams();
  const location = useLocation();
  const pushToast = useToastStore((s) => s.pushToast);

  const initialMode = location.pathname.includes('confirm-email') ? 'confirm' : 'reset';
  const [mode, setMode] = useState<'reset' | 'confirm'>(initialMode);

  // Password reset state
  const [email, setEmail] = useState(searchParams.get('email') ?? '');
  const [resetToken, setResetToken] = useState(searchParams.get('token') ?? '');
  const [newPassword, setNewPassword] = useState('');
  const [tokenRequested, setTokenRequested] = useState(Boolean(searchParams.get('token')));

  // Email confirm state
  const [confirmUserId, setConfirmUserId] = useState(searchParams.get('userId') ?? '');
  const [confirmToken, setConfirmToken] = useState(searchParams.get('token') ?? '');
  const [busy, setBusy] = useState(false);
  const [doneMessage, setDoneMessage] = useState<string | null>(null);

  const handleRequestReset = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await authApi.forgotPassword(email.trim());
      if (res?.resetTokenPreview) {
        setResetToken(res.resetTokenPreview);
      }
      setTokenRequested(true);
      pushToast({
        tone: 'info',
        title: 'Demande enregistrée',
        description: 'Saisissez le jeton reçu pour définir votre nouveau mot de passe.',
      });
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Échec',
        description: err instanceof Error ? err.message : 'Erreur réseau',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleApplyReset = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await authApi.resetPassword({
        email: email.trim(),
        token: resetToken.trim(),
        newPassword,
      });
      setDoneMessage('Votre mot de passe a été réinitialisé. Vous pouvez vous connecter.');
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Réinitialisation refusée',
        description: err instanceof Error ? err.message : 'Jeton invalide ou expiré',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmEmail = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await authApi.confirmEmail({
        userId: confirmUserId.trim(),
        token: confirmToken.trim(),
      });
      setDoneMessage('Votre adresse e-mail est désormais confirmée.');
    } catch (err) {
      pushToast({
        tone: 'error',
        title: 'Confirmation refusée',
        description: err instanceof Error ? err.message : 'Jeton invalide',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto my-6 max-w-md rounded-2xl border border-border-strong bg-surface p-6 sm:p-8 space-y-6">
      <div className="flex rounded-lg border border-border-subtle bg-base p-1">
        <button
          type="button"
          onClick={() => {
            setMode('reset');
            setDoneMessage(null);
          }}
          className={`flex-1 rounded-md py-1.5 text-xs font-medium ${
            mode === 'reset' ? 'bg-accent text-accent-contrast font-semibold' : 'text-ink-secondary'
          }`}
        >
          Mot de passe oublié
        </button>
        <button
          type="button"
          onClick={() => {
            setMode('confirm');
            setDoneMessage(null);
          }}
          className={`flex-1 rounded-md py-1.5 text-xs font-medium ${
            mode === 'confirm' ? 'bg-accent text-accent-contrast font-semibold' : 'text-ink-secondary'
          }`}
        >
          Confirmer l'e-mail
        </button>
      </div>

      {doneMessage ? (
        <div className="space-y-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-xs text-emerald-200">
          <div className="flex items-center gap-2 font-semibold">
            <CheckCircle2 className="h-4 w-4 text-emerald-400" strokeWidth={1.75} aria-hidden="true" />
            <span>{doneMessage}</span>
          </div>
          <Link
            to="/login"
            className="inline-block rounded-lg bg-accent px-4 py-2 text-xs font-semibold text-accent-contrast"
          >
            Aller à la connexion
          </Link>
        </div>
      ) : mode === 'reset' ? (
        !tokenRequested ? (
          <form onSubmit={(e) => void handleRequestReset(e)} className="space-y-4">
            <h1 className="text-lg font-semibold text-ink-primary">Récupération de mot de passe</h1>
            <div>
              <label htmlFor="rec-email" className="block text-xs font-medium text-ink-secondary mb-1">
                Adresse e-mail du compte
              </label>
              <input
                id="rec-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="h-10 w-full rounded-lg border border-border-subtle bg-base px-3 text-sm text-ink-primary"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-accent px-4 py-2.5 text-sm font-semibold text-accent-contrast"
            >
              <KeyRound className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              <span>{busy ? 'Envoi...' : 'Recevoir un jeton de réinitialisation'}</span>
            </button>
          </form>
        ) : (
          <form onSubmit={(e) => void handleApplyReset(e)} className="space-y-4">
            <h1 className="text-lg font-semibold text-ink-primary">Définir un nouveau mot de passe</h1>
            <div>
              <label htmlFor="rec-token" className="block text-xs font-medium text-ink-secondary mb-1">
                Jeton de réinitialisation
              </label>
              <input
                id="rec-token"
                type="text"
                required
                value={resetToken}
                onChange={(e) => setResetToken(e.target.value)}
                className="h-10 w-full rounded-lg border border-border-subtle bg-base px-3 font-mono text-xs text-ink-primary"
              />
            </div>
            <div>
              <label htmlFor="rec-new-pass" className="block text-xs font-medium text-ink-secondary mb-1">
                Nouveau mot de passe
              </label>
              <input
                id="rec-new-pass"
                type="password"
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="h-10 w-full rounded-lg border border-border-subtle bg-base px-3 text-sm text-ink-primary"
              />
            </div>
            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-lg bg-accent px-4 py-2.5 text-sm font-semibold text-accent-contrast"
            >
              {busy ? 'Validation...' : 'Valider le nouveau mot de passe'}
            </button>
          </form>
        )
      ) : (
        <form onSubmit={(e) => void handleConfirmEmail(e)} className="space-y-4">
          <h1 className="text-lg font-semibold text-ink-primary">Confirmation d'adresse e-mail</h1>
          <div>
            <label htmlFor="conf-userid" className="block text-xs font-medium text-ink-secondary mb-1">
              Identifiant utilisateur
            </label>
            <input
              id="conf-userid"
              type="text"
              required
              value={confirmUserId}
              onChange={(e) => setConfirmUserId(e.target.value)}
              className="h-10 w-full rounded-lg border border-border-subtle bg-base px-3 font-mono text-xs text-ink-primary"
            />
          </div>
          <div>
            <label htmlFor="conf-token" className="block text-xs font-medium text-ink-secondary mb-1">
              Jeton de confirmation
            </label>
            <input
              id="conf-token"
              type="text"
              required
              value={confirmToken}
              onChange={(e) => setConfirmToken(e.target.value)}
              className="h-10 w-full rounded-lg border border-border-subtle bg-base px-3 font-mono text-xs text-ink-primary"
            />
          </div>
          <button
            type="submit"
            disabled={busy}
            className="w-full rounded-lg bg-accent px-4 py-2.5 text-sm font-semibold text-accent-contrast"
          >
            {busy ? 'Vérification...' : 'Confirmer mon adresse'}
          </button>
        </form>
      )}
    </div>
  );
}
