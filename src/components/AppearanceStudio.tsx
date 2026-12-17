import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Image as ImageIcon,
  Layers,
  Link2,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  Type,
  Upload,
} from 'lucide-react';
import type {
  BackgroundDecorationType,
  BackgroundFitMode,
  BackgroundImageConfig,
  BackgroundPositionMode,
  CustomFontDefinition,
  PublicUser,
  UserThemePreferences,
} from '../types/models';
import { generateId } from '../utils/crypto';
import {
  inferFontNameFromUrl,
  optimizeBackgroundImageFile,
  readAndValidateFontFile,
  sanitizeBackgroundImageUrl,
  sanitizeFontName,
  sanitizeStylesheetUrl,
} from '../utils/media';
import {
  DECORATION_OPTIONS,
  DEFAULT_BACKGROUND_IMAGE,
  FONT_OPTIONS,
  getFontCssStack,
  isValidHexColor,
  normalizeHexColor,
} from '../utils/theme';

interface AppearanceStudioProps {
  currentUser: PublicUser;
  currencySymbol: string;
  onUpdateUserTheme: (patch: Partial<UserThemePreferences>) => Promise<void>;
  onResetUserTheme: () => Promise<void>;
}

interface ColorHexFieldProps {
  id: string;
  label: string;
  description: string;
  value: string;
  onChange: (hex: string) => void;
}

function ColorHexField({
  id,
  label,
  description,
  value,
  onChange,
}: ColorHexFieldProps) {
  const [hexDraft, setHexDraft] = useState(value);

  useEffect(() => {
    setHexDraft(value);
  }, [value]);

  const handleHexChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value.toUpperCase();
    setHexDraft(raw);
    if (isValidHexColor(raw)) {
      onChange(raw);
    }
  };

  const handleHexBlur = () => {
    const normalized = normalizeHexColor(hexDraft, value);
    setHexDraft(normalized);
    if (normalized !== value) {
      onChange(normalized);
    }
  };

  return (
    <div className="p-4 rounded-xl border theme-border theme-surface-subtle/50 flex flex-col justify-between gap-3">
      <div>
        <label
          htmlFor={`${id}-hex`}
          className="block text-sm font-semibold theme-text-primary"
        >
          {label}
        </label>
        <p className="text-xs theme-text-secondary mt-0.5 leading-relaxed">
          {description}
        </p>
      </div>

      <div className="flex items-center gap-2.5">
        <label
          htmlFor={`${id}-picker`}
          className="relative w-10 h-10 rounded-lg border theme-border overflow-hidden cursor-pointer shrink-0"
          style={{ backgroundColor: value }}
          title={`Elegir color para ${label}`}
        >
          <input
            id={`${id}-picker`}
            type="color"
            value={value}
            onChange={(e) => {
              const next = e.target.value.toUpperCase();
              setHexDraft(next);
              onChange(next);
            }}
            aria-label={`Selector de color: ${label}`}
            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
          />
        </label>

        <input
          id={`${id}-hex`}
          type="text"
          value={hexDraft}
          onChange={handleHexChange}
          onBlur={handleHexBlur}
          maxLength={7}
          spellCheck={false}
          aria-label={`Código hexadecimal para ${label}`}
          placeholder="#000000"
          className="flex-1 min-w-0 px-3 py-2 text-sm numeric-tabular uppercase rounded-lg theme-input"
        />
      </div>
    </div>
  );
}

interface BackgroundImageEditorProps {
  idPrefix: string;
  title: string;
  subtitle: string;
  recommendationText: string;
  maxDimension: number;
  config: BackgroundImageConfig;
  defaultOverlay: number;
  onChange: (next: BackgroundImageConfig) => Promise<void>;
}

function BackgroundImageEditor({
  idPrefix,
  title,
  subtitle,
  recommendationText,
  maxDimension,
  config,
  defaultOverlay,
  onChange,
}: BackgroundImageEditorProps) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [urlInput, setUrlInput] = useState(
    config.sourceType === 'url' ? config.value : '',
  );
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (config.sourceType === 'url') {
      setUrlInput(config.value);
    } else if (config.sourceType === 'none') {
      setUrlInput('');
    }
  }, [config.sourceType, config.value]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setStatusMsg(null);
    setBusy(true);
    try {
      const optimized = await optimizeBackgroundImageFile(file, maxDimension, 0.8);
      await onChange({
        ...config,
        enabled: true,
        sourceType: 'upload',
        value: optimized.dataUrl,
      });
      setStatusMsg(
        `Imagen optimizada automáticamente (${optimized.width}×${optimized.height} px · ${optimized.sizeKb} KB · ${optimized.mimeType === 'image/webp' ? 'WebP' : 'JPG'}).`,
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudo procesar la imagen.',
      );
    } finally {
      setBusy(false);
      e.target.value = '';
    }
  };

  const handleApplyUrl = async () => {
    setErrorMsg(null);
    setStatusMsg(null);
    const safeUrl = sanitizeBackgroundImageUrl(urlInput);
    if (!safeUrl) {
      setErrorMsg('Ingresa una URL válida de imagen (https:// o http://).');
      return;
    }
    try {
      await onChange({
        ...config,
        enabled: true,
        sourceType: 'url',
        value: safeUrl,
      });
      setStatusMsg('Imagen desde URL aplicada correctamente.');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudo guardar la imagen.',
      );
    }
  };

  const handleRemoveImage = async () => {
    setErrorMsg(null);
    setStatusMsg(null);
    setUrlInput('');
    await onChange({
      ...DEFAULT_BACKGROUND_IMAGE,
      overlayOpacity: defaultOverlay,
    });
  };

  const hasImage = Boolean(config.value);

  return (
    <div className="p-5 rounded-xl border theme-border space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold theme-text-primary">{title}</h3>
          <p className="text-xs theme-text-secondary mt-0.5">{subtitle}</p>
        </div>

        {hasImage && (
          <div className="flex items-center gap-2 shrink-0">
            <label className="inline-flex items-center gap-2 text-xs font-medium theme-text-primary cursor-pointer">
              <input
                type="checkbox"
                checked={config.enabled}
                onChange={(e) =>
                  void onChange({ ...config, enabled: e.target.checked })
                }
                style={{ accentColor: 'var(--accent-color)' }}
                className="w-4 h-4 rounded cursor-pointer"
              />
              Activar
            </label>
            <button
              type="button"
              onClick={() => void handleRemoveImage()}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium theme-btn-outline rounded-lg hover:text-[var(--negative-color)]"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Quitar
            </button>
          </div>
        )}
      </div>

      {/* Upload + URL controls */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row gap-2.5">
          <button
            type="button"
            disabled={busy}
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold theme-btn-primary disabled:opacity-60 rounded-lg whitespace-nowrap shrink-0"
          >
            <Upload className="w-4 h-4" />
            {busy ? 'Optimizando...' : 'Subir imagen local'}
          </button>
          <input
            ref={fileRef}
            id={`${idPrefix}-file`}
            type="file"
            accept="image/webp,image/jpeg,image/png,image/gif"
            onChange={(e) => void handleFileUpload(e)}
            className="hidden"
          />

          <div className="flex-1 flex items-center gap-2 min-w-0">
            <input
              type="url"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="O pega una URL directa (https://...)"
              aria-label={`URL de imagen para ${title}`}
              className="flex-1 min-w-0 px-3 py-2 text-xs sm:text-sm rounded-lg theme-input"
            />
            <button
              type="button"
              onClick={() => void handleApplyUrl()}
              className="px-3.5 py-2 text-xs sm:text-sm font-medium theme-btn-secondary rounded-lg whitespace-nowrap shrink-0"
            >
              Aplicar URL
            </button>
          </div>
        </div>

        {/* Visible resolution, aspect ratio, and weight recommendation */}
        <p className="text-xs theme-text-secondary leading-relaxed p-3 rounded-lg theme-surface-subtle border theme-border-subtle">
          {recommendationText}
        </p>
      </div>

      {errorMsg && <p className="text-xs theme-text-negative">{errorMsg}</p>}
      {statusMsg && (
        <p className="text-xs theme-text-positive flex items-center gap-1.5">
          <Check className="w-3.5 h-3.5 shrink-0" />
          <span>{statusMsg}</span>
        </p>
      )}

      {/* Framing & readability controls when image is set */}
      {hasImage && (
        <div className="pt-4 border-t theme-border-subtle space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor={`${idPrefix}-fit`}
                className="block text-xs font-medium theme-text-primary mb-1.5"
              >
                Modo de escala / ajuste
              </label>
              <select
                id={`${idPrefix}-fit`}
                value={config.fit}
                onChange={(e) =>
                  void onChange({
                    ...config,
                    fit: e.target.value as BackgroundFitMode,
                  })
                }
                className="w-full px-3 py-2 text-xs sm:text-sm rounded-lg theme-input"
              >
                <option value="cover">Cubrir (cover)</option>
                <option value="contain">Contener (contain)</option>
                <option value="stretch">Ajustar al 100%</option>
                <option value="repeat">Mosaico (repeat)</option>
              </select>
            </div>

            <div>
              <label
                htmlFor={`${idPrefix}-pos`}
                className="block text-xs font-medium theme-text-primary mb-1.5"
              >
                Posición del encuadre
              </label>
              <select
                id={`${idPrefix}-pos`}
                value={config.position}
                onChange={(e) =>
                  void onChange({
                    ...config,
                    position: e.target.value as BackgroundPositionMode,
                  })
                }
                className="w-full px-3 py-2 text-xs sm:text-sm rounded-lg theme-input"
              >
                <option value="center">Centro</option>
                <option value="top">Arriba</option>
                <option value="bottom">Abajo</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <label
                  htmlFor={`${idPrefix}-overlay`}
                  className="font-medium theme-text-primary"
                >
                  Superposición de color (velo)
                </label>
                <span className="numeric-tabular theme-text-secondary">
                  {config.overlayOpacity}%
                </span>
              </div>
              <input
                id={`${idPrefix}-overlay`}
                type="range"
                min={0}
                max={95}
                step={1}
                value={config.overlayOpacity}
                onChange={(e) =>
                  void onChange({
                    ...config,
                    overlayOpacity: Number(e.target.value),
                  })
                }
                style={{ accentColor: 'var(--accent-color)' }}
                className="w-full cursor-pointer"
              />
            </div>

            <div>
              <div className="flex items-center justify-between text-xs mb-1.5">
                <label
                  htmlFor={`${idPrefix}-blur`}
                  className="font-medium theme-text-primary"
                >
                  Desenfoque de fondo (blur)
                </label>
                <span className="numeric-tabular theme-text-secondary">
                  {config.blurPx} px
                </span>
              </div>
              <input
                id={`${idPrefix}-blur`}
                type="range"
                min={0}
                max={20}
                step={1}
                value={config.blurPx}
                onChange={(e) =>
                  void onChange({
                    ...config,
                    blurPx: Number(e.target.value),
                  })
                }
                style={{ accentColor: 'var(--accent-color)' }}
                className="w-full cursor-pointer"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function DecorationSwatchPreview({ type }: { type: BackgroundDecorationType }) {
  return (
    <div
      className="relative h-14 w-full rounded-lg border theme-border overflow-hidden"
      style={{ backgroundColor: 'var(--app-bg)' }}
      aria-hidden="true"
    >
      {type === 'grid' && (
        <div
          className="absolute inset-0 opacity-35"
          style={{
            backgroundImage:
              'linear-gradient(to right, var(--accent-color) 1px, transparent 1px), linear-gradient(to bottom, var(--accent-color) 1px, transparent 1px)',
            backgroundSize: '12px 12px',
          }}
        />
      )}
      {type === 'dots' && (
        <div
          className="absolute inset-0 opacity-45"
          style={{
            backgroundImage:
              'radial-gradient(var(--accent-color) 1.2px, transparent 1.2px)',
            backgroundSize: '10px 10px',
          }}
        />
      )}
      {type === 'diagonals' && (
        <div
          className="absolute inset-0 opacity-35"
          style={{
            backgroundImage:
              'repeating-linear-gradient(-45deg, var(--accent-color) 0px, var(--accent-color) 1px, transparent 1px, transparent 9px)',
          }}
        />
      )}
      {type === 'aurora' && (
        <div
          className="absolute inset-0 opacity-50"
          style={{
            backgroundImage:
              'radial-gradient(circle at 18% 18%, var(--accent-color), transparent 65%), radial-gradient(circle at 86% 85%, var(--positive-color), transparent 68%)',
          }}
        />
      )}
      {type === 'waves' && (
        <svg className="absolute inset-0 w-full h-full opacity-45" viewBox="0 0 140 56" fill="none">
          <circle cx="122" cy="8" r="24" stroke="var(--accent-color)" strokeWidth="1.2" />
          <circle cx="122" cy="8" r="14" stroke="var(--accent-color)" strokeWidth="1.2" />
          <path
            d="M0 46 C 32 32, 62 52, 98 38 C 115 31, 128 34, 140 28"
            stroke="var(--accent-color)"
            strokeWidth="1.4"
          />
          <path
            d="M0 54 C 34 40, 66 58, 104 45 C 120 39, 130 41, 140 36"
            stroke="var(--accent-color)"
            strokeWidth="1.1"
          />
        </svg>
      )}
    </div>
  );
}

export function AppearanceStudio({
  currentUser,
  currencySymbol,
  onUpdateUserTheme,
  onResetUserTheme,
}: AppearanceStudioProps) {
  const theme = currentUser.themePreferences;
  const [notice, setNotice] = useState<string | null>(null);
  const [globalError, setGlobalError] = useState<string | null>(null);

  // Custom font installation state
  const fontFileRef = useRef<HTMLInputElement | null>(null);
  const [fontInstallMode, setFontInstallMode] = useState<'file' | 'url'>('file');
  const [customFontName, setCustomFontName] = useState('');
  const [customFontUrl, setCustomFontUrl] = useState('');
  const [fontBusy, setFontBusy] = useState(false);
  const [fontError, setFontError] = useState<string | null>(null);
  const [fontNotice, setFontNotice] = useState<string | null>(null);

  const safeUpdate = async (patch: Partial<UserThemePreferences>) => {
    setGlobalError(null);
    setNotice(null);
    try {
      await onUpdateUserTheme(patch);
    } catch (err) {
      setGlobalError(
        err instanceof Error
          ? err.message
          : 'No se pudieron guardar las preferencias visuales.',
      );
    }
  };

  const handleResetAll = async () => {
    setGlobalError(null);
    await onResetUserTheme();
    setNotice(
      'Se restauraron los colores, tipografía, fondos y decoraciones por defecto para tu cuenta.',
    );
  };

  const handleUploadFontFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFontError(null);
    setFontNotice(null);
    setFontBusy(true);
    try {
      const loaded = await readAndValidateFontFile(file, customFontName.trim());
      if (
        theme.customFonts.some(
          (f) => f.name.toLowerCase() === loaded.name.toLowerCase(),
        )
      ) {
        throw new Error(`Ya tienes instalada una fuente llamada "${loaded.name}".`);
      }
      const newFont: CustomFontDefinition = {
        id: generateId('fnt'),
        name: loaded.name,
        sourceType: 'file',
        sourceValue: loaded.dataUrl,
        fileName: loaded.fileName,
      };
      await safeUpdate({
        customFonts: [...theme.customFonts, newFont],
        fontFamily: newFont.name,
      });
      setCustomFontName('');
      setFontNotice(`Fuente "${newFont.name}" instalada y aplicada en tu perfil.`);
    } catch (err) {
      setFontError(
        err instanceof Error ? err.message : 'No se pudo instalar la fuente.',
      );
    } finally {
      setFontBusy(false);
      e.target.value = '';
    }
  };

  const handleInstallFontUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    setFontError(null);
    setFontNotice(null);

    const safeUrl = sanitizeStylesheetUrl(customFontUrl);
    if (!safeUrl) {
      setFontError(
        'Ingresa una URL HTTPS válida de hoja de estilos (por ejemplo de Google Fonts).',
      );
      return;
    }

    const inferred = inferFontNameFromUrl(safeUrl);
    const finalName = sanitizeFontName(customFontName.trim() || inferred);
    if (!finalName) {
      setFontError(
        'Indica el nombre de la familia tipográfica (ej. "Lora" o "Merriweather").',
      );
      return;
    }

    if (
      theme.customFonts.some(
        (f) => f.name.toLowerCase() === finalName.toLowerCase(),
      )
    ) {
      setFontError(`Ya tienes instalada una fuente llamada "${finalName}".`);
      return;
    }

    const newFont: CustomFontDefinition = {
      id: generateId('fnt'),
      name: finalName,
      sourceType: 'url',
      sourceValue: safeUrl,
    };

    await safeUpdate({
      customFonts: [...theme.customFonts, newFont],
      fontFamily: newFont.name,
    });
    setCustomFontName('');
    setCustomFontUrl('');
    setFontNotice(`Fuente "${newFont.name}" vinculada desde URL y aplicada.`);
  };

  const handleDeleteCustomFont = async (fontId: string) => {
    const target = theme.customFonts.find((f) => f.id === fontId);
    if (!target) return;
    const remaining = theme.customFonts.filter((f) => f.id !== fontId);
    const nextFamily =
      theme.fontFamily === target.name ? 'Plus Jakarta Sans' : theme.fontFamily;
    await safeUpdate({
      customFonts: remaining,
      fontFamily: nextFamily,
    });
    setFontNotice(`Fuente "${target.name}" eliminada de tu perfil.`);
  };

  return (
    <div className="space-y-6">
      {/* 1. COLORS */}
      <section className="theme-surface rounded-xl p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b theme-border">
          <div>
            <h2 className="text-base font-semibold theme-text-primary">
              Personalización visual independiente ({currentUser.displayName})
            </h2>
            <p className="text-xs theme-text-secondary mt-1 leading-relaxed max-w-xl">
              Personaliza libremente colores, tipografías propias, imágenes de fondo y
              patrones sutiles. Todo se guarda únicamente en tu cuenta.
            </p>
          </div>

          <button
            type="button"
            onClick={() => void handleResetAll()}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs sm:text-sm font-medium theme-btn-outline rounded-lg whitespace-nowrap shrink-0 self-start"
          >
            <RotateCcw className="w-4 h-4" />
            Restaurar valores por defecto
          </button>
        </div>

        {globalError && (
          <div className="px-3.5 py-2.5 text-sm theme-alert-negative rounded-lg">
            {globalError}
          </div>
        )}
        {notice && (
          <div className="px-3.5 py-2.5 text-sm theme-alert-positive rounded-lg flex items-center gap-2">
            <Check className="w-4 h-4 shrink-0" />
            <span>{notice}</span>
          </div>
        )}

        <div className="space-y-6">
          <div>
            <h3 className="text-xs font-semibold theme-text-secondary mb-3">
              Fondos de la interfaz
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <ColorHexField
                id="color-app-bg"
                label="Fondo principal de la aplicación"
                description="Color base del lienzo y velo sobre la imagen principal."
                value={theme.appBg}
                onChange={(hex) => void safeUpdate({ appBg: hex })}
              />
              <ColorHexField
                id="color-surface-bg"
                label="Fondo de tarjetas, paneles y modales"
                description="Color base de bloques, tablas y velo sobre imagen de tarjetas."
                value={theme.surfaceBg}
                onChange={(hex) => void safeUpdate({ surfaceBg: hex })}
              />
            </div>
          </div>

          <div>
            <h3 className="text-xs font-semibold theme-text-secondary mb-3">
              Textos y botones principales
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <ColorHexField
                id="color-text-primary"
                label="Texto principal"
                description="Títulos, etiquetas principales y valores capturados."
                value={theme.textPrimary}
                onChange={(hex) => void safeUpdate({ textPrimary: hex })}
              />
              <ColorHexField
                id="color-text-secondary"
                label="Texto secundario"
                description="Descripciones, fechas, ejes de gráficas y ayuda."
                value={theme.textSecondary}
                onChange={(hex) => void safeUpdate({ textSecondary: hex })}
              />
              <ColorHexField
                id="color-btn-bg"
                label="Fondo de botones principales"
                description="Botones de guardar y pestañas activas."
                value={theme.buttonBg}
                onChange={(hex) => void safeUpdate({ buttonBg: hex })}
              />
              <ColorHexField
                id="color-btn-text"
                label="Texto de botones principales"
                description="Color de etiquetas e íconos sobre botones principales."
                value={theme.buttonText}
                onChange={(hex) => void safeUpdate({ buttonText: hex })}
              />
            </div>
          </div>

          <div>
            <h3 className="text-xs font-semibold theme-text-secondary mb-3">
              Acentos, bordes e indicadores financieros
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <ColorHexField
                id="color-accent"
                label="Color de acento"
                description="Enlaces activos, foco, patrones decorativos y restante ÷ 2."
                value={theme.accentColor}
                onChange={(hex) => void safeUpdate({ accentColor: hex })}
              />
              <ColorHexField
                id="color-border"
                label="Color de bordes y líneas"
                description="Contornos de tarjetas, tablas, campos y rejillas."
                value={theme.borderColor}
                onChange={(hex) => void safeUpdate({ borderColor: hex })}
              />
              <ColorHexField
                id="color-positive"
                label="Indicadores positivos"
                description="Saldo total de ingresos, sobrantes y series positivas."
                value={theme.positiveColor}
                onChange={(hex) => void safeUpdate({ positiveColor: hex })}
              />
              <ColorHexField
                id="color-negative"
                label="Indicadores negativos"
                description="Alertas de déficit, egresos en gráfica y borrados."
                value={theme.negativeColor}
                onChange={(hex) => void safeUpdate({ negativeColor: hex })}
              />
            </div>
          </div>
        </div>
      </section>

      {/* 2. TYPOGRAPHY & CUSTOM FONT INSTALLATION */}
      <section className="theme-surface rounded-xl p-6 space-y-6">
        <div className="flex items-center gap-2.5">
          <Type className="w-5 h-5 theme-text-accent shrink-0" />
          <div>
            <h2 className="text-base font-semibold theme-text-primary">
              Tipografía y fuentes personalizadas
            </h2>
            <p className="text-xs theme-text-secondary mt-0.5">
              Elige una fuente incluida o instala tus propios archivos (.ttf, .otf, .woff,
              .woff2) o enlaces de Google Fonts
            </p>
          </div>
        </div>

        {/* Built-in + User-installed font grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {FONT_OPTIONS.map((opt) => {
            const selected = theme.fontFamily === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => void safeUpdate({ fontFamily: opt.value })}
                className={`p-4 rounded-xl text-left border transition-colors ${
                  selected
                    ? 'theme-highlight-accent'
                    : 'theme-border hover:bg-[var(--surface-subtle)]'
                }`}
                style={{ fontFamily: opt.cssStack }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold theme-text-primary truncate">
                    {opt.label}
                  </span>
                  {selected && (
                    <Check className="w-4 h-4 theme-text-accent shrink-0" />
                  )}
                </div>
                <p className="text-xs theme-text-secondary mt-1">{opt.category}</p>
                <p className="text-sm theme-text-primary mt-3 pt-2.5 border-t theme-border-subtle">
                  Quincena 1 · {currencySymbol}14,500.00
                </p>
              </button>
            );
          })}

          {theme.customFonts.map((cf) => {
            const selected = theme.fontFamily === cf.name;
            return (
              <div
                key={cf.id}
                className={`p-4 rounded-xl border transition-colors flex flex-col justify-between ${
                  selected
                    ? 'theme-highlight-accent'
                    : 'theme-border hover:bg-[var(--surface-subtle)]'
                }`}
                style={{ fontFamily: getFontCssStack(cf.name) }}
              >
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => void safeUpdate({ fontFamily: cf.name })}
                    className="text-left flex-1 min-w-0"
                  >
                    <div className="flex items-center gap-1.5">
                      <span className="text-sm font-semibold theme-text-primary truncate">
                        {cf.name}
                      </span>
                      {selected && (
                        <Check className="w-4 h-4 theme-text-accent shrink-0" />
                      )}
                    </div>
                    <p className="text-xs theme-text-secondary mt-1">
                      Personalizada ·{' '}
                      {cf.sourceType === 'file'
                        ? cf.fileName || 'Archivo local'
                        : 'Enlace CSS'}
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeleteCustomFont(cf.id)}
                    title={`Eliminar fuente ${cf.name}`}
                    aria-label={`Eliminar fuente ${cf.name}`}
                    className="p-1.5 theme-text-secondary hover:text-[var(--negative-color)] hover:bg-[var(--negative-soft)] rounded-md transition-colors shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => void safeUpdate({ fontFamily: cf.name })}
                  className="text-left text-sm theme-text-primary mt-3 pt-2.5 border-t theme-border-subtle w-full"
                >
                  Quincena 1 · {currencySymbol}14,500.00
                </button>
              </div>
            );
          })}
        </div>

        {/* Install Custom Font Form */}
        <div className="p-5 rounded-xl border theme-border theme-surface-subtle/40 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold theme-text-primary">
                Instalar fuente personalizada
              </h3>
              <p className="text-xs theme-text-secondary mt-0.5">
                Se registra dinámicamente con FontFace API o enlace CSS y se guarda en tu
                cuenta
              </p>
            </div>

            <div className="inline-flex items-center gap-1 p-1 theme-surface-subtle border theme-border rounded-lg self-start sm:self-auto">
              <button
                type="button"
                onClick={() => {
                  setFontInstallMode('file');
                  setFontError(null);
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
                  fontInstallMode === 'file'
                    ? 'theme-btn-primary'
                    : 'theme-text-secondary hover:text-[var(--text-primary)]'
                }`}
              >
                <Upload className="w-3.5 h-3.5" />
                Subir archivo
              </button>
              <button
                type="button"
                onClick={() => {
                  setFontInstallMode('url');
                  setFontError(null);
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap ${
                  fontInstallMode === 'url'
                    ? 'theme-btn-primary'
                    : 'theme-text-secondary hover:text-[var(--text-primary)]'
                }`}
              >
                <Link2 className="w-3.5 h-3.5" />
                URL (Google Fonts)
              </button>
            </div>
          </div>

          {fontInstallMode === 'file' ? (
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
              <input
                type="text"
                value={customFontName}
                onChange={(e) => setCustomFontName(e.target.value)}
                maxLength={60}
                placeholder="Nombre opcional (si se omite usa el nombre del archivo)"
                aria-label="Nombre de la fuente personalizada"
                className="flex-1 px-3.5 py-2 text-sm rounded-lg theme-input"
              />
              <button
                type="button"
                disabled={fontBusy}
                onClick={() => fontFileRef.current?.click()}
                className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-semibold theme-btn-primary disabled:opacity-60 rounded-lg whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                {fontBusy ? 'Instalando...' : 'Elegir .ttf / .otf / .woff2'}
              </button>
              <input
                ref={fontFileRef}
                type="file"
                accept=".ttf,.otf,.woff,.woff2,font/ttf,font/otf,font/woff,font/woff2"
                onChange={(e) => void handleUploadFontFile(e)}
                className="hidden"
              />
            </div>
          ) : (
            <form onSubmit={(e) => void handleInstallFontUrl(e)} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                <input
                  type="url"
                  required
                  value={customFontUrl}
                  onChange={(e) => {
                    const nextUrl = e.target.value;
                    setCustomFontUrl(nextUrl);
                    const inferred = inferFontNameFromUrl(nextUrl);
                    if (inferred && !customFontName.trim()) {
                      setCustomFontName(inferred);
                    }
                  }}
                  placeholder="https://fonts.googleapis.com/css2?family=Lora:wght@400;600&display=swap"
                  aria-label="URL de hoja de estilos de fuente"
                  className="sm:col-span-7 px-3.5 py-2 text-sm rounded-lg theme-input"
                />
                <input
                  type="text"
                  value={customFontName}
                  onChange={(e) => setCustomFontName(e.target.value)}
                  maxLength={60}
                  placeholder="Nombre de familia (ej. Lora)"
                  aria-label="Nombre de familia tipográfica"
                  className="sm:col-span-3 px-3.5 py-2 text-sm rounded-lg theme-input"
                />
                <button
                  type="submit"
                  className="sm:col-span-2 inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-semibold theme-btn-primary rounded-lg whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" />
                  Instalar
                </button>
              </div>
            </form>
          )}

          {fontError && <p className="text-xs theme-text-negative">{fontError}</p>}
          {fontNotice && (
            <p className="text-xs theme-text-positive flex items-center gap-1.5">
              <Check className="w-3.5 h-3.5 shrink-0" />
              <span>{fontNotice}</span>
            </p>
          )}
        </div>
      </section>

      {/* 3. CUSTOM BACKGROUND IMAGES (APP & SURFACES) */}
      <section className="theme-surface rounded-xl p-6 space-y-5">
        <div className="flex items-center gap-2.5">
          <ImageIcon className="w-5 h-5 theme-text-accent shrink-0" />
          <div>
            <h2 className="text-base font-semibold theme-text-primary">
              Fondos con imágenes personalizadas
            </h2>
            <p className="text-xs theme-text-secondary mt-0.5">
              Las imágenes locales se redimensionan y comprimen automáticamente en formato
              WebP/JPG para cuidar el rendimiento y el respaldo JSON
            </p>
          </div>
        </div>

        <BackgroundImageEditor
          idPrefix="app-bg-img"
          title="Imagen para el fondo principal de la aplicación"
          subtitle="Se muestra detrás de toda la interfaz con velo de color y desenfoque ajustable."
          recommendationText="Recomendado: 1920×1080 px (escala 16:9 horizontal para escritorio) o 1080×1920 px (escala 9:16 vertical para móvil). Peso máximo sugerido: 1.5 MB en formato WebP o JPG."
          maxDimension={1920}
          config={theme.appBackground}
          defaultOverlay={75}
          onChange={(next) => safeUpdate({ appBackground: next })}
        />

        <BackgroundImageEditor
          idPrefix="surface-bg-img"
          title="Imagen para tarjetas y paneles (opcional)"
          subtitle="Aplica una textura o fondo sutil dentro de las tarjetas, paneles y tablas."
          recommendationText="Recomendado: 800×600 px o 1200×800 px (escala 4:3 o 3:2) para evitar recortes excesivos. Peso máximo sugerido: 800 KB en formato WebP o JPG."
          maxDimension={1200}
          config={theme.surfaceBackground}
          defaultOverlay={88}
          onChange={(next) => safeUpdate({ surfaceBackground: next })}
        />
      </section>

      {/* 4. BUILT-IN BACKGROUND DECORATIONS & PATTERNS */}
      <section className="theme-surface rounded-xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <Layers className="w-5 h-5 theme-text-accent shrink-0" />
            <div>
              <h2 className="text-base font-semibold theme-text-primary">
                Decoraciones y patrones de fondo
              </h2>
              <p className="text-xs theme-text-secondary mt-0.5">
                Patrones vectoriales CSS/SVG ultraligeros que combinan con tu color de
                fondo y acento
              </p>
            </div>
          </div>

          <div className="w-full sm:w-64 shrink-0">
            <div className="flex items-center justify-between text-xs mb-1">
              <label
                htmlFor="decoration-opacity-slider"
                className="font-medium theme-text-primary"
              >
                Intensidad de la decoración
              </label>
              <span className="numeric-tabular theme-text-secondary">
                {theme.decorationOpacity}%
              </span>
            </div>
            <input
              id="decoration-opacity-slider"
              type="range"
              min={5}
              max={40}
              step={1}
              disabled={theme.decorationType === 'none'}
              value={theme.decorationOpacity}
              onChange={(e) =>
                void safeUpdate({ decorationOpacity: Number(e.target.value) })
              }
              style={{ accentColor: 'var(--accent-color)' }}
              className="w-full cursor-pointer disabled:opacity-40"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {DECORATION_OPTIONS.map((dec) => {
            const active = theme.decorationType === dec.id;
            return (
              <button
                key={dec.id}
                type="button"
                onClick={() => void safeUpdate({ decorationType: dec.id })}
                className={`p-3.5 rounded-xl text-left border transition-colors space-y-2.5 ${
                  active
                    ? 'theme-highlight-accent'
                    : 'theme-border hover:bg-[var(--surface-subtle)]'
                }`}
              >
                <DecorationSwatchPreview type={dec.id} />
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-semibold theme-text-primary">
                      {dec.label}
                    </span>
                    {active && (
                      <Check className="w-4 h-4 theme-text-accent shrink-0" />
                    )}
                  </div>
                  <p className="text-xs theme-text-secondary mt-0.5">
                    {dec.description}
                  </p>
                </div>
              </button>
            );
          })}
        </div>

        <div className="pt-2 flex items-center gap-2 text-xs theme-text-secondary">
          <Sparkles className="w-3.5 h-3.5 theme-text-accent shrink-0" />
          <span>
            Todas tus fuentes instaladas, imágenes optimizadas y decoraciones se incluyen
            automáticamente al exportar o importar tu respaldo JSON.
          </span>
        </div>
      </section>
    </div>
  );
}
