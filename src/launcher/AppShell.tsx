import { Suspense, useEffect, useRef, useState } from 'react';
import { Link, NavLink, Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  Award,
  Bell,
  BriefcaseBusiness,
  Building2,
  ChevronDown,
  Compass,
  Download,
  Factory,
  Gauge,
  Globe2,
  Home,
  Layers,
  Library,
  Lock,
  PackageOpen,
  Palette,
  Puzzle,
  Radar,
  Rocket,
  Search,
  Server,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Store,
  TrendingUp,
  Trophy,
  UserRound,
  Users,
  type LucideIcon,
} from 'lucide-react';
import { LiquidGlassBackground } from '@/components/ui/LiquidGlassBackground';
import { ToastViewport } from '@/components/ui/ToastViewport';
import { PageBackground } from './backgrounds/PageBackground';
import { useThemeStore } from '@/stores/themeStore';
import { useLauncherStore } from './store';
import { isLocalSuperAdmin } from './localAdmin';
import { LoadingScreen, ThemeSwitcher } from './components';
import { HoverRippleProvider } from './hoverRipple';
import { useAccountPreferences } from './accountPreferences';
import { FlameBadge } from './FlameBadge';
import { computeStreak } from './preferences';
import { useEffectiveReducedMotion } from './useEffectiveReducedMotion';
import { GuideMascot } from './mascot/GuideMascot';
import { OnyxLogo, OnyxMark } from './brand/OnyxLogo';
import { useCommunityStore } from './community/store';
import { BadgeChip, ProfileAvatar } from './community/ui';
import { DedSecEasterEgg } from './easterEgg';
import { CommandPalette } from './CommandPalette';
import { LaunchCountdownHost } from './LaunchCountdown';
import { LoungeOverlay } from './LoungeOverlay';
import { AppUpdateCenter } from './UpdateOverlay';
import { usePreferences } from './preferences';
import { useToastStore } from '@/stores/toastStore';
import { EdgeMenu } from './widgets/ContextMenu';
import { MobileBottomNav, MobileMoreSheet } from './mobile/MobileNav';
import {
  NotificationBell,
  NotificationCenterPanel,
} from './notifications/NotificationCenter';
import { useNotificationsStore } from './notifications/store';
import { notifyLauncher } from './notifications/service';
import { HapticFeedbackHost } from './motion/HapticFeedbackHost';
import { useMotionStore } from './motion/store';
import { LiteBadge } from './lite/LiteBadge';
import { isLiteActive, useLiteActive, useLiteStore } from './lite/store';
import { subscribeBatteryInfo } from './lite/battery';
import { useWidgetStore } from './widgets/store';
import {
  THEME_ID_PREFIX,
  clearThemeExtras,
  restoreSavedThemeDom,
  useOwnThemeStore,
} from './themes/store';
import { applyShopPacksToDom } from './shop/store';
import { ModePill } from './profiles/ModePill';
import './profiles/shopInstaller';
import './motion/motion.css';
import './lite/lite.css';
import { APP_DISPLAY_VERSION, HOST_TEST_BUILD } from '@/config/env';

const SHELL_STYLES = `
:root { --ui-motion-factor: 1; --ui-bg-intensity: 0.65; }
.liquid-wave-layer-1 { animation-duration: calc(22s * var(--ui-motion-factor)) !important; }
.liquid-wave-layer-2 { animation-duration: calc(28s * var(--ui-motion-factor)) !important; }
.liquid-wave-layer-3 { animation-duration: calc(25s * var(--ui-motion-factor)) !important; }
.liquid-wave-layer-4 { animation-duration: calc(32s * var(--ui-motion-factor)) !important; }
html.high-contrast { --text-secondary: #dbe4f0 !important; --text-muted: #c3cede !important; --border-subtle: rgba(255,255,255,0.32) !important; }
html.no-focus-ring :where(a, button, input, select, textarea, summary):focus-visible { outline: none !important; box-shadow: none !important; }
html.underline-links main a[href] { text-decoration: underline; text-underline-offset: 3px; }
html.large-hit-areas main button, html.large-hit-areas aside button, html.large-hit-areas main a[role='button'] { min-height: 44px; min-width: 44px; }
html.reduce-flashing .liquid-wave-layer-1, html.reduce-flashing .liquid-wave-layer-2, html.reduce-flashing .liquid-wave-layer-3, html.reduce-flashing .liquid-wave-layer-4 { animation: none !important; }
html.rounded-off :where(.liquid-glass-panel, .liquid-glass-card, .game-card, button, input, select, textarea) { border-radius: 0 !important; }
html.eco-mode .liquid-glass-panel, html.eco-mode .liquid-glass-card, html.eco-mode .glass-panel, html.eco-mode .glass-card { backdrop-filter: none !important; -webkit-backdrop-filter: none !important; }
html.eco-mode .liquid-wave-layer-1, html.eco-mode .liquid-wave-layer-2, html.eco-mode .liquid-wave-layer-3, html.eco-mode .liquid-wave-layer-4 { animation: none !important; }
html.no-reactive-bg .liquid-wave-layer-1, html.no-reactive-bg .liquid-wave-layer-2, html.no-reactive-bg .liquid-wave-layer-3, html.no-reactive-bg .liquid-wave-layer-4 { animation-duration: calc(44s * var(--ui-motion-factor)) !important; }
html.mini-mode .app-sidebar-label { font-size: 0.75rem; }
`;

interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  end?: boolean;
  count?: number;
}

function SidebarLink({
  item,
  onNavigate,
  compact = false,
}: {
  item: NavItem;
  onNavigate?: () => void;
  compact?: boolean;
}) {
  const Icon = item.icon;
  return (
    <NavLink
      to={item.to}
      end={item.end}
      onClick={onNavigate}
      className={({ isActive }) =>
        `flex items-center gap-2.5 rounded-lg px-2.5 transition-colors ${
          compact ? 'py-1.5 text-xs' : 'py-1.5 text-sm'
        } ${
          isActive
            ? 'bg-white/[0.11] font-medium text-ink-primary'
            : 'text-ink-secondary hover:bg-white/[0.05] hover:text-ink-primary'
        }`
      }
    >
      <Icon className={compact ? 'h-3.5 w-3.5 shrink-0' : 'h-4 w-4 shrink-0'} strokeWidth={1.8} aria-hidden="true" />
      <span className="min-w-0 flex-1 truncate">{item.label}</span>
      {typeof item.count === 'number' && item.count > 0 ? (
        <span className="shrink-0 rounded-full border border-white/12 bg-white/[0.08] px-1.5 py-0.5 text-[10px] font-semibold text-ink-primary">
          {item.count}
        </span>
      ) : null}
    </NavLink>
  );
}

function NavSectionLabel({ children }: { children: string }) {
  return (
    <p className="px-2.5 pb-1.5 text-[10px] font-semibold uppercase tracking-widest text-ink-muted">
      {children}
    </p>
  );
}

function SidebarContent({
  onNavigate,
  onOpenSearch,
  onOpenNotifications,
}: {
  onNavigate?: () => void;
  onOpenSearch: () => void;
  onOpenNotifications: () => void;
}) {
  const profile = useLauncherStore((state) => state.profile);
  const lock = useLauncherStore((state) => state.lock);
  const switchAccount = useLauncherStore((state) => state.switchAccount);
  const preferences = usePreferences();
  const streak = computeStreak(preferences.data.activityDays);
  const showFlame = preferences.progress.flames && streak > 0;
  const snapshot = useCommunityStore((state) => state.snapshot);
  const me = snapshot?.me ?? null;
  const pendingRequests = snapshot
    ? snapshot.profiles.filter((item) => item.friendship === 'incoming').length
    : 0;
  const location = useLocation();
  const [studioOpen, setStudioOpen] = useState(location.pathname.startsWith('/studios'));
  useEffect(() => {
    if (location.pathname.startsWith('/studios')) setStudioOpen(true);
  }, [location.pathname]);
  const isAdmin = isLocalSuperAdmin(profile);
  const primarySections: { label: string; items: NavItem[] }[] = [
    {
      label: 'Jouer',
      items: [
        { to: '/', label: 'Accueil', icon: Home, end: true },
        { to: '/library', label: 'Bibliothèque', icon: Library },
        { to: '/catalog', label: 'Catalogue', icon: Compass },
        { to: '/scanner', label: 'Scanner intelligent', icon: Radar },
        { to: '/downloads', label: 'Téléchargements', icon: Download },
      ],
    },
    {
      label: 'Créer & partager',
      items: [
        { to: '/publish', label: 'Publier un jeu', icon: Rocket },
        { to: '/dlcs', label: 'DLC & contenus', icon: Layers },
      ],
    },
    {
      label: 'Communauté',
      items: [
        { to: '/community', label: 'Communauté', icon: Globe2 },
        { to: '/friends', label: 'Amis', icon: Users, count: pendingRequests },
        { to: '/profile', label: 'Mon profil', icon: UserRound },
      ],
    },
    {
      label: 'Personnaliser',
      items: [
        { to: '/widgets', label: 'Widgets & menus', icon: Puzzle },
        { to: '/themes', label: 'Thèmes', icon: Palette },
        { to: '/shop', label: 'Boutique', icon: Store },
        { to: '/profiles', label: 'Profils & modes', icon: SlidersHorizontal },
        { to: '/notifications', label: 'Notifications', icon: Bell },
        { to: '/presets', label: 'Presets & packs', icon: PackageOpen },
      ],
    },
    {
      label: 'Progression',
      items: [{ to: '/progress', label: 'Ma progression', icon: TrendingUp }],
    },
  ];
  const studioItems: NavItem[] = [
    { to: '/studios/recruitment', label: 'Recrutement', icon: BriefcaseBusiness },
    { to: '/studios/rankings', label: 'Classements studios', icon: Trophy },
    { to: '/studios/manage', label: 'Mon studio', icon: Factory },
    ...(isAdmin
      ? [{ to: '/studios/admin', label: 'Admin studios', icon: ShieldCheck }]
      : []),
  ];
  const systemItems: NavItem[] = [
    { to: '/control-center', label: 'Centre de contrôle', icon: Gauge },
    ...(isAdmin ? [{ to: '/admin/badges', label: 'Admin badges', icon: Award }] : []),
    { to: '/settings', label: 'Réglages', icon: Settings },
    ...(HOST_TEST_BUILD ? [{ to: '/host-test', label: 'Host test', icon: Server }] : []),
  ];
  const displayProfile = me
    ? { displayName: me.displayName, avatarUrl: me.avatarUrl, accent: me.accent }
    : { displayName: profile?.displayName ?? 'Profil local', avatarUrl: null, accent: '#6ea8ff' };
  const visibleBadges = me ? me.badges.filter((award) => !award.hidden) : [];

  return (
    <div data-screen="chrome" className="flex h-full flex-col">
      <div className="flex items-center gap-2.5 px-4 pb-4 pt-4">
        <OnyxLogo
          compact
          subtitle={HOST_TEST_BUILD ? 'Édition test · host local' : undefined}
          className="min-w-0 flex-1"
        />
        <NotificationBell onOpen={onOpenNotifications} account={profile?.pseudo ?? 'local'} />
        {HOST_TEST_BUILD ? (
          <span className="shrink-0 rounded border border-amber-300/25 bg-amber-300/10 px-1.5 py-0.5 text-[9px] font-semibold uppercase tracking-widest text-amber-100">
            Test
          </span>
        ) : null}
      </div>

      <button
        type="button"
        onClick={onOpenSearch}
        className="mx-3 mb-4 flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-2 text-xs text-ink-secondary transition-colors hover:bg-white/[0.08] hover:text-ink-primary"
        aria-label="Rechercher un jeu ou une page"
      >
        <Search className="h-3.5 w-3.5 shrink-0" strokeWidth={1.9} aria-hidden="true" />
        <span className="flex-1 truncate text-left">Rechercher</span>
        <kbd className="shrink-0 rounded border border-white/12 bg-black/20 px-1 py-0.5 text-[9px] text-ink-muted">
          Ctrl K
        </kbd>
      </button>

      <nav className="min-h-0 flex-1 space-y-3.5 overflow-y-auto px-3 pb-4">
        {primarySections.map((section) => (
          <div key={section.label}>
            <NavSectionLabel>{section.label}</NavSectionLabel>
            <div className="space-y-0.5">
              {section.items.map((item) => (
                <SidebarLink key={item.to} item={item} onNavigate={onNavigate} />
              ))}
            </div>
          </div>
        ))}
        <div>
          <NavSectionLabel>Studios de jeux</NavSectionLabel>
          <div className="space-y-0.5">
            <div className="flex items-center gap-0.5">
              <NavLink
                to="/studios"
                end
                onClick={onNavigate}
                className={({ isActive }) =>
                  `flex min-w-0 flex-1 items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-sm transition-colors ${
                    isActive
                      ? 'bg-white/[0.11] font-medium text-ink-primary'
                      : 'text-ink-secondary hover:bg-white/[0.05] hover:text-ink-primary'
                  }`
                }
              >
                <Building2 className="h-4 w-4 shrink-0" strokeWidth={1.8} aria-hidden="true" />
                <span className="truncate">Découvrir</span>
              </NavLink>
              <button
                type="button"
                onClick={() => setStudioOpen((open) => !open)}
                aria-expanded={studioOpen}
                aria-label={studioOpen ? 'Réduire le sous-menu Studios' : 'Déplier le sous-menu Studios'}
                className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-ink-muted transition-colors hover:bg-white/[0.06] hover:text-ink-primary"
              >
                <ChevronDown
                  className={`h-3.5 w-3.5 transition-transform ${studioOpen ? 'rotate-180' : ''}`}
                  strokeWidth={1.9}
                  aria-hidden="true"
                />
              </button>
            </div>
            {studioOpen ? (
              <div className="ml-4 mt-0.5 space-y-0.5 border-l border-white/10 pl-2">
                {studioItems.map((item) => (
                  <SidebarLink key={item.to} item={item} onNavigate={onNavigate} compact />
                ))}
              </div>
            ) : null}
          </div>
        </div>
        <div>
          <NavSectionLabel>Administration</NavSectionLabel>
          <div className="space-y-0.5">
            {systemItems.map((item) => (
              <SidebarLink key={item.to} item={item} onNavigate={onNavigate} />
            ))}
          </div>
        </div>
      </nav>

      <div className="space-y-2.5 border-t border-white/10 px-3 py-2.5">
        <ThemeSwitcher compact />
        <div className="flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-2">
          <ProfileAvatar profile={displayProfile} size="sm" />
          <span className="min-w-0 flex-1">
            <Link
              to="/profile"
              onClick={onNavigate}
              className="flex items-center gap-1 truncate text-xs font-semibold text-ink-primary hover:underline"
            >
              <span className="truncate">{displayProfile.displayName}</span>
              {showFlame ? <FlameBadge streak={streak} size="xs" showDays={false} /> : null}
            </Link>
            <span className="block truncate text-[10px] text-ink-muted">
              {me ? `@${me.username}` : profile ? `@${profile.pseudo}` : 'Profil local'}
            </span>
            {showFlame ? (
              <span className="block truncate text-[10px] text-ink-muted">
                Série de {streak} jour{streak > 1 ? 's' : ''}
              </span>
            ) : isAdmin ? (
              <span className="block truncate text-[10px] text-ink-muted">
                Super administrateur local
              </span>
            ) : null}
          </span>
          <div className="ml-auto flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => switchAccount()}
              title="Changer de compte"
              aria-label="Changer de compte"
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/12 text-ink-secondary transition-colors hover:bg-white/[0.08] hover:text-ink-primary"
            >
              <Users className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => lock()}
              title="Verrouiller l’application"
              aria-label="Verrouiller l’application"
              className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/12 text-ink-secondary transition-colors hover:bg-white/[0.08] hover:text-ink-primary"
            >
              <Lock className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
            </button>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1 px-0.5" aria-label="Badges du profil">
          {visibleBadges.slice(0, 2).map((award) => (
            <BadgeChip key={award.badgeId} badgeId={award.badgeId} featured={award.featured} />
          ))}
          {me && me.badges.length > 2 ? (
            <NavLink
              to="/profile?tab=badges"
              onClick={onNavigate}
              className="rounded-md border border-white/10 bg-white/[0.04] px-1.5 py-0.5 text-[10px] font-medium text-accent hover:bg-white/[0.08]"
            >
              +{me.badges.length - 2}
            </NavLink>
          ) : null}
          {me && me.badges.length === 0 ? (
            <Link
              to="/profile?tab=badges"
              onClick={onNavigate}
              className="text-[10px] text-ink-muted hover:text-ink-primary"
            >
              Aucun badge pour le moment
            </Link>
          ) : null}
        </div>
        <p className="flex items-center gap-1.5 px-1 text-[10px] text-ink-muted">
          <span>
            v{APP_DISPLAY_VERSION} · {HOST_TEST_BUILD ? 'host test local' : 'les jeux restent sur cet appareil'}
          </span>
          <LiteBadge />
        </p>
      </div>
    </div>
  );
}

export function LauncherShell() {
  const ready = useLauncherStore((state) => state.ready);
  const profile = useLauncherStore((state) => state.profile);
  const games = useLauncherStore((state) => state.games);
  const accounts = useLauncherStore((state) => state.accounts);
  const locked = useLauncherStore((state) => state.locked);
  const settings = useLauncherStore((state) => state.settings);
  const bootstrap = useLauncherStore((state) => state.bootstrap);
  const communityLoad = useCommunityStore((state) => state.load);
  const profilePseudo = profile?.pseudo ?? null;
  const syncCssVariables = useThemeStore((state) => state.syncCssVariables);
  const accountPreferences = useAccountPreferences(profile?.pseudo);
  const compactNavigation = accountPreferences.compactNavigation;
  const reducedMotion = useEffectiveReducedMotion();
  const inAppNotifications = accountPreferences.notifications.inApp;
  const [moreOpen, setMoreOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const notificationsAccount = profile?.pseudo ?? 'local';
  const springAnimations = useMotionStore((state) => state.springAnimations);
  const liteActive = useLiteActive();
  const preferences = usePreferences();
  const miniMode = preferences.appearance.miniMode;
  const navigationWidth = miniMode
    ? 'lg:w-48'
    : compactNavigation
      ? 'lg:w-56'
      : 'lg:w-64';
  const mainPadding = miniMode
    ? 'lg:pl-48'
    : compactNavigation
      ? 'lg:pl-56'
      : 'lg:pl-64';
  const location = useLocation();
  const screenKey =
    location.pathname === '/'
      ? 'home'
      : location.pathname.slice(1).replace(/[^a-z0-9-]/gi, '-') || 'home';

  useEffect(() => {
    if (!ready) void bootstrap();
  }, [ready, bootstrap]);

  // Le profil communautaire se recharge dès que le compte actif ou la
  // bibliothèque de l'appareil change (les nouveaux jeux rejoignent le profil).
  useEffect(() => {
    if (!ready || !profilePseudo) return;
    void communityLoad();
  }, [ready, profilePseudo, games, accounts, communityLoad]);

  useEffect(() => {
    syncCssVariables();
  }, [syncCssVariables]);

  // Restaure le thème personnel actif au démarrage et nettoie ses attributs
  // dès qu'un thème intégré est choisi ailleurs dans le launcher.
  useEffect(() => {
    restoreSavedThemeDom();
    applyShopPacksToDom();
    const unsubscribe = useThemeStore.subscribe((state, previous) => {
      if (state.themeId === previous.themeId) return;
      const own = useOwnThemeStore.getState();
      const expected = own.activeThemeId ? `${THEME_ID_PREFIX}${own.activeThemeId}` : null;
      if (expected && state.themeId === expected) return;
      if (own.activeThemeId) useOwnThemeStore.setState({ activeThemeId: null });
      clearThemeExtras();
      applyShopPacksToDom();
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle('reduce-motion', Boolean(reducedMotion));
    document.documentElement.classList.toggle('performance-mode', Boolean(settings.performanceMode));
    return () => {
      document.documentElement.classList.remove('reduce-motion', 'performance-mode');
    };
  }, [reducedMotion, settings.performanceMode]);

  useEffect(() => {
    document.documentElement.classList.toggle('no-spring', !springAnimations);
    return () => document.documentElement.classList.remove('no-spring');
  }, [springAnimations]);

  // Batterie réelle (API navigateur) : alimente le mode Lite automatique.
  useEffect(
    () =>
      subscribeBatteryInfo((info) => {
        useLiteStore.getState().setBatteryInfo(info ? info.level : null, info ? info.charging : null);
      }),
    [],
  );

  useEffect(() => {
    document.documentElement.classList.toggle('lite-mode', liteActive);
    return () => document.documentElement.classList.remove('lite-mode');
  }, [liteActive]);

  useEffect(() => {
    setMoreOpen(false);
    setNotificationsOpen(false);
  }, [location.pathname]);

  // Les préférences de notifications sont propres au compte actif.
  useEffect(() => {
    useNotificationsStore.getState().setActiveAccount(notificationsAccount);
  }, [notificationsAccount]);

  // Les minuteurs des widgets émettent un événement réel ; le centre de
  // notifications s'en charge, même si le widget n'est plus affiché.
  useEffect(() => {
    const onTimerFinished = (event: Event) => {
      const detail = (event as CustomEvent<{ label?: string }>).detail;
      notifyLauncher({
        category: 'timerFinished',
        priority: 'high',
        title: 'Minuteur terminé',
        body: `${detail?.label ?? 'Minuteur'} : le temps est écoulé, Boss.`,
        action: { label: 'Retour à l’accueil', route: '/' },
      });
    };
    window.addEventListener('onyx:timer-finished', onTimerFinished);
    return () => window.removeEventListener('onyx:timer-finished', onTimerFinished);
  }, []);

  const navigate = useNavigate();
  const restoredSession = useRef(false);
  const locationRef = useRef(location);
  useEffect(() => {
    locationRef.current = location;
  }, [location]);

  useEffect(() => {
    if (!ready || !profile || restoredSession.current) return;
    restoredSession.current = true;
    if (!preferences.updates.keepSession) return;
    // La route est enregistrée au départ de l'onglet, pas à chaque clic.
    const saved = sessionStorage.getItem('gl.launcher.session-route');
    if (!saved) return;
    sessionStorage.removeItem('gl.launcher.session-route');
    if (saved !== location.pathname) navigate(saved, { replace: true });
  }, [ready, profile, preferences.updates.keepSession, navigate, location.pathname]);

  useEffect(() => {
    if (!preferences.updates.keepSession) return;
    const save = () =>
      sessionStorage.setItem(
        'gl.launcher.session-route',
        `${locationRef.current.pathname}${locationRef.current.search}`,
      );
    window.addEventListener('beforeunload', save);
    return () => window.removeEventListener('beforeunload', save);
  }, [preferences.updates.keepSession]);

  useEffect(() => {
    if (!ready || !profile || !preferences.scan.autoOnStart) return;
    const key = 'gl.launcher.auto-scan';
    if (sessionStorage.getItem(key)) return;
    sessionStorage.setItem(key, '1');
    void useLauncherStore.getState().startScan();
  }, [ready, profile, preferences.scan.autoOnStart]);

  useEffect(() => {
    if (!preferences.launch.quickLaunch) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setPaletteOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [preferences.launch.quickLaunch]);

  useEffect(() => {
    const root = document.documentElement;
    const syncVisibility = () =>
      root.classList.toggle('app-hidden', document.visibilityState === 'hidden');
    syncVisibility();
    document.addEventListener('visibilitychange', syncVisibility);
    return () => {
      document.removeEventListener('visibilitychange', syncVisibility);
      root.classList.remove('app-hidden');
    };
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    const { appearance, accessibility, performance } = preferences;
    const powerSaving = performance.ecoMode || settings.performanceMode;
    const flags: [string, boolean][] = [
      ['mini-mode', appearance.miniMode],
      ['high-contrast', appearance.highContrast],
      ['no-focus-ring', !appearance.focusRing],
      ['underline-links', accessibility.underlineLinks],
      ['large-hit-areas', accessibility.largeHitAreas],
      ['reduce-flashing', accessibility.reduceFlashing],
      ['rounded-off', !appearance.roundedCorners],
      ['eco-mode', performance.ecoMode],
      // Le mode éco du centre de contrôle et le mode performance des réglages
      // pilotent le même chemin CSS (verre et vagues figés).
      ['low-power-glass', powerSaving],
      ['no-reactive-bg', !appearance.reactiveBackground],
    ];
    for (const [name, active] of flags) root.classList.toggle(name, active);
    const scale = Math.min(1.35, Math.max(0.85, accessibility.textScale || 1));
    root.style.fontSize = `${(16 * scale).toFixed(2)}px`;
    root.style.setProperty(
      '--ui-motion-factor',
      String(1 / Math.max(0.25, appearance.animationSpeed || 1)),
    );
    root.style.setProperty(
      '--ui-bg-intensity',
      String(Math.max(0, Math.min(100, appearance.backgroundIntensity)) / 100),
    );
    return () => {
      for (const [name] of flags) root.classList.remove(name);
      root.style.fontSize = '';
      root.style.removeProperty('--ui-motion-factor');
      root.style.removeProperty('--ui-bg-intensity');
    };
  }, [preferences, settings.performanceMode]);

  if (!ready) {
    return (
      <div className="relative min-h-dvh bg-canvas text-ink-primary">
        <LiquidGlassBackground />
        <LoadingScreen label="Onyx Boot prépare ta bibliothèque…" />
      </div>
    );
  }

  if (!profile) {
    return <Navigate to="/welcome" replace />;
  }

  if (locked) {
    return <Navigate to="/login" replace />;
  }

  return (
    <div className="relative min-h-dvh bg-canvas text-ink-primary">
      <style>{SHELL_STYLES}</style>
      <PageBackground />
      {preferences.accessibility.keyboardNav ? (
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[110] focus:rounded-lg focus:bg-accent focus:px-3 focus:py-2 focus:text-sm focus:font-semibold focus:text-accent-contrast"
        >
          Aller au contenu
        </a>
      ) : null}
      <HoverRippleProvider>

      <aside
        data-screen="chrome-sidebar"
        className={`fixed inset-y-0 left-0 z-30 hidden border-r border-white/10 bg-base/70 backdrop-blur-2xl lg:block ${navigationWidth}`}
      >
        <SidebarContent
          onOpenSearch={() => setPaletteOpen(true)}
          onOpenNotifications={() => setNotificationsOpen(true)}
        />
      </aside>

      <header
        data-screen="chrome-header"
        className="mobile-header sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-white/10 bg-base/70 backdrop-blur-xl lg:hidden"
      >
        <span className="flex items-center gap-2 text-sm font-semibold text-ink-primary">
          <OnyxMark className="h-5 w-5" />
          Onyx Boot
        </span>
        <div className="flex items-center gap-1.5">
          <LiteBadge />
          <NotificationBell
            onOpen={() => setNotificationsOpen(true)}
            account={notificationsAccount}
          />
          <span className="rounded-full border border-white/12 bg-white/[0.04] px-2.5 py-1 text-[11px] text-ink-muted">
            {HOST_TEST_BUILD ? 'Host test' : 'Local'}
          </span>
        </div>
      </header>

      <main id="main-content" tabIndex={-1} className={`relative z-10 min-h-dvh ${mainPadding}`}>
        <div
          key={screenKey}
          data-screen={screenKey}
          className="mobile-thumb-main page-spring mx-auto w-full max-w-7xl px-4 pt-6 sm:px-6 lg:px-8 lg:pt-8"
        >
          <div className="mb-2 flex justify-end">
            <ModePill />
          </div>
          <Suspense fallback={<LoadingScreen label="Chargement de la page…" />}>
            <Outlet />
          </Suspense>
        </div>
      </main>

      <MobileBottomNav
        onOpenSearch={() => setPaletteOpen(true)}
        onOpenMore={() => setMoreOpen(true)}
        moreOpen={moreOpen}
      />
      <MobileMoreSheet
        open={moreOpen}
        onClose={() => setMoreOpen(false)}
        onOpenSearch={() => setPaletteOpen(true)}
      />

      {inAppNotifications ? <ToastViewport /> : null}
      <EdgeMenu
        onSearch={() => setPaletteOpen(true)}
        onNotifications={() => setNotificationsOpen(true)}
        onToggleLite={() => {
          const store = useLiteStore.getState();
          const wasActive = isLiteActive(store);
          store.setMode(wasActive ? 'off' : 'manual');
          useToastStore.getState().pushToast({
            tone: 'info',
            title: wasActive ? 'Mode Lite désactivé' : 'Mode Lite activé',
            description: wasActive
              ? undefined
              : 'Arrière-plans figés, flou réduit, widgets secondaires suspendus.',
          });
        }}
        onOpenWidgets={() => navigate('/widgets')}
        onOpenProfiles={() => navigate('/profiles')}
      />
      <HapticFeedbackHost />
      <GuideMascot hidden={moreOpen || paletteOpen || notificationsOpen} />
      <DedSecEasterEgg />
      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
      <NotificationCenterPanel
        open={notificationsOpen}
        onClose={() => setNotificationsOpen(false)}
        account={notificationsAccount}
      />
      <LaunchCountdownHost />
      <LoungeOverlay />
      <AppUpdateCenter />
      </HoverRippleProvider>
    </div>
  );
}
