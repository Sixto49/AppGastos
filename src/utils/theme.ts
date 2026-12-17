import type {
  BackgroundDecorationType,
  BackgroundFitMode,
  BackgroundImageConfig,
  BackgroundPositionMode,
  BuiltInFontOption,
  CustomFontDefinition,
  FontFamilyOption,
  UserThemePreferences,
} from '../types/models';
import {
  sanitizeBackgroundImageUrl,
  sanitizeFontName,
  sanitizeStylesheetUrl,
  syncCustomFontsInDocument,
} from './media';

export const DEFAULT_BACKGROUND_IMAGE: BackgroundImageConfig = {
  enabled: false,
  sourceType: 'none',
  value: '',
  fit: 'cover',
  position: 'center',
  overlayOpacity: 75,
  blurPx: 0,
};

export const DEFAULT_USER_THEME: UserThemePreferences = {
  appBg: '#F8FAFC',
  surfaceBg: '#FFFFFF',
  textPrimary: '#0F172A',
  textSecondary: '#64748B',
  buttonBg: '#0F766E',
  buttonText: '#FFFFFF',
  accentColor: '#0F766E',
  borderColor: '#E2E8F0',
  positiveColor: '#15803D',
  negativeColor: '#DC2626',
  fontFamily: 'Plus Jakarta Sans',
  customFonts: [],
  appBackground: { ...DEFAULT_BACKGROUND_IMAGE },
  surfaceBackground: { ...DEFAULT_BACKGROUND_IMAGE, overlayOpacity: 88 },
  decorationType: 'none',
  decorationOpacity: 16,
};

export interface FontOptionMeta {
  value: BuiltInFontOption;
  label: string;
  category: string;
  cssStack: string;
}

export const FONT_OPTIONS: FontOptionMeta[] = [
  {
    value: 'Plus Jakarta Sans',
    label: 'Plus Jakarta Sans',
    category: 'Geométrica moderna (por defecto)',
    cssStack: '"Plus Jakarta Sans", ui-sans-serif, system-ui, sans-serif',
  },
  {
    value: 'Inter',
    label: 'Inter',
    category: 'Sans-serif limpia de interfaz',
    cssStack: '"Inter", ui-sans-serif, system-ui, sans-serif',
  },
  {
    value: 'Roboto',
    label: 'Roboto',
    category: 'Sans-serif neutra y legible',
    cssStack: '"Roboto", ui-sans-serif, system-ui, sans-serif',
  },
  {
    value: 'Poppins',
    label: 'Poppins',
    category: 'Geométrica suave',
    cssStack: '"Poppins", ui-sans-serif, system-ui, sans-serif',
  },
  {
    value: 'Montserrat',
    label: 'Montserrat',
    category: 'Geométrica de alto contraste',
    cssStack: '"Montserrat", ui-sans-serif, system-ui, sans-serif',
  },
  {
    value: 'Playfair Display',
    label: 'Playfair Display',
    category: 'Serif editorial clásica',
    cssStack: '"Playfair Display", Georgia, Cambria, serif',
  },
  {
    value: 'JetBrains Mono',
    label: 'JetBrains Mono',
    category: 'Monoespaciada técnica',
    cssStack: '"JetBrains Mono", ui-monospace, SFMono-Regular, monospace',
  },
];

export const DECORATION_OPTIONS: {
  id: BackgroundDecorationType;
  label: string;
  description: string;
}[] = [
  {
    id: 'none',
    label: 'Sin decoración',
    description: 'Fondo liso y limpio',
  },
  {
    id: 'grid',
    label: 'Cuadrícula contable',
    description: 'Retícula milimétrica estilo hoja de cálculo',
  },
  {
    id: 'dots',
    label: 'Patrón de puntos',
    description: 'Trama punteada discreta',
  },
  {
    id: 'diagonals',
    label: 'Líneas diagonales',
    description: 'Trazos inclinados minimalistas',
  },
  {
    id: 'aurora',
    label: 'Gradiente aurora',
    description: 'Resplandor suave con tu color de acento',
  },
  {
    id: 'waves',
    label: 'Ondas en esquinas',
    description: 'Formas geométricas y curvas sutiles',
  },
];

const VALID_FITS = new Set<BackgroundFitMode>(['cover', 'contain', 'stretch', 'repeat']);
const VALID_POSITIONS = new Set<BackgroundPositionMode>(['center', 'top', 'bottom']);
const VALID_DECORATIONS = new Set<BackgroundDecorationType>([
  'none',
  'grid',
  'dots',
  'diagonals',
  'aurora',
  'waves',
]);

export function isValidHexColor(value: string): boolean {
  return /^#[0-9a-fA-F]{6}$/.test(value.trim());
}

export function normalizeHexColor(value: string, fallback: string): string {
  const trimmed = value.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) {
    return trimmed.toUpperCase();
  }
  if (/^[0-9a-fA-F]{6}$/.test(trimmed)) {
    return `#${trimmed.toUpperCase()}`;
  }
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    const [, r, g, b] = trimmed;
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  return fallback;
}

function clampNumber(val: unknown, min: number, max: number, fallback: number): number {
  const num = Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, Math.round(num)));
}

function sanitizeBackgroundConfig(
  input?: Partial<BackgroundImageConfig> | null,
  defaults: BackgroundImageConfig = DEFAULT_BACKGROUND_IMAGE,
): BackgroundImageConfig {
  if (!input || typeof input !== 'object') {
    return { ...defaults };
  }

  const safeValue = input.value ? sanitizeBackgroundImageUrl(String(input.value)) || '' : '';
  const sourceType =
    input.sourceType === 'upload' || input.sourceType === 'url'
      ? safeValue
        ? input.sourceType
        : 'none'
      : 'none';

  return {
    enabled: Boolean(input.enabled && safeValue),
    sourceType,
    value: safeValue,
    fit: input.fit && VALID_FITS.has(input.fit) ? input.fit : defaults.fit,
    position:
      input.position && VALID_POSITIONS.has(input.position)
        ? input.position
        : defaults.position,
    overlayOpacity: clampNumber(input.overlayOpacity, 0, 95, defaults.overlayOpacity),
    blurPx: clampNumber(input.blurPx, 0, 20, defaults.blurPx),
  };
}

function sanitizeCustomFonts(
  input?: CustomFontDefinition[] | null,
): CustomFontDefinition[] {
  if (!Array.isArray(input)) return [];
  const seen = new Set<string>();
  const out: CustomFontDefinition[] = [];

  for (const item of input.slice(0, 12)) {
    if (!item || typeof item !== 'object') continue;
    const name = sanitizeFontName(String(item.name || ''));
    if (!name || seen.has(name.toLowerCase())) continue;

    if (item.sourceType === 'file') {
      const val = String(item.sourceValue || '');
      if (!val.startsWith('data:')) continue;
      seen.add(name.toLowerCase());
      out.push({
        id: String(item.id || `cf_${out.length + 1}`),
        name,
        sourceType: 'file',
        sourceValue: val,
        fileName: item.fileName ? String(item.fileName).slice(0, 100) : undefined,
      });
    } else if (item.sourceType === 'url') {
      const safeUrl = sanitizeStylesheetUrl(String(item.sourceValue || ''));
      if (!safeUrl) continue;
      seen.add(name.toLowerCase());
      out.push({
        id: String(item.id || `cf_${out.length + 1}`),
        name,
        sourceType: 'url',
        sourceValue: safeUrl,
      });
    }
  }
  return out;
}

export function sanitizeThemePreferences(
  input?: Partial<UserThemePreferences> | null,
): UserThemePreferences {
  if (!input || typeof input !== 'object') {
    return {
      ...DEFAULT_USER_THEME,
      customFonts: [],
      appBackground: { ...DEFAULT_USER_THEME.appBackground },
      surfaceBackground: { ...DEFAULT_USER_THEME.surfaceBackground },
    };
  }

  const customFonts = sanitizeCustomFonts(input.customFonts);
  const builtInNames = new Set<string>(FONT_OPTIONS.map((f) => f.value));
  const customNames = new Set<string>(customFonts.map((f) => f.name));
  const requestedFont = String(input.fontFamily || '').trim();
  const fontFamily: FontFamilyOption =
    builtInNames.has(requestedFont) || customNames.has(requestedFont)
      ? requestedFont
      : DEFAULT_USER_THEME.fontFamily;

  return {
    appBg: normalizeHexColor(String(input.appBg || ''), DEFAULT_USER_THEME.appBg),
    surfaceBg: normalizeHexColor(
      String(input.surfaceBg || ''),
      DEFAULT_USER_THEME.surfaceBg,
    ),
    textPrimary: normalizeHexColor(
      String(input.textPrimary || ''),
      DEFAULT_USER_THEME.textPrimary,
    ),
    textSecondary: normalizeHexColor(
      String(input.textSecondary || ''),
      DEFAULT_USER_THEME.textSecondary,
    ),
    buttonBg: normalizeHexColor(
      String(input.buttonBg || ''),
      DEFAULT_USER_THEME.buttonBg,
    ),
    buttonText: normalizeHexColor(
      String(input.buttonText || ''),
      DEFAULT_USER_THEME.buttonText,
    ),
    accentColor: normalizeHexColor(
      String(input.accentColor || ''),
      DEFAULT_USER_THEME.accentColor,
    ),
    borderColor: normalizeHexColor(
      String(input.borderColor || ''),
      DEFAULT_USER_THEME.borderColor,
    ),
    positiveColor: normalizeHexColor(
      String(input.positiveColor || ''),
      DEFAULT_USER_THEME.positiveColor,
    ),
    negativeColor: normalizeHexColor(
      String(input.negativeColor || ''),
      DEFAULT_USER_THEME.negativeColor,
    ),
    fontFamily,
    customFonts,
    appBackground: sanitizeBackgroundConfig(
      input.appBackground,
      DEFAULT_USER_THEME.appBackground,
    ),
    surfaceBackground: sanitizeBackgroundConfig(
      input.surfaceBackground,
      DEFAULT_USER_THEME.surfaceBackground,
    ),
    decorationType:
      input.decorationType && VALID_DECORATIONS.has(input.decorationType)
        ? input.decorationType
        : DEFAULT_USER_THEME.decorationType,
    decorationOpacity: clampNumber(
      input.decorationOpacity,
      5,
      40,
      DEFAULT_USER_THEME.decorationOpacity,
    ),
  };
}

export function getFontCssStack(font: FontFamilyOption): string {
  const builtIn = FONT_OPTIONS.find((opt) => opt.value === font);
  if (builtIn) return builtIn.cssStack;
  const safeCustom = sanitizeFontName(String(font));
  if (!safeCustom) return FONT_OPTIONS[0].cssStack;
  return `"${safeCustom}", ui-sans-serif, system-ui, sans-serif`;
}

export function resolveBackgroundCssProps(bg: BackgroundImageConfig): {
  backgroundSize: string;
  backgroundRepeat: string;
  backgroundPosition: string;
} {
  const positionMap: Record<BackgroundPositionMode, string> = {
    center: 'center center',
    top: 'center top',
    bottom: 'center bottom',
  };

  switch (bg.fit) {
    case 'contain':
      return {
        backgroundSize: 'contain',
        backgroundRepeat: 'no-repeat',
        backgroundPosition: positionMap[bg.position],
      };
    case 'stretch':
      return {
        backgroundSize: '100% 100%',
        backgroundRepeat: 'no-repeat',
        backgroundPosition: positionMap[bg.position],
      };
    case 'repeat':
      return {
        backgroundSize: 'auto',
        backgroundRepeat: 'repeat',
        backgroundPosition: positionMap[bg.position],
      };
    case 'cover':
    default:
      return {
        backgroundSize: 'cover',
        backgroundRepeat: 'no-repeat',
        backgroundPosition: positionMap[bg.position],
      };
  }
}

export function applyThemePreferences(prefs?: UserThemePreferences | null): void {
  if (typeof document === 'undefined') return;
  const theme = sanitizeThemePreferences(prefs);
  const root = document.documentElement;

  // 1. Register / sync custom fonts for the active user
  syncCustomFontsInDocument(theme.customFonts);

  // 2. Apply color & typography CSS Custom Properties
  root.style.setProperty('--app-bg', theme.appBg);
  root.style.setProperty('--surface-bg', theme.surfaceBg);
  root.style.setProperty('--text-primary', theme.textPrimary);
  root.style.setProperty('--text-secondary', theme.textSecondary);
  root.style.setProperty('--btn-bg', theme.buttonBg);
  root.style.setProperty('--btn-text', theme.buttonText);
  root.style.setProperty('--accent-color', theme.accentColor);
  root.style.setProperty('--border-color', theme.borderColor);
  root.style.setProperty('--positive-color', theme.positiveColor);
  root.style.setProperty('--negative-color', theme.negativeColor);
  root.style.setProperty('--font-app', getFontCssStack(theme.fontFamily));
  root.style.setProperty(
    '--font-numeric',
    theme.fontFamily === 'JetBrains Mono'
      ? '"JetBrains Mono", ui-monospace, SFMono-Regular, monospace'
      : '"IBM Plex Mono", ui-monospace, SFMono-Regular, monospace',
  );

  // 3. Apply optional surface/card background image CSS variables
  const sBg = theme.surfaceBackground;
  if (sBg.enabled && sBg.value) {
    const css = resolveBackgroundCssProps(sBg);
    root.setAttribute('data-surface-bg', 'true');
    root.style.setProperty('--surface-img', `url("${sBg.value}")`);
    root.style.setProperty('--surface-img-size', css.backgroundSize);
    root.style.setProperty('--surface-img-repeat', css.backgroundRepeat);
    root.style.setProperty('--surface-img-position', css.backgroundPosition);
    root.style.setProperty(
      '--surface-overlay-opacity',
      String(sBg.overlayOpacity / 100),
    );
    root.style.setProperty('--surface-blur', `${sBg.blurPx}px`);
  } else {
    root.removeAttribute('data-surface-bg');
    root.style.removeProperty('--surface-img');
    root.style.removeProperty('--surface-img-size');
    root.style.removeProperty('--surface-img-repeat');
    root.style.removeProperty('--surface-img-position');
    root.style.removeProperty('--surface-overlay-opacity');
    root.style.removeProperty('--surface-blur');
  }
}
