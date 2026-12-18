import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  Check,
  ImagePlus,
  Move,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { validateCoverFile } from '../../utils/coverMedia';

const TARGET_OUTPUT_WIDTH = 1280;
const TARGET_ASPECT = 3; // 3:1

type SheetMode = 'actions' | 'crop' | 'uploading' | 'success';

export interface CoverCropSheetProps {
  open: boolean;
  hasExistingCover: boolean;
  onClose: () => void;
  onSaveCover: (
    blob: Blob,
    previewDataUrl: string,
    onProgress: (pct: number) => void
  ) => Promise<{ ok: boolean; error?: string }>;
  onRemoveCover: () => Promise<{ ok: boolean; error?: string }>;
}

interface ImageMetrics {
  natW: number;
  natH: number;
}

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string' && reader.result.length > 0) {
        resolve(reader.result);
      } else {
        reject(new Error('تعذر قراءة الصورة المختارة.'));
      }
    };
    reader.onerror = () => reject(new Error('تعذر قراءة الصورة المختارة.'));
    reader.readAsDataURL(file);
  });
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('تعذر قراءة الصورة المعالجة.'));
    reader.readAsDataURL(blob);
  });
}

function canvasToCompressedBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  const tryEncode = (type: string, quality: number) =>
    new Promise<Blob | null>((resolve) => {
      canvas.toBlob((blob) => resolve(blob), type, quality);
    });

  return (async () => {
    const webp = await tryEncode('image/webp', 0.8);
    if (webp && webp.type === 'image/webp' && webp.size > 0) {
      return webp;
    }
    const jpeg = await tryEncode('image/jpeg', 0.82);
    if (jpeg && jpeg.size > 0) {
      return jpeg;
    }
    throw new Error('تعذر ضغط صورة الغلاف.');
  })();
}

export function CoverCropSheet({
  open,
  hasExistingCover,
  onClose,
  onSaveCover,
  onRemoveCover,
}: CoverCropSheetProps) {
  const fileInputId = useId();
  const [mode, setMode] = useState<SheetMode>('actions');
  const [selectedSrc, setSelectedSrc] = useState<string | null>(null);
  const [metrics, setMetrics] = useState<ImageMetrics | null>(null);
  const [frameSize, setFrameSize] = useState<{ w: number; h: number }>({ w: 360, h: 120 });
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [progress, setProgress] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [removing, setRemoving] = useState(false);

  const frameRef = useRef<HTMLDivElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const dragRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  }>({ active: false, startX: 0, startY: 0, originX: 0, originY: 0 });
  const pinchRef = useRef<{ startDist: number; startZoom: number } | null>(null);

  // Reset sheet state cleanly when opened/closed
  useEffect(() => {
    if (!open) {
      setSelectedSrc(null);
      setMode('actions');
      setMetrics(null);
      setZoom(1);
      setOffset({ x: 0, y: 0 });
      setProgress(0);
      setErrorMsg(null);
      setRemoving(false);
    }
  }, [open]);

  // Escape closes only this sheet (capture phase so parent ActionModal doesn't close behind it)
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        if (mode !== 'uploading' && !removing) {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey, true);
    };
  }, [open, mode, removing, onClose]);

  // Measure the 3:1 crop frame responsively
  useEffect(() => {
    if (!open || mode !== 'crop' || !frameRef.current) return;
    const updateSize = () => {
      if (!frameRef.current) return;
      const rect = frameRef.current.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setFrameSize({ w: rect.width, h: rect.height });
      }
    };
    updateSize();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(updateSize);
    ro.observe(frameRef.current);
    return () => ro.disconnect();
  }, [open, mode]);

  // Fallback for already-decoded cached images
  useEffect(() => {
    if (!open || mode !== 'crop' || !selectedSrc || metrics) return;
    const img = imgRef.current;
    if (img && img.complete && img.naturalWidth > 0 && img.naturalHeight > 0) {
      setMetrics({ natW: img.naturalWidth, natH: img.naturalHeight });
    }
  }, [open, mode, selectedSrc, metrics]);

  const computeBounds = useCallback(
    (z: number, m: ImageMetrics | null, f: { w: number; h: number }) => {
      if (!m || f.w <= 0 || f.h <= 0) {
        return { baseScale: 1, totalScale: 1, maxX: 0, maxY: 0 };
      }
      const baseScale = Math.max(f.w / m.natW, f.h / m.natH);
      const totalScale = baseScale * z;
      const dispW = m.natW * totalScale;
      const dispH = m.natH * totalScale;
      return {
        baseScale,
        totalScale,
        maxX: Math.max(0, (dispW - f.w) / 2),
        maxY: Math.max(0, (dispH - f.h) / 2),
      };
    },
    []
  );

  // Re-clamp offset whenever zoom, frameSize, or metrics change
  useEffect(() => {
    const { maxX, maxY } = computeBounds(zoom, metrics, frameSize);
    setOffset((prev) => {
      const nextX = clamp(prev.x, -maxX, maxX);
      const nextY = clamp(prev.y, -maxY, maxY);
      if (nextX === prev.x && nextY === prev.y) return prev;
      return { x: nextX, y: nextY };
    });
  }, [zoom, metrics, frameSize, computeBounds]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setErrorMsg(null);
    const validationError = validateCoverFile(file);
    if (validationError) {
      setErrorMsg(validationError);
      return;
    }

    try {
      const dataUrl = await readFileAsDataUrl(file);
      setMetrics(null);
      setZoom(1);
      setOffset({ x: 0, y: 0 });
      setSelectedSrc(dataUrl);
      setMode('crop');
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'تعذر قراءة الصورة المختارة.'
      );
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      originX: offset.x,
      originY: offset.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    const { maxX, maxY } = computeBounds(zoom, metrics, frameSize);
    setOffset({
      x: clamp(dragRef.current.originX + dx, -maxX, maxX),
      y: clamp(dragRef.current.originY + dy, -maxY, maxY),
    });
  };

  const handlePointerUp = () => {
    dragRef.current.active = false;
  };

  const getTouchDistance = (t1: React.Touch, t2: React.Touch) => {
    const dx = t1.clientX - t2.clientX;
    const dy = t1.clientY - t2.clientY;
    return Math.hypot(dx, dy);
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2) {
      dragRef.current.active = false;
      pinchRef.current = {
        startDist: getTouchDistance(e.touches[0], e.touches[1]),
        startZoom: zoom,
      };
    } else if (e.touches.length === 1) {
      pinchRef.current = null;
      dragRef.current = {
        active: true,
        startX: e.touches[0].clientX,
        startY: e.touches[0].clientY,
        originX: offset.x,
        originY: offset.y,
      };
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2 && pinchRef.current) {
      const dist = getTouchDistance(e.touches[0], e.touches[1]);
      if (pinchRef.current.startDist > 0) {
        const nextZoom = clamp(
          pinchRef.current.startZoom * (dist / pinchRef.current.startDist),
          1,
          3
        );
        setZoom(nextZoom);
      }
      return;
    }
    if (e.touches.length === 1 && dragRef.current.active) {
      const dx = e.touches[0].clientX - dragRef.current.startX;
      const dy = e.touches[0].clientY - dragRef.current.startY;
      const { maxX, maxY } = computeBounds(zoom, metrics, frameSize);
      setOffset({
        x: clamp(dragRef.current.originX + dx, -maxX, maxX),
        y: clamp(dragRef.current.originY + dy, -maxY, maxY),
      });
    }
  };

  const handleTouchEnd = () => {
    dragRef.current.active = false;
    pinchRef.current = null;
  };

  const handleSaveCropped = async () => {
    if (!imgRef.current || !metrics) return;
    setErrorMsg(null);
    setProgress(5);
    setMode('uploading');

    try {
      const { totalScale } = computeBounds(zoom, metrics, frameSize);
      const srcW = frameSize.w / totalScale;
      const srcH = frameSize.h / totalScale;
      const srcCenterX = metrics.natW / 2 - offset.x / totalScale;
      const srcCenterY = metrics.natH / 2 - offset.y / totalScale;
      const sx = clamp(srcCenterX - srcW / 2, 0, Math.max(0, metrics.natW - srcW));
      const sy = clamp(srcCenterY - srcH / 2, 0, Math.max(0, metrics.natH - srcH));

      const outW = Math.min(TARGET_OUTPUT_WIDTH, Math.max(600, Math.round(metrics.natW)));
      const outH = Math.round(outW / TARGET_ASPECT);

      const canvas = document.createElement('canvas');
      canvas.width = outW;
      canvas.height = outH;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('تعذر تجهيز مساحة قص الصورة.');
      }
      ctx.drawImage(imgRef.current, sx, sy, srcW, srcH, 0, 0, outW, outH);

      const blob = await canvasToCompressedBlob(canvas);
      const previewDataUrl = await blobToDataUrl(blob);

      const res = await onSaveCover(blob, previewDataUrl, setProgress);
      if (!res.ok) {
        setErrorMsg(res.error ?? 'تعذر حفظ صورة الغلاف.');
        setMode('crop');
        return;
      }

      setProgress(100);
      setMode('success');
      window.setTimeout(() => {
        onClose();
      }, 850);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'حدث خطأ أثناء معالجة صورة الغلاف.'
      );
      setMode('crop');
    }
  };

  const handleRemove = async () => {
    setErrorMsg(null);
    setRemoving(true);
    try {
      const res = await onRemoveCover();
      if (!res.ok) {
        setErrorMsg(res.error ?? 'تعذر إزالة صورة الغلاف.');
        return;
      }
      onClose();
    } finally {
      setRemoving(false);
    }
  };

  if (!open || typeof document === 'undefined') return null;

  const { totalScale } = computeBounds(zoom, metrics, frameSize);

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="تعديل صورة الغلاف"
      className="fixed inset-0 z-[110] flex flex-col justify-end sm:items-center sm:justify-center bg-black/65 backdrop-blur-sm sm:p-4"
    >
      <div
        aria-hidden="true"
        onClick={() => {
          if (mode !== 'uploading' && !removing) onClose();
        }}
        className="absolute inset-0"
      />

      <input
        id={fileInputId}
        type="file"
        accept="image/*"
        className="sr-only"
        onChange={(e) => void handleFileChange(e)}
      />

      <div className="animate-sheet-up relative z-10 w-full sm:max-w-lg max-h-[92dvh] flex flex-col rounded-t-[24px] sm:rounded-[24px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--e-3)] overflow-hidden">
        {/* Handle bar on mobile */}
        <div
          aria-hidden="true"
          className="sm:hidden mx-auto mt-2.5 h-1 w-10 rounded-full bg-[var(--border-strong)] shrink-0"
        />

        {/* Header */}
        <div className="shrink-0 px-5 pt-4 pb-3 flex items-center justify-between gap-3 border-b border-[var(--border-subtle)]">
          <div className="min-w-0">
            <h2 className="text-base font-bold font-display text-[var(--text-primary)]">
              {mode === 'crop'
                ? 'ضبط صورة الغلاف'
                : mode === 'uploading'
                  ? 'جاري حفظ الغلاف...'
                  : mode === 'success'
                    ? 'تم تحديث الغلاف'
                    : 'صورة الغلاف'}
            </h2>
            {mode === 'crop' && (
              <p className="text-xs text-[var(--text-muted)]">
                اسحب الصورة لضبط الموضع أو قرّب للتأطير (نسبة 3:1)
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={mode === 'uploading' || removing}
            aria-label="إغلاق"
            className="w-11 h-11 rounded-full btn-ghost-clean flex items-center justify-center shrink-0 disabled:opacity-40"
          >
            <X className="w-5 h-5" strokeWidth={1.85} />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 space-y-4">
          {errorMsg && (
            <div
              role="alert"
              className="rounded-[12px] border border-[var(--danger-border)] bg-[var(--danger-soft)] px-3.5 py-2.5 flex items-center gap-2 text-xs font-medium text-[var(--danger)]"
            >
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Action Menu */}
          {mode === 'actions' && (
            <div className="divide-y divide-[var(--border-subtle)] -mx-2 pb-[env(safe-area-inset-bottom)]">
              <label
                htmlFor={fileInputId}
                className="w-full min-h-[52px] px-4 rounded-[12px] flex items-center gap-3 text-start text-sm font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
              >
                <ImagePlus
                  className="w-5 h-5 text-[var(--accent-primary)] shrink-0"
                  strokeWidth={1.85}
                />
                <span className="flex-1">اختر صورة</span>
                <span className="text-xs font-normal text-[var(--text-muted)]">
                  JPG · PNG · WebP
                </span>
              </label>

              {hasExistingCover && (
                <button
                  type="button"
                  onClick={() => void handleRemove()}
                  disabled={removing}
                  className="w-full min-h-[52px] px-4 rounded-[12px] flex items-center gap-3 text-start text-sm font-semibold text-[var(--danger)] hover:bg-[var(--danger-soft)] transition-colors disabled:opacity-50"
                >
                  <Trash2 className="w-5 h-5 shrink-0" strokeWidth={1.85} />
                  <span className="flex-1">
                    {removing ? 'جاري الإزالة...' : 'إزالة الغلاف'}
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={onClose}
                disabled={removing}
                className="w-full min-h-[52px] px-4 rounded-[12px] flex items-center justify-center text-sm font-medium text-[var(--text-muted)] hover:bg-[var(--bg-hover)] transition-colors"
              >
                إلغاء
              </button>
            </div>
          )}

          {/* 3:1 Interactive Crop Frame */}
          {mode === 'crop' && selectedSrc && (
            <div className="space-y-4">
              <div
                ref={frameRef}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                onTouchStart={handleTouchStart}
                onTouchMove={handleTouchMove}
                onTouchEnd={handleTouchEnd}
                className="relative w-full aspect-[3/1] rounded-[16px] overflow-hidden bg-[var(--bg-input)] border border-[var(--border-strong)] select-none touch-none cursor-grab active:cursor-grabbing"
              >
                <img
                  ref={imgRef}
                  src={selectedSrc}
                  alt="معاينة صورة الغلاف"
                  draggable={false}
                  onLoad={(e) => {
                    const img = e.currentTarget;
                    setMetrics({ natW: img.naturalWidth, natH: img.naturalHeight });
                  }}
                  onError={() => {
                    setErrorMsg('تعذر عرض هذه الصورة، جرب اختيار صورة بصيغة JPG أو PNG.');
                    setMode('actions');
                    setSelectedSrc(null);
                  }}
                  style={{
                    position: 'absolute',
                    left: '50%',
                    top: '50%',
                    width: metrics ? `${metrics.natW}px` : '100%',
                    height: metrics ? `${metrics.natH}px` : '100%',
                    maxWidth: 'none',
                    maxHeight: 'none',
                    objectFit: metrics ? undefined : 'cover',
                    transform: metrics
                      ? `translate(-50%, -50%) translate3d(${offset.x}px, ${offset.y}px, 0) scale(${totalScale})`
                      : 'translate(-50%, -50%)',
                    transformOrigin: 'center center',
                  }}
                />
                {/* Subtle guide badge */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute bottom-2 start-2 px-2.5 py-1 rounded-full bg-black/55 backdrop-blur-sm text-white text-[11px] font-medium flex items-center gap-1"
                >
                  <Move className="w-3 h-3" />
                  <span>اسحب للضبط</span>
                </div>
              </div>

              {/* Zoom controls */}
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setZoom((z) => clamp(Number((z - 0.15).toFixed(2)), 1, 3))}
                  aria-label="تصغير الصورة"
                  className="w-11 h-11 rounded-full btn-surface-pill flex items-center justify-center shrink-0"
                >
                  <ZoomOut className="w-4 h-4" />
                </button>
                <input
                  type="range"
                  min={1}
                  max={3}
                  step={0.01}
                  value={zoom}
                  onChange={(e) => setZoom(Number(e.target.value))}
                  aria-label="مستوى تقريب صورة الغلاف"
                  className="flex-1 accent-[var(--accent-primary)] h-2 cursor-pointer"
                />
                <button
                  type="button"
                  onClick={() => setZoom((z) => clamp(Number((z + 0.15).toFixed(2)), 1, 3))}
                  aria-label="تكبير الصورة"
                  className="w-11 h-11 rounded-full btn-surface-pill flex items-center justify-center shrink-0"
                >
                  <ZoomIn className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* Upload Progress State */}
          {mode === 'uploading' && (
            <div className="py-6 space-y-3 text-center pb-[calc(1rem+env(safe-area-inset-bottom))]">
              <div className="text-sm font-semibold text-[var(--text-primary)]">
                جاري ضغط وحفظ صورة الغلاف...
              </div>
              <div className="h-2 w-full rounded-full bg-[var(--bg-chip)] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[var(--accent-primary)] transition-[width] duration-150 ease-out"
                  style={{ width: `${clamp(progress, 5, 100)}%` }}
                />
              </div>
              <div
                dir="ltr"
                className="text-xs font-mono-nums tabular-nums text-[var(--text-muted)]"
              >
                {Math.round(progress)}%
              </div>
            </div>
          )}

          {/* Success State */}
          {mode === 'success' && (
            <div className="py-6 flex flex-col items-center gap-2 text-center pb-[calc(1rem+env(safe-area-inset-bottom))]">
              <div className="w-12 h-12 rounded-full bg-[var(--accent-primary-soft)] text-[var(--accent-primary)] flex items-center justify-center">
                <Check className="w-6 h-6" strokeWidth={2.4} />
              </div>
              <div className="text-sm font-bold text-[var(--text-primary)]">
                تم تحديث صورة الغلاف بنجاح
              </div>
            </div>
          )}
        </div>

        {/* Pinned Save Footer in Crop Mode (always visible above bottom edge & mobile nav) */}
        {mode === 'crop' && selectedSrc && (
          <div className="shrink-0 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] px-5 py-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:pb-4 flex items-center gap-2.5">
            <label
              htmlFor={fileInputId}
              className="min-h-[44px] px-4 rounded-full btn-surface-pill text-sm font-semibold inline-flex items-center justify-center cursor-pointer shrink-0"
            >
              تغيير
            </label>
            <button
              type="button"
              onClick={() => void handleSaveCropped()}
              disabled={!metrics}
              className="flex-1 min-h-[44px] px-5 rounded-full btn-cta-emerald text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <Check className="w-4 h-4 shrink-0" strokeWidth={2.4} />
              <span>{metrics ? 'حفظ صورة الغلاف' : 'جاري التحميل...'}</span>
            </button>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}
