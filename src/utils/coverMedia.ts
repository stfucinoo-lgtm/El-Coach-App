export const COVER_ACCEPTED_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
export const COVER_MAX_SOURCE_BYTES = 15 * 1024 * 1024; // 15 MB pre-compression
export const COVER_MAX_WIDTH = 1280;
export const COVER_TARGET_BYTES = 220 * 1024; // Target <= 220 KB binary (~295 KB base64)
export const MAX_COVER_DATA_URL_LENGTH = 340_000;
const COVER_QUALITY_STEPS = [0.8, 0.7, 0.58, 0.46, 0.36];
const COVER_WIDTH_LADDER = [1280, 1024, 840];
const IMAGE_EXT_RE = /\.(jpe?g|png|webp|gif|bmp|avif|heic|heif)$/i;

export function validateCoverFile(file: File): string | null {
  const mime = (file.type || '').toLowerCase().trim();
  const hasImageMime = mime.startsWith('image/');
  const hasImageExt = IMAGE_EXT_RE.test(file.name || '');
  if (!hasImageMime && !hasImageExt) {
    return 'يرجى اختيار ملف صورة صالح (JPG أو PNG أو WebP).';
  }
  if (file.size > COVER_MAX_SOURCE_BYTES) {
    return 'حجم الصورة كبير جداً. الحد الأقصى هو 15 ميجابايت.';
  }
  return null;
}

function loadBitmapOrImage(blob: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('تعذر قراءة الصورة المختارة.'));
    };
    img.src = objectUrl;
  });
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('تعذر تحويل صورة الغلاف.'));
      }
    };
    reader.onerror = () => reject(new Error('تعذر تحويل صورة الغلاف.'));
    reader.readAsDataURL(blob);
  });
}

function encodeCanvas(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

/**
 * Compresses the cropped 3:1 cover image (max 1280px wide, WebP with JPEG fallback)
 * into a compact base64 data URL (< 340k chars) that fits cleanly inside Firestore
 * without requiring Firebase Storage or the Blaze plan.
 */
export async function compressCoverToDataUrl(
  input: Blob,
  onProgress?: (pct: number) => void
): Promise<{ coverUrl: string; coverUpdatedAt: number }> {
  onProgress?.(15);
  const img = await loadBitmapOrImage(input);
  onProgress?.(35);

  for (const targetCapWidth of COVER_WIDTH_LADDER) {
    const scale =
      img.naturalWidth > targetCapWidth ? targetCapWidth / img.naturalWidth : 1;
    const outW = Math.max(1, Math.round(img.naturalWidth * scale));
    const outH = Math.max(1, Math.round(img.naturalHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('تعذر تجهيز ضغط صورة الغلاف.');
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, outW, outH);

    for (const mime of ['image/webp', 'image/jpeg']) {
      for (const q of COVER_QUALITY_STEPS) {
        const candidate = await encodeCanvas(canvas, mime, q);
        if (!candidate || candidate.size === 0) break;
        if (mime === 'image/webp' && candidate.type !== 'image/webp') break;

        if (candidate.size <= COVER_TARGET_BYTES) {
          onProgress?.(72);
          const dataUrl = await blobToDataUrl(candidate);
          if (dataUrl.length <= MAX_COVER_DATA_URL_LENGTH) {
            onProgress?.(88);
            return { coverUrl: dataUrl, coverUpdatedAt: Date.now() };
          }
        }
      }
    }
  }

  throw new Error('حجم الصورة كبير جداً بعد الضغط، جرب صورة أخرى.');
}

export function mapCoverUploadError(err: unknown): string {
  const code = (err as { code?: string } | null)?.code;
  if (code === 'permission-denied') {
    return 'ليست لديك صلاحية تعديل صورة الغلاف لهذا المقعد.';
  }
  if (code === 'resource-exhausted') {
    return 'تم تجاوز حصة الحفظ الحالية. حاول مرة أخرى لاحقاً.';
  }
  if (err instanceof Error && err.message) {
    return err.message;
  }
  return 'تعذر حفظ صورة الغلاف. تحقق من الاتصال وحاول مجدداً.';
}
