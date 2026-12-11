import { memo } from 'react';
import { useLocation } from 'react-router-dom';
import { useThemeStore } from '@/stores/themeStore';
import { BackgroundScene } from './BackgroundScene';
import { backgroundForPath } from './catalog';

/** Fond animé de la page courante, choisi dans Apparence → Fonds animés. */
export const PageBackground = memo(function PageBackground() {
  const { pathname } = useLocation();
  const backgrounds = useThemeStore((state) => state.customization.backgrounds);
  const backgroundId = backgroundForPath(pathname, backgrounds);
  return <BackgroundScene id={backgroundId} />;
});
