const MAX_AVATAR_DATA_LENGTH = 120_000;
const MAX_PHOTO_DATA_LENGTH = 220_000;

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
    img.onerror = () => reject(new Error('تعذر معالجة ملف الصورة، جرب صورة بصيغة JPG أو PNG.'));
    img.src = src;
  });
}

function encodeSquareBounded(
  img: HTMLImageElement,
  startDim: number,
  maxLength: number
): string {
  const size = Math.min(img.width, img.height);
  const sx = Math.max(0, (img.width - size) / 2);
  const sy = Math.max(0, (img.height - size) / 2);

  const dims = [Math.min(startDim, size || startDim), 192, 144, 112];
  const qualities = [0.86, 0.72, 0.58, 0.44];

  for (const dim of dims) {
    const canvas = document.createElement('canvas');
    canvas.width = dim;
    canvas.height = dim;
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;
    ctx.drawImage(img, sx, sy, size, size, 0, 0, dim, dim);

    for (const q of qualities) {
      const candidate = canvas.toDataURL('image/jpeg', q);
      if (candidate.length <= maxLength) {
        return candidate;
      }
    }
  }

  throw new Error('حجم الصورة كبير جداً بعد الضغط، اختر صورة أصغر.');
}

function encodeAspectBounded(
  img: HTMLImageElement,
  startMaxDim: number,
  maxLength: number
): string {
  const origW = img.width || startMaxDim;
  const origH = img.height || startMaxDim;
  const dims = [startMaxDim, 640, 480, 360];
  const qualities = [0.84, 0.7, 0.56, 0.42];

  for (const maxEdge of dims) {
    const scale = Math.min(1, maxEdge / Math.max(origW, origH));
    const targetW = Math.max(1, Math.round(origW * scale));
    const targetH = Math.max(1, Math.round(origH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) continue;
    ctx.drawImage(img, 0, 0, targetW, targetH);

    for (const q of qualities) {
      const candidate = canvas.toDataURL('image/jpeg', q);
      if (candidate.length <= maxLength) {
        return candidate;
      }
    }
  }

  throw new Error('حجم الصورة كبير جداً بعد الضغط، اختر صورة أصغر.');
}

export async function compressAvatarFile(
  file: File,
  maxDim = 256,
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
  return encodeSquareBounded(img, maxDim, maxLength);
}

export async function compressPhotoFile(
  file: File,
  maxDim = 800,
  maxLength = MAX_PHOTO_DATA_LENGTH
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
  return encodeAspectBounded(img, maxDim, maxLength);
}
