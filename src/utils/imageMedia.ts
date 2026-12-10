export const MIN_IMAGE_ZOOM = 1;
export const MAX_IMAGE_ZOOM = 4;
export const IMAGE_ZOOM_STEP = 0.5;

export interface PanOffset {
  x: number;
  y: number;
}

export interface BoxDimensions {
  width: number;
  height: number;
}

export function clampZoomScale(
  nextScale: number,
  min = MIN_IMAGE_ZOOM,
  max = MAX_IMAGE_ZOOM
): number {
  if (!Number.isFinite(nextScale)) return min;
  const clamped = Math.min(max, Math.max(min, nextScale));
  return Math.round(clamped * 100) / 100;
}

export function clampPanOffset(
  pan: PanOffset,
  scale: number,
  viewport: BoxDimensions,
  content: BoxDimensions
): PanOffset {
  const safeScale = clampZoomScale(scale);
  if (safeScale <= MIN_IMAGE_ZOOM) {
    return { x: 0, y: 0 };
  }

  const vw = Math.max(0, Number.isFinite(viewport.width) ? viewport.width : 0);
  const vh = Math.max(0, Number.isFinite(viewport.height) ? viewport.height : 0);
  const cw = Math.max(0, Number.isFinite(content.width) ? content.width : 0);
  const ch = Math.max(0, Number.isFinite(content.height) ? content.height : 0);

  const maxX = vw > 0 && cw > 0 ? Math.max(0, (cw * safeScale - vw) / 2) : 0;
  const maxY = vh > 0 && ch > 0 ? Math.max(0, (ch * safeScale - vh) / 2) : 0;

  const safeX = Number.isFinite(pan.x) ? Math.min(maxX, Math.max(-maxX, pan.x)) : 0;
  const safeY = Number.isFinite(pan.y) ? Math.min(maxY, Math.max(-maxY, pan.y)) : 0;

  return {
    x: Math.round(safeX * 10) / 10,
    y: Math.round(safeY * 10) / 10,
  };
}

export type SupportedImageExt = 'jpg' | 'png' | 'webp' | 'gif';

export function inferImageExtension(
  imageUrl: string,
  mimeType?: string
): SupportedImageExt {
  const normalizedMime = (mimeType ?? '').toLowerCase();
  if (normalizedMime.includes('png')) return 'png';
  if (normalizedMime.includes('webp')) return 'webp';
  if (normalizedMime.includes('gif')) return 'gif';
  if (normalizedMime.includes('jpeg') || normalizedMime.includes('jpg')) return 'jpg';

  const trimmed = (imageUrl ?? '').trim();
  const dataMatch = /^data:image\/(png|webp|gif|jpeg|jpg)\b/i.exec(trimmed);
  if (dataMatch) {
    const ext = dataMatch[1].toLowerCase();
    if (ext === 'png' || ext === 'webp' || ext === 'gif') return ext;
    return 'jpg';
  }

  const pathOnly = trimmed.split(/[?#]/)[0].toLowerCase();
  if (pathOnly.endsWith('.png')) return 'png';
  if (pathOnly.endsWith('.webp')) return 'webp';
  if (pathOnly.endsWith('.gif')) return 'gif';
  return 'jpg';
}

export function buildDownloadFilename(
  title: string,
  imageUrl: string,
  mimeType?: string
): string {
  const ext = inferImageExtension(imageUrl, mimeType);
  const cleanedBase = (title ?? '')
    .trim()
    .replace(/[^\p{L}\p{N}\s_-]+/gu, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^[-_]+|[-_]+$/g, '')
    .slice(0, 48);

  const safeBase = cleanedBase.length > 0 ? cleanedBase : 'el-coach-photo';
  return `${safeBase}.${ext}`;
}

export function dataUrlToBlob(dataUrl: string): Blob | null {
  const match = /^data:([^;]+);base64,(.+)$/i.exec(dataUrl.trim());
  if (!match) return null;
  const mime = match[1];
  const base64 = match[2];
  try {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new Blob([bytes], { type: mime });
  } catch {
    return null;
  }
}

function triggerAnchorDownload(href: string, filename: string): void {
  const anchor = document.createElement('a');
  anchor.href = href;
  anchor.download = filename;
  anchor.rel = 'noopener noreferrer';
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
}

export async function downloadImageFile(
  imageUrl: string,
  title: string
): Promise<boolean> {
  if (!imageUrl || typeof document === 'undefined') return false;

  if (imageUrl.startsWith('data:')) {
    const blob = dataUrlToBlob(imageUrl);
    if (blob) {
      const objectUrl = URL.createObjectURL(blob);
      const filename = buildDownloadFilename(title, imageUrl, blob.type);
      triggerAnchorDownload(objectUrl, filename);
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
      return true;
    }
    const fallbackName = buildDownloadFilename(title, imageUrl);
    triggerAnchorDownload(imageUrl, fallbackName);
    return true;
  }

  try {
    const response = await fetch(imageUrl, { mode: 'cors' });
    if (response.ok) {
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const filename = buildDownloadFilename(title, imageUrl, blob.type);
      triggerAnchorDownload(objectUrl, filename);
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
      return true;
    }
  } catch {
    // Fall back to direct anchor download when remote CORS prevents fetch
  }

  triggerAnchorDownload(imageUrl, buildDownloadFilename(title, imageUrl));
  return true;
}
