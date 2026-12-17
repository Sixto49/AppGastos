import type { CustomFontDefinition } from '../types/models';

const MAX_FONT_FILE_BYTES = 1.6 * 1024 * 1024; // 1.6 MB cap to protect localStorage
const ALLOWED_FONT_EXTENSIONS = ['.ttf', '.otf', '.woff', '.woff2'];

export interface OptimizedImageResult {
  dataUrl: string;
  width: number;
  height: number;
  sizeKb: number;
  mimeType: string;
}

/**
 * Validates background image URLs or safe raster base64 data URIs.
 * Blocks javascript:, data:text/html, and CSS url() breakout characters.
 */
export function sanitizeBackgroundImageUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  if (/^data:image\/(webp|jpeg|jpg|png|gif);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    return trimmed;
  }

  // Reject characters that could break out of CSS url("...")
  if (/["'()\\\r\n]/.test(trimmed)) {
    return null;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Validates HTTPS stylesheet URLs (e.g. Google Fonts) for custom fonts.
 */
export function sanitizeStylesheetUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Extracts a clean display font family name from a Google Fonts URL if possible.
 */
export function inferFontNameFromUrl(url: string): string {
  try {
    const parsed = new URL(url);
    const familyParam = parsed.searchParams.get('family');
    if (familyParam) {
      const first = familyParam.split(':')[0].split('|')[0];
      const cleaned = decodeURIComponent(first).replace(/\+/g, ' ').trim();
      if (cleaned) return cleaned.slice(0, 60);
    }
  } catch {
    // Ignore parse error
  }
  return '';
}

/**
 * Sanitizes a user-chosen font family name so it is safe in FontFace & CSS.
 */
export function sanitizeFontName(raw: string): string {
  return raw
    .replace(/[^a-zA-Z0-9áéíóúÁÉÍÓÚñÑ _-]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60);
}

/**
 * Reads a local .ttf/.otf/.woff/.woff2 file into a Base64 data URI and validates it with FontFace.
 */
export async function readAndValidateFontFile(
  file: File,
  customName?: string,
): Promise<{ name: string; dataUrl: string; fileName: string }> {
  const lowerName = file.name.toLowerCase();
  const hasValidExt = ALLOWED_FONT_EXTENSIONS.some((ext) => lowerName.endsWith(ext));
  if (!hasValidExt) {
    throw new Error('Formato no soportado. Usa archivos .ttf, .otf, .woff o .woff2.');
  }
  if (file.size > MAX_FONT_FILE_BYTES) {
    throw new Error(
      'El archivo de fuente supera 1.6 MB. Usa un archivo .woff2 o .woff más ligero para no saturar el almacenamiento local.',
    );
  }

  const baseName = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ');
  const safeName = sanitizeFontName(customName || baseName) || 'Fuente Personalizada';

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('No se pudo leer el archivo de fuente.'));
      }
    };
    reader.onerror = () => reject(new Error('Error al leer el archivo de fuente.'));
    reader.readAsDataURL(file);
  });

  // Validate loadability via FontFace API right away
  if (typeof FontFace !== 'undefined') {
    const face = new FontFace(safeName, `url(${dataUrl})`);
    const loaded = await face.load();
    document.fonts.add(loaded);
  }

  return {
    name: safeName,
    dataUrl,
    fileName: file.name,
  };
}

/**
 * Automatically resizes and compresses an uploaded image using an offscreen <canvas>
 * while preserving original aspect ratio. Prefers WebP (quality 0.8), falls back to JPEG (0.8).
 */
export async function optimizeBackgroundImageFile(
  file: File,
  maxDimension: number,
  quality = 0.8,
): Promise<OptimizedImageResult> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Selecciona un archivo de imagen válido (WebP, JPG o PNG).');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('No se pudo leer la imagen.'));
    };
    reader.onerror = () => reject(new Error('Error al leer la imagen.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('No se pudo decodificar la imagen seleccionada.'));
    el.src = rawDataUrl;
  });

  const origW = img.naturalWidth || img.width;
  const origH = img.naturalHeight || img.height;
  if (!origW || !origH) {
    throw new Error('Dimensiones de imagen no válidas.');
  }

  let targetW = origW;
  let targetH = origH;
  const largest = Math.max(origW, origH);
  if (largest > maxDimension) {
    const ratio = maxDimension / largest;
    targetW = Math.max(1, Math.round(origW * ratio));
    targetH = Math.max(1, Math.round(origH * ratio));
  }

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('No se pudo inicializar el optimizador de imagen.');
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, targetW, targetH);

  let output = canvas.toDataURL('image/webp', quality);
  let mimeType = 'image/webp';
  if (!output.startsWith('data:image/webp')) {
    output = canvas.toDataURL('image/jpeg', quality);
    mimeType = 'image/jpeg';
  }

  const approxBytes = Math.round((output.length * 3) / 4);
  return {
    dataUrl: output,
    width: targetW,
    height: targetH,
    sizeKb: Math.max(1, Math.round(approxBytes / 1024)),
    mimeType,
  };
}

const loadedFontFaceIds = new Set<string>();

/**
 * Dynamically registers uploaded FontFace entries and stylesheet <link> tags
 * for the active user's customFonts, cleaning up unused stylesheet links.
 */
export function syncCustomFontsInDocument(customFonts: CustomFontDefinition[]): void {
  if (typeof document === 'undefined') return;

  const activeUrlIds = new Set<string>();

  for (const font of customFonts) {
    if (!font?.id || !font.name || !font.sourceValue) continue;

    if (font.sourceType === 'file') {
      if (loadedFontFaceIds.has(font.id) || typeof FontFace === 'undefined') continue;
      if (!font.sourceValue.startsWith('data:')) continue;
      loadedFontFaceIds.add(font.id);
      try {
        const face = new FontFace(font.name, `url(${font.sourceValue})`);
        void face
          .load()
          .then((loaded) => {
            document.fonts.add(loaded);
          })
          .catch(() => {
            loadedFontFaceIds.delete(font.id);
          });
      } catch {
        loadedFontFaceIds.delete(font.id);
      }
    } else if (font.sourceType === 'url') {
      const safeUrl = sanitizeStylesheetUrl(font.sourceValue);
      if (!safeUrl) continue;
      activeUrlIds.add(font.id);
      const existing = document.head.querySelector<HTMLLinkElement>(
        `link[data-custom-font-id="${font.id}"]`,
      );
      if (!existing) {
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = safeUrl;
        link.setAttribute('data-custom-font-id', font.id);
        document.head.appendChild(link);
      } else if (existing.href !== safeUrl) {
        existing.href = safeUrl;
      }
    }
  }

  // Remove stylesheet links belonging to another user or deleted fonts
  const allLinks = document.head.querySelectorAll<HTMLLinkElement>(
    'link[data-custom-font-id]',
  );
  allLinks.forEach((link) => {
    const id = link.getAttribute('data-custom-font-id');
    if (id && !activeUrlIds.has(id)) {
      link.remove();
    }
  });
}
