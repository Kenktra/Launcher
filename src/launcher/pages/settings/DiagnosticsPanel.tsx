import { useEffect, useRef, useState } from 'react';
import { Activity, Cpu, HardDrive, MonitorSmartphone } from 'lucide-react';
import { useLauncherStore } from '@/launcher/store';
import { usePreferences, usePreferencesStore } from '@/launcher/preferences';
import { useThemeStore } from '@/stores/themeStore';

interface Metrics {
  fps: number;
  heapMb: number | null;
  nodes: number;
  viewport: string;
  storageKb: number | null;
}

function readStorageKb(): number | null {
  try {
    let bytes = 0;
    for (let index = 0; index < window.localStorage.length; index += 1) {
      const key = window.localStorage.key(index);
      if (!key) continue;
      bytes += key.length + (window.localStorage.getItem(key)?.length ?? 0);
    }
    return Math.round((bytes / 1024) * 10) / 10;
  } catch {
    return null;
  }
}

/**
 * Diagnostic local : uniquement des mesures réelles de cet onglet.
 * Aucune donnée n'est envoyée.
 */
export function DiagnosticsPanel() {
  const enabled = usePreferencesStore(
    (state) => state.preferences.performance.diagnostics,
  );
  const preferences = usePreferences();
  const platform = useLauncherStore((state) => state.platform);
  const games = useLauncherStore((state) => state.games);
  const themeName = useThemeStore((state) => state.activeTheme.name);
  const [metrics, setMetrics] = useState<Metrics>({
    fps: 0,
    heapMb: null,
    nodes: 0,
    viewport: '',
    storageKb: null,
  });
  const frameRef = useRef(0);

  useEffect(() => {
    if (!enabled) return;
    let frames = 0;
    let last = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      frames += 1;
      const elapsed = now - last;
      if (elapsed >= 1000) {
        const memory = (
          performance as Performance & { memory?: { usedJSHeapSize: number } }
        ).memory;
        setMetrics({
          fps: Math.round((frames * 1000) / elapsed),
          heapMb: memory
            ? Math.round((memory.usedJSHeapSize / (1024 * 1024)) * 10) / 10
            : null,
          nodes: document.getElementsByTagName('*').length,
          viewport: `${window.innerWidth} × ${window.innerHeight}`,
          storageKb: readStorageKb(),
        });
        frames = 0;
        last = now;
      }
      frameRef.current = requestAnimationFrame(tick);
    };
    frameRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameRef.current);
  }, [enabled]);

  if (!enabled) return null;

  const rows: { label: string; value: string; icon: React.ReactNode }[] = [
    {
      label: 'Images par seconde',
      value: metrics.fps > 0 ? `${metrics.fps} i/s` : 'Mesure…',
      icon: <Activity className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />,
    },
    {
      label: 'Mémoire JavaScript',
      value: metrics.heapMb === null ? 'Non exposée' : `${metrics.heapMb} Mo`,
      icon: <Cpu className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />,
    },
    {
      label: 'Éléments dans la page',
      value: String(metrics.nodes),
      icon: <MonitorSmartphone className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />,
    },
    {
      label: 'Stockage local',
      value: metrics.storageKb === null ? 'Non exposé' : `${metrics.storageKb} Ko`,
      icon: <HardDrive className="h-4 w-4" strokeWidth={1.8} aria-hidden="true" />,
    },
  ];

  return (
    <section className="mt-4 rounded-2xl border border-white/10 bg-white/[0.03] p-5">
      <h2 className="text-sm font-semibold text-ink-primary">Diagnostic</h2>
      <p className="mt-1 text-xs text-ink-secondary">
        Mesures réelles de cet onglet, mises à jour chaque seconde. Rien n’est envoyé.
      </p>
      <dl className="mt-3 grid gap-2 sm:grid-cols-2">
        {rows.map((row) => (
          <div
            key={row.label}
            className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-black/15 px-3 py-2"
          >
            <span className="text-ink-muted">{row.icon}</span>
            <div className="min-w-0">
              <dt className="text-[10px] uppercase tracking-widest text-ink-muted">
                {row.label}
              </dt>
              <dd className="text-sm font-medium tabular-nums text-ink-primary">
                {row.value}
              </dd>
            </div>
          </div>
        ))}
      </dl>
      <p className="mt-3 text-[11px] leading-relaxed text-ink-muted">
        Fenêtre {metrics.viewport || '—'} · thème {themeName} · {games.length} jeu(x) ·{' '}
        {platform} · mode éco {preferences.performance.ecoMode ? 'actif' : 'inactif'}.
      </p>
    </section>
  );
}
