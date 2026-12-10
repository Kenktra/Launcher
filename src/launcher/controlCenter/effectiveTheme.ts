import type { AccountThemeState, CustomTheme } from '@/launcher/customizer/store';
import {
  LIQUID_GLASS_THEMES,
  type LiquidGlassThemeDefinition,
  type UiCustomization,
} from '@/stores/themeStore';

export interface EffectiveTheme {
  customTheme: CustomTheme | null;
  baseThemeId: string;
  baseTheme: LiquidGlassThemeDefinition;
  name: string;
  source: string;
  accent: string;
  canvas: string;
  border: string;
  radius: number;
  ui: UiCustomization | undefined;
}

/**
 * Source unique de vérité pour le thème effectif d’un compte local.
 *
 * Un thème personnel conserve son identifiant propre mais emprunte les couleurs
 * de son thème de base (`baseThemeId`), puis applique ses réglages d’interface.
 * Les pages du centre de contrôle passent toutes par cette fonction pour éviter
 * qu’un même thème soit affiché avec des couleurs différentes.
 */
export function resolveEffectiveTheme(
  accountTheme?: AccountThemeState | null,
  fallbackTheme: LiquidGlassThemeDefinition = LIQUID_GLASS_THEMES['neutral-gray'],
): EffectiveTheme {
  const customTheme =
    accountTheme?.customThemes.find((theme) => theme.id === accountTheme.selectedThemeId) ?? null;
  const baseThemeId = customTheme?.baseThemeId ?? accountTheme?.selectedThemeId ?? fallbackTheme.id;
  const baseTheme =
    LIQUID_GLASS_THEMES[baseThemeId] ??
    fallbackTheme ??
    LIQUID_GLASS_THEMES['neutral-gray'];
  const ui = customTheme?.ui ?? accountTheme?.ui;

  return {
    customTheme,
    baseThemeId,
    baseTheme,
    name: customTheme?.name ?? baseTheme.name,
    source: customTheme
      ? 'Thème personnel du compte'
      : accountTheme
        ? 'Thème intégré enregistré localement'
        : 'Valeur par défaut locale (gris neutre)',
    accent: ui?.accent ?? baseTheme.accentPrimary,
    canvas: ui?.canvas ?? baseTheme.canvas,
    border: ui?.borderColor ?? baseTheme.borderSubtle ?? 'rgba(255, 255, 255, 0.12)',
    radius: ui?.radius ?? baseTheme.radiusCard ?? 12,
    ui,
  };
}
