import {
  lazy,
  Suspense,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowLeftRight,
  ArrowRight,
  Check,
  Compass,
  Download,
  ExternalLink,
  FolderOpen,
  FolderPlus,
  Gamepad2,
  Glasses,
  HardDrive,
  Image as ImageIcon,
  LayoutGrid,
  List,
  Loader2,
  Lock,
  LogIn,
  Play,
  PlusCircle,
  Radar,
  RefreshCw,
  Settings,
  ShieldCheck,
  Sparkles,
  Star,
  Timer,
  Trash2,
  UserPlus,
  WifiOff,
  X,
} from 'lucide-react';
import { ConfirmDialog } from '@/components/ui/ModalDialog';
import { LiquidGlassBackground } from '@/components/ui/LiquidGlassBackground';
import { ToastViewport } from '@/components/ui/ToastViewport';
import { APP_DISPLAY_VERSION, HOST_TEST_BUILD, isTauriRuntime } from '@/config/env';
import { useThemeStore } from '@/stores/themeStore';
import { bridge } from '../bridge';
import { useLauncherStore } from '../store';
import { useAccountPreferences, useAccountPreferencesStore } from '../accountPreferences';
import { useGuideStore } from '../mascot/guideStore';
import {
  canSelfUpdate,
  checkForUpdates,
  checkSelfUpdate,
  installSelfUpdate,
  selfUpdateErrorMessage,
  type SelfUpdateProgress,
  type UpdateCheck,
} from '../updater';
import { UpdateOverlay, type UpdateOverlayPhase } from '../UpdateOverlay';
import {
  EmptyState,
  GameCard,
  InterfaceCustomizer,
  LoadingScreen,
  PageHeader,
  PlatformBadge,
  StatCard,
  ThemeSwitcher,
  formatDuration,
  formatRelativeDate,
} from '../components';
import type { AppSettings, LocalGame, Platform, ScanGame, ScanStatus } from '../types';
import {
  computeStreak,
  usePreferences,
  usePreferencesStore,
} from '../preferences';
import { FlameBadge } from '../FlameBadge';
import { SCAN_NOISE_LABELS, scanNoiseFamily, type ScanNoiseFamily } from '../scanNoise';
import { requestGameLaunch } from '../LaunchCountdown';
import { DiagnosticsPanel } from './settings/DiagnosticsPanel';

const PreferencesHub = lazy(() =>
  import('./settings/PreferencesHub').then((module) => ({ default: module.PreferencesHub })),
);
import { CoverImage } from '@/components/ui/CoverImage';
import { StudioLibrarySection } from '@/studio/StudioLibrarySection';

export function WelcomePage() {
  const ready = useLauncherStore((state) => state.ready);
  const profile = useLauncherStore((state) => state.profile);
  const createProfile = useLauncherStore((state) => state.createProfile);
  const bootstrap = useLauncherStore((state) => state.bootstrap);
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const adding = searchParams.get('add') === '1';
  const [pseudo, setPseudo] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!ready) void bootstrap();
  }, [ready, bootstrap]);

  if (!ready) {
    return (
      <div data-screen="welcome" className="relative min-h-dvh bg-canvas text-ink-primary">
        <LiquidGlassBackground />
        <LoadingScreen label="Préparation de l’espace local…" />
      </div>
    );
  }

  if (profile && !adding) return <Navigate to="/" replace />;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    if (pseudo.trim().length < 2) {
      setError('Choisis un pseudo de 2 caractères minimum.');
      return;
    }
    if (password.length < 8) {
      setError('Le mot de passe doit contenir au moins 8 caractères.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Les deux mots de passe ne correspondent pas.');
      return;
    }
    setBusy(true);
    try {
      await createProfile(pseudo.trim(), displayName.trim() || pseudo.trim(), password);
      navigate('/', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Création impossible.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div data-screen="welcome" className="relative min-h-dvh overflow-hidden bg-canvas text-ink-primary">
      <LiquidGlassBackground />
      <div className="relative z-10 mx-auto flex min-h-dvh w-full max-w-6xl flex-col px-4 py-6 sm:px-8">
        <header className="flex items-center justify-between gap-3">
          <span className="flex items-center gap-2.5">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-accent text-accent-contrast">
              <Gamepad2 className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
            </span>
            <span>
              <span className="block text-sm font-semibold tracking-tight">Game Launcher</span>
              <span className="block text-[10px] uppercase tracking-widest text-ink-muted">
                {HOST_TEST_BUILD ? 'Édition test · host' : 'Édition personnelle'}
              </span>
            </span>
          </span>
          <span className="rounded-full border border-white/12 bg-white/[0.04] px-3 py-1 text-[11px] text-ink-secondary">
            v{APP_DISPLAY_VERSION}
          </span>
        </header>

        <main className="grid flex-1 items-center gap-10 py-10 lg:grid-cols-[1.1fr_0.9fr]">
          <section>
            <div className="inline-flex items-center gap-2 rounded-full border border-white/14 bg-white/[0.05] px-3 py-1 text-[11px] font-medium text-ink-secondary">
              <ShieldCheck className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
              Native, locale et sans serveur obligatoire
            </div>
            <h1 className="mt-5 max-w-2xl text-4xl font-semibold leading-[1.05] tracking-tight sm:text-6xl">
              Toute ta bibliothèque.
              <span className="block text-ink-secondary">Un seul endroit, sur ton appareil.</span>
            </h1>
            <p className="mt-5 max-w-xl text-sm leading-relaxed text-ink-secondary sm:text-base">
              Ajoute tes jeux, lance-les, suis ton temps de jeu et personnalise l’interface.
              Tout reste sur ton appareil : aucun serveur, aucune connexion.
            </p>

            <div className="mt-7 grid max-w-xl gap-3 sm:grid-cols-3">
              {[
                { icon: HardDrive, title: 'Local d’abord', text: 'SQLite sur ton appareil' },
                { icon: Radar, title: 'Scan intelligent', text: 'Détecte les jeux installés' },
                { icon: WifiOff, title: 'Sans réseau', text: 'Aucun serveur' },
              ].map((item) => (
                <div key={item.title} className="liquid-glass-panel rounded-xl border border-white/10 bg-white/[0.03] p-3">
                  <item.icon className="h-4 w-4 text-ink-secondary" strokeWidth={1.7} aria-hidden="true" />
                  <p className="mt-2 text-xs font-semibold text-ink-primary">{item.title}</p>
                  <p className="mt-0.5 text-[11px] leading-snug text-ink-muted">{item.text}</p>
                </div>
              ))}
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-3 text-xs text-ink-muted">
              {!isTauriRuntime() ? (
                <span className="rounded border border-amber-300/20 bg-amber-300/10 px-2 py-0.5 text-amber-200">
                  Mode navigateur : lancement désactivé
                </span>
              ) : null}
            </div>
          </section>

          <section className="liquid-glass-panel rounded-2xl border border-white/14 bg-white/[0.055] p-5 shadow-2xl sm:p-7">
            <div className="mb-5">
              <p className="text-[10px] font-semibold uppercase tracking-widest text-ink-muted">
                {adding ? 'Nouveau compte' : 'Premier démarrage'}
              </p>
              <h2 className="mt-1 text-xl font-semibold tracking-tight">
                {adding ? 'Ajouter un compte local' : 'Crée ton compte local'}
              </h2>
              <p className="mt-1 text-sm text-ink-secondary">
                Pas d’e-mail. Un mot de passe protège l’accès à cet ordinateur.
              </p>
            </div>

            <form onSubmit={(event) => void submit(event)} className="space-y-4">
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-ink-secondary">Pseudo</span>
                <input
                  value={pseudo}
                  onChange={(event) => setPseudo(event.target.value)}
                  placeholder="ex. alex"
                  autoFocus
                  maxLength={32}
                  className="w-full rounded-lg border border-white/14 bg-black/20 px-3 py-2.5 text-sm text-ink-primary outline-none placeholder:text-ink-muted focus:border-accent/60"
                />
              </label>
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-ink-secondary">Nom affiché (optionnel)</span>
                <input
                  value={displayName}
                  onChange={(event) => setDisplayName(event.target.value)}
                  placeholder="Alex"
                  maxLength={60}
                  className="w-full rounded-lg border border-white/14 bg-black/20 px-3 py-2.5 text-sm text-ink-primary outline-none placeholder:text-ink-muted focus:border-accent/60"
                />
              </label>
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-ink-secondary">Mot de passe</span>
                <input
                  type="password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="8 caractères minimum"
                  autoComplete="new-password"
                  className="w-full rounded-lg border border-white/14 bg-black/20 px-3 py-2.5 text-sm text-ink-primary outline-none placeholder:text-ink-muted focus:border-accent/60"
                />
              </label>
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-ink-secondary">Confirmer le mot de passe</span>
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  placeholder="Répète le mot de passe"
                  autoComplete="new-password"
                  className="w-full rounded-lg border border-white/14 bg-black/20 px-3 py-2.5 text-sm text-ink-primary outline-none placeholder:text-ink-muted focus:border-accent/60"
                />
              </label>

              {error ? (
                <p className="rounded-lg border border-red-300/20 bg-red-300/10 px-3 py-2 text-xs text-red-200">{error}</p>
              ) : null}

              <button
                type="submit"
                disabled={busy}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-accent px-4 py-2.5 text-sm font-semibold text-accent-contrast transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                {busy ? <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.8} aria-hidden="true" /> : <ArrowRight className="h-4 w-4" strokeWidth={2} aria-hidden="true" />}
                {adding ? 'Ajouter ce compte' : 'Créer mon compte local'}
              </button>
            </form>

            {!adding ? (
              <p className="mt-4 text-center text-[11px] text-ink-muted">
                Déjà un compte local ?{' '}
                <Link to="/login" className="font-medium text-ink-secondary underline underline-offset-2 hover:text-ink-primary">
                  Se connecter
                </Link>
              </p>
            ) : null}

            <div className="mt-5 rounded-lg border border-white/10 bg-black/15 p-3">
              <p className="flex items-center gap-1.5 text-[11px] font-medium text-ink-secondary">
                <ShieldCheck className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
                Ce qui reste privé
              </p>
              <p className="mt-1 text-[11px] leading-relaxed text-ink-muted">
                Les chemins de fichiers, les exécutables et les arguments de lancement ne quittent
                jamais cet appareil. Le mot de passe est vérifié sur cet ordinateur et n’est jamais
                envoyé sur le réseau.
              </p>
            </div>
          </section>
        </main>
      </div>
      <ToastViewport />
    </div>
  );
}

export function LoginPage() {
  const ready = useLauncherStore((state) => state.ready);
  const profile = useLauncherStore((state) => state.profile);
  const accounts = useLauncherStore((state) => state.accounts);
  const locked = useLauncherStore((state) => state.locked);
  const login = useLauncherStore((state) => state.login);
  const bootstrap = useLauncherStore((state) => state.bootstrap);
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);

  useEffect(() => {
    if (!ready) void bootstrap();
  }, [ready, bootstrap]);

  if (!ready) {
    return (
      <div data-screen="login" className="relative min-h-dvh bg-canvas text-ink-primary">
        <LiquidGlassBackground />
        <LoadingScreen label="Ouverture de ta bibliothèque…" />
      </div>
    );
  }

  const availableAccounts = accounts.length > 0 ? accounts : profile ? [profile] : [];
  if (availableAccounts.length === 0) return <Navigate to="/welcome" replace />;
  if (profile && !locked) return <Navigate to="/" replace />;

  const selectedPseudo = picked ?? profile?.pseudo ?? availableAccounts[0].pseudo;
  const selected =
    availableAccounts.find((account) => account.pseudo === selectedPseudo) ??
    profile ??
    availableAccounts[0];

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await login(selected.pseudo, password);
      navigate('/', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Connexion impossible.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div data-screen="login" className="relative min-h-dvh overflow-hidden bg-canvas text-ink-primary">
      <LiquidGlassBackground />
      <div className="relative z-10 flex min-h-dvh items-center justify-center px-4 py-8">
        <div className="w-full max-w-md">
          <header className="mb-5 flex items-center justify-center gap-2.5">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-accent text-accent-contrast">
              <Gamepad2 className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
            </span>
            <span className="text-sm font-semibold tracking-tight">Game Launcher</span>
            {HOST_TEST_BUILD ? (
              <span className="rounded-full border border-amber-300/25 bg-amber-300/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-widest text-amber-100">
                Test
              </span>
            ) : null}
          </header>

          <section className="liquid-glass-panel rounded-2xl border border-white/14 bg-white/[0.055] p-6 shadow-2xl sm:p-7">
            <div className="mb-5 text-center">
              <span className="mx-auto inline-flex h-14 w-14 items-center justify-center rounded-full border border-white/15 bg-white/[0.08] text-xl font-semibold text-ink-primary">
                {selected.displayName.slice(0, 1).toUpperCase()}
              </span>
              <h1 className="mt-3 text-xl font-semibold tracking-tight">Bon retour, {selected.displayName}</h1>
              <p className="mt-1 text-sm text-ink-secondary">@{selected.pseudo} · compte local</p>
            </div>

            {availableAccounts.length > 0 ? (
              <div className="mb-4">
                <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-widest text-ink-muted">
                  Choisir un compte
                </p>
                <div className="grid gap-1.5">
                  {availableAccounts.map((account) => {
                    const active = account.pseudo === selectedPseudo;
                    return (
                      <button
                        key={account.pseudo}
                        type="button"
                        onClick={() => {
                          setPicked(account.pseudo);
                          setPassword('');
                          setError(null);
                        }}
                        aria-pressed={active}
                        className={`flex w-full items-center gap-2 rounded-lg border px-2.5 py-2 text-left transition-colors ${
                          active
                            ? 'border-accent/60 bg-accent/10'
                            : 'border-white/10 bg-white/[0.03] hover:bg-white/[0.07]'
                        }`}
                      >
                        <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/[0.08] text-xs font-semibold text-ink-primary">
                          {account.displayName.slice(0, 1).toUpperCase()}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-xs font-medium text-ink-primary">
                            {account.displayName}
                          </span>
                          <span className="block truncate text-[10px] text-ink-muted">@{account.pseudo}</span>
                        </span>
                        {active ? (
                          <Check className="h-4 w-4 shrink-0 text-ink-primary" strokeWidth={2} aria-hidden="true" />
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : null}

            <form onSubmit={(event) => void submit(event)} className="space-y-4">
              <label className="block">
                <span className="mb-1.5 block text-xs font-medium text-ink-secondary">
                  Mot de passe de {selected.displayName}
                </span>
                <input
                  type="password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Ton mot de passe"
                  autoComplete="current-password"
                  autoFocus
                  className="w-full rounded-lg border border-white/14 bg-black/20 px-3 py-2.5 text-sm text-ink-primary outline-none placeholder:text-ink-muted focus:border-accent/60"
                />
              </label>
              {error ? (
                <p className="rounded-lg border border-red-300/20 bg-red-300/10 px-3 py-2 text-xs text-red-200">{error}</p>
              ) : null}
              <button
                type="submit"
                disabled={busy}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-accent px-4 py-2.5 text-sm font-semibold text-accent-contrast transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                {busy ? <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.8} aria-hidden="true" /> : <LogIn className="h-4 w-4" strokeWidth={2} aria-hidden="true" />}
                Se connecter
              </button>
            </form>

            <p className="mt-3 text-center text-[11px] text-ink-muted">
              Compte d’administration local : <strong className="text-ink-secondary">@superadmin</strong>
            </p>

            <div className="mt-4 border-t border-white/10 pt-4">
              <Link
                to="/welcome?add=1"
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-white/14 bg-white/[0.04] px-3 py-2 text-xs font-medium text-ink-primary hover:bg-white/[0.08]"
              >
                <UserPlus className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
                Ajouter un compte
              </Link>
            </div>

            <p className="mt-5 flex items-start gap-1.5 text-[11px] leading-relaxed text-ink-muted">
              <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.8} aria-hidden="true" />
              Chaque compte a son propre mot de passe, vérifié sur cet ordinateur. Aucune connexion réseau n’est nécessaire.
            </p>
          </section>
        </div>
      </div>
      <ToastViewport />
    </div>
  );
}

function isScriptPath(gamePath: unknown): boolean {
  return typeof gamePath === 'string' && /\.(sh|command|bat|cmd)$/i.test(gamePath);
}

export function HomePage() {
  const games = useLauncherStore((state) => state.games);
  const profile = useLauncherStore((state) => state.profile);
  const launchGame = useLauncherStore((state) => state.launchGame);
  const toggleFavorite = useLauncherStore((state) => state.toggleFavorite);
  const setCover = useLauncherStore((state) => state.setCover);
  const removeGame = useLauncherStore((state) => state.removeGame);
  const preferences = usePreferences();
  const streak = computeStreak(preferences.data.activityDays);
  const clearSession = usePreferencesStore((state) => state.clearSession);
  const [pendingScript, setPendingScript] = useState<string | null>(null);
  const [pendingRemove, setPendingRemove] = useState<string | null>(null);

  const lastSession = preferences.data.lastSession;
  const continueGame = lastSession ? games.find((game) => game.id === lastSession.gameId) : null;
  const favoriteGames = games.filter((game) => game.favorite).slice(0, 4);
  const favorites = games.filter((game) => game.favorite).length;
  const totalPlaytime = games.reduce((sum, game) => sum + game.playtimeSeconds, 0);
  const recent = useMemo(
    () =>
      [...games]
        .sort((a, b) => {
          const aDate = new Date(a.lastLaunchedAt || a.addedAt).getTime();
          const bDate = new Date(b.lastLaunchedAt || b.addedAt).getTime();
          return bDate - aDate;
        })
        .slice(0, 4),
    [games],
  );

  const launch = (game: (typeof games)[number]) => {
    if (isScriptPath(game.metadata.path)) {
      setPendingScript(game.id);
    } else {
      requestGameLaunch({ id: game.id, title: game.title });
    }
  };

  const changeCover = async (gameId: string) => {
    const path = await bridge.pickImageFile();
    if (path) await setCover(gameId, path);
  };

  const greeting = profile?.displayName ? `Bonjour ${profile.displayName}` : 'Bonjour';

  return (
    <div>
      <PageHeader
        title={greeting}
        description="Ta bibliothèque, tes règles. Les données de jeu restent sur cet appareil."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {preferences.progress.flames && streak > 0 ? (
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-orange-300/25 bg-orange-400/10 px-2.5 py-2">
                <FlameBadge streak={streak} size="sm" />
                <span className="text-[11px] text-ink-secondary">de série</span>
              </span>
            ) : null}
            <Link
              to="/add"
              className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-2 text-sm font-semibold text-accent-contrast transition-opacity hover:opacity-90"
            >
              <PlusCircle className="h-4 w-4" strokeWidth={1.9} aria-hidden="true" />
              Ajouter un jeu
            </Link>
          </div>
        }
      />

      <div data-guide="home-stats" className="grid gap-3 sm:grid-cols-3">
        <StatCard label="Jeux" value={String(games.length)} detail={`${favorites} favori(s)`} icon={<Gamepad2 className="h-4 w-4" strokeWidth={1.7} aria-hidden="true" />} />
        <StatCard label="Temps de jeu" value={formatDuration(totalPlaytime)} detail="Cumulé sur cet appareil" icon={<Timer className="h-4 w-4" strokeWidth={1.7} aria-hidden="true" />} />
        <StatCard
          label="Mode"
          value="Hors ligne"
          detail="Aucun serveur"
          icon={<WifiOff className="h-4 w-4" strokeWidth={1.7} aria-hidden="true" />}
        />
      </div>

      {preferences.library.continueCard && lastSession ? (
        <section className="mt-4 flex flex-col gap-3 rounded-2xl border border-accent/25 bg-accent/[0.06] p-4 sm:flex-row sm:items-center">
          <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-accent/30 bg-accent/15 text-accent">
            <Play className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[10px] font-semibold uppercase tracking-widest text-accent">
              Reprendre où tu t’es arrêté
            </p>
            <p className="mt-0.5 truncate text-sm font-semibold text-ink-primary">
              {continueGame?.title ?? lastSession.title}
            </p>
            <p className="mt-0.5 text-[11px] text-ink-muted">
              Dernière session {formatRelativeDate(lastSession.startedAt).toLowerCase()}
              {continueGame ? '' : ' · ce jeu n’est plus dans la bibliothèque'}
            </p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            {continueGame ? (
              <button
                type="button"
                onClick={() => launch(continueGame)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-2 text-xs font-semibold text-accent-contrast transition-opacity hover:opacity-90"
              >
                <Play className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                Relancer
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => clearSession()}
              className="rounded-lg border border-white/14 bg-white/[0.04] px-3 py-2 text-xs font-medium text-ink-secondary transition-colors hover:bg-white/[0.08] hover:text-ink-primary"
            >
              Ignorer
            </button>
          </div>
        </section>
      ) : null}

      <div className="mt-6 grid gap-4 lg:grid-cols-3">
        <Link to="/add" className="liquid-glass-panel group flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.035] p-4 transition-colors hover:bg-white/[0.06]">
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/12 bg-accent/15 text-accent">
            <PlusCircle className="h-5 w-5" strokeWidth={1.7} aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-ink-primary">Ajouter un jeu</span>
            <span className="block text-xs text-ink-muted">Fichier local, exécutable, script ou dossier</span>
          </span>
          <ArrowRight className="h-4 w-4 text-ink-muted transition-transform group-hover:translate-x-0.5" strokeWidth={1.8} aria-hidden="true" />
        </Link>
        <Link to="/known" className="liquid-glass-panel group flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.035] p-4 transition-colors hover:bg-white/[0.06]">
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/12 bg-white/[0.06] text-ink-secondary">
            <Radar className="h-5 w-5" strokeWidth={1.7} aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-ink-primary">Scanner l’appareil</span>
            <span className="block text-xs text-ink-muted">Trouver les jeux déjà installés</span>
          </span>
          <ArrowRight className="h-4 w-4 text-ink-muted transition-transform group-hover:translate-x-0.5" strokeWidth={1.8} aria-hidden="true" />
        </Link>
        <Link to="/settings" className="liquid-glass-panel group flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.035] p-4 transition-colors hover:bg-white/[0.06]">
          <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/12 bg-white/[0.06] text-ink-secondary">
            <Settings className="h-5 w-5" strokeWidth={1.7} aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold text-ink-primary">Réglages</span>
            <span className="block text-xs text-ink-muted">Thème, confort et confidentialité</span>
          </span>
          <ArrowRight className="h-4 w-4 text-ink-muted transition-transform group-hover:translate-x-0.5" strokeWidth={1.8} aria-hidden="true" />
        </Link>
      </div>

      {favoriteGames.length > 0 ? (
        <section className="mt-8">
          <div className="flex items-center justify-between gap-3">
            <h2 className="flex items-center gap-1.5 text-base font-semibold tracking-tight text-ink-primary">
              <Star className="h-4 w-4 fill-current text-amber-200" strokeWidth={1.8} aria-hidden="true" />
              Tes favoris
            </h2>
            <Link
              to="/library"
              className="inline-flex items-center gap-1 text-xs font-medium text-ink-secondary hover:text-ink-primary"
            >
              Voir tout
              <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
            </Link>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
            {favoriteGames.map((game) => (
              <GameCard
                key={game.id}
                game={game}
                onLaunch={() => launch(game)}
                onToggleFavorite={() => void toggleFavorite(game.id)}
                onRemove={() => setPendingRemove(game.id)}
                onSetCover={() => void changeCover(game.id)}
              />
            ))}
          </div>
        </section>
      ) : null}

      <div className="mt-8 flex items-center justify-between gap-3">
        <h2 className="text-base font-semibold tracking-tight text-ink-primary">Reprendre</h2>
        <Link to="/library" className="inline-flex items-center gap-1 text-xs font-medium text-ink-secondary hover:text-ink-primary">
          Toute la bibliothèque
          <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
        </Link>
      </div>

      {recent.length === 0 ? (
        <div className="mt-3">
          <EmptyState
            icon={<Sparkles className="h-6 w-6" strokeWidth={1.6} aria-hidden="true" />}
            title="Ta bibliothèque est vide"
            description="Ajoute un jeu avec son fichier ou lance un scan pour trouver ce qui est déjà installé."
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <Link to="/add" className="rounded-lg bg-accent px-3 py-2 text-sm font-semibold text-accent-contrast">Ajouter un jeu</Link>
                <Link to="/known" className="rounded-lg border border-white/14 bg-white/[0.04] px-3 py-2 text-sm font-medium text-ink-primary">Scanner</Link>
              </div>
            }
          />
        </div>
      ) : (
        <div className="mt-3 grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
          {recent.map((game) => (
            <GameCard
              key={game.id}
              game={game}
              onLaunch={() => launch(game)}
              onToggleFavorite={() => void toggleFavorite(game.id)}
              onRemove={() => setPendingRemove(game.id)}
              onSetCover={() => void changeCover(game.id)}
            />
          ))}
        </div>
      )}

      <ConfirmDialog
        open={pendingRemove !== null}
        onClose={() => setPendingRemove(null)}
        onConfirm={() => {
          if (pendingRemove) void removeGame(pendingRemove);
          setPendingRemove(null);
        }}
        title="Retirer ce jeu ?"
        description="Le jeu sera retiré de la bibliothèque locale. Les fichiers ne sont pas supprimés du disque."
        confirmLabel="Retirer"
        destructive
      />

      <ConfirmDialog
        open={pendingScript !== null}
        onClose={() => setPendingScript(null)}
        onConfirm={() => {
          if (pendingScript) {
            const game = games.find((item) => item.id === pendingScript);
            if (game) {
              requestGameLaunch({ id: game.id, title: game.title, allowScripts: true });
            }
          }
          setPendingScript(null);
        }}
        title="Lancer un script ou un fichier batch ?"
        description="Ce jeu est un script. Il peut exécuter des commandes sur cet appareil. Ne continue que si tu fais confiance à ce fichier."
        confirmLabel="Lancer quand même"
        destructive
      />
    </div>
  );
}

export function LibraryPage() {
  const games = useLauncherStore((state) => state.games);
  const removeGame = useLauncherStore((state) => state.removeGame);
  const launchGame = useLauncherStore((state) => state.launchGame);
  const toggleFavorite = useLauncherStore((state) => state.toggleFavorite);
  const setCover = useLauncherStore((state) => state.setCover);
  const preferences = usePreferences();
  const updateLibrary = usePreferencesStore((state) => state.update);
  const addCollection = usePreferencesStore((state) => state.addCollection);
  const removeCollection = usePreferencesStore((state) => state.removeCollection);
  const toggleGameInCollection = usePreferencesStore((state) => state.toggleGameInCollection);
  const [query, setQuery] = useState('');
  const [platform, setPlatform] = useState<'all' | Platform>('all');
  const [sort, setSort] = useState<'recent' | 'title' | 'playtime' | 'added' | 'lastPlayed'>(
    'recent',
  );
  const [collectionId, setCollectionId] = useState<string>('all');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [visibleCount, setVisibleCount] = useState(preferences.library.pageSize);
  const [creatingCollection, setCreatingCollection] = useState(false);
  const [newCollectionName, setNewCollectionName] = useState('');
  const [collectionError, setCollectionError] = useState<string | null>(null);
  const [removeCollectionId, setRemoveCollectionId] = useState<string | null>(null);
  const [removeId, setRemoveId] = useState<string | null>(null);
  const [pendingScript, setPendingScript] = useState<string | null>(null);

  const activeCollection =
    collectionId === 'all'
      ? null
      : preferences.data.collections.find((collection) => collection.id === collectionId) ?? null;

  const filtered = useMemo(() => {
    const search = query.trim().toLowerCase();
    const compare = (a: LocalGame, b: LocalGame): number => {
      if (sort === 'title') return a.title.localeCompare(b.title);
      if (sort === 'playtime') return b.playtimeSeconds - a.playtimeSeconds;
      if (sort === 'added') return new Date(b.addedAt).getTime() - new Date(a.addedAt).getTime();
      if (sort === 'lastPlayed') {
        return (
          new Date(b.lastLaunchedAt || 0).getTime() - new Date(a.lastLaunchedAt || 0).getTime()
        );
      }
      return (
        new Date(b.lastLaunchedAt || b.addedAt).getTime() -
        new Date(a.lastLaunchedAt || a.addedAt).getTime()
      );
    };
    return games
      .filter((game) => (platform === 'all' ? true : game.platform === platform))
      .filter((game) => (favoritesOnly ? game.favorite : true))
      .filter((game) => (activeCollection ? activeCollection.gameIds.includes(game.id) : true))
      .filter((game) =>
        search ? `${game.title} ${game.platform}`.toLowerCase().includes(search) : true,
      )
      .sort((a, b) => {
        if (preferences.library.favoritesFirst && a.favorite !== b.favorite) {
          return a.favorite ? -1 : 1;
        }
        return compare(a, b);
      });
  }, [
    activeCollection,
    favoritesOnly,
    games,
    platform,
    preferences.library.favoritesFirst,
    query,
    sort,
  ]);

  const pageSize = Math.max(8, preferences.library.pageSize || 48);
  const progressive = preferences.performance.virtualizeLists;
  const shown = progressive ? filtered.slice(0, visibleCount) : filtered;

  useEffect(() => {
    setVisibleCount(pageSize);
  }, [collectionId, favoritesOnly, pageSize, platform, query, sort]);

  const createCollection = () => {
    const created = addCollection(newCollectionName);
    if (!created) {
      setCollectionError('Choisis un nom différent des collections existantes.');
      return;
    }
    setNewCollectionName('');
    setCollectionError(null);
    setCreatingCollection(false);
    setCollectionId(created);
  };

  const gridGap =
    preferences.library.density === 'compact'
      ? 'gap-2'
      : preferences.library.density === 'spacious'
        ? 'gap-6'
        : 'gap-4';
  const gridColumns =
    preferences.library.density === 'compact'
      ? 'grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5'
      : 'grid-cols-2 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4';
  const managesCollection = activeCollection !== null;

  const launch = (id: string) => {
    const game = games.find((item) => item.id === id);
    if (game && isScriptPath(game.metadata.path)) setPendingScript(id);
    else if (game) requestGameLaunch({ id: game.id, title: game.title });
  };

  const changeCover = async (gameId: string) => {
    const path = await bridge.pickImageFile();
    if (path) await setCover(gameId, path);
  };

  return (
    <div>
      <PageHeader
        title="Ma bibliothèque"
        description={`${games.length} jeu(x) sur cet appareil.`}
        actions={
          <Link to="/add" className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-2 text-sm font-semibold text-accent-contrast">
            <PlusCircle className="h-4 w-4" strokeWidth={1.9} aria-hidden="true" />
            Ajouter
          </Link>
        }
      />

      <StudioLibrarySection />

      <div className="mb-5 flex items-start gap-2.5 rounded-xl border border-amber-300/15 bg-amber-300/[0.05] px-3.5 py-3">
        <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-200/80" strokeWidth={1.8} aria-hidden="true" />
        <p className="text-[11px] leading-relaxed text-ink-secondary">
          Les jeux issus des collections, des ajouts administratifs et des builds téléchargés apparaîtront avec le
          serveur central. Un téléchargement ne sera jamais présenté comme une installation sur cet appareil.
        </p>
      </div>

      <div data-guide="library-controls" className="mb-5 space-y-2">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Rechercher un jeu…"
            className="w-full flex-1 rounded-lg border border-white/12 bg-black/20 px-3 py-2 text-sm text-ink-primary outline-none placeholder:text-ink-muted focus:border-accent/60"
          />
          <select
            value={platform}
            onChange={(event) => setPlatform(event.target.value as 'all' | Platform)}
            className="rounded-lg border border-white/12 bg-base px-3 py-2 text-sm text-ink-primary outline-none"
            aria-label="Filtrer par plateforme"
          >
            <option value="all">Toutes les plateformes</option>
            <option value="windows">Windows</option>
            <option value="macos">macOS</option>
            <option value="linux">Linux</option>
            <option value="android">Android</option>
            <option value="ios">iOS</option>
          </select>
          <select
            value={sort}
            onChange={(event) =>
              setSort(event.target.value as 'recent' | 'title' | 'playtime' | 'added' | 'lastPlayed')
            }
            className="rounded-lg border border-white/12 bg-base px-3 py-2 text-sm text-ink-primary outline-none"
            aria-label="Trier"
          >
            <option value="recent">Récents</option>
            <option value="added">Ajout récent</option>
            <option value="lastPlayed">Dernier lancement</option>
            <option value="title">Titre</option>
            <option value="playtime">Temps de jeu</option>
          </select>
          <div className="flex shrink-0 rounded-lg border border-white/12 bg-black/20 p-0.5">
            <button
              type="button"
              onClick={() => updateLibrary('library', { view: 'grid' })}
              aria-pressed={preferences.library.view === 'grid'}
              aria-label="Vue en grille"
              className={`inline-flex h-8 w-9 items-center justify-center rounded-md transition-colors ${
                preferences.library.view === 'grid'
                  ? 'bg-accent/15 text-accent'
                  : 'text-ink-muted hover:text-ink-primary'
              }`}
            >
              <LayoutGrid className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => updateLibrary('library', { view: 'list' })}
              aria-pressed={preferences.library.view === 'list'}
              aria-label="Vue en liste compacte"
              className={`inline-flex h-8 w-9 items-center justify-center rounded-md transition-colors ${
                preferences.library.view === 'list'
                  ? 'bg-accent/15 text-accent'
                  : 'text-ink-muted hover:text-ink-primary'
              }`}
            >
              <List className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setFavoritesOnly((current) => !current)}
            aria-pressed={favoritesOnly}
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
              favoritesOnly
                ? 'border-amber-300/40 bg-amber-300/15 text-amber-100'
                : 'border-white/12 bg-white/[0.03] text-ink-secondary hover:bg-white/[0.07]'
            }`}
          >
            <Star className={`h-3 w-3 ${favoritesOnly ? 'fill-current' : ''}`} strokeWidth={1.9} aria-hidden="true" />
            Favoris
          </button>
          <button
            type="button"
            onClick={() => setCollectionId('all')}
            aria-pressed={collectionId === 'all'}
            className={`rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
              collectionId === 'all'
                ? 'border-accent/40 bg-accent/15 text-accent'
                : 'border-white/12 bg-white/[0.03] text-ink-secondary hover:bg-white/[0.07]'
            }`}
          >
            Tous les jeux
          </button>
          {preferences.data.collections.map((collection) => {
            const count = collection.gameIds.filter((id) => games.some((game) => game.id === id)).length;
            return (
              <button
                key={collection.id}
                type="button"
                onClick={() => setCollectionId(collection.id)}
                aria-pressed={collectionId === collection.id}
                className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                  collectionId === collection.id
                    ? 'border-accent/40 bg-accent/15 text-accent'
                    : 'border-white/12 bg-white/[0.03] text-ink-secondary hover:bg-white/[0.07]'
                }`}
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: collection.color }}
                  aria-hidden="true"
                />
                {collection.name}
                <span className="text-[10px] text-ink-muted">{count}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => {
              setCreatingCollection((current) => !current);
              setCollectionError(null);
            }}
            className="inline-flex items-center gap-1 rounded-full border border-dashed border-white/20 px-2.5 py-1 text-[11px] font-medium text-ink-muted transition-colors hover:border-white/35 hover:text-ink-primary"
          >
            <FolderPlus className="h-3 w-3" strokeWidth={1.9} aria-hidden="true" />
            Nouvelle collection
          </button>
          {activeCollection ? (
            <button
              type="button"
              onClick={() => setRemoveCollectionId(activeCollection.id)}
              className="inline-flex items-center gap-1 rounded-full border border-white/12 px-2.5 py-1 text-[11px] font-medium text-ink-muted transition-colors hover:border-red-300/30 hover:text-red-200"
            >
              <Trash2 className="h-3 w-3" strokeWidth={1.9} aria-hidden="true" />
              Supprimer
            </button>
          ) : null}
        </div>

        {creatingCollection ? (
          <div className="flex flex-col gap-2 rounded-xl border border-white/10 bg-black/20 p-2.5 sm:flex-row sm:items-center">
            <input
              value={newCollectionName}
              onChange={(event) => {
                setNewCollectionName(event.target.value);
                setCollectionError(null);
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  createCollection();
                }
              }}
              placeholder="Nom de la collection…"
              className="w-full flex-1 rounded-lg border border-white/12 bg-black/20 px-3 py-1.5 text-xs text-ink-primary outline-none placeholder:text-ink-muted focus:border-accent/60"
              autoFocus
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={createCollection}
                className="rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-accent-contrast"
              >
                Créer
              </button>
              <button
                type="button"
                onClick={() => {
                  setCreatingCollection(false);
                  setNewCollectionName('');
                  setCollectionError(null);
                }}
                className="rounded-lg border border-white/12 px-3 py-1.5 text-xs font-medium text-ink-secondary hover:bg-white/[0.06]"
              >
                Annuler
              </button>
            </div>
            {collectionError ? (
              <p className="text-[11px] text-red-200 sm:w-full">{collectionError}</p>
            ) : null}
          </div>
        ) : null}

        {managesCollection ? (
          <p className="text-[11px] text-ink-muted">
            Collection « {activeCollection?.name} » : utilise le bouton sur chaque jeu pour l’ajouter ou le retirer.
          </p>
        ) : null}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title={games.length === 0 ? 'Aucun jeu dans la bibliothèque' : 'Aucun résultat'}
          description={games.length === 0 ? 'Ajoute ton premier jeu ou utilise le scan pour découvrir les jeux installés.' : 'Essaie une autre recherche ou retire les filtres.'}
          action={games.length === 0 ? <Link to="/add" className="rounded-lg bg-accent px-3 py-2 text-sm font-semibold text-accent-contrast">Ajouter un jeu</Link> : undefined}
        />
      ) : preferences.library.view === 'list' ? (
        <div className="space-y-2">
          {shown.map((game) => {
            const inCollection = activeCollection?.gameIds.includes(game.id) ?? false;
            return (
              <div
                key={game.id}
                className={`flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.03] ${
                  preferences.library.density === 'compact'
                    ? 'p-2'
                    : preferences.library.density === 'spacious'
                      ? 'p-3.5'
                      : 'p-2.5'
                }`}
              >
                <div className="h-14 w-24 shrink-0 overflow-hidden rounded-lg bg-black/30 sm:h-16 sm:w-28">
                  <CoverImage
                    src={game.coverUrl}
                    alt={game.title}
                    fallbackTitle={game.title}
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-ink-primary">{game.title}</p>
                  <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[10px] text-ink-muted">
                    {preferences.library.showPlatform ? <PlatformBadge platform={game.platform} /> : null}
                    {preferences.library.showPlaytime ? (
                      <span>{formatDuration(game.playtimeSeconds)}</span>
                    ) : null}
                    <span>{formatRelativeDate(game.lastLaunchedAt)}</span>
                  </div>
                </div>
                {managesCollection ? (
                  <button
                    type="button"
                    onClick={() => toggleGameInCollection(activeCollection!.id, game.id)}
                    className={`shrink-0 rounded-lg border px-2 py-1 text-[10px] font-medium ${
                      inCollection
                        ? 'border-accent/40 bg-accent/15 text-accent'
                        : 'border-white/14 text-ink-secondary hover:bg-white/[0.06]'
                    }`}
                  >
                    {inCollection ? 'Retirer' : 'Ajouter'}
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => void toggleFavorite(game.id)}
                  aria-label={game.favorite ? 'Retirer des favoris' : 'Ajouter aux favoris'}
                  className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${
                    game.favorite
                      ? 'border-amber-300/40 bg-amber-300/15 text-amber-200'
                      : 'border-white/12 text-ink-muted hover:text-ink-primary'
                  }`}
                >
                  <Star className={`h-3.5 w-3.5 ${game.favorite ? 'fill-current' : ''}`} strokeWidth={1.8} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => launch(game.id)}
                  aria-label={`Lancer ${game.title}`}
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-contrast"
                >
                  <Play className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setRemoveId(game.id)}
                  aria-label={`Retirer ${game.title} de la bibliothèque`}
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/12 text-ink-muted hover:text-ink-primary"
                >
                  <Trash2 className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
                </button>
              </div>
            );
          })}
        </div>
      ) : (
        <div className={`grid ${gridGap} ${gridColumns}`}>
          {shown.map((game) => {
            const inCollection = activeCollection?.gameIds.includes(game.id) ?? false;
            return (
              <div key={game.id} className="relative">
                <GameCard
                  game={game}
                  onLaunch={() => launch(game.id)}
                  onToggleFavorite={() => void toggleFavorite(game.id)}
                  onRemove={() => setRemoveId(game.id)}
                  onSetCover={() => void changeCover(game.id)}
                />
                {managesCollection ? (
                  <button
                    type="button"
                    onClick={() => toggleGameInCollection(activeCollection!.id, game.id)}
                    className={`absolute left-2 top-2 z-10 rounded-md border px-2 py-1 text-[10px] font-semibold backdrop-blur-sm ${
                      inCollection
                        ? 'border-accent/50 bg-accent/25 text-accent'
                        : 'border-white/20 bg-black/45 text-white/85'
                    }`}
                  >
                    {inCollection ? 'Retirer' : 'Ajouter'}
                  </button>
                ) : null}
              </div>
            );
          })}
        </div>
      )}

      {progressive && shown.length < filtered.length ? (
        <div className="mt-4 flex flex-col items-center gap-1.5">
          <button
            type="button"
            onClick={() => setVisibleCount((count) => count + pageSize)}
            className="rounded-lg border border-white/14 bg-white/[0.04] px-4 py-2 text-xs font-medium text-ink-primary hover:bg-white/[0.08]"
          >
            Afficher plus de jeux
          </button>
          <span className="text-[10px] text-ink-muted">
            {shown.length} sur {filtered.length} affichés
          </span>
        </div>
      ) : null}

      <ConfirmDialog
        open={removeId !== null}
        onClose={() => setRemoveId(null)}
        onConfirm={() => {
          if (removeId) void removeGame(removeId);
          setRemoveId(null);
        }}
        title="Retirer ce jeu ?"
        description="Le jeu sera retiré de la bibliothèque locale. Les fichiers du jeu ne sont pas supprimés du disque."
        confirmLabel="Retirer"
        destructive
      />

      <ConfirmDialog
        open={pendingScript !== null}
        onClose={() => setPendingScript(null)}
        onConfirm={() => {
          if (pendingScript) {
            const game = games.find((item) => item.id === pendingScript);
            if (game) {
              requestGameLaunch({ id: game.id, title: game.title, allowScripts: true });
            }
          }
          setPendingScript(null);
        }}
        title="Lancer un script ?"
        description="Ce fichier est un script ou un batch. Il peut exécuter des commandes sur cet appareil."
        confirmLabel="Lancer quand même"
        destructive
      />

      <ConfirmDialog
        open={removeCollectionId !== null}
        onClose={() => setRemoveCollectionId(null)}
        onConfirm={() => {
          if (removeCollectionId) removeCollection(removeCollectionId);
          if (removeCollectionId && collectionId === removeCollectionId) setCollectionId('all');
          setRemoveCollectionId(null);
        }}
        title="Supprimer cette collection ?"
        description="Les jeux restent dans la bibliothèque. Seul le groupe est supprimé."
        confirmLabel="Supprimer"
        destructive
      />
    </div>
  );
}

export function AddGamePage() {
  const platform = useLauncherStore((state) => state.platform);
  const addGame = useLauncherStore((state) => state.addGame);
  const navigate = useNavigate();
  const [path, setPath] = useState('');
  const [title, setTitle] = useState('');
  const [argsText, setArgsText] = useState('');
  const [workdir, setWorkdir] = useState('');
  const [coverPath, setCoverPath] = useState('');
  const [allowScripts, setAllowScripts] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const chooseFile = async () => {
    const selected = await bridge.pickGameFile();
    if (!selected) return;
    setPath(selected);
    if (!title.trim()) {
      const base = selected.replace(/\\/g, '/').split('/').pop() ?? selected;
      setTitle(base.replace(/\.(exe|lnk|app|sh|AppImage|x86_64|i686|desktop)$/i, ''));
    }
  };

  const chooseCover = async () => {
    const selected = await bridge.pickImageFile();
    if (selected) setCoverPath(selected);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    if (!path.trim()) {
      setError('Choisis un fichier exécutable ou un dossier de jeu.');
      return;
    }
    setBusy(true);
    try {
      await addGame({
        path: path.trim(),
        title: title.trim() || undefined,
        args: argsText.split('\n').map((line) => line.trim()).filter(Boolean),
        workdir: workdir.trim() || undefined,
        allowScripts,
        coverPath: coverPath.trim() || undefined,
      });
      navigate('/library');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ajout impossible.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-3xl">
      <PageHeader
        title="Ajouter un jeu"
        description="Le fichier, les arguments et la jaquette restent strictement locaux."
      />

      <form
        onSubmit={(event) => void submit(event)}
        className="liquid-glass-panel space-y-5 rounded-2xl border border-white/12 bg-white/[0.045] p-5 sm:p-6"
      >
        <div data-guide="add-file">
          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-ink-secondary">Fichier ou dossier du jeu</span>
            <div className="flex gap-2">
              <input
                value={path}
                onChange={(event) => setPath(event.target.value)}
                placeholder={platform === 'windows' ? 'C:\\Jeux\\MonJeu\\jeu.exe' : platform === 'macos' ? '/Applications/MonJeu.app' : '/home/moi/Jeux/monjeu'}
                className="min-w-0 flex-1 rounded-lg border border-white/14 bg-black/20 px-3 py-2.5 font-mono text-xs text-ink-primary outline-none placeholder:text-ink-muted focus:border-accent/60"
              />
              <button type="button" onClick={() => void chooseFile()} className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-white/14 bg-white/[0.05] px-3 py-2 text-xs font-medium text-ink-primary hover:bg-white/[0.09]">
                <FolderOpen className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
                Parcourir
              </button>
            </div>
          </label>
          <p className="mt-1.5 text-[11px] text-ink-muted">
            Exécutables, raccourcis .lnk, applications .app, scripts et AppImage. Un dossier est accepté si un exécutable est détecté.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-ink-secondary">Titre affiché</span>
            <input
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="Mon jeu"
              maxLength={200}
              className="w-full rounded-lg border border-white/14 bg-black/20 px-3 py-2.5 text-sm text-ink-primary outline-none placeholder:text-ink-muted focus:border-accent/60"
            />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-ink-secondary">Dossier de travail (optionnel)</span>
            <input
              value={workdir}
              onChange={(event) => setWorkdir(event.target.value)}
              placeholder="Dossier depuis lequel lancer le jeu"
              className="w-full rounded-lg border border-white/14 bg-black/20 px-3 py-2.5 font-mono text-xs text-ink-primary outline-none placeholder:text-ink-muted focus:border-accent/60"
            />
          </label>
        </div>

        <label className="block">
          <span className="mb-1.5 block text-xs font-medium text-ink-secondary">Arguments (un par ligne, optionnel)</span>
          <textarea
            value={argsText}
            onChange={(event) => setArgsText(event.target.value)}
            rows={3}
            placeholder={'-windowed\n--lang=fr'}
            className="w-full resize-y rounded-lg border border-white/14 bg-black/20 px-3 py-2.5 font-mono text-xs text-ink-primary outline-none placeholder:text-ink-muted focus:border-accent/60"
          />
          <span className="mt-1 block text-[11px] text-ink-muted">Chaque ligne devient un argument distinct. Aucun argument ne quitte cet appareil.</span>
        </label>

        <div className="grid gap-4 sm:grid-cols-[1fr_auto]">
          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-ink-secondary">Jaquette personnalisée (optionnel)</span>
            <input
              value={coverPath}
              onChange={(event) => setCoverPath(event.target.value)}
              placeholder="Chemin d’une image PNG, JPG ou WebP"
              className="w-full rounded-lg border border-white/14 bg-black/20 px-3 py-2.5 font-mono text-xs text-ink-primary outline-none placeholder:text-ink-muted focus:border-accent/60"
            />
            <span className="mt-1 block text-[11px] text-ink-muted">
              Laisse vide pour la jaquette automatique : 11 formats de visuel par jeu et plus de 50 000 icônes d’applications.
            </span>
          </label>
          <button type="button" onClick={() => void chooseCover()} className="mt-6 inline-flex h-[42px] items-center justify-center gap-1.5 rounded-lg border border-white/14 bg-white/[0.05] px-3 text-xs font-medium text-ink-primary hover:bg-white/[0.09]">
            <ImageIcon className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
            Choisir
          </button>
        </div>

        <label className="flex items-start gap-2.5 rounded-lg border border-white/10 bg-black/15 p-3">
          <input
            type="checkbox"
            checked={allowScripts}
            onChange={(event) => setAllowScripts(event.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-white/20 bg-black/30 accent-[var(--accent-primary)]"
          />
          <span>
            <span className="block text-xs font-medium text-ink-primary">Autoriser les scripts</span>
            <span className="mt-0.5 block text-[11px] text-ink-muted">Nécessaire pour les fichiers .sh, .bat, .cmd et similaires. Une confirmation est demandée à chaque lancement.</span>
          </span>
        </label>

        {error ? <p className="rounded-lg border border-red-300/20 bg-red-300/10 px-3 py-2 text-xs text-red-200">{error}</p> : null}

        {platform === 'android' || platform === 'ios' ? (
          <p className="rounded-lg border border-amber-300/20 bg-amber-300/10 px-3 py-2 text-[11px] leading-relaxed text-amber-100">
            Sur mobile, l’ajout direct par chemin dépend des permissions du système. Le scan et les liens profonds restent les méthodes recommandées.
          </p>
        ) : null}

        <div className="flex flex-wrap justify-end gap-2 border-t border-white/10 pt-4">
          <button type="button" onClick={() => navigate(-1)} className="rounded-lg border border-white/14 bg-white/[0.04] px-4 py-2 text-sm font-medium text-ink-primary hover:bg-white/[0.08]">
            Annuler
          </button>
          <button type="submit" disabled={busy} className="inline-flex items-center gap-2 rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-accent-contrast transition-opacity hover:opacity-90 disabled:opacity-50">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.8} aria-hidden="true" /> : <PlusCircle className="h-4 w-4" strokeWidth={1.9} aria-hidden="true" />}
            Ajouter à la bibliothèque
          </button>
        </div>
      </form>
    </div>
  );
}

const SCAN_TABS: { key: 'all' | ScanStatus; label: string }[] = [
  { key: 'all', label: 'Tout' },
  { key: 'new', label: 'Nouveaux' },
  { key: 'known', label: 'Connus' },
  { key: 'added', label: 'Ajoutés' },
  { key: 'ignored', label: 'Ignorés' },
  { key: 'banned', label: 'Bannis' },
];

const STATUS_LABELS: Record<ScanStatus, string> = {
  new: 'Nouveau',
  known: 'Connu',
  added: 'Ajouté',
  ignored: 'Ignoré',
  banned: 'Banni',
};

export function KnownPage() {
  const scanGames = useLauncherStore((state) => state.scanGames);
  const scanFilter = useLauncherStore((state) => state.scanFilter);
  const scanning = useLauncherStore((state) => state.scanning);
  const scanProgress = useLauncherStore((state) => state.scanProgress);
  const scanSummary = useLauncherStore((state) => state.scanSummary);
  const refreshScan = useLauncherStore((state) => state.refreshScan);
  const startScan = useLauncherStore((state) => state.startScan);
  const cancelScan = useLauncherStore((state) => state.cancelScan);
  const scanAction = useLauncherStore((state) => state.scanAction);
  const preferences = usePreferences();
  const [query, setQuery] = useState('');
  const [showNoise, setShowNoise] = useState(false);

  useEffect(() => {
    void refreshScan('all');
  }, [refreshScan]);

  const selectTab = (tab: 'all' | ScanStatus) => {
    void refreshScan(tab);
  };

  const normalizedQuery = query.trim().toLowerCase();
  const rows = scanGames
    .map((game) => ({ game, family: scanNoiseFamily(game) }))
    .filter(({ game, family }) => {
      if (!showNoise && family && (game.status === 'new' || game.status === 'known')) {
        return false;
      }
      if (!normalizedQuery) return true;
      return `${game.title} ${game.path}`.toLowerCase().includes(normalizedQuery);
    });
  const hiddenNoise = scanGames.filter(
    (game) =>
      scanNoiseFamily(game) !== null && (game.status === 'new' || game.status === 'known'),
  ).length;

  const progressPercent =
    scanProgress && scanSummary && scanSummary.scanned > 0
      ? Math.min(100, Math.round((scanProgress.scanned / Math.max(1, scanSummary.scanned)) * 100))
      : scanning
        ? 12
        : 0;

  return (
    <div>
      <PageHeader
        title="Connus"
        description="Les jeux détectés sur cet appareil. Accepte, ignore ou bannis un résultat : ces décisions restent locales et ne sont appliquées qu’à cet appareil."
        actions={
          scanning ? (
            <button type="button" onClick={() => void cancelScan()} className="inline-flex items-center gap-1.5 rounded-lg border border-white/14 bg-white/[0.05] px-3 py-2 text-sm font-medium text-ink-primary">
              <X className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
              Annuler
            </button>
          ) : (
            <button type="button" onClick={() => void startScan()} className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-2 text-sm font-semibold text-accent-contrast">
              <Radar className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
              Scanner
            </button>
          )
        }
      />

      {scanning || scanProgress ? (
        <div className="mb-5 rounded-xl border border-white/10 bg-white/[0.035] p-4">
          <div className="flex items-center justify-between gap-3 text-xs text-ink-secondary">
            <span className="inline-flex items-center gap-1.5">
              <Loader2 className={`h-3.5 w-3.5 ${scanning ? 'animate-spin' : ''}`} strokeWidth={1.8} aria-hidden="true" />
              {scanning ? 'Scan en cours…' : 'Dernier scan'}
            </span>
            <span>
              {scanProgress?.scanned ?? 0} dossier(s) · {scanProgress?.candidates ?? scanSummary?.candidates ?? 0} candidat(s)
            </span>
          </div>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10">
            <div className="h-full rounded-full bg-accent transition-all" style={{ width: `${progressPercent}%` }} />
          </div>
        </div>
      ) : null}

      <div
        data-guide="known-controls"
        className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center"
      >
        <div className="flex flex-wrap gap-1.5">
          {SCAN_TABS.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => selectTab(tab.key)}
              className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                scanFilter === tab.key ? 'bg-white/[0.13] text-ink-primary' : 'text-ink-secondary hover:bg-white/[0.06]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Filtrer les résultats…"
          className="w-full rounded-lg border border-white/12 bg-black/20 px-3 py-1.5 text-xs text-ink-primary outline-none placeholder:text-ink-muted focus:border-accent/60 sm:max-w-xs"
        />
      </div>

      {hiddenNoise > 0 ? (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3.5 py-2.5">
          <p className="text-[11px] text-ink-secondary">
            <span className="font-semibold text-ink-primary">{hiddenNoise}</span> élément(s)
            technique(s) {showNoise ? 'affiché(s)' : 'masqué(s)'} : outils de développement,
            installateurs, raccourcis et composants d’applications.
          </p>
          <button
            type="button"
            onClick={() => setShowNoise((value) => !value)}
            className="rounded-lg border border-white/12 bg-white/[0.04] px-2.5 py-1.5 text-[11px] font-medium text-ink-primary hover:bg-white/[0.08]"
          >
            {showNoise ? 'Masquer' : `Afficher (${hiddenNoise})`}
          </button>
        </div>
      ) : null}

      {!isTauriRuntime() ? (
        <div className="mb-4 rounded-lg border border-amber-300/20 bg-amber-300/10 px-3 py-2 text-xs text-amber-100">
          Le scan de disque nécessite l’application native. En navigateur, l’analyse est désactivée.
        </div>
      ) : null}

      {rows.length === 0 ? (
        <EmptyState
          icon={<Compass className="h-6 w-6" strokeWidth={1.6} aria-hidden="true" />}
          title="Aucun résultat à afficher"
          description={
            hiddenNoise > 0 && !showNoise
              ? 'Tous les résultats de cette liste sont des éléments techniques. Utilise « Afficher » pour les revoir et les ajouter si besoin.'
              : 'Lance un scan pour chercher les jeux installés dans les dossiers standards. Les résultats restent modifiables à tout moment.'
          }
          action={
            <button type="button" onClick={() => void startScan()} disabled={scanning} className="rounded-lg bg-accent px-3 py-2 text-sm font-semibold text-accent-contrast disabled:opacity-50">
              Lancer un scan
            </button>
          }
        />
      ) : (
        <div className="space-y-2">
          {rows.map(({ game, family }) => (
            <ScanRow
              key={game.stableKey}
              game={game}
              noiseFamily={family}
              onAction={(action) => void scanAction(game.stableKey, action)}
            />
          ))}
        </div>
      )}

      {preferences.scan.journal && preferences.data.scanLog.length > 0 ? (
        <section className="mt-5 rounded-xl border border-white/10 bg-white/[0.025] p-3.5">
          <h2 className="text-sm font-semibold text-ink-primary">Journal du scan</h2>
          <p className="mt-0.5 text-[11px] text-ink-muted">
            Les douze derniers scans de cet appareil. Rien n’est envoyé.
          </p>
          <ul className="mt-2 space-y-1">
            {preferences.data.scanLog.map((entry) => (
              <li
                key={entry.at}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/6 bg-black/15 px-2.5 py-1.5 text-[11px] text-ink-secondary"
              >
                <span className="text-ink-muted">
                  {new Date(entry.at).toLocaleString('fr-FR', {
                    dateStyle: 'short',
                    timeStyle: 'short',
                  })}
                </span>
                <span>
                  {entry.scanned} dossier(s) · {entry.candidates} jeu(x) · {entry.errors} erreur(s)
                </span>
                <span className="tabular-nums text-ink-muted">
                  {Math.max(1, Math.round(entry.durationMs / 1000))} s
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

function ScanRow({
  game,
  noiseFamily,
  onAction,
}: {
  game: ScanGame;
  noiseFamily?: ScanNoiseFamily | null;
  onAction: (action: 'accept' | 'ignore' | 'unignore' | 'ban' | 'unban') => void;
}) {
  return (
    <div className="liquid-glass-panel flex flex-col gap-3 rounded-xl border border-white/10 bg-white/[0.03] p-3 sm:flex-row sm:items-center">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className="truncate text-sm font-medium text-ink-primary">{game.title}</p>
          <PlatformBadge platform={game.platform} />
          <span className="rounded border border-white/10 bg-white/[0.05] px-1.5 py-0.5 text-[10px] text-ink-secondary">
            {STATUS_LABELS[game.status]}
          </span>
          {noiseFamily ? (
            <span
              className="rounded border border-amber-300/25 bg-amber-300/10 px-1.5 py-0.5 text-[10px] text-amber-100"
              title="Masqué par défaut dans la liste"
            >
              {SCAN_NOISE_LABELS[noiseFamily]}
            </span>
          ) : null}
          <span className="text-[10px] text-ink-muted">{game.source}</span>
        </div>
        <p className="mt-1 break-all font-mono text-[10px] leading-snug text-ink-muted">{game.path}</p>
        <p className="mt-1 text-[10px] text-ink-muted">
          {game.sizeBytes ? `${(game.sizeBytes / 1024 / 1024).toFixed(0)} Mo` : 'Taille inconnue'} · vu le {formatRelativeDate(game.lastSeen)}
        </p>
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-1.5">
        {game.status === 'new' || game.status === 'known' ? (
          <>
            <button type="button" onClick={() => onAction('accept')} className="inline-flex items-center gap-1 rounded-lg bg-accent px-2.5 py-1.5 text-[11px] font-semibold text-accent-contrast">
              <Check className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
              Ajouter
            </button>
            <button type="button" onClick={() => onAction('ignore')} className="rounded-lg border border-white/12 px-2.5 py-1.5 text-[11px] font-medium text-ink-secondary hover:bg-white/[0.06]">
              Ignorer
            </button>
            <button type="button" onClick={() => onAction('ban')} className="rounded-lg border border-white/12 px-2.5 py-1.5 text-[11px] font-medium text-ink-secondary hover:bg-white/[0.06]">
              Bannir
            </button>
          </>
        ) : null}
        {game.status === 'ignored' ? (
          <button type="button" onClick={() => onAction('unignore')} className="rounded-lg border border-white/12 px-2.5 py-1.5 text-[11px] font-medium text-ink-secondary hover:bg-white/[0.06]">
            Ne plus ignorer
          </button>
        ) : null}
        {game.status === 'banned' ? (
          <button type="button" onClick={() => onAction('unban')} className="rounded-lg border border-white/12 px-2.5 py-1.5 text-[11px] font-medium text-ink-secondary hover:bg-white/[0.06]">
            Débannir
          </button>
        ) : null}
        {game.status === 'added' ? (
          <Link to="/library" className="rounded-lg border border-white/12 px-2.5 py-1.5 text-[11px] font-medium text-ink-secondary hover:bg-white/[0.06]">
            Voir la bibliothèque
          </Link>
        ) : null}
      </div>
    </div>
  );
}

export function SettingsPage() {
  const settings = useLauncherStore((state) => state.settings);
  const profile = useLauncherStore((state) => state.profile);
  const accountPreferences = useAccountPreferences(profile?.pseudo);
  const updateAccountPreferences = useAccountPreferencesStore((state) => state.update);
  const startTour = useGuideStore((state) => state.startTour);
  const accounts = useLauncherStore((state) => state.accounts);
  const lock = useLauncherStore((state) => state.lock);
  const switchAccount = useLauncherStore((state) => state.switchAccount);
  const saveSettings = useLauncherStore((state) => state.saveSettings);
  const platform = useLauncherStore((state) => state.platform);
  const activeTheme = useThemeStore((state) => state.activeTheme);
  const [update, setUpdate] = useState<UpdateCheck | null>(null);
  const [updateBusy, setUpdateBusy] = useState(false);
  const [updateError, setUpdateError] = useState<string | null>(null);
  const [overlayPhase, setOverlayPhase] = useState<UpdateOverlayPhase | null>(null);
  const [overlayProgress, setOverlayProgress] = useState<SelfUpdateProgress | null>(null);
  const [overlayError, setOverlayError] = useState<string | null>(null);
  const [overlayVersion, setOverlayVersion] = useState<string | null>(null);
  const inPlaceUpdates = canSelfUpdate(platform);
  const preferences = usePreferences();
  const updatePreferences = usePreferencesStore((state) => state.update);
  const hoverDuration = settings.hoverDuration ?? 700;
  const hoverEdge = settings.hoverEdge ?? 'fade';
  const hoverExit = settings.hoverExit ?? 'shrink';
  const hoverFluidity = settings.hoverFluidity ?? 65;
  const hoverIrregularity = Math.min(30, Math.max(0, settings.hoverIrregularity ?? 12));
  const [durationDraft, setDurationDraft] = useState<number | null>(null);
  const durationTimer = useRef<number | null>(null);
  const shownDuration = durationDraft ?? hoverDuration;

  useEffect(
    () => () => {
      if (durationTimer.current !== null) window.clearTimeout(durationTimer.current);
    },
    [],
  );

  const searchUpdates = async () => {
    setUpdateBusy(true);
    setUpdateError(null);
    try {
      setUpdate(await checkForUpdates(platform));
    } catch (error) {
      setUpdateError(error instanceof Error ? error.message : 'Recherche impossible.');
    } finally {
      setUpdateBusy(false);
    }
  };

  const installUpdate = async () => {
    setOverlayError(null);
    setOverlayProgress(null);
    setOverlayVersion(update?.latestVersion ?? null);
    setOverlayPhase('checking');
    try {
      const native = await checkSelfUpdate();
      if (!native) {
        setOverlayPhase(null);
        setUpdateError(
          `Aucune mise à jour en place n'est publiée pour le moment. Tu as la version ${APP_DISPLAY_VERSION}.`,
        );
        return;
      }
      setOverlayVersion(native.version);
      setOverlayPhase('downloading');
      await installSelfUpdate((progress) => {
        setOverlayProgress(progress);
        setOverlayPhase(progress.phase);
      });
    } catch (error) {
      setOverlayError(selfUpdateErrorMessage(error));
      setOverlayPhase('error');
    }
  };

  return (
    <div className="max-w-3xl">
      <PageHeader title="Réglages" description="Apparence, confidentialité et données locales. Tout est enregistré sur cet appareil." />

      <Suspense fallback={null}>
        <PreferencesHub />
      </Suspense>
      <DiagnosticsPanel />

      <section className="liquid-glass-panel rounded-2xl border border-white/12 bg-white/[0.04] p-5">
        <h2 className="text-sm font-semibold text-ink-primary">Apparence</h2>
        <p className="mt-1 text-xs text-ink-secondary">
          Des thèmes de base et des thèmes personnels. Les modifications restent sur ce compte local.
          Un signal pirate dort peut-être dans l’interface.
        </p>
        <div className="mt-4 grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end">
          <div>
            <ThemeSwitcher />
            <p className="mt-2 text-xs text-ink-muted">{activeTheme.description}</p>
          </div>
          <div className="flex gap-1.5">
            {activeTheme.previewSwatches.map((color) => (
              <span key={color} className="h-8 w-8 rounded-lg border border-white/20" style={{ backgroundColor: color }} />
            ))}
          </div>
        </div>

        <InterfaceCustomizer />
      </section>

      <section className="mt-4 rounded-2xl border border-white/10 bg-white/[0.03] p-5">
        <h2 className="text-sm font-semibold text-ink-primary">Confort</h2>
        <div className="mt-4 space-y-3">
          <label className="flex items-start justify-between gap-4">
            <span>
              <span className="block text-sm text-ink-primary">Réduire les animations</span>
              <span className="block text-xs text-ink-muted">Supprime les mouvements décoratifs et les transitions longues.</span>
            </span>
            <input
              type="checkbox"
              checked={settings.reducedMotion}
              onChange={(event) => void saveSettings({ reducedMotion: event.target.checked })}
              className="mt-0.5 h-5 w-5 accent-[var(--accent-primary)]"
            />
          </label>
          <label className="flex items-start justify-between gap-4">
            <span>
              <span className="block text-sm text-ink-primary">Mode performance</span>
              <span className="block text-xs text-ink-muted">Réduit les effets de verre et les animations en arrière-plan.</span>
            </span>
            <input
              type="checkbox"
              checked={settings.performanceMode}
              onChange={(event) => void saveSettings({ performanceMode: event.target.checked })}
              className="mt-0.5 h-5 w-5 accent-[var(--accent-primary)]"
            />
          </label>
        </div>
      </section>

      <section
        data-guide="settings-guide"
        className="mt-4 rounded-2xl border border-white/10 bg-white/[0.03] p-5"
      >
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-ink-primary">
              <Glasses className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
              Compagnon Nester
            </h2>
            <p className="mt-1 max-w-xl text-xs leading-relaxed text-ink-secondary">
              Nester est un petit guide chic. Il se présente une fois, puis il t’explique
              l’application à sa façon. Clique sur lui pour le faire partir ; reviens ici pour le
              rappeler.
            </p>
          </div>
          <label className="flex shrink-0 items-center gap-2 rounded-lg border border-white/12 bg-black/15 px-3 py-2 text-xs text-ink-secondary">
            <input
              type="checkbox"
              checked={accountPreferences.guide.enabled}
              onChange={(event) => {
                if (profile) {
                  updateAccountPreferences(profile.pseudo, {
                    guide: { enabled: event.target.checked },
                  });
                }
              }}
              className="h-4 w-4 accent-[var(--accent-primary)]"
            />
            Activer Nester
          </label>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => {
              if (profile) {
                updateAccountPreferences(profile.pseudo, { guide: { enabled: true } });
              }
              startTour();
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/14 bg-white/[0.05] px-3 py-2 text-xs font-medium text-ink-primary hover:bg-white/[0.09]"
          >
            <Sparkles className="h-3.5 w-3.5" strokeWidth={1.9} aria-hidden="true" />
            Revoir la visite
          </button>
          <span className="text-[11px] text-ink-muted">
            {accountPreferences.guide.enabled
              ? 'Nester est actif.'
              : 'Nester est rangé. La visite reste disponible.'}
          </span>
        </div>
      </section>

      <section className="mt-4 rounded-2xl border border-white/10 bg-white/[0.03] p-5">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-ink-primary">
          <Sparkles className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
          Survol des jeux
        </h2>
        <p className="mt-1 text-xs text-ink-secondary">
          Au survol, une onde part du centre de la carte et teinte l’interface derrière un front
          organique. Ses couleurs viennent de la jaquette de ce jeu ; la jaquette elle-même garde
          ses vraies couleurs. Chaque carte pilote sa propre onde : dès que le pointeur la quitte,
          l’onde se rétracte. Le clavier déclenche la même onde.
        </p>
        <label className="mt-3 flex cursor-pointer items-start justify-between gap-4 rounded-lg border border-white/10 bg-black/15 px-3 py-2.5">
          <span>
            <span className="block text-sm font-medium text-ink-primary">
              Masque de couleur au survol
            </span>
            <span className="mt-0.5 block text-[11px] text-ink-muted">
              Désactivé par défaut. Quand il est activé, la carte teinte l’interface avec les
              couleurs de sa jaquette.
            </span>
          </span>
          <input
            type="checkbox"
            checked={preferences.appearance.hoverMask}
            onChange={(event) =>
              updatePreferences('appearance', { hoverMask: event.target.checked })
            }
            className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--accent-primary)]"
            aria-label="Activer le masque de couleur au survol des cartes"
          />
        </label>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <label className="block sm:col-span-2">
            <span className="mb-1.5 flex items-center justify-between gap-2 text-xs font-medium text-ink-secondary">
              Durée de l’onde
              <span className="text-[10px] text-ink-muted">{shownDuration} ms</span>
            </span>
            <input
              type="range"
              min={200}
              max={1500}
              step={50}
              value={shownDuration}
              onChange={(event) => {
                const next = Number(event.target.value);
                setDurationDraft(next);
                if (durationTimer.current !== null) window.clearTimeout(durationTimer.current);
                durationTimer.current = window.setTimeout(() => {
                  void saveSettings({ hoverDuration: next }).finally(() => setDurationDraft(null));
                  durationTimer.current = null;
                }, 250);
              }}
              className="w-full accent-[var(--accent-primary)]"
              aria-label="Durée de l’onde de survol"
            />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-ink-secondary">Bord de l’onde</span>
            <select
              value={hoverEdge}
              onChange={(event) =>
                void saveSettings({ hoverEdge: event.target.value as AppSettings['hoverEdge'] })
              }
              className="w-full rounded-lg border border-white/12 bg-base px-3 py-2 text-sm text-ink-primary outline-none"
            >
              <option value="fade">Doux, qui s’efface</option>
              <option value="pixels">Petits points</option>
            </select>
          </label>
          <label className="block">
            <span className="mb-1.5 block text-xs font-medium text-ink-secondary">Sortie</span>
            <select
              value={hoverExit}
              onChange={(event) =>
                void saveSettings({ hoverExit: event.target.value as AppSettings['hoverExit'] })
              }
              className="w-full rounded-lg border border-white/12 bg-base px-3 py-2 text-sm text-ink-primary outline-none"
            >
              <option value="shrink">Rétracter au centre</option>
              <option value="fade">Fondu</option>
              <option value="pointer">Rétracter vers le curseur</option>
              <option value="wipe">Balayer sur le côté</option>
            </select>
          </label>
          <label className="block">
            <span className="mb-1.5 flex items-center justify-between gap-2 text-xs font-medium text-ink-secondary">
              Fluidité
              <span className="text-[10px] text-ink-muted">{hoverFluidity} %</span>
            </span>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={hoverFluidity}
              onChange={(event) =>
                void saveSettings({ hoverFluidity: Number(event.target.value) })
              }
              className="w-full accent-[var(--accent-primary)]"
              aria-label="Fluidité de l’onde de survol"
            />
          </label>
          <label className="block">
            <span className="mb-1.5 flex items-center justify-between gap-2 text-xs font-medium text-ink-secondary">
              Irrégularité de l’onde
              <span className="text-[10px] text-ink-muted">{hoverIrregularity} %</span>
            </span>
            <input
              type="range"
              min={0}
              max={30}
              step={1}
              value={hoverIrregularity}
              onChange={(event) =>
                void saveSettings({ hoverIrregularity: Number(event.target.value) })
              }
              className="w-full accent-[var(--accent-primary)]"
              aria-label="Irrégularité de l’onde de survol"
            />
          </label>
        </div>
        <p className="mt-3 text-[11px] leading-relaxed text-ink-muted">
          Une valeur de 12 % donne un contour légèrement irrégulier ; 0 % donne un cercle
          régulier. Chaque survol ajoute une onde : la plus récente passe au-dessus, les anciennes
          continuent leur rétraction. Quitter une carte inverse son onde immédiatement, même si le
          pointeur reste dans la bibliothèque. L’effet s’arrête quand « Réduire les animations »
          est actif.
        </p>
      </section>

      <section className="mt-4 rounded-2xl border border-white/10 bg-white/[0.03] p-5">
        <h2 className="text-sm font-semibold text-ink-primary">Comptes locaux</h2>
        <p className="mt-1 text-xs text-ink-secondary">
          Chaque compte a son propre mot de passe et reste sur cet appareil. Aucun e-mail, aucun serveur.
        </p>
        <div className="mt-3 space-y-1.5">
          {accounts.length > 0 ? (
            accounts.map((account) => (
              <div
                key={account.pseudo}
                className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-2"
              >
                <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/[0.08] text-xs font-semibold text-ink-primary">
                  {account.displayName.slice(0, 1).toUpperCase()}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs font-medium text-ink-primary">
                    {account.displayName}
                  </span>
                  <span className="block truncate text-[10px] text-ink-muted">
                    @{account.pseudo} · depuis {formatRelativeDate(account.createdAt)}
                  </span>
                </span>
                {account.pseudo === profile?.pseudo ? (
                  <span className="shrink-0 rounded-full border border-white/12 bg-white/[0.06] px-2 py-0.5 text-[10px] text-ink-secondary">
                    Actif
                  </span>
                ) : null}
              </div>
            ))
          ) : (
            <div className="flex flex-wrap gap-4 text-xs text-ink-secondary">
              <span>Pseudo : <strong className="text-ink-primary">{profile?.pseudo ?? '—'}</strong></span>
              <span>Nom : <strong className="text-ink-primary">{profile?.displayName ?? '—'}</strong></span>
              <span>Depuis : <strong className="text-ink-primary">{profile ? formatRelativeDate(profile.createdAt) : '—'}</strong></span>
            </div>
          )}
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => switchAccount()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-2 text-xs font-semibold text-accent-contrast transition-opacity hover:opacity-90"
          >
            <ArrowLeftRight className="h-3.5 w-3.5" strokeWidth={1.9} aria-hidden="true" />
            Changer de compte
          </button>
          <Link
            to="/welcome?add=1"
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/14 bg-white/[0.05] px-3 py-2 text-xs font-medium text-ink-primary hover:bg-white/[0.09]"
          >
            <UserPlus className="h-3.5 w-3.5" strokeWidth={1.9} aria-hidden="true" />
            Ajouter un compte
          </Link>
        </div>
      </section>

      {!HOST_TEST_BUILD ? (
      <section className="mt-4 rounded-2xl border border-white/10 bg-white/[0.03] p-5">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-ink-primary">
          <RefreshCw className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
          Mises à jour
        </h2>
        <p className="mt-1 text-xs text-ink-secondary">
          Cherche les nouveautés publiées sur GitHub. Sur Windows, macOS et Linux, l’application se met à jour par-dessus ta version installée, sans réinstallation. Elle n’envoie aucune donnée personnelle.
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void searchUpdates()}
            disabled={updateBusy}
            className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-2 text-xs font-semibold text-accent-contrast transition-opacity hover:opacity-90 disabled:opacity-50"
          >
            {updateBusy ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" strokeWidth={1.8} aria-hidden="true" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
            )}
            Rechercher une mise à jour
          </button>
          <span className="text-[11px] text-ink-muted">Version actuelle : v{APP_DISPLAY_VERSION}</span>
        </div>

        {updateError ? (
          <p className="mt-3 rounded-lg border border-red-300/20 bg-red-300/10 px-3 py-2 text-xs text-red-200">
            {updateError}{' '}
            <button
              type="button"
              onClick={() => void bridge.openExternal('https://github.com/Kenktra/Launcher/releases')}
              className="underline underline-offset-2 hover:text-red-100"
            >
              Ouvrir la page GitHub
            </button>
          </p>
        ) : null}

        {update ? (
          <div className="mt-3 space-y-3">
            <div
              className={`rounded-lg border px-3 py-2 text-xs ${
                update.updateAvailable
                  ? 'border-amber-300/25 bg-amber-300/10 text-amber-100'
                  : 'border-emerald-300/20 bg-emerald-300/10 text-emerald-100'
              }`}
            >
              {update.updateAvailable
                ? `Nouvelle version ${update.latestVersion} disponible. Tu as la version ${update.currentVersion}.`
                : `Tu as la dernière version (v${update.currentVersion}).`}
            </div>
            <div className="rounded-lg border border-white/10 bg-black/15 p-3">
              <p className="text-[10px] font-semibold uppercase tracking-widest text-ink-muted">
                {update.name}
                {update.publishedAt
                  ? ` · ${new Date(update.publishedAt).toLocaleDateString('fr-FR', { dateStyle: 'long' })}`
                  : ''}
              </p>
              <pre className="mt-2 max-h-56 overflow-y-auto whitespace-pre-wrap break-words font-sans text-[11px] leading-relaxed text-ink-secondary">
                {update.notes || 'Aucune note de version publiée.'}
              </pre>
            </div>
            <div className="flex flex-wrap gap-2">
              {update.updateAvailable && inPlaceUpdates ? (
                <button
                  type="button"
                  onClick={() => void installUpdate()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-2 text-xs font-semibold text-accent-contrast transition-opacity hover:opacity-90"
                >
                  <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
                  Installer la mise à jour
                </button>
              ) : null}
              {update.downloadUrl ? (
                <button
                  type="button"
                  onClick={() => update.downloadUrl && void bridge.openExternal(update.downloadUrl)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/14 bg-white/[0.06] px-3 py-2 text-xs font-medium text-ink-primary hover:bg-white/[0.1]"
                >
                  <Download className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
                  Télécharger pour cet appareil
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => void bridge.openExternal(update.releaseUrl)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/14 bg-white/[0.04] px-3 py-2 text-xs font-medium text-ink-secondary hover:bg-white/[0.08] hover:text-ink-primary"
              >
                <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
                Page GitHub
              </button>
            </div>
            {update.updateAvailable ? (
              <p className="text-[11px] leading-relaxed text-ink-muted">
                {inPlaceUpdates
                  ? 'La mise à jour remplace ta version installée, sans réinstallation. L’application redémarre avec les nouveautés ; ta bibliothèque, tes comptes et tes réglages restent en place.'
                  : 'La mise à jour se télécharge depuis GitHub. Ouvre le fichier pour l’installer sur cet appareil.'}
              </p>
            ) : null}
          </div>
        ) : null}
      </section>

      ) : (
        <section className="mt-4 rounded-2xl border border-amber-300/20 bg-amber-300/[0.06] p-5">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-ink-primary">
            <RefreshCw className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
            Version test
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
            Les mises à jour automatiques sont désactivées dans la version Host Test. La version
            actuelle est v{APP_DISPLAY_VERSION}.
          </p>
          <p className="mt-2 text-[11px] leading-relaxed text-ink-muted">
            Télécharge un nouvel installateur Host Test depuis la page GitHub des releases. La version
            normale du launcher garde ses propres mises à jour.
          </p>
        </section>
      )}

      {overlayPhase ? (
        <UpdateOverlay
          phase={overlayPhase}
          version={overlayVersion}
          fromVersion={APP_DISPLAY_VERSION}
          progress={overlayProgress}
          error={overlayError}
          downloadUrl={update?.downloadUrl ?? update?.releaseUrl ?? null}
          onDownload={() => {
            const url = update?.downloadUrl ?? update?.releaseUrl ?? null;
            setOverlayPhase(null);
            if (url) void bridge.openExternal(url);
          }}
          onRetry={() => void installUpdate()}
          onClose={() => setOverlayPhase(null)}
        />
      ) : null}

      <section className="mt-4 rounded-2xl border border-white/10 bg-white/[0.03] p-5">
        <h2 className="text-sm font-semibold text-ink-primary">Sécurité</h2>
        <p className="mt-1 text-xs text-ink-secondary">
          Le compte local est protégé par un mot de passe vérifié sur cet ordinateur. Aucune donnée n’est envoyée, sauf quand tu demandes une mise à jour.
        </p>
        <button
          type="button"
          onClick={() => lock()}
          className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-white/14 bg-white/[0.05] px-3 py-2 text-xs font-medium text-ink-primary hover:bg-white/[0.09]"
        >
          <Lock className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
          Verrouiller l’application
        </button>
      </section>

      <section className="mt-4 rounded-2xl border border-white/10 bg-white/[0.03] p-5">
        <h2 className="flex items-center gap-2 text-sm font-semibold text-ink-primary">
          <ShieldCheck className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
          Données et confidentialité
        </h2>
        <p className="mt-1 text-xs leading-relaxed text-ink-secondary">
          La bibliothèque, les chemins et l’historique local sont stockés dans une base SQLite sur cet appareil. Le compte et le mot de passe restent locaux. L’application ne contacte aucun serveur, sauf GitHub quand tu lances une recherche de mise à jour. La suppression de l’application peut supprimer ces données : exporte ce que tu souhaites conserver.
        </p>
        <p className="mt-2 text-[11px] text-ink-muted">Version {APP_DISPLAY_VERSION} · Tauri 2 · React {`19`}</p>
      </section>
    </div>
  );
}
