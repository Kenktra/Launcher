import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowRight,
  Boxes,
  Flag,
  FolderOpen,
  Gamepad2,
  HardDrive,
  Heart,
  Network,
  Palette,
  ScrollText,
  Server,
  ShieldCheck,
  SlidersHorizontal,
  Store,
  Timer,
  Upload,
  Users,
} from 'lucide-react';
import { useLauncherStore } from '@/launcher/store';
import { formatDuration } from '@/launcher/components';
import { useCustomizerStore } from '@/launcher/customizer/store';
import { useThemeStore } from '@/stores/themeStore';
import {
  CONTROL_MODULES,
  LOCAL_PREVIEW_DESCRIPTION,
  SERVER_CAPABILITIES,
  SERVER_METRICS,
} from '@/launcher/controlCenter/model';
import { resolveEffectiveTheme } from '@/launcher/controlCenter/effectiveTheme';
import {
  ControlPageHeader,
  InfoLine,
  LocalPreviewNotice,
  MetricCard,
  Panel,
  ServerOnlyBadge,
  ServerPendingNotice,
  StatusPill,
} from './components';

const CAPABILITY_ICONS: Record<string, typeof Server> = {
  admin: ShieldCheck,
  modules: Boxes,
  themes: Palette,
  accounts: Users,
  preferences: SlidersHorizontal,
  system: ShieldCheck,
  publishing: Upload,
  studios: Store,
  catalog: FolderOpen,
  storage: HardDrive,
  reports: Flag,
  health: Activity,
  audit: ScrollText,
  ecosystem: Network,
};

export function ControlCenterOverviewPage() {
  const games = useLauncherStore((state) => state.games);
  const accounts = useLauncherStore((state) => state.accounts);
  const customizerAccounts = useCustomizerStore((state) => state.accounts);
  const activeCustomizerAccount = useCustomizerStore(
    (state) => state.accounts[state.activeAccount],
  );
  const activeTheme = useThemeStore((state) => state.activeTheme);
  const effectiveTheme = resolveEffectiveTheme(activeCustomizerAccount, activeTheme);

  const favorites = games.filter((game) => game.favorite).length;
  const totalPlaytime = games.reduce((total, game) => total + game.playtimeSeconds, 0);
  const customThemeCount = Object.values(customizerAccounts).reduce(
    (total, account) => total + account.customThemes.length,
    0,
  );
  const localModules = CONTROL_MODULES.filter((module) => module.localRoute !== null).length;
  const activeModules = CONTROL_MODULES.filter((module) => module.enabled).length;

  return (
    <div className="space-y-5">
      <ControlPageHeader
        title="Vue d'ensemble"
        description="Un état honnête de la plateforme : les données locales sont réelles, les données du serveur central restent indisponibles jusqu'à sa mise en service."
        aside={
          <Link
            to="/control-center/preferences"
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.05] px-3 py-2 text-xs font-medium text-ink-primary transition-colors hover:bg-white/[0.09]"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
            Préférences du compte
          </Link>
        }
      />

      <Panel
        title="Données de cet appareil"
        description="Ces valeurs sont calculées à partir du stockage local et des préférences réellement enregistrées."
        actions={<StatusPill tone="local">Réel · local</StatusPill>}
      >
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <MetricCard
            source="local"
            label="Jeux dans la bibliothèque"
            value={games.length}
            detail={`${favorites} favori${favorites > 1 ? 's' : ''} · base partagée par l’appareil`}
            icon={<Gamepad2 className="h-3.5 w-3.5 text-ink-muted" strokeWidth={1.8} aria-hidden="true" />}
          />
          <MetricCard
            source="local"
            label="Temps de jeu cumulé"
            value={formatDuration(totalPlaytime)}
            detail="Cumulé sur cet appareil, tous comptes locaux"
            icon={<Timer className="h-3.5 w-3.5 text-ink-muted" strokeWidth={1.8} aria-hidden="true" />}
          />
          <MetricCard
            source="local"
            label="Comptes locaux"
            value={accounts.length}
            detail="Profils enregistrés sur cet appareil"
            icon={<Users className="h-3.5 w-3.5 text-ink-muted" strokeWidth={1.8} aria-hidden="true" />}
          />
          <MetricCard
            source="local"
            label="Thèmes personnels"
            value={customThemeCount}
            detail={`Thème actif : ${effectiveTheme.name}`}
            icon={<Palette className="h-3.5 w-3.5 text-ink-muted" strokeWidth={1.8} aria-hidden="true" />}
          />
        </div>
        <div className="mt-4">
          <LocalPreviewNotice>
            {LOCAL_PREVIEW_DESCRIPTION} La bibliothèque et les favoris sont communs à l’appareil ; le thème et
            les préférences de confort sont enregistrés par compte local.
          </LocalPreviewNotice>
        </div>
      </Panel>

      <div className="grid gap-4 xl:grid-cols-[1.15fr_0.85fr]">
        <Panel
          title="Métriques de la plateforme"
          description="Le futur tableau de bord sera construit uniquement avec les sessions, téléchargements et décisions réellement enregistrés par le serveur."
          actions={<StatusPill tone="pending">En attente</StatusPill>}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            {SERVER_METRICS.map((metric) => (
              <MetricCard
                key={metric.id}
                source="server"
                label={metric.label}
                value={null}
                detail={metric.definition}
              />
            ))}
          </div>
          <div className="mt-4">
            <ServerPendingNotice compact />
          </div>
          <div className="mt-3">
            <InfoLine>
              Un enregistrement de téléchargement ne prouve pas qu’un build est installé sur l’appareil. Les
              installations locales ne seront affichées que si un inventaire fiable existe.
            </InfoLine>
          </div>
        </Panel>

        <div className="space-y-4">
          <Panel
            title="État du serveur central"
            description="Aucun serveur n’est configuré pour cette installation native."
          >
            <div className="rounded-xl border border-amber-300/20 bg-amber-300/[0.06] p-4">
              <div className="flex items-center gap-2">
                <span className="relative flex h-2.5 w-2.5">
                  <span className="absolute inline-flex h-full w-full rounded-full bg-amber-300/40" />
                  <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-amber-300" />
                </span>
                <p className="text-sm font-semibold text-amber-50">Non connecté</p>
              </div>
              <p className="mt-2 text-xs leading-relaxed text-amber-100/75">
                Les pages administratives restent ouvertes localement en lecture seule. Le rôle super
                administrateur est enregistré sur cet appareil, ne donne aucune permission serveur et
                n’exécute aucune action à la place d’un serveur.
              </p>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <div className="rounded-lg border border-white/10 bg-black/15 px-3 py-2">
                <p className="text-[10px] uppercase tracking-widest text-ink-muted">Modules actifs</p>
                <p className="mt-1 text-sm font-semibold text-ink-primary">
                  {activeModules} / {CONTROL_MODULES.length}
                </p>
              </div>
              <div className="rounded-lg border border-white/10 bg-black/15 px-3 py-2">
                <p className="text-[10px] uppercase tracking-widest text-ink-muted">Pages locales</p>
                <p className="mt-1 text-sm font-semibold text-ink-primary">{localModules}</p>
              </div>
            </div>
          </Panel>

          <Panel title="Livré dans cette mise à jour" description="Sans serveur, sans simulation.">
            <ul className="space-y-2 text-xs text-ink-secondary">
              <li className="flex items-start gap-2">
                <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-emerald-300" aria-hidden="true" />
                Pages locales pour les modules, thèmes, comptes, préférences, rôles et les huit domaines
                serveur (publication, studios, catalogue, stockage, modération, santé, audit, écosystème).
              </li>
              <li className="flex items-start gap-2">
                <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-emerald-300" aria-hidden="true" />
                Préférences par compte réellement appliquées : navigation compacte, animations réduites et
                notifications.
              </li>
              <li className="flex items-start gap-2">
                <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-emerald-300" aria-hidden="true" />
                Thèmes locaux conservés, avec duplication et sélection par compte.
              </li>
            </ul>
            <div className="mt-3">
              <Link
                to="/control-center/system"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-ink-primary underline decoration-white/25 underline-offset-4 hover:decoration-white/60"
              >
                Voir ce qui reste volontairement absent
                <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
              </Link>
            </div>
          </Panel>
        </div>
      </div>

      <Panel
        title="Fonctionnalités serveur prévues"
        description="Chaque carte ouvre une page qui décrit le contrat prévu. Les actions réelles seront disponibles après l’ajout du serveur central."
        actions={<ServerOnlyBadge />}
      >
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {SERVER_CAPABILITIES.map((capability) => {
            const Icon = CAPABILITY_ICONS[capability.id] ?? Server;
            return (
              <Link
                key={capability.id}
                to={capability.page}
                className="group rounded-xl border border-white/10 bg-black/15 p-4 transition-colors hover:border-white/20 hover:bg-white/[0.04]"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-white/[0.04] text-ink-secondary">
                    <Icon className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
                  </span>
                  <span className="text-[10px] font-medium uppercase tracking-widest text-amber-100/75">Attente</span>
                </div>
                <p className="mt-3 text-sm font-semibold text-ink-primary">{capability.title}</p>
                <p className="mt-1 text-xs leading-relaxed text-ink-secondary">{capability.description}</p>
              </Link>
            );
          })}
        </div>
        <div className="mt-4 flex items-start gap-2 text-[11px] text-ink-muted">
          <HardDrive className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.8} aria-hidden="true" />
          <span>
            Les données des comptes réels ne sont pas inventées. Les compteurs serveur restent vides tant que la
            base centrale n’existe pas.
          </span>
        </div>
      </Panel>

      <Panel title="Ce que chaque source signifie" description="Pour éviter de confondre une donnée locale avec une donnée de plateforme.">
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-white/10 bg-black/15 p-4">
            <div className="flex items-center gap-2">
              <Heart className="h-4 w-4 text-ink-muted" strokeWidth={1.8} aria-hidden="true" />
              <p className="text-xs font-semibold text-ink-primary">Local</p>
            </div>
            <p className="mt-2 text-[11px] leading-relaxed text-ink-secondary">
              Jeux, favoris, temps de jeu, profils et thèmes personnels de cet appareil.
            </p>
          </div>
          <div className="rounded-xl border border-white/10 bg-black/15 p-4">
            <div className="flex items-center gap-2">
              <Server className="h-4 w-4 text-ink-muted" strokeWidth={1.8} aria-hidden="true" />
              <p className="text-xs font-semibold text-ink-primary">Serveur central</p>
            </div>
            <p className="mt-2 text-[11px] leading-relaxed text-ink-secondary">
              Sessions, catalogue publié, téléchargements, permissions, audit et réglages de plateforme.
            </p>
          </div>
          <div className="rounded-xl border border-white/10 bg-black/15 p-4">
            <div className="flex items-center gap-2">
              <Palette className="h-4 w-4 text-ink-muted" strokeWidth={1.8} aria-hidden="true" />
              <p className="text-xs font-semibold text-ink-primary">Compte local</p>
            </div>
            <p className="mt-2 text-[11px] leading-relaxed text-ink-secondary">
              Thème sélectionné et préférences d’interface, appliqués séparément pour chaque profil local.
            </p>
          </div>
        </div>
      </Panel>
    </div>
  );
}
