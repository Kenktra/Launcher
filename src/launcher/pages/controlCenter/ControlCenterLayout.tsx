import { NavLink, Outlet } from 'react-router-dom';
import {
  Activity,
  Boxes,
  Flag,
  FolderOpen,
  HardDrive,
  LayoutDashboard,
  Network,
  Palette,
  ScrollText,
  Server,
  ShieldCheck,
  SlidersHorizontal,
  Store,
  Upload,
  Users,
} from 'lucide-react';
import { SERVER_FEATURE_PAGES, type ServerFeatureId } from '@/launcher/controlCenter/featurePages';
import { useLauncherStore } from '@/launcher/store';
import { isLocalSuperAdmin } from '@/launcher/localAdmin';
import { PreviewBadge, ServerPendingNotice, StatusPill } from './components';

const FEATURE_ICONS: Record<ServerFeatureId, typeof LayoutDashboard> = {
  publishing: Upload,
  studios: Store,
  catalog: FolderOpen,
  storage: HardDrive,
  reports: Flag,
  health: Activity,
  audit: ScrollText,
  ecosystem: Network,
};

const TABS = [
  { to: '/control-center', label: "Vue d'ensemble", icon: LayoutDashboard, end: true },
  { to: '/control-center/modules', label: 'Modules', icon: Boxes },
  { to: '/control-center/themes', label: 'Thèmes', icon: Palette },
  { to: '/control-center/accounts', label: 'Comptes', icon: Users },
  { to: '/control-center/preferences', label: 'Préférences', icon: SlidersHorizontal },
  { to: '/control-center/system', label: 'Rôles & système', icon: ShieldCheck },
  ...SERVER_FEATURE_PAGES.map((feature) => ({
    to: feature.path,
    label: feature.label,
    icon: FEATURE_ICONS[feature.id],
    end: false,
  })),
];

export function ControlCenterLayout() {
  const profile = useLauncherStore((state) => state.profile);
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-ink-muted">
              Administration de la plateforme
            </p>
            <PreviewBadge />
            {isLocalSuperAdmin(profile) ? (
              <StatusPill tone="local">Super administrateur local</StatusPill>
            ) : null}
          </div>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink-primary">Centre de contrôle</h1>
          <p className="mt-1 max-w-3xl text-sm leading-relaxed text-ink-secondary">
            La gestion des modules, des thèmes, des comptes, du catalogue et des règles de plateforme est
            prévue pour le serveur central. Cette page montre ce qui existe réellement sur cet appareil et
            marque le reste comme en attente. Le rôle super administrateur est enregistré localement : il ne
            remplace pas une vérification serveur.
          </p>
        </div>
        <div className="flex items-center gap-2 rounded-xl border border-white/12 bg-white/[0.03] px-3 py-2">
          <Server className="h-4 w-4 text-ink-muted" strokeWidth={1.8} aria-hidden="true" />
          <div>
            <p className="text-[10px] uppercase tracking-widest text-ink-muted">Serveur central</p>
            <p className="text-xs font-medium text-amber-100">Non connecté</p>
          </div>
        </div>
      </div>

      <ServerPendingNotice compact>
        Les données et les actions qui dépendent d’un serveur central restent en attente de la mise à jour qui
        ajoutera ce serveur. Rien n’est simulé : les champs serveur sont marqués « indisponible » et les actions
        correspondantes sont désactivées.
      </ServerPendingNotice>

      <nav
        data-guide="control-center-tabs"
        aria-label="Sections du centre de contrôle"
        className="flex gap-1 overflow-x-auto rounded-xl border border-white/10 bg-black/15 p-1 pb-1.5 sm:flex-wrap sm:overflow-visible sm:pb-1"
      >
        {TABS.map((tab) => {
          const Icon = tab.icon;
          return (
            <NavLink
              key={tab.to}
              to={tab.to}
              end={tab.end}
              className={({ isActive }) =>
                `inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium transition-colors ${
                  isActive
                    ? 'bg-white/[0.11] text-ink-primary'
                    : 'text-ink-secondary hover:bg-white/[0.05] hover:text-ink-primary'
                }`
              }
            >
              <Icon className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
              {tab.label}
            </NavLink>
          );
        })}
      </nav>

      <Outlet />
    </div>
  );
}
