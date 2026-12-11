import { LiquidGlassBackground } from '@/components/ui/LiquidGlassBackground';
import { DEFAULT_BACKGROUND_ID, isBackgroundId } from './catalog';
import './backgrounds.css';

interface BackgroundSceneProps {
  id: string;
  /** Place le fond dans un conteneur au lieu de couvrir toute la fenêtre. */
  preview?: boolean;
  /** Fige les animations jusqu’au survol du parent `.group`. */
  paused?: boolean;
}

/**
 * Rendu d’un fond du catalogue. Le fond « waves » réutilise le rendu liquide
 * historique ; les autres fonds sont des scènes CSS légères.
 */
export function BackgroundScene({ id, preview = false, paused = false }: BackgroundSceneProps) {
  const safeId = isBackgroundId(id) ? id : DEFAULT_BACKGROUND_ID;
  if (safeId === 'waves') {
    return <LiquidGlassBackground preview={preview} paused={paused} />;
  }

  return (
    <div
      aria-hidden="true"
      data-ui-background={safeId}
      className={`${preview ? 'absolute' : 'pointer-events-none fixed'} inset-0 z-0 select-none overflow-hidden bg-canvas ui-bg-scene ui-bg-${safeId} ${
        paused ? 'ui-bg-paused' : ''
      }`}
    >
      <span className="ui-bg-layer ui-bg-a" />
      <span className="ui-bg-layer ui-bg-b" />
      <span className="ui-bg-layer ui-bg-c" />
      <span className="ui-bg-vignette" />
    </div>
  );
}
