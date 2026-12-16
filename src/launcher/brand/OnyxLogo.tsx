import type { ImgHTMLAttributes } from 'react';

/**
 * Marque officielle Onyx Boot.
 * Le visuel (hexagone d'onyx facetté + découpe play) provient des actifs
 * générés depuis le logo fourni (`public/brand/onyx-mark.svg`). Aucune
 * déformation : le ratio carré est toujours conservé.
 */
export const ONYX_BRAND_NAME = 'Onyx Boot';
export const ONYX_COMPANY_NAME = 'Onyx';

export function OnyxMark({
  className = 'h-7 w-7',
  ...props
}: Omit<ImgHTMLAttributes<HTMLImageElement>, 'src' | 'alt'> & { alt?: string }) {
  const { alt = '', ...rest } = props;
  return (
    <img
      src="/brand/onyx-mark.svg"
      alt={alt}
      draggable={false}
      className={`shrink-0 select-none object-contain ${className}`}
      {...rest}
    />
  );
}

export function OnyxLogo({
  size = 'md',
  subtitle,
  compact = false,
  className = '',
}: {
  size?: 'sm' | 'md' | 'lg';
  subtitle?: string;
  compact?: boolean;
  className?: string;
}) {
  const markClass = size === 'lg' ? 'h-11 w-11' : size === 'sm' ? 'h-6 w-6' : 'h-8 w-8';
  const nameClass =
    size === 'lg' ? 'text-lg' : size === 'sm' ? 'text-xs' : 'text-sm';
  return (
    <span data-onyx-logo className={`inline-flex min-w-0 items-center gap-2.5 ${className}`}>
      <OnyxMark className={markClass} />
      <span className="min-w-0">
        <span className={`block truncate font-semibold tracking-tight text-ink-primary ${nameClass}`}>
          {ONYX_BRAND_NAME}
        </span>
        <span className="block truncate text-[0.625rem] uppercase tracking-[0.18em] text-ink-muted">
          {subtitle ?? (compact ? 'par Onyx' : 'par Onyx · launcher communautaire')}
        </span>
      </span>
    </span>
  );
}
