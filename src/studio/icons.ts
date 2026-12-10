import { Box, Clapperboard, Code2, Image, type LucideIcon } from 'lucide-react';
import type { StudioAppId } from './store';

export const STUDIO_ICONS: Record<StudioAppId, LucideIcon> = {
  model: Box,
  photo: Image,
  video: Clapperboard,
  code: Code2,
};
