import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { AdminPage } from '@/pages/AdminPage';
import { LiquidGlassBackground } from '@/components/ui/LiquidGlassBackground';
import { ToastViewport } from '@/components/ui/ToastViewport';

/**
 * Espace Super Admin indépendant de l’interface classique.
 * Il réutilise le centre de contrôle mais ne monte pas la navigation joueur.
 */
export function ControlCenterPage() {
  return (
    <div className="relative min-h-screen">
      <LiquidGlassBackground />
      <div className="relative z-10 mx-auto max-w-[1600px] px-3 py-4 sm:px-5 lg:px-6">
        <div className="mb-3 flex items-center justify-between gap-3">
          <Link
            to="/home"
            className="inline-flex items-center gap-1.5 rounded-lg border border-border-subtle bg-base/70 px-2.5 py-1.5 text-[11px] text-ink-secondary hover:text-ink-primary"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Quitter le centre de contrôle
          </Link>
          <span className="rounded-md border border-border-subtle bg-base/60 px-2 py-1 font-mono text-[10px] text-ink-muted">
            Espace privé Super Admin · Kenktra_7003
          </span>
        </div>
        <AdminPage />
      </div>
      <ToastViewport />
    </div>
  );
}
