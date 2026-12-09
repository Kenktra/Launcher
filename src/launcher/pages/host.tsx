import { useEffect, useState } from 'react';
import { ExternalLink, FlaskConical, Loader2, Play, ShieldCheck, Square, WifiOff } from 'lucide-react';
import { APP_DISPLAY_VERSION } from '@/config/env';
import { bridge } from '../bridge';
import { PageHeader } from '../components';
import type { HostStatus } from '../types';

const IDLE_STATUS: HostStatus = {
  running: false,
  port: null,
  url: null,
  password: null,
  codeUsed: false,
};

export function HostTestPage() {
  const [status, setStatus] = useState<HostStatus>(IDLE_STATUS);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const refresh = async () => {
      try {
        const next = await bridge.hostStatus();
        if (active) {
          setStatus(next);
          setError(null);
        }
      } catch (err) {
        if (active) {
          setError(err instanceof Error ? err.message : 'Host indisponible.');
        }
      }
    };
    void refresh();
    const timer = window.setInterval(() => void refresh(), 2000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  const toggle = async () => {
    setBusy(true);
    setError(null);
    try {
      setStatus(status.running ? await bridge.hostStop() : await bridge.hostStart());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action impossible.');
    } finally {
      setBusy(false);
    }
  };

  const openPage = async () => {
    setError(null);
    try {
      await bridge.hostOpen();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ouverture impossible.');
    }
  };

  return (
    <div data-screen="host-test">
      <PageHeader
        title="Host test"
        description="Version test Windows 11. Ce PC est le host. Le host reste local."
        actions={
          <span className="rounded-full border border-amber-300/25 bg-amber-300/10 px-3 py-1 text-[11px] font-medium text-amber-100">
            Test v{APP_DISPLAY_VERSION}
          </span>
        }
      />

      <div className="mb-4 flex items-start gap-2.5 rounded-xl border border-amber-300/20 bg-amber-300/[0.07] p-3.5 text-xs leading-relaxed text-amber-100">
        <FlaskConical className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.8} aria-hidden="true" />
        <p>
          Cette version est une version test. Le host est un petit service local. Il ne lance pas de jeu,
          il n’accepte aucune connexion d’un autre PC et il ne contacte aucun serveur.
        </p>
      </div>

      <section className="liquid-glass-panel rounded-2xl border border-white/12 bg-white/[0.04] p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <span
              className={`inline-flex h-11 w-11 items-center justify-center rounded-xl border ${
                status.running
                  ? 'border-emerald-300/30 bg-emerald-300/10 text-emerald-200'
                  : 'border-white/12 bg-white/[0.05] text-ink-muted'
              }`}
            >
              <WifiOff className="h-5 w-5" strokeWidth={1.8} aria-hidden="true" />
            </span>
            <div>
              <p className="flex items-center gap-2 text-sm font-semibold text-ink-primary">
                {status.running ? 'Host actif' : 'Host arrêté'}
                <span
                  className={`inline-block h-2 w-2 rounded-full ${
                    status.running ? 'bg-emerald-400' : 'bg-white/25'
                  }`}
                />
              </p>
              <p className="mt-0.5 text-xs text-ink-secondary">
                {status.running ? 'Écoute seulement sur cet ordinateur.' : 'Démarre le host pour obtenir un code.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void toggle()}
            disabled={busy}
            className={`inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold transition-opacity disabled:opacity-50 ${
              status.running
                ? 'border border-red-300/25 bg-red-300/10 text-red-100 hover:bg-red-300/15'
                : 'bg-accent text-accent-contrast hover:opacity-90'
            }`}
          >
            {busy ? (
              <Loader2 className="h-4 w-4 animate-spin" strokeWidth={2} aria-hidden="true" />
            ) : status.running ? (
              <Square className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
            ) : (
              <Play className="h-4 w-4" strokeWidth={2} aria-hidden="true" />
            )}
            {status.running ? 'Arrêter le host' : 'Démarrer le host'}
          </button>
        </div>

        {error ? (
          <p className="mt-4 rounded-lg border border-red-300/20 bg-red-300/10 px-3 py-2 text-xs text-red-200">
            {error}
          </p>
        ) : null}

        {status.running ? (
          <div className="mt-5 space-y-4">
            <div>
              <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-widest text-ink-muted">
                Adresse locale
              </p>
              <div className="flex flex-wrap items-center gap-2 rounded-lg border border-white/12 bg-black/20 px-3 py-2.5">
                <code className="min-w-0 flex-1 break-all font-mono text-xs text-ink-primary">
                  {status.url}
                </code>
                <button
                  type="button"
                  onClick={() => void openPage()}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-md border border-white/14 bg-white/[0.05] px-2.5 py-1.5 text-[11px] font-medium text-ink-primary hover:bg-white/[0.09]"
                >
                  <ExternalLink className="h-3.5 w-3.5" strokeWidth={1.8} aria-hidden="true" />
                  Ouvrir
                </button>
              </div>
            </div>

            <div>
              <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-widest text-ink-muted">
                Code à usage unique
              </p>
              <div className="flex flex-wrap items-center gap-2 rounded-lg border border-white/12 bg-black/20 px-3 py-2.5">
                <code className="select-all font-mono text-lg font-semibold tracking-[0.28em] text-ink-primary">
                  {status.password}
                </code>
                <span className="text-[11px] text-ink-muted">
                  {status.codeUsed
                    ? 'Utilisé. Arrête et redémarre le host pour un nouveau code.'
                    : 'Sert une seule fois.'}
                </span>
              </div>
            </div>

            <p className="rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2.5 text-[11px] leading-relaxed text-ink-muted">
              Ouvre l’adresse dans un navigateur sur ce PC, puis entre le code. Cette page est servie
              uniquement sur 127.0.0.1. Aucun autre appareil ne peut s’y connecter.
            </p>
          </div>
        ) : (
          <p className="mt-5 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-3 text-xs leading-relaxed text-ink-muted">
            Le host n’écoute sur aucun port quand il est arrêté. Les données de jeu et le compte local
            restent séparés de la version normale du launcher.
          </p>
        )}
      </section>

      <section className="mt-4 grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
          <p className="flex items-center gap-2 text-sm font-semibold text-ink-primary">
            <ShieldCheck className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
            Portée du test
          </p>
          <p className="mt-1.5 text-xs leading-relaxed text-ink-secondary">
            Ce host sert à tester le rôle de host sur ce PC. Il n’héberge pas encore un jeu et ne
            remplace pas le launcher normal.
          </p>
        </div>
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
          <p className="flex items-center gap-2 text-sm font-semibold text-ink-primary">
            <FlaskConical className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />
            Arrière-plan
          </p>
          <p className="mt-1.5 text-xs leading-relaxed text-ink-secondary">
            Quand le host tourne, fermer la fenêtre ne l’arrête pas. L’application reste dans la zone
            de notification. Son icône permet de revenir, d’arrêter le host ou de quitter.
          </p>
        </div>
      </section>
    </div>
  );
}
