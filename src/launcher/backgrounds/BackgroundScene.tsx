import { useEffect, useRef } from 'react';
import { LiquidGlassBackground } from '@/components/ui/LiquidGlassBackground';
import {
  CANVAS_BACKGROUND_IDS,
  DEFAULT_BACKGROUND_ID,
  REACTIVE_BACKGROUND_IDS,
  isBackgroundId,
} from './catalog';
import type { CanvasBackgroundId } from './CanvasScene';
import { CanvasScene } from './CanvasScene';
import { useEffectiveReducedMotion } from '../useEffectiveReducedMotion';
import { usePreferencesSelector } from '../preferences';
import { useLiteActive } from '../lite/store';
import './backgrounds.css';

interface BackgroundSceneProps {
  id: string;
  /** Place le fond dans un conteneur au lieu de couvrir toute la fenêtre. */
  preview?: boolean;
  /** Fige les animations jusqu’au survol du parent `.group`. */
  paused?: boolean;
}

/**
 * Rendu d’un fond du catalogue. « waves » réutilise le rendu liquide
 * historique, DedSec/Constellation/Ondes passent par un canvas, les autres
 * scènes sont en CSS. Les fonds marqués interactifs reçoivent la position du
 * pointeur dans des variables CSS.
 */
export function BackgroundScene({ id, preview = false, paused = false }: BackgroundSceneProps) {
  const safeId = isBackgroundId(id) ? id : DEFAULT_BACKGROUND_ID;
  const sceneRef = useRef<HTMLDivElement | null>(null);
  const reducedMotion = useEffectiveReducedMotion();
  const ecoMode = usePreferencesSelector((preferences) => preferences.performance.ecoMode);
  const liteActive = useLiteActive();
  const pausedByLite = paused || liteActive;
  const canvas = CANVAS_BACKGROUND_IDS.has(safeId);
  const reactive = REACTIVE_BACKGROUND_IDS.has(safeId) && !canvas;

  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene || !reactive || reducedMotion || ecoMode || liteActive) return;

    let frameId = 0;
    let targetX = 0.5;
    let targetY = 0.5;
    let currentX = 0.5;
    let currentY = 0.5;

    const apply = () => {
      currentX += (targetX - currentX) * 0.18;
      currentY += (targetY - currentY) * 0.18;
      scene.style.setProperty('--bg-px', currentX.toFixed(4));
      scene.style.setProperty('--bg-py', currentY.toFixed(4));
      scene.style.setProperty('--bg-dx', (currentX * 2 - 1).toFixed(4));
      scene.style.setProperty('--bg-dy', (currentY * 2 - 1).toFixed(4));
      if (Math.abs(targetX - currentX) > 0.001 || Math.abs(targetY - currentY) > 0.001) {
        frameId = requestAnimationFrame(apply);
      } else {
        frameId = 0;
      }
    };

    const onMove = (event: PointerEvent) => {
      if (document.hidden) return;
      targetX = Math.max(0, Math.min(1, event.clientX / Math.max(1, window.innerWidth)));
      targetY = Math.max(0, Math.min(1, event.clientY / Math.max(1, window.innerHeight)));
      if (!frameId) frameId = requestAnimationFrame(apply);
    };

    window.addEventListener('pointermove', onMove, { passive: true });
    return () => {
      window.removeEventListener('pointermove', onMove);
      if (frameId) cancelAnimationFrame(frameId);
    };
  }, [reactive, reducedMotion, ecoMode, liteActive, safeId]);

  if (safeId === 'waves') {
    return <LiquidGlassBackground preview={preview} paused={pausedByLite} />;
  }

  if (canvas) {
    return (
      <CanvasScene id={safeId as CanvasBackgroundId} preview={preview} paused={pausedByLite} />
    );
  }

  return (
    <div
      ref={sceneRef}
      aria-hidden="true"
      data-ui-background={safeId}
      data-reactive={reactive ? 'true' : undefined}
      className={`${preview ? 'absolute' : 'pointer-events-none fixed'} inset-0 z-0 select-none overflow-hidden bg-canvas ui-bg-scene ui-bg-${safeId      } ${
        pausedByLite ? 'ui-bg-paused' : ''
      }`}
    >
      <span className="ui-bg-layer ui-bg-a" />
      <span className="ui-bg-layer ui-bg-b" />
      <span className="ui-bg-layer ui-bg-c" />
      <span className="ui-bg-pointer" />
      <span className="ui-bg-vignette" />
    </div>
  );
}
