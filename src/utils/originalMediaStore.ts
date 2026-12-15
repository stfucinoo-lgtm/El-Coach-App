import { compressPhotoFile } from './imageResize';

export const MEDIA_CHUNK_MAX_CHARS = 700_000;
export const MAX_ORIGINAL_CHUNKS = 32;
const IDB_NAME = 'el_coach_media_db';
const IDB_STORE = 'originals';
const IDB_VERSION = 1;

const originalMemoryCache = new Map<string, string>();

export function createMediaId(prefix = 'med'): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now()}_${rand}`;
}

export function chunkStringPayload(
  payload: string,
  chunkSize = MEDIA_CHUNK_MAX_CHARS
): string[] {
  if (!payload) return [];
  const safeSize = Math.max(1024, Math.floor(chunkSize));
  const out: string[] = [];
  for (let i = 0; i < payload.length; i += safeSize) {
    out.push(payload.slice(i, i + safeSize));
  }
  return out;
}

export function reassembleStringChunks(
  chunks: { chunkIndex: number; data: string }[]
): string {
  if (!Array.isArray(chunks) || chunks.length === 0) return '';
  return [...chunks]
    .sort((a, b) => a.chunkIndex - b.chunkIndex)
    .map((c) => c.data)
    .join('');
}

export function extractDataUrlMimeType(dataUrl: string): string {
  const match = /^data:([^;]+);base64,/i.exec((dataUrl ?? '').trim());
  return match ? match[1].toLowerCase() : 'image/jpeg';
}

export function readFileAsRawDataUrl(file: File): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string' && reader.result.startsWith('data:image/')) {
        resolve(reader.result);
      } else {
        reject(new Error('تعذر قراءة ملف الصورة الأصلي.'));
      }
    };
    reader.onerror = () => reject(new Error('تعذر قراءة ملف الصورة الأصلي.'));
    reader.readAsDataURL(file);
  });
}

function openMediaDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveOriginalMediaLocal(
  mediaId: string,
  dataUrl: string
): Promise<void> {
  if (!mediaId || !dataUrl) return;
  originalMemoryCache.set(mediaId, dataUrl);
  const db = await openMediaDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(dataUrl, mediaId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function loadOriginalMediaLocal(
  mediaId: string
): Promise<string | null> {
  if (!mediaId) return null;
  const cached = originalMemoryCache.get(mediaId);
  if (cached) return cached;
  const db = await openMediaDb();
  if (!db) return null;
  return new Promise<string | null>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(mediaId);
      req.onsuccess = () => {
        const val = typeof req.result === 'string' ? req.result : null;
        if (val) originalMemoryCache.set(mediaId, val);
        resolve(val);
      };
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export interface PreparedOriginalMedia {
  mediaId: string;
  previewDataUrl: string;
  originalDataUrl: string;
  hasSeparateOriginal: boolean;
  mimeType: string;
}

/**
 * Preserves 100% original image bytes for lossless zoom & download while ensuring
 * inline Firestore feed previews stay compact (<= 780k chars).
 */
export async function prepareOriginalAndPreviewMedia(
  file: File
): Promise<PreparedOriginalMedia> {
  if (!file.type.startsWith('image/')) {
    throw new Error('يرجى اختيار ملف صورة صالح (JPG / PNG / WebP).');
  }

  const rawDataUrl = await readFileAsRawDataUrl(file);
  const mimeType = extractDataUrlMimeType(rawDataUrl);
  const mediaId = createMediaId();

  // If the original already fits cleanly inside Firestore's inline document budget,
  // use the untouched original directly as both preview & original.
  if (rawDataUrl.length <= 780_000) {
    await saveOriginalMediaLocal(mediaId, rawDataUrl);
    return {
      mediaId,
      previewDataUrl: rawDataUrl,
      originalDataUrl: rawDataUrl,
      hasSeparateOriginal: false,
      mimeType,
    };
  }

  // Validate chunk limit (~22MB data URL)
  const chunkCount = Math.ceil(rawDataUrl.length / MEDIA_CHUNK_MAX_CHARS);
  if (chunkCount > MAX_ORIGINAL_CHUNKS) {
    throw new Error('حجم الصورة يتجاوز الحد الأقصى المسموح (20 ميجابايت تقريباً).');
  }

  const previewDataUrl = await compressPhotoFile(file, 2048, 780_000);
  await saveOriginalMediaLocal(mediaId, rawDataUrl);

  return {
    mediaId,
    previewDataUrl,
    originalDataUrl: rawDataUrl,
    hasSeparateOriginal: true,
    mimeType,
  };
}
