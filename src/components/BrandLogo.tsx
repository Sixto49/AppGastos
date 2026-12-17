import { useEffect, useState } from 'react';
import type { AppConfig } from '../types/models';
import { sanitizeLogoUrl, svgMarkupToSafeDataUri } from '../utils/crypto';

interface BrandLogoProps {
  config: Pick<AppConfig, 'appName' | 'logoType' | 'logoValue'>;
  size?: 'sm' | 'md' | 'lg';
}

const SIZE_CLASSES = {
  sm: 'w-8 h-8 rounded-lg',
  md: 'w-9 h-9 rounded-lg',
  lg: 'w-12 h-12 rounded-xl',
} as const;

export function BrandLogo({ config, size = 'md' }: BrandLogoProps) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [config.logoType, config.logoValue]);

  let resolvedSrc: string | null = null;
  if (!imgFailed && config.logoValue) {
    if (config.logoType === 'url' || config.logoType === 'upload') {
      resolvedSrc = sanitizeLogoUrl(config.logoValue);
    } else if (config.logoType === 'svg') {
      resolvedSrc = svgMarkupToSafeDataUri(config.logoValue);
    }
  }

  if (resolvedSrc) {
    return (
      <div
        className={`${SIZE_CLASSES[size]} shrink-0 overflow-hidden theme-surface-subtle border theme-border flex items-center justify-center`}
      >
        <img
          src={resolvedSrc}
          alt={`Logotipo de ${config.appName}`}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-contain p-1"
        />
      </div>
    );
  }

  return (
    <div
      className={`${SIZE_CLASSES[size]} shrink-0 theme-btn-primary flex items-center justify-center`}
      aria-hidden="true"
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        className="w-5 h-5"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M3 10.5L12 3.5L21 10.5" />
        <path d="M5.5 9.5V19.5H18.5V9.5" />
        <path d="M9.5 14.5H14.5" />
        <path d="M9.5 17.5H12.5" />
      </svg>
    </div>
  );
}
