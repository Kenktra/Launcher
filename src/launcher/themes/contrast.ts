import { contrastRatio, mixHex, relativeLuminance } from './color';
import type { CustomThemeStyle, OwnTheme } from './types';

export const CONTRAST_THRESHOLDS = {
  textPrimary: 4.5,
  textSecondary: 3,
  accent: 3,
} as const;

export type ContrastKey = keyof typeof CONTRAST_THRESHOLDS;

export interface ContrastIssue {
  key: ContrastKey;
  label: string;
  ratio: number;
  required: number;
  message: string;
}

export interface ContrastReport {
  ok: boolean;
  ratios: Record<ContrastKey, number | null>;
  issues: ContrastIssue[];
}

const LABELS: Record<ContrastKey, string> = {
  textPrimary: 'Texte principal sur le fond',
  textSecondary: 'Texte secondaire sur le fond',
  accent: 'Couleur principale sur le fond',
};

/** Contrôle WCAG : texte lisible et accent visible sur l'arrière-plan du thème. */
export function checkThemeContrast(
  style: Pick<CustomThemeStyle, 'canvas' | 'textPrimary' | 'textSecondary' | 'accent'>,
): ContrastReport {
  const ratios: Record<ContrastKey, number | null> = {
    textPrimary: contrastRatio(style.textPrimary, style.canvas),
    textSecondary: contrastRatio(style.textSecondary, style.canvas),
    accent: contrastRatio(style.accent, style.canvas),
  };
  const issues: ContrastIssue[] = [];
  for (const key of Object.keys(CONTRAST_THRESHOLDS) as ContrastKey[]) {
    const ratio = ratios[key];
    const required = CONTRAST_THRESHOLDS[key];
    if (ratio !== null && ratio < required) {
      issues.push({
        key,
        label: LABELS[key],
        ratio,
        required,
        message: `${LABELS[key]} : contraste ${ratio.toFixed(2)}:1, minimum ${required}:1.`,
      });
    }
  }
  return { ok: issues.length === 0, ratios, issues };
}

/**
 * Correction automatique : rapproche les textes et l'accent du contraste
 * (blanc sur fond sombre, noir sur fond clair) jusqu'à atteindre les seuils.
 */
export function autoFixThemeContrast(style: CustomThemeStyle): CustomThemeStyle {
  const canvasLum = relativeLuminance(style.canvas) ?? 0;
  const darkCanvas = canvasLum < 0.4;
  const preferredText = darkCanvas ? '#F5F7FA' : '#0B0D12';
  const target = darkCanvas ? '#FFFFFF' : '#000000';

  let textPrimary = style.textPrimary;
  if ((contrastRatio(textPrimary, style.canvas) ?? 0) < CONTRAST_THRESHOLDS.textPrimary) {
    textPrimary = preferredText;
  }

  let textSecondary = style.textSecondary;
  if ((contrastRatio(textSecondary, style.canvas) ?? 0) < CONTRAST_THRESHOLDS.textSecondary) {
    textSecondary = mixHex(preferredText, style.canvas, 0.22);
  }

  let accent = style.accent;
  if ((contrastRatio(accent, style.canvas) ?? 0) < CONTRAST_THRESHOLDS.accent) {
    let fixed = false;
    for (let step = 1; step <= 20; step += 1) {
      const candidate = mixHex(accent, target, step / 20);
      if ((contrastRatio(candidate, style.canvas) ?? 0) >= CONTRAST_THRESHOLDS.accent) {
        accent = candidate;
        fixed = true;
        break;
      }
    }
    if (!fixed) accent = target;
  }

  return { ...style, textPrimary, textSecondary, accent };
}

/** Vérifie qu'un thème complet est lisible avant enregistrement. */
export function checkOwnThemeContrast(theme: Pick<OwnTheme, 'style'>): ContrastReport {
  return checkThemeContrast(theme.style);
}
