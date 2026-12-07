import { useEffect, useState } from 'react';
import { generateFallbackCoverSvg, resolveAssetUrl } from '@/config/env';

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
  const resolved = resolveAssetUrl(src, titleForSvg);
  const [imgSrc, setImgSrc] = useState<string>(resolved);

  useEffect(() => {
    setImgSrc(resolveAssetUrl(src, titleForSvg));
  }, [src, titleForSvg]);

  return (
    <img
      src={imgSrc}
      alt={alt}
      loading={loading}
      onError={() => {
        const fallback = generateFallbackCoverSvg(titleForSvg, fallbackSubtitle);
        if (imgSrc !== fallback) {
          setImgSrc(fallback);
        }
      }}
      className={`contrast-[1.03] brightness-[0.99] transition-transform duration-300 ${className}`.trim()}
    />
  );
}
