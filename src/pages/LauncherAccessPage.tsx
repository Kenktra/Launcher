import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Download,
  Gamepad2,
  Globe2,
  HardDrive,
  Laptop,
  Monitor,
  ShieldCheck,
  Smartphone,
  Sparkles,
} from 'lucide-react';
import type { LauncherAccessDto, LauncherInstallerDto, LauncherPlatform } from '@shared/contracts';
import { platformApi } from '@/api/platformApi';
import { CoverImage } from '@/components/ui/CoverImage';
import { LiquidGlassBackground } from '@/components/ui/LiquidGlassBackground';
import { formatBytes, formatDate } from '@/config/env';
import { detectDevice, type DesktopPlatform } from '@/lib/device';
import { isTauriDesktop } from '@/services/desktopBridge';
import { useAuthStore } from '@/stores/authStore';

const PLATFORM_LABEL: Record<LauncherPlatform, string> = {
  windows: 'Windows',
  macos: 'macOS',
  linux: 'Linux',
};

const ARCH_LABEL: Record<LauncherInstallerDto['architecture'], string> = {
  x64: 'x64',
  arm64: 'ARM64',
  universal: 'universel',
};

const PLATFORM_ORDER: LauncherPlatform[] = ['windows', 'macos', 'linux'];

type LoadState = 'loading' | 'ready' | 'error';

function InstallerDownloadLink({ installer }: { installer: LauncherInstallerDto }) {
  return (
    <a
      href={installer.downloadUrl}
      download={installer.fileName}
      aria-label={`Télécharger ${installer.fileName}`}
      className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/18 bg-white/[0.07] px-3 text-xs font-medium text-ink-primary transition-colors hover:bg-white/[0.14]"
    >
      <Download className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
      Télécharger {installer.format} · {ARCH_LABEL[installer.architecture]}
    </a>
  );
}

function InstallerCard({
  platform,
  installers,
  highlighted,
}: {
  platform: LauncherPlatform;
  installers: LauncherInstallerDto[];
  highlighted: boolean;
}) {
  return (
    <article
      className={`rounded-2xl border p-4 ${
        highlighted
          ? 'border-accent/40 bg-accent-soft/40 shadow-[0_18px_50px_-28px_var(--accent-primary)]'
          : 'border-white/14 bg-white/[0.035]'
      }`}
    >
      <div className="flex items-center justify-between gap-3">
        <h3 className="flex items-center gap-2 text-sm font-semibold">
          <Laptop className="h-4 w-4 text-ink-secondary" strokeWidth={1.8} aria-hidden="true" />
          {PLATFORM_LABEL[platform]}
        </h3>
        {highlighted ? (
          <span className="rounded-full border border-accent/30 bg-accent-soft px-2.5 py-0.5 text-[10px] font-medium text-accent-hover">
            Votre appareil
          </span>
        ) : null}
      </div>

      <ul className="mt-3 space-y-3">
        {installers.map((installer) => (
          <li key={installer.fileName} className="space-y-2 rounded-xl border border-white/10 bg-black/[0.12] p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-mono text-[11px] text-ink-secondary">
                v{installer.version} · {installer.format} · {ARCH_LABEL[installer.architecture]}
              </p>
              <InstallerDownloadLink installer={installer} />
            </div>
            <p className="text-[10px] text-ink-muted">
              {formatBytes(installer.sizeBytes)} · publié le {formatDate(installer.publishedAt)}
            </p>
            <p className="break-all font-mono text-[10px] leading-relaxed text-ink-muted">
              <span className="text-ink-secondary">SHA-256 :</span> {installer.sha256}
            </p>
          </li>
        ))}
      </ul>
    </article>
  );
}

export function LauncherAccessPage() {
  const user = useAuthStore((s) => s.user);
  const [access, setAccess] = useState<LauncherAccessDto | null>(null);
  const [loadState, setLoadState] = useState<LoadState>('loading');
  const [reloadKey, setReloadKey] = useState(0);

  const device = useMemo(
    () =>
      detectDevice(
        typeof navigator === 'undefined' ? '' : navigator.userAgent,
        { maxTouchPoints: typeof navigator === 'undefined' ? 0 : navigator.maxTouchPoints },
      ),
    [],
  );
  const desktopClient = useMemo(() => isTauriDesktop(), []);
  const DeviceIcon = device.isMobile || device.isTablet ? Smartphone : device.isDesktop ? Monitor : Globe2;

  useEffect(() => {
    let cancelled = false;
    setLoadState('loading');
    platformApi
      .launcherAccess()
      .then((payload) => {
        if (cancelled) return;
        setAccess(payload);
        setLoadState('ready');
      })
      .catch(() => {
        if (cancelled) return;
        setAccess(null);
        setLoadState('error');
      });
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const installers = access?.installers ?? [];
  const matchingInstaller = device.desktopPlatform
    ? installers.find((installer) => installer.platform === device.desktopPlatform) ?? null
    : null;
  const entryPath = user ? '/home' : '/login';
  const canDownloadForDevice = Boolean(
    matchingInstaller && !desktopClient && !device.isMobile && !device.isTablet,
  );

  const primaryLabel = desktopClient
    ? 'Entrer dans le launcher'
    : canDownloadForDevice && matchingInstaller
      ? `Télécharger pour ${PLATFORM_LABEL[matchingInstaller.platform]}`
      : device.isMobile || device.isTablet
        ? 'Ouvrir le launcher mobile'
        : 'Ouvrir le launcher web';

  const platformGroups = PLATFORM_ORDER.map((platform) => ({
    platform,
    items: installers.filter((installer) => installer.platform === platform),
  })).filter((group) => group.items.length > 0);

  return (
    <div className="relative min-h-screen overflow-hidden bg-canvas text-ink-primary">
      <LiquidGlassBackground />

      <div className="relative z-10 mx-auto w-full max-w-6xl px-4 pb-16 pt-4 sm:px-6 lg:px-10">
        <header className="glass-pill sticky top-4 z-30 flex items-center justify-between gap-3 rounded-full border border-white/20 px-3 py-2.5 sm:px-4">
          <Link to="/welcome" className="flex items-center gap-2.5 pl-1">
            <span className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-full border border-white/30 bg-white/[0.08]">
              <CoverImage
                src="/assets/covers/logo-mark.png"
                alt="GameLauncher"
                fallbackTitle="GL"
                className="h-full w-full object-cover"
              />
            </span>
            <span className="hidden text-sm font-semibold tracking-tight sm:block">GameLauncher</span>
          </Link>

          <nav aria-label="Navigation launcher" className="flex items-center gap-1">
            <Link
              to="/discover"
              className="rounded-full px-3 py-1.5 text-xs font-medium text-ink-secondary transition-colors hover:bg-white/[0.08] hover:text-ink-primary"
            >
              Catalogue
            </Link>
            <Link
              to="/studios"
              className="hidden rounded-full px-3 py-1.5 text-xs font-medium text-ink-secondary transition-colors hover:bg-white/[0.08] hover:text-ink-primary sm:inline-flex"
            >
              Studios
            </Link>
            <Link
              to="/welcome"
              className="hidden rounded-full px-3 py-1.5 text-xs font-medium text-ink-secondary transition-colors hover:bg-white/[0.08] hover:text-ink-primary sm:inline-flex"
            >
              Présentation
            </Link>
          </nav>

          <div className="flex items-center gap-2">
            {user ? (
              <Link
                to="/home"
                className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-semibold text-black transition-transform hover:-translate-y-px"
              >
                Continuer
                <ArrowRight className="h-3.5 w-3.5" strokeWidth={2.2} aria-hidden="true" />
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="hidden rounded-full px-3.5 py-2 text-xs font-medium text-ink-secondary transition-colors hover:text-ink-primary sm:inline-flex"
                >
                  Se connecter
                </Link>
                <Link
                  to="/register"
                  className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2 text-xs font-semibold text-black transition-transform hover:-translate-y-px"
                >
                  Créer un compte
                </Link>
              </>
            )}
          </div>
        </header>

        <main className="mt-10 space-y-12 sm:mt-14">
          <section className="grid items-center gap-8 lg:grid-cols-[1.1fr_0.9fr] lg:gap-12">
            <div className="space-y-6">
              <span className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/[0.06] px-3.5 py-1.5 text-[11px] text-ink-secondary backdrop-blur-md">
                <DeviceIcon className="h-3.5 w-3.5 text-accent" strokeWidth={1.9} aria-hidden="true" />
                Détecté : {device.label}
                {device.browser !== 'Navigateur' ? ` · ${device.browser}` : ''}
              </span>

              <div className="space-y-3">
                <h1 className="max-w-2xl text-balance text-4xl font-semibold leading-[1.05] tracking-[-0.03em] sm:text-5xl">
                  Votre launcher,
                  <span className="block text-ink-secondary">sur cet appareil.</span>
                </h1>
                <p className="max-w-xl text-sm leading-relaxed text-ink-secondary sm:text-base">
                  {desktopClient
                    ? 'Le client de bureau est détecté : vous pouvez entrer directement dans votre bibliothèque.'
                    : loadState === 'error'
                      ? 'L’inventaire des installateurs est momentanément indisponible. Le launcher web reste accessible immédiatement.'
                      : device.isMobile || device.isTablet
                        ? 'La version mobile s’ouvre dans votre navigateur, sans installation. Le client de bureau reste réservé aux ordinateurs.'
                        : canDownloadForDevice
                          ? `Un installateur publié est disponible pour ${device.label}. Téléchargez-le, ou continuez immédiatement dans le navigateur.`
                          : 'Le launcher web est disponible immédiatement. Aucun installateur publié n’est disponible pour cet appareil à ce jour.'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                {canDownloadForDevice && matchingInstaller ? (
                  <a
                    href={matchingInstaller.downloadUrl}
                    download={matchingInstaller.fileName}
                    className="inline-flex items-center gap-2 rounded-full bg-accent px-5 py-3 text-sm font-semibold text-accent-contrast shadow-lg transition-transform hover:-translate-y-0.5"
                  >
                    <Download className="h-4 w-4" strokeWidth={2.2} aria-hidden="true" />
                    {primaryLabel}
                  </a>
                ) : (
                  <Link
                    to={entryPath}
                    className="inline-flex items-center gap-2 rounded-full bg-accent px-5 py-3 text-sm font-semibold text-accent-contrast shadow-lg transition-transform hover:-translate-y-0.5"
                  >
                    <Gamepad2 className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
                    {primaryLabel}
                  </Link>
                )}

                {canDownloadForDevice ? (
                  <Link
                    to={entryPath}
                    className="inline-flex items-center gap-2 rounded-full border border-white/22 bg-white/[0.06] px-5 py-3 text-sm font-medium text-ink-primary backdrop-blur-md transition-colors hover:bg-white/[0.12]"
                  >
                    <Globe2 className="h-4 w-4 text-ink-secondary" strokeWidth={1.9} aria-hidden="true" />
                    Ouvrir dans le navigateur
                  </Link>
                ) : (
                  <a
                    href="#installateurs"
                    className="inline-flex items-center gap-2 rounded-full border border-white/22 bg-white/[0.06] px-5 py-3 text-sm font-medium text-ink-primary backdrop-blur-md transition-colors hover:bg-white/[0.12]"
                  >
                    <HardDrive className="h-4 w-4 text-ink-secondary" strokeWidth={1.9} aria-hidden="true" />
                    Installateurs de bureau
                  </a>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[11px] text-ink-muted">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" strokeWidth={2} aria-hidden="true" />
                  Aucune installation requise pour le web
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" strokeWidth={2} aria-hidden="true" />
                  Installateurs publiés · empreinte SHA-256
                </span>
              </div>
            </div>

            <div className="glass-frame rounded-[28px] p-3">
              <div className="glass-panel rounded-[22px] p-5">
                <div className="flex items-center justify-between gap-3">
                  <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-ink-muted">Cet appareil</p>
                  <span className="rounded-full border border-white/16 bg-white/[0.06] px-2.5 py-1 font-mono text-[10px] text-ink-secondary">
                    {desktopClient ? 'DESKTOP APP' : device.isMobile || device.isTablet ? 'MOBILE WEB' : 'WEB'}
                  </span>
                </div>

                <div className="mt-4 space-y-3">
                  {[
                    { label: 'Système', value: device.label },
                    { label: 'Navigateur', value: device.browser },
                    {
                      label: 'Point d’entrée',
                      value: desktopClient ? 'Client de bureau' : 'Application web',
                    },
                    {
                      label: 'Installateur',
                      value:
                        loadState === 'loading'
                          ? 'Recherche…'
                          : loadState === 'error'
                            ? 'Indisponible'
                            : matchingInstaller
                              ? `v${matchingInstaller.version} · ${ARCH_LABEL[matchingInstaller.architecture]}`
                              : 'Non publié',
                    },
                  ].map((row) => (
                    <div
                      key={row.label}
                      className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.035] px-3.5 py-2.5"
                    >
                      <span className="text-[11px] text-ink-muted">{row.label}</span>
                      <span className="text-right text-xs font-medium">{row.value}</span>
                    </div>
                  ))}
                </div>

                <div className="mt-4 rounded-xl border border-white/12 bg-[var(--accent-soft)]/40 px-3.5 py-3">
                  <p className="flex items-center gap-1.5 text-[11px] font-medium">
                    <Sparkles className="h-3.5 w-3.5 text-accent" strokeWidth={1.9} aria-hidden="true" />
                    {device.isMobile || device.isTablet
                      ? 'Le web reste la voie officielle sur mobile.'
                      : canDownloadForDevice
                        ? 'Client de bureau disponible pour votre système.'
                        : 'Le web reste la voie officielle.'}
                  </p>
                  <p className="mt-1 text-[10px] leading-relaxed text-ink-secondary">
                    {access?.latestVersion
                      ? `Dernière version publiée : v${access.latestVersion}.`
                      : loadState === 'error'
                        ? 'Impossible de vérifier les builds pour le moment.'
                        : 'Aucun binaire n’est publié dans ce dépôt à ce jour ; le code du client est fourni.'}
                  </p>
                </div>
              </div>
            </div>
          </section>

          <section id="installateurs" className="scroll-mt-24">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-ink-muted">Client de bureau</p>
                <h2 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">Installateurs</h2>
              </div>
              <p className="max-w-md text-xs leading-relaxed text-ink-secondary">
                Seuls les fichiers réellement déposés dans <code className="font-mono">public/releases</code> sont
                listés, avec leur empreinte calculée par le serveur.
              </p>
            </div>

            <div className="mt-6">
              {loadState === 'loading' ? (
                <div className="grid gap-3 sm:grid-cols-3" aria-label="Chargement des installateurs">
                  {[0, 1, 2].map((index) => (
                    <div key={index} className="h-40 animate-pulse rounded-2xl border border-white/10 bg-white/[0.03]" />
                  ))}
                </div>
              ) : loadState === 'error' ? (
                <div role="alert" className="rounded-2xl border border-amber-400/25 bg-amber-400/[0.07] p-5 text-sm text-amber-100">
                  <p className="flex items-center gap-2 font-medium">
                    <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                    Inventaire des installateurs indisponible
                  </p>
                  <p className="mt-1 text-xs text-amber-100/80">
                    Le launcher web reste accessible. Réessayez pour vérifier les builds de bureau.
                  </p>
                  <button
                    type="button"
                    onClick={() => setReloadKey((value) => value + 1)}
                    className="mt-3 rounded-full border border-amber-200/30 px-3.5 py-1.5 text-xs font-medium text-amber-50 hover:bg-amber-200/10"
                  >
                    Réessayer
                  </button>
                </div>
              ) : platformGroups.length === 0 ? (
                <div className="glass-card rounded-2xl border border-dashed border-white/16 p-8 text-center sm:p-10">
                  <Monitor className="mx-auto h-6 w-6 text-ink-muted" strokeWidth={1.6} aria-hidden="true" />
                  <p className="mt-3 text-sm font-semibold">Aucun installateur publié pour le moment</p>
                  <p className="mx-auto mt-1.5 max-w-xl text-xs leading-relaxed text-ink-secondary">
                    Le launcher web est complet et disponible immédiatement. Les builds de bureau seront proposés
                    ici après vérification et publication par l’équipe. Le code source du client Tauri reste disponible
                    pour compilation locale.
                  </p>
                  <div className="mt-4 flex flex-wrap items-center justify-center gap-3">
                    <Link
                      to={entryPath}
                      className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-xs font-semibold text-black"
                    >
                      <Gamepad2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Ouvrir le launcher maintenant
                    </Link>
                    <a
                      href={access?.desktopClient.buildGuide ?? '/docs/INSTALLATION.md'}
                      className="inline-flex items-center gap-1.5 rounded-full border border-white/20 px-4 py-2 text-xs font-medium text-ink-primary hover:bg-white/[0.08]"
                    >
                      Compiler le client de bureau
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </a>
                  </div>
                  <p className="mt-3 font-mono text-[10px] text-ink-muted">
                    Dossier source : {access?.desktopClient.sourcePath ?? 'apps/desktop'}
                  </p>
                </div>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {platformGroups.map((group) => (
                    <InstallerCard
                      key={group.platform}
                      platform={group.platform}
                      installers={group.items}
                      highlighted={group.platform === (device.desktopPlatform as DesktopPlatform | null)}
                    />
                  ))}
                </div>
              )}
            </div>

            <p className="mt-4 flex items-start gap-2 rounded-xl border border-white/10 bg-white/[0.025] px-3.5 py-2.5 text-[10px] leading-relaxed text-ink-muted">
              <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={1.8} aria-hidden="true" />
              Vérifiez l’empreinte SHA-256 avant d’exécuter un installateur. Le navigateur ne lance jamais un
              binaire téléchargé depuis cette page.
            </p>
          </section>

          {(device.isMobile || device.isTablet) && (
            <section className="glass-card rounded-2xl p-5 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-ink-muted">Sur mobile</p>
                  <h2 className="mt-2 text-lg font-semibold">Garder le launcher à portée de main</h2>
                </div>
                <Smartphone className="h-5 w-5 text-accent" strokeWidth={1.8} aria-hidden="true" />
              </div>
              <p className="mt-2 max-w-2xl text-xs leading-relaxed text-ink-secondary">
                Aucun installateur natif n’est proposé sur mobile : le launcher fonctionne dans le navigateur.
                Ajoutez-le à l’écran d’accueil pour retrouver le catalogue et votre progression en un geste.
              </p>
              <ol className="mt-4 grid gap-2 text-[11px] text-ink-secondary sm:grid-cols-2">
                <li className="rounded-xl border border-white/12 bg-white/[0.03] px-3.5 py-3">
                  <span className="font-semibold text-ink-primary">iPhone / iPad</span>
                  <p className="mt-1">Dans Safari : Partager, puis « Sur l’écran d’accueil ».</p>
                </li>
                <li className="rounded-xl border border-white/12 bg-white/[0.03] px-3.5 py-3">
                  <span className="font-semibold text-ink-primary">Android</span>
                  <p className="mt-1">Dans Chrome : menu ⋮, puis « Ajouter à l’écran d’accueil ».</p>
                </li>
              </ol>
            </section>
          )}

          <section className="glass-frame rounded-[28px] p-2">
            <div className="glass-panel flex flex-col items-start justify-between gap-5 rounded-[22px] px-6 py-7 sm:flex-row sm:items-center sm:px-8">
              <div className="flex items-start gap-3">
                <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/16 bg-white/[0.07]">
                  <Gamepad2 className="h-4.5 w-4.5 text-accent" strokeWidth={1.8} aria-hidden="true" />
                </span>
                <div>
                  <p className="text-sm font-semibold">
                    {user ? `Prêt à reprendre, ${user.displayName || user.userName}.` : 'Votre progression vous attend.'}
                  </p>
                  <p className="mt-1 max-w-lg text-xs leading-relaxed text-ink-secondary">
                    {user
                      ? 'Votre session est active. Entrez dans le launcher pour retrouver votre bibliothèque et vos studios.'
                      : 'Un compte unique synchronise votre bibliothèque, vos statistiques et vos publications.'}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {user ? (
                  <Link
                    to="/home"
                    className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2.5 text-xs font-semibold text-black"
                  >
                    Reprendre ma session
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                ) : (
                  <>
                    <Link
                      to="/login"
                      className="inline-flex items-center gap-1.5 rounded-full bg-white px-4 py-2.5 text-xs font-semibold text-black"
                    >
                      Se connecter
                    </Link>
                    <Link
                      to="/register"
                      className="inline-flex items-center gap-1.5 rounded-full border border-white/20 px-4 py-2.5 text-xs font-medium hover:bg-white/[0.08]"
                    >
                      Créer un compte
                    </Link>
                  </>
                )}
              </div>
            </div>
          </section>
        </main>

        <footer className="mt-12 flex flex-col items-center justify-between gap-3 border-t border-white/10 pt-6 text-[11px] text-ink-muted sm:flex-row">
          <p>© {new Date().getFullYear()} GameLauncher — plateforme gaming indépendante.</p>
          <div className="flex items-center gap-4">
            <Link to="/welcome" className="hover:text-ink-primary">Présentation</Link>
            <Link to="/discover" className="hover:text-ink-primary">Catalogue</Link>
            <a href="/docs/INSTALLATION.md" className="hover:text-ink-primary">
              Installation
            </a>
          </div>
        </footer>
      </div>
    </div>
  );
}
