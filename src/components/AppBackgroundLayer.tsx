import type { UserThemePreferences } from '../types/models';
import { resolveBackgroundCssProps } from '../utils/theme';

interface AppBackgroundLayerProps {
  theme: UserThemePreferences;
}

export function AppBackgroundLayer({ theme }: AppBackgroundLayerProps) {
  const { appBackground, decorationType, decorationOpacity } = theme;
  const hasImage = Boolean(appBackground.enabled && appBackground.value);
  const bgCss = hasImage ? resolveBackgroundCssProps(appBackground) : null;
  const decAlpha = Math.min(0.4, Math.max(0.05, decorationOpacity / 100));

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 z-0 pointer-events-none overflow-hidden"
      style={{ backgroundColor: 'var(--app-bg)' }}
    >
      {/* Layer 1: Custom main background image (with blur & safe edge scaling) */}
      {hasImage && bgCss && (
        <div
          className="absolute inset-0 transition-opacity duration-200"
          style={{
            backgroundImage: `url("${appBackground.value}")`,
            backgroundSize: bgCss.backgroundSize,
            backgroundRepeat: bgCss.backgroundRepeat,
            backgroundPosition: bgCss.backgroundPosition,
            filter:
              appBackground.blurPx > 0
                ? `blur(${appBackground.blurPx}px)`
                : undefined,
            transform: appBackground.blurPx > 0 ? 'scale(1.06)' : undefined,
          }}
        />
      )}

      {/* Layer 2: Adjustable color veil overlay for guaranteed text contrast */}
      {hasImage && (
        <div
          className="absolute inset-0 transition-opacity duration-150"
          style={{
            backgroundColor: 'var(--app-bg)',
            opacity: appBackground.overlayOpacity / 100,
          }}
        />
      )}

      {/* Layer 3: Lightweight CSS/SVG subtle background decoration */}
      {decorationType === 'grid' && (
        <div
          className="absolute inset-0"
          style={{
            opacity: decAlpha,
            backgroundImage:
              'linear-gradient(to right, var(--accent-color) 1px, transparent 1px), linear-gradient(to bottom, var(--accent-color) 1px, transparent 1px)',
            backgroundSize: '28px 28px',
          }}
        />
      )}

      {decorationType === 'dots' && (
        <div
          className="absolute inset-0"
          style={{
            opacity: decAlpha,
            backgroundImage:
              'radial-gradient(var(--accent-color) 1.35px, transparent 1.35px)',
            backgroundSize: '22px 22px',
          }}
        />
      )}

      {decorationType === 'diagonals' && (
        <div
          className="absolute inset-0"
          style={{
            opacity: decAlpha,
            backgroundImage:
              'repeating-linear-gradient(-45deg, var(--accent-color) 0px, var(--accent-color) 1px, transparent 1px, transparent 18px)',
          }}
        />
      )}

      {decorationType === 'aurora' && (
        <div
          className="absolute inset-0"
          style={{
            opacity: Math.min(0.6, decAlpha * 1.45),
            backgroundImage:
              'radial-gradient(ellipse 65% 50% at 15% 0%, var(--accent-color), transparent 70%), radial-gradient(ellipse 55% 45% at 88% 95%, var(--positive-color), transparent 72%)',
          }}
        />
      )}

      {decorationType === 'waves' && (
        <div className="absolute inset-0" style={{ opacity: decAlpha }}>
          <svg
            className="absolute -top-24 -right-24 w-[520px] h-[520px]"
            viewBox="0 0 400 400"
            fill="none"
          >
            <circle
              cx="260"
              cy="140"
              r="180"
              stroke="var(--accent-color)"
              strokeWidth="1.5"
            />
            <circle
              cx="260"
              cy="140"
              r="135"
              stroke="var(--accent-color)"
              strokeWidth="1.5"
            />
            <circle
              cx="260"
              cy="140"
              r="90"
              stroke="var(--accent-color)"
              strokeWidth="1.5"
            />
          </svg>
          <svg
            className="absolute -bottom-20 -left-20 w-[560px] h-[360px]"
            viewBox="0 0 560 360"
            fill="none"
          >
            <path
              d="M-20 310 C 120 220, 220 340, 360 250 C 440 198, 500 225, 580 185"
              stroke="var(--accent-color)"
              strokeWidth="2"
            />
            <path
              d="M-20 345 C 130 255, 235 370, 385 280 C 460 232, 515 258, 580 220"
              stroke="var(--accent-color)"
              strokeWidth="1.5"
            />
            <path
              d="M-20 275 C 110 185, 210 305, 340 218 C 425 162, 488 190, 580 148"
              stroke="var(--accent-color)"
              strokeWidth="1.2"
            />
          </svg>
        </div>
      )}
    </div>
  );
}
