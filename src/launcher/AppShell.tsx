import { useEffect, useState } from 'react';
import { NavLink, Navigate, Outlet, useLocation } from 'react-router-dom';
import {
  AlertTriangle,
  Cloud,
  CloudOff,
  Compass,
  Gamepad2,
  Home,
  Library,
  Menu,
  PlusCircle,
  RefreshCw,
  Settings,
  Smartphone,
  User,
  Users,
  X,
} from 'lucide-react';
import { LiquidGlassBackground } from '@/components/ui/LiquidGlassBackground';
import { ToastViewport } from '@/components/ui/ToastViewport';
import { useThemeStore } from '@/stores/themeStore';
import { useLauncherStore } from './store';
import { LoadingScreen, ProfileAvatar, ThemeSwitcher } from './components';
import { APP_VERSION } from '@/config/env';

const NAV_SECTIONS = [
  {
    label: 'Bibliothèque',
    items: [
      { to: '/', label: 'Accueil', icon: Home, end: true },
      { to: '/library', label: 'Ma bibliothèque', icon: Library },
      { to: '/add', label: 'Ajouter un jeu', icon: PlusCircle },
      { to: '/known', label: 'Connus', icon: Compass },
    ],
  },
  {
    label: 'Social',
    items: [
      { to: '/friends', label: 'Amis', icon: Users },
      { to: '/profile', label: 'Mon profil', icon: User },
    ],
  },
  {
    label: 'Système',
    items: [
      { to: '/account', label: 'Comptes', icon: Cloud },
      { to: '/devices', label: 'Appareils', icon: Smartphone },
      { to: '/settings', label: 'Réglages', icon: Settings },
    ],
  },
];

function SyncPill() {
  const syncStatus = useLauncherStore((state) => state.syncStatus);
  const account = useLauncherStore((state) => state.account);
  const syncNow = useLauncherStore((state) => state.syncNow);

  if (!account) {
    return (
      <NavLink
        to="/account"
        className="inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-white/[0.04] px-2.5 py-1 text-[11px] font-medium text-ink-muted transition-colors hover:text-ink-primary"
        title="Synchronisation locale uniquement"
      >
        <CloudOff className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
        Local
      </NavLink>
    );
  }

  const error = syncStatus.state === 'error';
  const syncing = syncStatus.state === 'syncing';
  const Icon = error ? AlertTriangle : syncing ? RefreshCw : Cloud;
  const label = error ? 'Erreur' : syncing ? 'Synchro…' : 'À jour';
  return (
    <button
      type="button"
      onClick={() => void syncNow()}
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
        error
          ? 'border-amber-300/25 bg-amber-300/10 text-amber-200'
          : 'border-emerald-300/20 bg-emerald-300/10 text-emerald-200 hover:bg-emerald-300/15'
      }`}
      title="Synchroniser maintenant"
    >
      <Icon className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} strokeWidth={1.8} aria-hidden="true" />
      {label}
    </button>
  );
}

function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const profile = useLauncherStore((state) => state.profile);
  const settings = useLauncherStore((state) => state.settings);

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2.5 px-4 pb-5 pt-5">
        <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-accent text-accent-contrast shadow-lg">
          <Gamepad2 className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold tracking-tight text-ink-primary">Game Launcher</p>
          <p className="truncate text-[10px] uppercase tracking-widest text-ink-muted">Bibliothèque locale</p>
        </div>
      </div>

      <nav className="flex-1 space-y-5 overflow-y-auto px-3 pb-4">
        {NAV_SECTIONS.map((section) => (
          <div key={section.label}>
            <p className="px-2.5 pb-1.5 text-[10px] font-semibold uppercase tracking-widest text-ink-muted">
              {section.label}
            </p>
            <div className="space-y-0.5">
              {section.items.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={onNavigate}
                    className={({ isActive }) =>
                      `flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm transition-colors ${
                        isActive
                          ? 'bg-white/[0.11] font-medium text-ink-primary'
                          : 'text-ink-secondary hover:bg-white/[0.05] hover:text-ink-primary'
                      }`
                    }
                  >
                    <Icon className="h-4 w-4 shrink-0" strokeWidth={1.8} aria-hidden="true" />
                    <span className="truncate">{item.label}</span>
                  </NavLink>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="space-y-3 border-t border-white/10 px-3 py-3">
        <ThemeSwitcher compact />
        <div className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-white/[0.03] px-2.5 py-2">
          <NavLink to="/profile" onClick={onNavigate} className="flex min-w-0 items-center gap-2">
            {profile ? <ProfileAvatar profile={profile} size="sm" /> : null}
            <span className="min-w-0">
              <span className="block truncate text-xs font-medium text-ink-primary">
                {profile?.displayName ?? 'Profil local'}
              </span>
              <span className="block truncate text-[10px] text-ink-muted">
                {settings.deviceName || 'Cet appareil'}
              </span>
            </span>
          </NavLink>
          <SyncPill />
        </div>
        <p className="px-1 text-[10px] text-ink-muted">v{APP_VERSION} · les jeux restent sur cet appareil</p>
      </div>
    </div>
  );
}

export function LauncherShell() {
  const ready = useLauncherStore((state) => state.ready);
  const profile = useLauncherStore((state) => state.profile);
  const settings = useLauncherStore((state) => state.settings);
  const bootstrap = useLauncherStore((state) => state.bootstrap);
  const themeId = useThemeStore((state) => state.themeId);
  const setThemeId = useThemeStore((state) => state.setThemeId);
  const syncCssVariables = useThemeStore((state) => state.syncCssVariables);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const location = useLocation();

  useEffect(() => {
    if (!ready) void bootstrap();
  }, [ready, bootstrap]);

  useEffect(() => {
    if (settings.themeId && settings.themeId !== themeId) {
      setThemeId(settings.themeId);
    }
  }, [settings.themeId, themeId, setThemeId]);

  useEffect(() => {
    syncCssVariables();
  }, [syncCssVariables]);

  useEffect(() => {
    document.documentElement.classList.toggle('reduce-motion', Boolean(settings.reducedMotion));
    document.documentElement.classList.toggle('performance-mode', Boolean(settings.performanceMode));
    return () => {
      document.documentElement.classList.remove('reduce-motion', 'performance-mode');
    };
  }, [settings.reducedMotion, settings.performanceMode]);

  useEffect(() => {
    setDrawerOpen(false);
  }, [location.pathname]);

  if (!ready) {
    return (
      <div className="relative min-h-dvh bg-canvas text-ink-primary">
        <LiquidGlassBackground />
        <LoadingScreen label="Ouverture de ta bibliothèque…" />
      </div>
    );
  }

  if (!profile) {
    return <Navigate to="/welcome" replace />;
  }

  return (
    <div className="relative min-h-dvh bg-canvas text-ink-primary">
      <LiquidGlassBackground />

      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 border-r border-white/10 bg-base/70 backdrop-blur-2xl lg:block">
        <SidebarContent />
      </aside>

      <header className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-white/10 bg-base/70 px-4 py-3 backdrop-blur-xl lg:hidden">
        <button
          type="button"
          onClick={() => setDrawerOpen(true)}
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/12 text-ink-secondary"
          aria-label="Ouvrir le menu"
        >
          <Menu className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
        </button>
        <span className="flex items-center gap-2 text-sm font-semibold text-ink-primary">
          <Gamepad2 className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
          Game Launcher
        </span>
        <SyncPill />
      </header>

      {drawerOpen ? (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button
            type="button"
            className="absolute inset-0 bg-black/60 backdrop-blur-sm"
            onClick={() => setDrawerOpen(false)}
            aria-label="Fermer le menu"
          />
          <div className="absolute inset-y-0 left-0 w-[min(86vw,18rem)] border-r border-white/12 bg-base/95 shadow-2xl">
            <button
              type="button"
              onClick={() => setDrawerOpen(false)}
              className="absolute right-3 top-3 z-10 inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/12 text-ink-secondary"
              aria-label="Fermer le menu"
            >
              <X className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
            </button>
            <SidebarContent onNavigate={() => setDrawerOpen(false)} />
          </div>
        </div>
      ) : null}

      <main className="relative z-10 min-h-dvh lg:pl-64">
        <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <Outlet />
        </div>
      </main>

      <ToastViewport />
    </div>
  );
}
