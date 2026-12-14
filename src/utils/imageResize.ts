export const MAX_AVATAR_DATA_LENGTH = 240_000;
export const MAX_PHOTO_DATA_LENGTH = 860_000;
export const DEFAULT_AVATAR_MAX_DIM = 512;
export const DEFAULT_PHOTO_MAX_DIM = 2400;

const SUPPORTED_IMAGE_DATA_URL_RE =
  /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/;

export function isSupportedImageDataUrl(dataUrl: string): boolean {
  return SUPPORTED_IMAGE_DATA_URL_RE.test(dataUrl);
}

export function shouldPassthroughRawImage(
  rawUrl: string,
  mimeType: string,
  maxLength: number
): boolean {
  const normalizedMime = (mimeType || '').toLowerCase().trim();
  if (
    normalizedMime !== 'image/jpeg' &&
    normalizedMime !== 'image/jpg' &&
    normalizedMime !== 'image/png' &&
    normalizedMime !== 'image/webp'
  ) {
    return false;
  }
  if (!rawUrl || rawUrl.length > maxLength) {
    return false;
  }
  return isSupportedImageDataUrl(rawUrl);
}

export function buildEdgeLadder(
  startMaxDim: number,
  naturalMaxDim: number,
  presets: readonly number[] = [2400, 2048, 1600, 1280, 1024, 800, 640]
): number[] {
  const cap = Math.max(1, Math.round(Math.min(startMaxDim, naturalMaxDim || startMaxDim)));
  const candidates = [cap, ...presets.filter((d) => d > 0 && d < cap)];
  const unique: number[] = [];
  for (const val of candidates) {
    if (!unique.includes(val)) {
      unique.push(val);
    }
  }
  return unique.sort((a, b) => b - a);
}

export function computeScaledDimensions(
  origW: number,
  origH: number,
  maxEdge: number
): { width: number; height: number } {
  const safeW = Math.max(1, Math.round(origW || maxEdge));
  const safeH = Math.max(1, Math.round(origH || maxEdge));
  const scale = Math.min(1, maxEdge / Math.max(safeW, safeH));
  return {
    width: Math.max(1, Math.round(safeW * scale)),
    height: Math.max(1, Math.round(safeH * scale)),
  };
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('تعذر قراءة الصورة المختارة.'));
      }
    };
    reader.onerror = () => reject(new Error('تعذر قراءة الصورة المختارة.'));
    reader.readAsDataURL(file);
  });
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('تعذر معالجة ملف الصورة، جرب صورة بصيغة JPG أو PNG أو WebP.'));
    img.src = src;
  });
}

interface EncodeStep {
  mime: 'image/png' | 'image/webp' | 'image/jpeg';
  quality?: number;
}

const PHOTO_ENCODE_STEPS: readonly EncodeStep[] = [
  { mime: 'image/webp', quality: 0.95 },
  { mime: 'image/jpeg', quality: 0.94 },
  { mime: 'image/webp', quality: 0.91 },
  { mime: 'image/jpeg', quality: 0.90 },
  { mime: 'image/webp', quality: 0.86 },
  { mime: 'image/jpeg', quality: 0.85 },
  { mime: 'image/webp', quality: 0.80 },
  { mime: 'image/jpeg', quality: 0.78 },
  { mime: 'image/webp', quality: 0.72 },
  { mime: 'image/jpeg', quality: 0.70 },
];

function encodeCanvasUnderLimit(
  canvas: HTMLCanvasElement,
  maxLength: number,
  preferLosslessPng: boolean
): string | null {
  if (preferLosslessPng) {
    const pngCandidate = canvas.toDataURL('image/png');
    if (
      pngCandidate.startsWith('data:image/png;base64,') &&
      pngCandidate.length <= maxLength
    ) {
      return pngCandidate;
    }
  }

  for (const step of PHOTO_ENCODE_STEPS) {
    const candidate = canvas.toDataURL(step.mime, step.quality);
    if (!candidate.startsWith(`data:${step.mime};base64,`)) {
      continue;
    }
    if (candidate.length <= maxLength && isSupportedImageDataUrl(candidate)) {
      return candidate;
    }
  }
  return null;
}

function encodeSquareBounded(
  img: HTMLImageElement,
  startDim: number,
  maxLength: number,
  preferLosslessPng: boolean
): string {
  const naturalW = img.naturalWidth || img.width;
  const naturalH = img.naturalHeight || img.height;
  const size = Math.min(naturalW, naturalH);
  const sx = Math.max(0, (naturalW - size) / 2);
  const sy = Math.max(0, (naturalH - size) / 2);

  const dims = buildEdgeLadder(startDim, size || startDim, [512, 384, 256, 192, 144]);

  for (const dim of dims) {
    const canvas = document.createElement('canvas');
    canvas.width = dim;
    canvas.height = dim;
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, sx, sy, size, size, 0, 0, dim, dim);

    const encoded = encodeCanvasUnderLimit(canvas, maxLength, preferLosslessPng);
    if (encoded) return encoded;
  }

  throw new Error('حجم الصورة كبير جداً بعد الضغط، اختر صورة أصغر.');
}

function encodeAspectBounded(
  img: HTMLImageElement,
  startMaxDim: number,
  maxLength: number,
  preferLosslessPng: boolean
): string {
  const origW = img.naturalWidth || img.width || startMaxDim;
  const origH = img.naturalHeight || img.height || startMaxDim;
  const origMaxEdge = Math.max(origW, origH);
  const dims = buildEdgeLadder(startMaxDim, origMaxEdge);

  for (const maxEdge of dims) {
    const { width: targetW, height: targetH } = computeScaledDimensions(
      origW,
      origH,
      maxEdge
    );

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, targetW, targetH);

    const encoded = encodeCanvasUnderLimit(canvas, maxLength, preferLosslessPng);
    if (encoded) return encoded;
  }

  throw new Error('حجم الصورة كبير جداً بعد الضغط، اختر صورة أصغر.');
}

export async function compressAvatarFile(
  file: File,
  maxDim = DEFAULT_AVATAR_MAX_DIM,
  maxLength = MAX_AVATAR_DATA_LENGTH
): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('يرجى اختيار ملف صورة صالح (JPG / PNG / WebP).');
  }
  const rawUrl = await readFileAsDataUrl(file);
  if (typeof Image === 'undefined' || typeof document === 'undefined') {
    if (rawUrl.length <= maxLength) return rawUrl;
    throw new Error('حجم الصورة كبير جداً.');
  }
  const img = await loadImageElement(rawUrl);
  const naturalW = img.naturalWidth || img.width;
  const naturalH = img.naturalHeight || img.height;
  if (
    naturalW > 0 &&
    naturalW === naturalH &&
    naturalW <= maxDim &&
    shouldPassthroughRawImage(rawUrl, file.type, maxLength)
  ) {
    return rawUrl;
  }
  return encodeSquareBounded(
    img,
    maxDim,
    maxLength,
    file.type.toLowerCase() === 'image/png'
  );
}

export async function compressPhotoFile(
  file: File,
  maxDim = DEFAULT_PHOTO_MAX_DIM,
  maxLength = MAX_PHOTO_DATA_LENGTH
): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('يرجى اختيار ملف صورة صالح (JPG / PNG / WebP).');
  }
  const rawUrl = await readFileAsDataUrl(file);
  // Preserve 100% original resolution and bytes when file already fits cleanly
  if (shouldPassthroughRawImage(rawUrl, file.type, maxLength)) {
    return rawUrl;
  }
  if (typeof Image === 'undefined' || typeof document === 'undefined') {
    if (rawUrl.length <= maxLength) return rawUrl;
    throw new Error('حجم الصورة كبير جداً.');
  }
  const img = await loadImageElement(rawUrl);
  return encodeAspectBounded(
    img,
    maxDim,
    maxLength,
    file.type.toLowerCase() === 'image/png'
  );
}
