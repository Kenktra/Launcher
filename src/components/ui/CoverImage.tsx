import { useEffect, useState } from 'react';
import { generateFallbackCoverSvg, resolveAssetUrl } from '@/config/env';
import { resolveAutoCover, type CoverMatch } from '@/launcher/covers/catalog';

interface CoverImageProps {
  src?: string | null;
  alt: string;
  fallbackTitle?: string;
  fallbackSubtitle?: string;
  className?: string;
  loading?: 'lazy' | 'eager';
}

export function CoverImage({
  src,
  alt,
  fallbackTitle,
  fallbackSubtitle,
  className = '',
  loading = 'lazy',
}: CoverImageProps) {
  const titleForSvg = fallbackTitle || alt || 'GameLauncher';
  const [autoCover, setAutoCover] = useState<CoverMatch | null>(null);
  const [candidateIndex, setCandidateIndex] = useState(0);
  const [failedSource, setFailedSource] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setFailedSource(null);
    setCandidateIndex(0);

    if (src) {
      setAutoCover(null);
      return () => {
        active = false;
      };
    }

    setAutoCover(null);
    void resolveAutoCover(titleForSvg)
      .then((match) => {
        if (active) setAutoCover(match);
      })
      .catch(() => undefined);

    return () => {
      active = false;
    };
  }, [src, titleForSvg]);

  const fallback = generateFallbackCoverSvg(titleForSvg, fallbackSubtitle);
  const localSource = src ? resolveAssetUrl(src, titleForSvg) : null;
  const autoUrls = autoCover?.urls?.length ? autoCover.urls : autoCover ? [autoCover.url] : [];
  const autoSource = autoUrls[candidateIndex] ?? null;
  const candidate = localSource ?? autoSource ?? fallback;
  const imgSrc = failedSource === candidate ? fallback : candidate;
  const appCover = !localSource && autoCover?.kind === 'app' && imgSrc === autoSource
    ? autoCover
    : null;

  const handleError = () => {
    if (failedSource === candidate) return;
    // Un jeu Steam a plusieurs formats de jaquette : on passe au suivant
    // quand le CDN ne fournit pas celui-ci (titre ancien ou démo).
    if (!localSource && autoCover && candidateIndex < autoUrls.length - 1) {
      setCandidateIndex((index) => index + 1);
      return;
    }
    setFailedSource(candidate);
  };

  if (appCover) {
    const color = appCover.color?.replace(/^#/, '') ?? '64748b';
    const background =
      appCover.style === 'mono'
        ? `radial-gradient(circle at 50% 42%, #${color}66 0%, #${color}22 38%, #070b12 78%)`
        : 'radial-gradient(circle at 50% 42%, #e2e8f0 0%, #64748b 34%, #0f172a 76%)';

    return (
      <span
        className={`block h-full w-full ${className}`.trim()}
        style={{ background }}
        data-auto-cover="app"
      >
        <img
          src={imgSrc}
          alt={alt}
          loading={loading}
          decoding="async"
          referrerPolicy="no-referrer"
          onError={handleError}
          className={`h-full w-full object-contain p-10 contrast-[1.03] brightness-[0.99] ${
            appCover.style === 'mono' ? 'invert' : ''
          }`.trim()}
        />
      </span>
    );
  }

  return (
    <img
      src={imgSrc}
      alt={alt}
      loading={loading}
      decoding="async"
      referrerPolicy="no-referrer"
      onError={handleError}
      className={`object-cover contrast-[1.03] brightness-[0.99] transition-transform duration-300 ${className}`.trim()}
    />
  );
}
