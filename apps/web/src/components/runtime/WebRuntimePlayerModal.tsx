import { useEffect, useRef, useState } from 'react';
import { Clock, Maximize2, Minimize2, RotateCw, ShieldCheck, Square } from 'lucide-react';
import { useAuthStore } from '@/stores/authStore';
import { useDesktopStore } from '@/stores/desktopStore';
import { useEcosystemStore } from '@/stores/ecosystemStore';

export function WebRuntimePlayerModal() {
  const user = useAuthStore((s) => s.user);
  const session = useDesktopStore((s) => s.activeWebSession);
  const toggleWebFullscreen = useDesktopStore((s) => s.toggleWebFullscreen);
  const stopWebGame = useDesktopStore((s) => s.stopWebGame);
  const heartbeatTrackedSession = useEcosystemStore((s) => s.heartbeatTrackedSession);
  const containerRef = useRef<HTMLDivElement>(null);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [activeSeconds, setActiveSeconds] = useState(0);
  const [backgroundSeconds, setBackgroundSeconds] = useState(0);
  const [isWindowFocused, setIsWindowFocused] = useState(true);

  const activeSecRef = useRef(0);
  const bgSecRef = useRef(0);

  useEffect(() => {
    if (!session) {
      activeSecRef.current = 0;
      bgSecRef.current = 0;
      setActiveSeconds(0);
      setBackgroundSeconds(0);
      return;
    }

    const onVisibilityOrFocusChange = () => {
      const visible = document.visibilityState === 'visible' && document.hasFocus();
      setIsWindowFocused(visible);
    };

    window.addEventListener('focus', onVisibilityOrFocusChange);
    window.addEventListener('blur', onVisibilityOrFocusChange);
    document.addEventListener('visibilitychange', onVisibilityOrFocusChange);

    const tickInterval = window.setInterval(() => {
      const visible = document.visibilityState === 'visible';
      if (visible) {
        activeSecRef.current += 1;
        setActiveSeconds(activeSecRef.current);
      } else {
        bgSecRef.current += 1;
        setBackgroundSeconds(bgSecRef.current);
      }

      if ((activeSecRef.current + bgSecRef.current) % 5 === 0) {
        void heartbeatTrackedSession({
          totalActiveSeconds: activeSecRef.current,
          totalBackgroundSeconds: bgSecRef.current,
        });
      }
    }, 1000);

    return () => {
      window.clearInterval(tickInterval);
      window.removeEventListener('focus', onVisibilityOrFocusChange);
      window.removeEventListener('blur', onVisibilityOrFocusChange);
      document.removeEventListener('visibilitychange', onVisibilityOrFocusChange);
    };
  }, [session, heartbeatTrackedSession]);

  if (!session) {
    return null;
  }

  const handleFullscreen = async () => {
    toggleWebFullscreen();
    if (containerRef.current && document.fullscreenEnabled) {
      try {
        if (!document.fullscreenElement) {
          await containerRef.current.requestFullscreen();
        } else {
          await document.exitFullscreen();
        }
      } catch {
        // Fallback CSS fullscreen state is already toggled
      }
    }
  };

  const handleStop = async () => {
    if (document.fullscreenElement) {
      await document.exitFullscreen().catch(() => {});
    }
    await heartbeatTrackedSession({
      totalActiveSeconds: Math.max(1, activeSecRef.current),
      totalBackgroundSeconds: bgSecRef.current,
    });
    await stopWebGame(Boolean(user));
  };

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const srcWithNonce =
    reloadNonce > 0
      ? `${session.iframeUrl}${session.iframeUrl.includes('?') ? '&' : '?'}r=${reloadNonce}`
      : session.iframeUrl;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Lecteur WebRuntime — ${session.title}`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-2 sm:p-4 backdrop-blur-sm"
    >
      <div
        ref={containerRef}
        className={`liquid-glass-panel flex flex-col overflow-hidden border border-white/18 bg-canvas shadow-2xl ${
          session.isFullscreen
            ? 'h-screen w-screen rounded-none'
            : 'h-[86vh] w-full max-w-6xl rounded-xl'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/12 bg-surface px-4 py-2.5">
          <div className="flex flex-wrap items-center gap-3">
            <span className="inline-flex items-center gap-1.5 rounded-md border border-white/20 bg-white/[0.08] px-2 py-0.5 font-mono text-[11px] font-medium text-ink-primary shadow-[inset_0_1px_0_0_rgba(255,255,255,0.18)]">
              <ShieldCheck className="h-3.5 w-3.5 text-ink-secondary" strokeWidth={1.75} aria-hidden="true" />
              WebRuntime isolé
            </span>
            <h2 className="text-sm font-semibold text-ink-primary">{session.title}</h2>
            <span
              className="inline-flex items-center gap-1.5 rounded-md border border-white/14 bg-white/[0.04] px-2.5 py-0.5 font-mono text-[11px] text-ink-secondary"
              title="Suivi automatique du temps de jeu actif vs arrière-plan"
            >
              <Clock className="h-3 w-3 text-ink-primary" />
              <span>Actif {formatTimer(activeSeconds)}</span>
              {backgroundSeconds > 0 && (
                <span className="text-ink-muted">· Veille {formatTimer(backgroundSeconds)}</span>
              )}
              <span
                className={`ml-1 h-1.5 w-1.5 rounded-full ${
                  isWindowFocused ? 'bg-emerald-400' : 'bg-amber-400'
                }`}
              />
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setReloadNonce((n) => n + 1)}
              className="liquid-glass-button inline-flex items-center gap-1.5 rounded-lg border border-white/14 bg-elevated px-2.5 py-1.5 text-xs font-medium text-ink-secondary transition-colors hover:text-ink-primary"
            >
              <RotateCw className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
              <span>Recharger</span>
            </button>
            <button
              type="button"
              onClick={() => void handleFullscreen()}
              className="liquid-glass-button inline-flex items-center gap-1.5 rounded-lg border border-white/14 bg-elevated px-2.5 py-1.5 text-xs font-medium text-ink-secondary transition-colors hover:text-ink-primary"
            >
              {session.isFullscreen ? (
                <>
                  <Minimize2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                  <span>Réduire</span>
                </>
              ) : (
                <>
                  <Maximize2 className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                  <span>Plein écran</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => void handleStop()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/25 bg-white/[0.14] px-3 py-1.5 text-xs font-semibold text-ink-primary shadow-[inset_0_1px_0_0_rgba(255,255,255,0.22)] transition-colors hover:bg-white/[0.22]"
            >
              <Square className="h-3.5 w-3.5" strokeWidth={2} aria-hidden="true" />
              <span>Quitter le jeu</span>
            </button>
          </div>
        </div>

        <div className="relative flex-1 bg-black">
          <iframe
            key={reloadNonce}
            src={srcWithNonce}
            title={`Exécution WebRuntime de ${session.title}`}
            sandbox="allow-scripts allow-same-origin allow-pointer-lock"
            allow="fullscreen; gamepad"
            className="h-full w-full border-0"
          />
        </div>
      </div>
    </div>
  );
}
