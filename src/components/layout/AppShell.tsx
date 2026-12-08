import { type FormEvent, useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Award,
  BarChart3,
  Bell,
  Check,
  Compass,
  Download,
  Gamepad2,
  Globe,
  HardDrive,
  Home,
  LayoutDashboard,
  Library,
  LogIn,
  LogOut,
  Menu,
  Monitor,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
  Radio,
  Search,
  Settings,
  Shield,
  Sparkles,
  Store,
  User,
  Users,
  X,
} from 'lucide-react';
import { FirstLaunchSecurityModal } from '@/components/runtime/FirstLaunchSecurityModal';
import { WebRuntimePlayerModal } from '@/components/runtime/WebRuntimePlayerModal';
import { CoverImage } from '@/components/ui/CoverImage';
import { LiquidGlassBackground } from '@/components/ui/LiquidGlassBackground';
import { ToastViewport } from '@/components/ui/ToastViewport';
import { signalRManager } from '@/services/signalrClient';
import { useAuthStore } from '@/stores/authStore';
import { useDesktopStore } from '@/stores/desktopStore';
import { useLibraryStore } from '@/stores/libraryStore';
import { useNotificationStore } from '@/stores/notificationStore';
import { useThemeStore } from '@/stores/themeStore';
import { useToastStore } from '@/stores/toastStore';

export function AppShell() {
  const navigate = useNavigate();
  const location = useLocation();
  const user = useAuthStore((s) => s.user);
  const accessToken = useAuthStore((s) => s.accessToken);
  const logout = useAuthStore((s) => s.logout);
  const hasAnyRole = useAuthStore((s) => s.hasAnyRole);

  const themeId = useThemeStore((s) => s.themeId);
  const activeTheme = useThemeStore((s) => s.activeTheme);
  const availableThemes = useThemeStore((s) => s.availableThemes);
  const effectiveModules = useThemeStore((s) => s.effectiveModules);
  const siteSettings = useThemeStore((s) => s.siteSettings);
  const preferences = useThemeStore((s) => s.preferences);
  const loadAppearance = useThemeStore((s) => s.loadAppearance);
  const selectTheme = useThemeStore((s) => s.selectTheme);
  const sidebarCollapsed = useThemeStore((s) => s.sidebarCollapsed);
  const toggleSidebar = useThemeStore((s) => s.toggleSidebar);
  const syncCssVariables = useThemeStore((s) => s.syncCssVariables);

  const isDesktop = useDesktopStore((s) => s.isDesktop);
  const downloads = useDesktopStore((s) => s.downloads);
  const initializeDesktop = useDesktopStore((s) => s.initialize);

  const unreadCount = useNotificationStore((s) => s.unreadCount);
  const signalrStatus = useNotificationStore((s) => s.signalrStatus);
  const setSignalrStatus = useNotificationStore((s) => s.setSignalrStatus);
  const fetchNotifications = useNotificationStore((s) => s.fetchNotifications);
  const pushRealtimeNotification = useNotificationStore((s) => s.pushRealtimeNotification);
  const resetNotifications = useNotificationStore((s) => s.reset);

  const fetchFavorites = useLibraryStore((s) => s.fetchFavorites);
  const pushToast = useToastStore((s) => s.pushToast);

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [themeMenuOpen, setThemeMenuOpen] = useState(false);
  const [quickSearch, setQuickSearch] = useState('');

  const activeThemeDef = activeTheme;

  useEffect(() => {
    syncCssVariables();
    void loadAppearance();
  }, [syncCssVariables, loadAppearance, user?.id]);

  useEffect(() => {
    void initializeDesktop(Boolean(user && accessToken));
  }, [initializeDesktop, user, accessToken]);

  useEffect(() => {
    if (user && accessToken) {
      void fetchNotifications();
      void fetchFavorites();
      void signalRManager.start(accessToken, {
        onStatusChange: setSignalrStatus,
        onNotification: (notif) => {
          pushRealtimeNotification(notif);
          pushToast({
            tone: 'info',
            title: notif.title,
            description: notif.message,
          });
        },
        onPublicationStatusChanged: (evt) => {
          pushToast({
            tone: evt.status === 'Rejected' ? 'warning' : 'success',
            title: `Statut de publication : ${evt.status}`,
            description: evt.message,
          });
        },
      });
    } else {
      resetNotifications();
      void signalRManager.stop(setSignalrStatus);
    }
  }, [
    user,
    accessToken,
    fetchNotifications,
    fetchFavorites,
    setSignalrStatus,
    pushRealtimeNotification,
    resetNotifications,
    pushToast,
  ]);

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location.pathname]);

  const activeDownloadsCount = Object.values(downloads).filter(
    (d) => d.state === 'Downloading' || d.state === 'Queued' || d.state === 'Verifying' || d.state === 'Extracting',
  ).length;

  const isAdminOrMod = hasAnyRole(['Moderator', 'Administrator', 'SuperAdmin']);
  const isSuperAdmin = hasAnyRole(['SuperAdmin']);

  const handleSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    const q = quickSearch.trim();
    navigate(q ? `/discover?search=${encodeURIComponent(q)}` : '/discover');
  };

  const handleLogout = async () => {
    await logout();
    pushToast({
      tone: 'info',
      title: 'Session fermée',
      description: 'Vous avez été déconnecté.',
    });
    navigate('/');
  };

  const moduleVisibility = new Map(
    effectiveModules.map((module) => [module.id, module.visible] as const),
  );
  const canSeeModule = (moduleId: string) =>
    moduleVisibility.size === 0 || moduleVisibility.get(moduleId) !== false;

  // Une URL directe ne doit pas contourner un module désactivé/masqué.
  const routeModuleId = (() => {
    const path = location.pathname;
    if (path === '/discover') return 'discover';
    if (path === '/library') return 'library';
    if (path === '/statistics') return 'statistics';
    if (path === '/discoveries') return 'achievements';
    if (path === '/collection') return 'collections';
    if (path === '/friends') return 'friend-activity';
    if (path === '/downloads' || path === '/installed') return 'downloads';
    if (path === '/studios' || path.startsWith('/studios/')) return 'studios';
    if (path === '/community' || path.startsWith('/developers/')) return 'community';
    if (path === '/studio' || path.startsWith('/studio/')) return 'publishing';
    if (path === '/notifications') return 'notifications';
    // Les paramètres restent accessibles : mot de passe, sessions et sécurité
    // ne dépendent pas du module de personnalisation visuelle.
    return null;
  })();

  useEffect(() => {
    if (effectiveModules.length === 0 || !routeModuleId) return;
    if (!canSeeModule(routeModuleId)) {
      navigate('/home', { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [effectiveModules, routeModuleId, navigate]);

  useEffect(() => {
    document.documentElement.dataset.reducedMotion = preferences?.reducedMotion ? 'true' : 'false';
  }, [preferences?.reducedMotion]);

  const narrowNavigation = sidebarCollapsed || Boolean(preferences?.compactNavigation);

  const navSections: Array<{
    label: string;
    items: Array<{
      to: string;
      label: string;
      Icon: typeof Home;
      moduleId?: string;
      end?: boolean;
      badge?: string;
    }>;
  }> = [
    {
      label: 'Catalogue & Bibliothèque',
      items: [
        { to: '/', label: 'Accueil', Icon: Home, end: true },
        { to: '/discover', label: 'Découvrir', Icon: Compass, moduleId: 'discover' },
        { to: '/library', label: 'Bibliothèque', Icon: Library, moduleId: 'library' },
        { to: '/studios', label: 'Studios', Icon: Store, moduleId: 'studios' },
        { to: '/community', label: 'Communauté', Icon: Users, moduleId: 'community' },
      ],
    },
    {
      label: 'Progression & Collections',
      items: [
        { to: '/statistics', label: 'MY STATISTICS', Icon: BarChart3, moduleId: 'statistics' },
        { to: '/discoveries', label: 'DISCOVERIES', Icon: Sparkles, moduleId: 'achievements' },
        { to: '/collection', label: 'MY COLLECTION', Icon: Award, moduleId: 'collections' },
        { to: '/friends', label: 'FRIENDS ACTIVITY', Icon: Users, moduleId: 'friend-activity' },
      ],
    },
    {
      label: 'Exécution & Système',
      items: [
        {
          to: '/downloads',
          label: 'DOWNLOAD CENTER',
          Icon: Download,
          moduleId: 'downloads',
          badge: activeDownloadsCount > 0 ? String(activeDownloadsCount) : undefined,
        },
        {
          to: '/installed',
          label: 'Jeux installés',
          Icon: HardDrive,
          moduleId: 'downloads',
        },
        {
          to: '/notifications',
          label: 'Notifications',
          Icon: Bell,
          moduleId: 'notifications',
          badge: unreadCount > 0 ? String(unreadCount) : undefined,
        },
      ],
    },
    {
      label: 'Création & Gouvernance',
      items: [
        ...(user
          ? [
              {
                to: '/studio',
                label: 'Mon studio',
                Icon: Store,
                moduleId: 'publishing',
              },
            ]
          : []),
        ...(isAdminOrMod
          ? [
              {
                to: '/admin',
                label: 'Administration',
                Icon: Shield,
              },
            ]
          : []),
        ...(isSuperAdmin
          ? [
              {
                to: '/control',
                label: 'Centre de contrôle',
                Icon: LayoutDashboard,
              },
            ]
          : []),
        { to: '/settings', label: 'Paramètres', Icon: Settings },
      ],
    },
  ]
    .map((section) => ({
      ...section,
      items: section.items.filter(
        (item) => !item.moduleId || canSeeModule(item.moduleId),
      ),
    }))
    .filter((section) => section.items.length > 0);

  const renderNavContent = (collapsed: boolean) => (
    <div className="flex h-full flex-col justify-between">
      <div className="space-y-6 p-3">
        <div className="flex items-center justify-between gap-2 px-1.5 pt-1">
          <Link to="/" className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border-strong bg-elevated">
              <CoverImage
                src="/assets/covers/logo-mark.png"
                alt="Emblème GameLauncher"
                fallbackTitle="GL"
                className="h-full w-full object-cover"
              />
            </div>
            {!collapsed ? (
              <div className="min-w-0">
                <span className="block truncate text-sm font-semibold tracking-tight text-ink-primary">
                  {siteSettings?.platformName || 'GameLauncher'}
                </span>
                <span className="block truncate font-mono text-[10px] text-ink-muted">
                  {isDesktop ? 'Client Desktop' : 'Plateforme Web'}
                </span>
              </div>
            ) : null}
          </Link>

          <button
            type="button"
            onClick={toggleSidebar}
            aria-label={collapsed ? 'Déplier la barre latérale' : 'Réduire la barre latérale'}
            className="hidden lg:inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-ink-muted transition-colors hover:bg-elevated hover:text-ink-primary"
          >
            {collapsed ? (
              <PanelLeftOpen className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            ) : (
              <PanelLeftClose className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            )}
          </button>
        </div>

        <nav aria-label="Navigation principale" className="space-y-5">
          {navSections.map((section) => (
            <div key={section.label} className="space-y-1">
              {!collapsed ? (
                <p className="px-2.5 pb-1 text-[11px] font-medium text-ink-muted">
                  {section.label}
                </p>
              ) : null}
              <ul role="list" className="space-y-1">
                {section.items.map((item) => {
                  const Icon = item.Icon;
                  return (
                    <li key={item.to}>
                      <NavLink
                        to={item.to}
                        end={item.end}
                        title={collapsed ? item.label : undefined}
                        className={({ isActive }) =>
                          `flex h-10 items-center gap-2.5 rounded-xl px-3 text-sm font-medium transition-colors ${
                            isActive
                              ? 'bg-accent text-accent-contrast shadow-sm'
                              : 'text-ink-secondary hover:bg-elevated hover:text-ink-primary'
                          } ${collapsed ? 'justify-center px-0' : ''}`
                        }
                      >
                        {({ isActive }) => (
                          <>
                            <Icon className="h-[18px] w-[18px] shrink-0" strokeWidth={1.75} aria-hidden="true" />
                            {!collapsed ? (
                              <span className="flex-1 truncate">{item.label}</span>
                            ) : (
                              <span className="sr-only">{item.label}</span>
                            )}
                            {!collapsed && item.badge ? (
                              <span
                                className={`rounded-md px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums ${
                                  isActive
                                    ? 'bg-white/30 text-ink-primary'
                                    : 'bg-accent text-accent-contrast'
                                }`}
                              >
                                {item.badge}
                              </span>
                            ) : null}
                          </>
                        )}
                      </NavLink>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>
      </div>

      <div className="border-t border-border-subtle p-3">
        {user ? (
          <div className={`flex items-center gap-2.5 ${collapsed ? 'justify-center' : ''}`}>
            <Link
              to="/profile"
              aria-label={`Profil de ${user.displayName || user.userName}`}
              className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg p-1.5 transition-colors hover:bg-elevated"
            >
              <div className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full border border-border-strong bg-elevated text-xs font-semibold text-accent-hover">
                {user.avatarUrl ? (
                  <CoverImage
                    src={user.avatarUrl}
                    alt={user.displayName}
                    fallbackTitle={user.displayName}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  (user.displayName || user.userName).slice(0, 2).toUpperCase()
                )}
              </div>
              {!collapsed ? (
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold text-ink-primary">
                    {user.displayName || user.userName}
                  </p>
                  <p className="flex items-center gap-1.5 truncate font-mono text-[10px] text-emerald-400">
                    <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" aria-hidden="true" />
                    <span>En ligne • {user.roles?.[0] ?? 'Member'}</span>
                  </p>
                </div>
              ) : null}
            </Link>
            {!collapsed ? (
              <button
                type="button"
                onClick={() => void handleLogout()}
                aria-label="Se déconnecter"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-ink-muted transition-colors hover:bg-red-500/15 hover:text-red-300"
              >
                <LogOut className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              </button>
            ) : null}
          </div>
        ) : (
          <Link
            to="/login"
            className={`flex items-center justify-center gap-2 rounded-lg bg-accent px-3 py-2 text-xs font-semibold text-accent-contrast transition-colors hover:bg-accent-hover`}
          >
            <LogIn className="h-4 w-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            {!collapsed ? <span>Se connecter</span> : <span className="sr-only">Se connecter</span>}
          </Link>
        )}
      </div>
    </div>
  );

  return (
    <div className="relative min-h-screen bg-canvas text-ink-primary flex">
      <LiquidGlassBackground />

      <a
        href="#main-content"
        className="visually-hidden focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-accent focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-accent-contrast"
      >
        Aller au contenu principal
      </a>

      {/* Desktop Sidebar — Liquid Glass Gris translucide */}
      <aside
        aria-label="Barre latérale"
        className={`relative z-20 hidden lg:flex shrink-0 flex-col border-r border-white/20 bg-base backdrop-blur-2xl shadow-[4px_0_32px_var(--theme-ambient-shadow)] transition-[width] duration-200 ${
          narrowNavigation ? 'w-[72px]' : 'w-64'
        }`}
      >
        {renderNavContent(narrowNavigation)}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen ? (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/75 backdrop-blur-sm"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 flex w-64 flex-col border-r border-white/20 bg-base backdrop-blur-2xl shadow-[0_16px_48px_var(--theme-ambient-shadow)]">
            <div className="flex justify-end p-2">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Fermer le menu"
                className="rounded-lg p-1.5 text-ink-secondary hover:bg-elevated hover:text-ink-primary"
              >
                <X className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              </button>
            </div>
            {renderNavContent(false)}
          </aside>
        </div>
      ) : null}

      {/* Main Column */}
      <div className="relative z-10 flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-white/20 bg-base px-4 sm:px-6 backdrop-blur-2xl shadow-[0_8px_28px_var(--theme-ambient-shadow)]">
          <div className="flex flex-1 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Ouvrir le menu de navigation"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border-subtle bg-surface text-ink-secondary lg:hidden"
            >
              <Menu className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
            </button>

            <form onSubmit={handleSearchSubmit} role="search" className="relative w-full max-w-md">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-ink-muted"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <input
                type="search"
                value={quickSearch}
                onChange={(e) => setQuickSearch(e.target.value)}
                aria-label="Rechercher un jeu, un studio ou un moteur"
                placeholder="Rechercher un jeu, un studio, un moteur..."
                className="h-9 w-full rounded-xl border border-border-subtle bg-surface pr-3 pl-9 text-sm text-ink-primary placeholder:text-ink-muted transition-colors focus:border-accent"
              />
            </form>
          </div>

          <div className="flex items-center gap-2.5">
            {/* Environment Badge: WEB or DESKTOP */}
            <span
              data-testid="environment-badge"
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/14 bg-white/[0.06] px-2.5 py-1 font-mono text-[11px] font-semibold text-ink-secondary backdrop-blur-md"
            >
              {isDesktop ? (
                <>
                  <Monitor className="h-3.5 w-3.5 text-ink-primary" strokeWidth={1.75} aria-hidden="true" />
                  <span>DESKTOP</span>
                </>
              ) : (
                <>
                  <Globe className="h-3.5 w-3.5 text-ink-primary" strokeWidth={1.75} aria-hidden="true" />
                  <span>WEB</span>
                </>
              )}
            </span>

            {/* SignalR Realtime Status */}
            {user ? (
              <span
                title={`Hub temps réel SignalR : ${signalrStatus}`}
                className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.05] px-2.5 py-1 text-xs text-ink-secondary backdrop-blur-md"
              >
                <Radio
                  className={`h-3.5 w-3.5 ${
                    signalrStatus === 'connected'
                      ? 'text-ink-primary'
                      : signalrStatus === 'connecting' || signalrStatus === 'reconnecting'
                        ? 'text-ink-secondary'
                        : 'text-ink-muted'
                  }`}
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span className="hidden md:inline">
                  {signalrStatus === 'connected'
                    ? 'Temps réel actif'
                    : signalrStatus === 'connecting' || signalrStatus === 'reconnecting'
                      ? 'Synchronisation'
                      : 'Hors temps réel'}
                </span>
              </span>
            ) : null}

            {/* Quick 8-Theme Liquid Glass Switcher */}
            <div className="relative">
              <button
                type="button"
                data-testid="quick-theme-switcher-btn"
                onClick={() => setThemeMenuOpen((prev) => !prev)}
                aria-label="Changer de thème Liquid Glass"
                aria-expanded={themeMenuOpen}
                className="glass-tier-2 inline-flex h-9 items-center gap-2 rounded-xl border border-white/16 px-2.5 text-xs font-medium text-ink-primary transition-all hover:border-accent"
              >
                <span
                  className="h-3 w-3 rounded-full border border-white/40 shadow-sm"
                  style={{ backgroundColor: activeThemeDef.accentPrimary }}
                />
                <Palette className="h-3.5 w-3.5 text-accent" strokeWidth={1.75} aria-hidden="true" />
                <span className="hidden md:inline">{activeThemeDef.name}</span>
              </button>

              {themeMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setThemeMenuOpen(false)}
                  />
                  <div
                    role="menu"
                    aria-label="Sélecteur rapide des thèmes"
                    className="glass-tier-3 absolute right-0 z-50 mt-2 w-72 rounded-2xl border border-border-strong p-3 shadow-2xl"
                  >
                    <div className="mb-2 flex items-center justify-between px-1.5">
                      <span className="text-[11px] font-semibold tracking-wider text-ink-muted uppercase">
                        Thèmes disponibles ({availableThemes.length})
                      </span>
                      <Link
                        to="/settings"
                        onClick={() => setThemeMenuOpen(false)}
                        className="text-[11px] font-medium text-accent hover:underline"
                      >
                        Inspecteur →
                      </Link>
                    </div>
                    <div className="grid grid-cols-1 gap-1">
                      {availableThemes.map((t) => {
                        const isSelected = themeId === t.id;
                        return (
                          <button
                            key={t.id}
                            type="button"
                            role="menuitem"
                            data-testid={`quick-theme-option-${t.id}`}
                            onClick={() => {
                              void selectTheme(t.id)
                                .then(() => {
                                  setThemeMenuOpen(false);
                                  pushToast({
                                    tone: 'success',
                                    title: `Thème ${t.name} activé`,
                                    description: t.subtitle,
                                  });
                                })
                                .catch((err) => {
                                  pushToast({
                                    tone: 'warning',
                                    title: 'Thème verrouillé',
                                    description:
                                      err instanceof Error ? err.message : 'Thème imposé par l’administrateur.',
                                  });
                                });
                            }}
                            className={`flex items-center justify-between rounded-xl px-2.5 py-2 text-left text-xs transition-colors ${
                              isSelected
                                ? 'glass-tier-4 font-semibold text-ink-primary'
                                : 'text-ink-secondary hover:bg-elevated/70 hover:text-ink-primary'
                            }`}
                          >
                            <div className="flex items-center gap-2.5 truncate">
                              <div className="flex -space-x-1">
                                {t.previewSwatches.slice(0, 2).map((sw, i) => (
                                  <span
                                    key={i}
                                    className="h-3.5 w-3.5 rounded-full border border-white/30"
                                    style={{ backgroundColor: sw }}
                                  />
                                ))}
                              </div>
                              <div className="truncate">
                                <div className="truncate text-ink-primary">{t.name}</div>
                                <div className="truncate text-[10px] text-ink-muted">
                                  {t.subtitle}
                                </div>
                              </div>
                            </div>
                            {isSelected && (
                              <Check className="h-3.5 w-3.5 shrink-0 text-accent" strokeWidth={2.5} />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Notification Bell */}
            <Link
              to="/notifications"
              aria-label={
                unreadCount > 0
                  ? `Notifications (${unreadCount} non lues)`
                  : 'Notifications'
              }
              className="relative inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/14 bg-white/[0.06] text-ink-secondary backdrop-blur-md transition-colors hover:bg-white/[0.12] hover:text-ink-primary"
            >
              <Bell className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              {unreadCount > 0 ? (
                <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 font-mono text-[10px] font-bold text-accent-contrast tabular-nums">
                  {unreadCount > 99 ? '99+' : unreadCount}
                </span>
              ) : null}
            </Link>

            {/* User Action */}
            {user ? (
              <Link
                to="/profile"
                className="hidden sm:inline-flex items-center gap-2 rounded-xl border border-white/14 bg-white/[0.06] px-3 py-1.5 text-xs font-medium text-ink-primary backdrop-blur-md transition-colors hover:bg-white/[0.12]"
              >
                <User className="h-3.5 w-3.5 text-ink-secondary" strokeWidth={1.75} aria-hidden="true" />
                <span className="max-w-[120px] truncate">{user.displayName || user.userName}</span>
              </Link>
            ) : (
              <div className="hidden sm:flex items-center gap-2">
                <Link
                  to="/login"
                  className="rounded-xl px-3 py-1.5 text-xs font-medium text-ink-secondary transition-colors hover:text-ink-primary"
                >
                  Connexion
                </Link>
                <Link
                  to="/register"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-3.5 py-1.5 text-xs font-semibold text-accent-contrast transition-colors hover:bg-accent-hover"
                >
                  <Gamepad2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                  <span>Créer un compte</span>
                </Link>
              </div>
            )}
          </div>
        </header>

        <main id="main-content" tabIndex={-1} className="flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {siteSettings?.maintenanceMode ? (
            <div className="mx-auto mb-4 max-w-[1440px] rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2 text-xs text-amber-100">
              Maintenance en cours : les API joueurs sont bloquées. Les administrateurs conservent l’accès.
            </div>
          ) : null}
          {siteSettings?.announcementBanner ? (
            <div className="mx-auto mb-4 max-w-[1440px] rounded-xl border border-border-subtle bg-base/70 px-4 py-2 text-xs text-ink-secondary">
              {siteSettings.announcementBanner}
            </div>
          ) : null}
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="mx-auto w-full max-w-[1440px]"
          >
            <Outlet />
          </motion.div>
        </main>
      </div>

      <WebRuntimePlayerModal />
      <FirstLaunchSecurityModal />
      <ToastViewport />
    </div>
  );
}
