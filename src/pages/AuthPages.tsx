import { type FormEvent, useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  LockKeyhole,
  LogIn,
  ShieldCheck,
  UserPlus,
  UserRound,
} from 'lucide-react';
import type { AuthResponseDto } from '@shared/contracts';
import { authApi } from '@/api/endpoints';
import { ApiClientError } from '@/api/httpClient';
import { platformApi } from '@/api/platformApi';
import { useAuthStore } from '@/stores/authStore';
import { useToastStore } from '@/stores/toastStore';

function GlassCard({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`glass-frame rounded-[26px] p-1.5 ${className}`}>
      <div className="glass-panel rounded-[20px] p-6 sm:p-8">{children}</div>
    </div>
  );
}

function FieldError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div
      role="alert"
      className="flex items-start gap-2 rounded-xl border border-red-400/28 bg-red-500/10 px-3 py-2.5 text-xs text-red-100"
    >
      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-300" strokeWidth={2} />
      <span>{message}</span>
    </div>
  );
}

function LogoBlock() {
  return (
    <div className="flex flex-col items-center gap-3 text-center">
      <span className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-2xl border border-white/25 bg-white/[0.08] shadow-[inset_0_1px_0_rgba(255,255,255,0.35)]">
        <img src="/assets/covers/logo-mark.png" alt="" className="h-full w-full object-cover" />
      </span>
    </div>
  );
}

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const login = useAuthStore((s) => s.login);
  const isLoading = useAuthStore((s) => s.isLoading);
  const clearError = useAuthStore((s) => s.clearError);
  const pushToast = useToastStore((s) => s.pushToast);

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [bootstrapRequired, setBootstrapRequired] = useState(false);
  const [retryAfter, setRetryAfter] = useState(0);

  const redirectTo = (location.state as { from?: string } | null)?.from || '/';

  useEffect(() => {
    if (retryAfter <= 0) return;
    const timer = setInterval(() => setRetryAfter((v) => Math.max(0, v - 1)), 1000);
    return () => clearInterval(timer);
  }, [retryAfter]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    clearError();
    setError(null);
    setBootstrapRequired(false);
    if (!identifier.trim() || !password) {
      setError('Renseignez votre nom d’utilisateur et votre mot de passe.');
      return;
    }
    try {
      const res = await login({ identifier: identifier.trim(), password });
      pushToast({
        tone: 'success',
        title: 'Connexion réussie',
        description: `Bienvenue ${res.user.displayName || res.user.userName}.`,
      });
      navigate(redirectTo, { replace: true });
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.message);
        setBootstrapRequired(err.code === 'SUPERADMIN_BOOTSTRAP_REQUIRED');
        if (err.status === 429) {
          const header = err.errors[0] ?? '';
          const match = header.match(/(\d+)\s*s/);
          setRetryAfter(match ? Number(match[1]) : 60);
        }
      } else {
        setError(err instanceof Error ? err.message : 'Connexion impossible.');
      }
    }
  };

  return (
    <div className="mx-auto my-8 w-full max-w-md space-y-4 sm:my-14">
      <GlassCard>
        <div className="space-y-6">
          <LogoBlock />
          <div className="space-y-1.5 text-center">
            <h1 className="text-xl font-semibold tracking-tight">Connexion au launcher</h1>
            <p className="text-xs leading-relaxed text-ink-secondary">
              Utilisez votre nom d’utilisateur et votre mot de passe. Les sessions sont limitées dans le temps.
            </p>
          </div>

          <FieldError message={error} />

          {bootstrapRequired ? (
            <Link
              to="/superadmin-bootstrap"
              className="flex items-center justify-between gap-2 rounded-xl border border-white/20 bg-white/[0.06] px-3.5 py-3 text-xs text-ink-primary transition-colors hover:bg-white/[0.1]"
            >
              <span className="inline-flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-accent" strokeWidth={1.9} />
                Initialiser le Super Admin
              </span>
              <ArrowLeft className="h-3.5 w-3.5 rotate-180" />
            </Link>
          ) : null}

          <form onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-4">
            <div>
              <label htmlFor="login-identifier" className="mb-1.5 block text-xs font-medium text-ink-secondary">
                Nom d’utilisateur
              </label>
              <div className="relative">
                <UserRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" strokeWidth={1.8} />
                <input
                  id="login-identifier"
                  type="text"
                  autoComplete="username"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="votre pseudo"
                  className="h-11 w-full rounded-xl border border-white/14 bg-black/20 pl-10 pr-3 text-sm text-ink-primary placeholder:text-ink-muted"
                />
              </div>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label htmlFor="login-password" className="text-xs font-medium text-ink-secondary">
                  Mot de passe
                </label>
                <Link to="/forgot-password" className="text-[11px] text-accent hover:underline">
                  Mot de passe oublié ?
                </Link>
              </div>
              <div className="relative">
                <LockKeyhole className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" strokeWidth={1.8} />
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="h-11 w-full rounded-xl border border-white/14 bg-black/20 pl-10 pr-10 text-sm text-ink-primary placeholder:text-ink-muted"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-ink-muted hover:text-ink-primary"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={isLoading || retryAfter > 0}
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 text-sm font-semibold text-accent-contrast transition-transform hover:-translate-y-px disabled:opacity-50"
            >
              {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <LogIn className="h-4 w-4" strokeWidth={2.1} />}
              {retryAfter > 0 ? `Réessayez dans ${retryAfter}s` : isLoading ? 'Connexion…' : 'Se connecter'}
            </button>
          </form>

          <div className="flex items-center justify-between border-t border-white/10 pt-4 text-xs text-ink-secondary">
            <span>Pas encore de compte ?</span>
            <Link to="/register" className="font-medium text-accent hover:underline">
              Créer un compte
            </Link>
          </div>

          <p className="text-center text-[10px] leading-relaxed text-ink-muted">
            Connexion protégée : limitation des tentatives, comptes désactivés bloqués,
            journalisation des accès.
          </p>
        </div>
      </GlassCard>

      <Link
        to="/welcome"
        className="mx-auto flex w-fit items-center gap-1.5 text-[11px] text-ink-muted transition-colors hover:text-ink-primary"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> Retour à la présentation
      </Link>
    </div>
  );
}

export function RegisterPage() {
  const navigate = useNavigate();
  const register = useAuthStore((s) => s.register);
  const isLoading = useAuthStore((s) => s.isLoading);
  const clearError = useAuthStore((s) => s.clearError);
  const pushToast = useToastStore((s) => s.pushToast);

  const [userName, setUserName] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const strength = (() => {
    let score = 0;
    if (password.length >= 10) score += 1;
    if (/[A-Z]/.test(password)) score += 1;
    if (/[0-9]/.test(password)) score += 1;
    if (/[^A-Za-z0-9]/.test(password)) score += 1;
    return score;
  })();

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    clearError();
    setError(null);
    if (!/^[A-Za-z0-9_.-]{3,32}$/.test(userName.trim())) {
      setError('Le nom d’utilisateur doit contenir 3 à 32 caractères (lettres, chiffres, . _ -).');
      return;
    }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim())) {
      setError('Adresse e-mail invalide.');
      return;
    }
    if (password.length < 10 || !/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
      setError('Le mot de passe doit contenir au moins 10 caractères, avec lettres et chiffres.');
      return;
    }
    if (password !== confirmPassword) {
      setError('La confirmation ne correspond pas.');
      return;
    }
    try {
      const res = await register({
        userName: userName.trim(),
        email: email.trim(),
        password,
        displayName: displayName.trim() || userName.trim(),
      });
      pushToast({
        tone: 'success',
        title: 'Compte créé',
        description: `Bienvenue sur GameLauncher, ${res.user.displayName}.`,
      });
      navigate('/', { replace: true });
    } catch (err) {
      setError(
        err instanceof ApiClientError ? err.message : err instanceof Error ? err.message : 'Inscription impossible.',
      );
    }
  };

  return (
    <div className="mx-auto my-8 w-full max-w-lg space-y-4 sm:my-12">
      <GlassCard>
        <div className="space-y-6">
          <LogoBlock />
          <div className="space-y-1.5 text-center">
            <h1 className="text-xl font-semibold tracking-tight">Créer un compte</h1>
            <p className="text-xs text-ink-secondary">
              Un compte pour jouer, suivre vos statistiques et créer votre studio.
            </p>
          </div>

          <FieldError message={error} />

          <form onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="reg-username" className="mb-1.5 block text-xs font-medium text-ink-secondary">
                  Nom d’utilisateur
                </label>
                <input
                  id="reg-username"
                  autoComplete="username"
                  required
                  value={userName}
                  onChange={(e) => setUserName(e.target.value)}
                  placeholder="studio_nova"
                  className="h-10 w-full rounded-xl border border-white/14 bg-black/20 px-3 text-sm"
                />
              </div>
              <div>
                <label htmlFor="reg-displayname" className="mb-1.5 block text-xs font-medium text-ink-secondary">
                  Nom affiché
                </label>
                <input
                  id="reg-displayname"
                  autoComplete="nickname"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Studio Nova"
                  className="h-10 w-full rounded-xl border border-white/14 bg-black/20 px-3 text-sm"
                />
              </div>
            </div>

            <div>
              <label htmlFor="reg-email" className="mb-1.5 block text-xs font-medium text-ink-secondary">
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
                className="h-10 w-full rounded-xl border border-white/14 bg-black/20 px-3 text-sm"
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="reg-password" className="mb-1.5 block text-xs font-medium text-ink-secondary">
                  Mot de passe
                </label>
                <div className="relative">
                  <input
                    id="reg-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="10+ caractères"
                    className="h-10 w-full rounded-xl border border-white/14 bg-black/20 px-3 pr-9 text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    aria-label="Afficher/masquer le mot de passe"
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-ink-muted hover:text-ink-primary"
                  >
                    {showPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  </button>
                </div>
              </div>
              <div>
                <label htmlFor="reg-confirm" className="mb-1.5 block text-xs font-medium text-ink-secondary">
                  Confirmation
                </label>
                <input
                  id="reg-confirm"
                  type="password"
                  autoComplete="new-password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Répéter"
                  className="h-10 w-full rounded-xl border border-white/14 bg-black/20 px-3 text-sm"
                />
              </div>
            </div>

            <div className="flex items-center gap-2">
              <div className="flex flex-1 gap-1">
                {[0, 1, 2, 3].map((i) => (
                  <span
                    key={i}
                    className={`h-1 flex-1 rounded-full transition-colors ${
                      strength > i ? (strength >= 3 ? 'bg-emerald-400' : 'bg-amber-400') : 'bg-white/12'
                    }`}
                  />
                ))}
              </div>
              <span className="font-mono text-[10px] text-ink-muted">
                {['faible', 'moyen', 'solide', 'fort'][Math.max(0, strength - 1)]}
              </span>
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 text-sm font-semibold text-accent-contrast transition-transform hover:-translate-y-px disabled:opacity-50"
            >
              {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" strokeWidth={2.1} />}
              {isLoading ? 'Création…' : 'Créer mon compte'}
            </button>
          </form>

          <div className="flex items-center justify-between border-t border-white/10 pt-4 text-xs text-ink-secondary">
            <span>Déjà membre ?</span>
            <Link to="/login" className="font-medium text-accent hover:underline">
              Se connecter
            </Link>
          </div>
        </div>
      </GlassCard>
    </div>
  );
}

export function SuperAdminBootstrapPage() {
  const navigate = useNavigate();
  const setSessionFromResponse = useAuthStore((s) => s.setSessionFromResponse);
  const [statusLoading, setStatusLoading] = useState(true);
  const [alreadyInitialized, setAlreadyInitialized] = useState(false);
  const [token, setToken] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pushToast = useToastStore((s) => s.pushToast);

  useEffect(() => {
    platformApi
      .bootstrapStatus()
      .then((s) => setAlreadyInitialized(s.initialized))
      .catch(() => setAlreadyInitialized(false))
      .finally(() => setStatusLoading(false));
  }, []);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password !== confirmPassword) {
      setError('Les deux mots de passe ne correspondent pas.');
      return;
    }
    setBusy(true);
    try {
      const res = (await platformApi.bootstrapSuperAdmin({
        bootstrapToken: token.trim(),
        password,
        confirmPassword,
      })) as unknown as AuthResponseDto;
      setSessionFromResponse(res);
      pushToast({
        tone: 'success',
        title: 'Super Admin initialisé',
        description: 'Votre mot de passe est enregistré de manière sécurisée.',
      });
      navigate('/', { replace: true });
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'Initialisation impossible.',
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto my-8 w-full max-w-md space-y-4 sm:my-14">
      <GlassCard>
        <div className="space-y-6">
          <LogoBlock />
          <div className="space-y-1.5 text-center">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-white/18 bg-white/[0.06] px-2.5 py-1 font-mono text-[10px] uppercase tracking-wider text-ink-secondary">
              <ShieldCheck className="h-3 w-3 text-accent" /> Initialisation unique
            </span>
            <h1 className="pt-1 text-xl font-semibold tracking-tight">Super Admin Kenktra_7003</h1>
            <p className="text-xs leading-relaxed text-ink-secondary">
              Ce parcours n’est disponible qu’une seule fois et exige le jeton d’initialisation fourni
              lors du déploiement.
            </p>
          </div>

          <FieldError message={error} />

          {statusLoading ? (
            <div className="flex items-center justify-center gap-2 py-6 text-xs text-ink-secondary">
              <Loader2 className="h-4 w-4 animate-spin" /> Vérification de l’état du compte…
            </div>
          ) : alreadyInitialized ? (
            <div className="space-y-4 rounded-xl border border-emerald-400/25 bg-emerald-500/10 p-4 text-xs text-emerald-100">
              <p className="flex items-center gap-2 font-semibold">
                <CheckCircle2 className="h-4 w-4 text-emerald-300" /> Compte déjà initialisé
              </p>
              <p className="text-ink-secondary">
                Le mot de passe du Super Admin a déjà été défini. Utilisez la connexion classique ou
                la procédure de changement de mot de passe.
              </p>
              <Link to="/login" className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3.5 py-2 font-semibold text-accent-contrast">
                Aller à la connexion
              </Link>
            </div>
          ) : (
            <form onSubmit={(e) => void handleSubmit(e)} noValidate className="space-y-4">
              <div>
                <label htmlFor="boot-token" className="mb-1.5 block text-xs font-medium text-ink-secondary">
                  Jeton d’initialisation
                </label>
                <div className="relative">
                  <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
                  <input
                    id="boot-token"
                    required
                    value={token}
                    onChange={(e) => setToken(e.target.value)}
                    placeholder="gl-bootstrap-…"
                    className="h-11 w-full rounded-xl border border-white/14 bg-black/20 pl-10 pr-3 font-mono text-xs"
                  />
                </div>
                <p className="mt-1.5 text-[10px] leading-relaxed text-ink-muted">
                  Le jeton se trouve dans la variable de déploiement SUPER_ADMIN_BOOTSTRAP_TOKEN ou,
                  à défaut, dans les journaux du serveur au premier démarrage.
                </p>
              </div>
              <div>
                <label htmlFor="boot-password" className="mb-1.5 block text-xs font-medium text-ink-secondary">
                  Nouveau mot de passe
                </label>
                <input
                  id="boot-password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="12 caractères minimum, majuscules + chiffres"
                  className="h-11 w-full rounded-xl border border-white/14 bg-black/20 px-3 text-sm"
                />
              </div>
              <div>
                <label htmlFor="boot-confirm" className="mb-1.5 block text-xs font-medium text-ink-secondary">
                  Confirmation
                </label>
                <input
                  id="boot-confirm"
                  type="password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="h-11 w-full rounded-xl border border-white/14 bg-black/20 px-3 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-accent px-4 text-sm font-semibold text-accent-contrast disabled:opacity-50"
              >
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
                {busy ? 'Initialisation…' : 'Définir le mot de passe et entrer'}
              </button>
            </form>
          )}

          <Link to="/" className="mx-auto flex w-fit items-center gap-1.5 text-[11px] text-ink-muted hover:text-ink-primary">
            <ArrowLeft className="h-3.5 w-3.5" /> Retour au launcher
          </Link>
        </div>
      </GlassCard>
    </div>
  );
}

export function AccountRecoveryPage() {
  const pushToast = useToastStore((s) => s.pushToast);
  const [identifier, setIdentifier] = useState('');
  const [token, setToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [step, setStep] = useState<'request' | 'apply' | 'done'>('request');
  const [devPreview, setDevPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleRequest = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await authApi.forgotPassword(identifier.trim());
      if (res?.resetTokenPreview) setDevPreview(res.resetTokenPreview);
      setStep('apply');
      pushToast({
        tone: 'info',
        title: 'Demande enregistrée',
        description: 'Si le compte existe, un jeton de récupération a été émis.',
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Demande impossible.');
    } finally {
      setBusy(false);
    }
  };

  const handleApply = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await authApi.resetPassword({ email: identifier.trim(), token: token.trim(), newPassword });
      setStep('done');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Jeton invalide ou expiré.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto my-8 w-full max-w-md sm:my-14">
      <GlassCard>
        <div className="space-y-5">
          <LogoBlock />
          <div className="space-y-1.5 text-center">
            <h1 className="text-lg font-semibold tracking-tight">Récupération de compte</h1>
            <p className="text-xs text-ink-secondary">
              La réponse ne révèle jamais si un compte existe.
            </p>
          </div>

          <FieldError message={error} />

          {step === 'done' ? (
            <div className="space-y-4 rounded-xl border border-emerald-400/25 bg-emerald-500/10 p-4 text-xs text-emerald-100">
              <p className="flex items-center gap-2 font-semibold">
                <CheckCircle2 className="h-4 w-4 text-emerald-300" /> Mot de passe réinitialisé
              </p>
              <Link to="/login" className="inline-flex rounded-lg bg-accent px-3.5 py-2 font-semibold text-accent-contrast">
                Se connecter
              </Link>
            </div>
          ) : step === 'request' ? (
            <form onSubmit={(e) => void handleRequest(e)} className="space-y-4">
              <div>
                <label htmlFor="rec-id" className="mb-1.5 block text-xs font-medium text-ink-secondary">
                  Nom d’utilisateur ou e-mail
                </label>
                <input
                  id="rec-id"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  className="h-10 w-full rounded-xl border border-white/14 bg-black/20 px-3 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-accent text-sm font-semibold text-accent-contrast disabled:opacity-50"
              >
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <KeyRound className="h-4 w-4" />}
                Demander un jeton
              </button>
            </form>
          ) : (
            <form onSubmit={(e) => void handleApply(e)} className="space-y-4">
              {devPreview ? (
                <div className="rounded-xl border border-amber-400/25 bg-amber-500/10 p-3 text-[11px] text-amber-100">
                  Environnement de développement : jeton émis
                  <code className="mt-1 block break-all font-mono text-[10px]">{devPreview}</code>
                </div>
              ) : (
                <p className="text-[11px] leading-relaxed text-ink-muted">
                  Le jeton a été transmis par le canal de récupération configuré. En l’absence de
                  service e-mail, il est journalisé côté serveur pour l’administrateur.
                </p>
              )}
              <div>
                <label htmlFor="rec-token" className="mb-1.5 block text-xs font-medium text-ink-secondary">
                  Jeton de récupération
                </label>
                <input
                  id="rec-token"
                  required
                  value={token}
                  onChange={(e) => setToken(e.target.value)}
                  className="h-10 w-full rounded-xl border border-white/14 bg-black/20 px-3 font-mono text-xs"
                />
              </div>
              <div>
                <label htmlFor="rec-password" className="mb-1.5 block text-xs font-medium text-ink-secondary">
                  Nouveau mot de passe
                </label>
                <input
                  id="rec-password"
                  type="password"
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="h-10 w-full rounded-xl border border-white/14 bg-black/20 px-3 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-accent text-sm font-semibold text-accent-contrast disabled:opacity-50"
              >
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <LockKeyhole className="h-4 w-4" />}
                Réinitialiser le mot de passe
              </button>
            </form>
          )}

          <div className="flex items-center justify-between border-t border-white/10 pt-4 text-xs text-ink-secondary">
            <Link to="/login" className="inline-flex items-center gap-1.5 hover:text-ink-primary">
              <ArrowLeft className="h-3.5 w-3.5" /> Connexion
            </Link>
            <Link to="/register" className="text-accent hover:underline">
              Créer un compte
            </Link>
          </div>
        </div>
      </GlassCard>
    </div>
  );
}
