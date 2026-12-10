import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  Download,
  Heart,
  RotateCcw,
  ThumbsDown,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  IMAGE_ZOOM_STEP,
  MAX_IMAGE_ZOOM,
  MIN_IMAGE_ZOOM,
  clampPanOffset,
  clampZoomScale,
  downloadImageFile,
  type PanOffset,
} from '../../utils/imageMedia';

interface ImageLightboxModalProps {
  open: boolean;
  onClose: () => void;
  imageUrl: string;
  title: string;
  subtitle?: string;
  body?: string;
  liked?: boolean;
  likesCount?: number;
  onToggleLike?: () => void;
  onDoubleTapLike?: () => void;
  disliked?: boolean;
  dislikesCount?: number;
  onToggleDislike?: () => void;
}

export function ImageLightboxModal({
  open,
  onClose,
  imageUrl,
  title,
  subtitle,
  body,
  liked = false,
  likesCount = 0,
  onToggleLike,
  onDoubleTapLike,
  disliked = false,
  dislikesCount = 0,
  onToggleDislike,
}: ImageLightboxModalProps) {
  const [scale, setScale] = useState(MIN_IMAGE_ZOOM);
  const [pan, setPan] = useState<PanOffset>({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [heartFlash, setHeartFlash] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [downloaded, setDownloaded] = useState(false);

  const stageRef = useRef<HTMLDivElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const scaleRef = useRef(scale);
  scaleRef.current = scale;
  const clickTimerRef = useRef<number | null>(null);
  const lastTouchTapRef = useRef<number>(0);
  const dragStartRef = useRef<{
    pointerId: number;
    clientX: number;
    clientY: number;
    originX: number;
    originY: number;
    moved: boolean;
  } | null>(null);
  const pinchStartRef = useRef<{
    distance: number;
    initialScale: number;
  } | null>(null);
  const suppressClickRef = useRef(false);

  const clampPanForCurrentBoxes = useCallback(
    (nextPan: PanOffset, targetScale: number): PanOffset => {
      const stageRect = stageRef.current?.getBoundingClientRect();
      const imgEl = imgRef.current;
      const viewport = {
        width: stageRect?.width ?? 0,
        height: stageRect?.height ?? 0,
      };
      const content = {
        width: imgEl?.clientWidth ?? 0,
        height: imgEl?.clientHeight ?? 0,
      };
      return clampPanOffset(nextPan, targetScale, viewport, content);
    },
    []
  );

  const applyZoom = useCallback(
    (targetScale: number) => {
      const clampedScale = clampZoomScale(targetScale);
      setScale(clampedScale);
      setPan((prev) => clampPanForCurrentBoxes(prev, clampedScale));
    },
    [clampPanForCurrentBoxes]
  );

  const handleResetZoom = useCallback(() => {
    setScale(MIN_IMAGE_ZOOM);
    setPan({ x: 0, y: 0 });
  }, []);

  useEffect(() => {
    if (!open) {
      setScale(MIN_IMAGE_ZOOM);
      setPan({ x: 0, y: 0 });
      setIsDragging(false);
      setHeartFlash(false);
      setDownloading(false);
      setDownloaded(false);
      dragStartRef.current = null;
      pinchStartRef.current = null;
      return;
    }

    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        setScale((prev) => {
          const next = clampZoomScale(prev + IMAGE_ZOOM_STEP);
          setPan((p) => clampPanForCurrentBoxes(p, next));
          return next;
        });
      }
      if (e.key === '-' || e.key === '_') {
        e.preventDefault();
        setScale((prev) => {
          const next = clampZoomScale(prev - IMAGE_ZOOM_STEP);
          setPan((p) => clampPanForCurrentBoxes(p, next));
          return next;
        });
      }
      if (e.key === '0') {
        e.preventDefault();
        handleResetZoom();
      }
    };

    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('keydown', handleKey);
      if (clickTimerRef.current !== null) {
        window.clearTimeout(clickTimerRef.current);
      }
    };
  }, [open, onClose, clampPanForCurrentBoxes, handleResetZoom]);

  useEffect(() => {
    const stageEl = stageRef.current;
    if (!open || !stageEl) return;

    const handleNativeWheel = (e: WheelEvent) => {
      e.preventDefault();
      const delta = e.deltaY < 0 ? 0.25 : -0.25;
      applyZoom(scaleRef.current + delta);
    };

    stageEl.addEventListener('wheel', handleNativeWheel, { passive: false });
    return () => {
      stageEl.removeEventListener('wheel', handleNativeWheel);
    };
  }, [open, applyZoom]);

  if (!open || typeof document === 'undefined') return null;

  const isZoomed = scale > MIN_IMAGE_ZOOM;

  const triggerHeartFlash = () => {
    setHeartFlash(true);
    window.setTimeout(() => setHeartFlash(false), 650);
  };

  const applyDoubleTap = () => {
    if (onDoubleTapLike) {
      onDoubleTapLike();
      triggerHeartFlash();
    } else if (onToggleLike) {
      if (!liked) {
        onToggleLike();
      }
      triggerHeartFlash();
    }
  };

  const handleImageSingleClick = () => {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }

    if (clickTimerRef.current !== null) {
      window.clearTimeout(clickTimerRef.current);
      clickTimerRef.current = null;
    }

    const now = Date.now();
    if (now - lastTouchTapRef.current < 260) {
      lastTouchTapRef.current = 0;
      applyDoubleTap();
      return;
    }
    lastTouchTapRef.current = now;

    clickTimerRef.current = window.setTimeout(() => {
      if (scale > MIN_IMAGE_ZOOM) {
        handleResetZoom();
      } else {
        applyZoom(2);
      }
      clickTimerRef.current = null;
    }, 220);
  };

  const handleImageDoubleClick = () => {
    if (clickTimerRef.current !== null) {
      window.clearTimeout(clickTimerRef.current);
      clickTimerRef.current = null;
    }
    lastTouchTapRef.current = 0;
    applyDoubleTap();
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (scale <= MIN_IMAGE_ZOOM || e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStartRef.current = {
      pointerId: e.pointerId,
      clientX: e.clientX,
      clientY: e.clientY,
      originX: pan.x,
      originY: pan.y,
      moved: false,
    };
    setIsDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStartRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const dx = e.clientX - drag.clientX;
    const dy = e.clientY - drag.clientY;
    if (Math.hypot(dx, dy) > 5) {
      drag.moved = true;
    }
    setPan(
      clampPanForCurrentBoxes(
        { x: drag.originX + dx, y: drag.originY + dy },
        scale
      )
    );
  };

  const handlePointerUpOrCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStartRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    if (drag.moved) {
      suppressClickRef.current = true;
    }
    dragStartRef.current = null;
    setIsDragging(false);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2) {
      const [t1, t2] = [e.touches[0], e.touches[1]];
      const dist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
      pinchStartRef.current = { distance: dist, initialScale: scale };
      dragStartRef.current = null;
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2 && pinchStartRef.current) {
      const [t1, t2] = [e.touches[0], e.touches[1]];
      const dist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
      if (pinchStartRef.current.distance > 0) {
        const ratio = dist / pinchStartRef.current.distance;
        applyZoom(pinchStartRef.current.initialScale * ratio);
      }
    }
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length < 2) {
      pinchStartRef.current = null;
    }
  };

  const handleDownload = async () => {
    if (!imageUrl || downloading) return;
    setDownloading(true);
    try {
      await downloadImageFile(imageUrl, title);
      setDownloaded(true);
      window.setTimeout(() => setDownloaded(false), 2200);
    } finally {
      setDownloading(false);
    }
  };

  const zoomPercent = Math.round(scale * 100);

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`عرض مكبر: ${title}`}
      onClick={onClose}
      className="fixed inset-0 z-[95] bg-black/92 backdrop-blur-md flex flex-col justify-between p-4 sm:p-6"
    >
      {/* Top Bar */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex flex-wrap items-center justify-between gap-3 text-white z-10"
      >
        <div className="min-w-0 flex-1">
          <h3 className="text-sm sm:text-base font-bold font-display truncate">
            {title}
          </h3>
          {subtitle && (
            <p className="text-xs text-white/75 truncate">{subtitle}</p>
          )}
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {/* Interactive Zoom Pill Group */}
          <div
            role="group"
            aria-label="أدوات التكبير والتصغير"
            className="flex items-center gap-0.5 rounded-full bg-white/12 border border-white/20 p-0.5 backdrop-blur-md"
          >
            <button
              type="button"
              onClick={() => applyZoom(scale - IMAGE_ZOOM_STEP)}
              disabled={scale <= MIN_IMAGE_ZOOM}
              aria-label="تصغير الصورة"
              title="تصغير (-)"
              className="w-10 h-10 rounded-full hover:bg-white/15 disabled:opacity-35 flex items-center justify-center text-white transition-colors"
            >
              <ZoomOut className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={handleResetZoom}
              disabled={!isZoomed}
              aria-label={`نسبة التكبير الحالية ${zoomPercent}% — اضغط لإعادة الضبط`}
              title="إعادة الحجم الأصلي (0)"
              className="min-h-[40px] min-w-[54px] px-2 rounded-full hover:bg-white/15 disabled:opacity-90 text-xs font-bold font-mono-nums text-white flex items-center justify-center gap-1 transition-colors"
            >
              <span>{zoomPercent}%</span>
              {isZoomed && <RotateCcw className="w-3 h-3 text-emerald-300" />}
            </button>

            <button
              type="button"
              onClick={() => applyZoom(scale + IMAGE_ZOOM_STEP)}
              disabled={scale >= MAX_IMAGE_ZOOM}
              aria-label="تكبير الصورة"
              title="تكبير (+)"
              className="w-10 h-10 rounded-full hover:bg-white/15 disabled:opacity-35 flex items-center justify-center text-white transition-colors"
            >
              <ZoomIn className="w-4 h-4" />
            </button>
          </div>

          {/* Download Posted Image Button */}
          <button
            type="button"
            onClick={() => void handleDownload()}
            disabled={downloading}
            aria-label="تحميل الصورة"
            title="تحميل الصورة"
            className={`min-h-[44px] px-3 sm:px-3.5 rounded-full border text-xs font-bold flex items-center gap-1.5 transition-all ${
              downloaded
                ? 'bg-emerald-500 border-emerald-400 text-slate-950'
                : 'bg-white/15 hover:bg-white/25 border-white/20 text-white'
            }`}
          >
            {downloaded ? (
              <Check className="w-4 h-4 shrink-0" />
            ) : (
              <Download className="w-4 h-4 shrink-0" />
            )}
            <span className="hidden sm:inline">
              {downloaded ? 'تم التحميل' : downloading ? 'جاري...' : 'تحميل'}
            </span>
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق العرض المكبر"
            className="w-11 h-11 rounded-full bg-white/15 hover:bg-white/25 border border-white/20 flex items-center justify-center text-white transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Centered Zoomable & Pannable Image Stage */}
      <div
        ref={stageRef}
        onClick={(e) => e.stopPropagation()}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUpOrCancel}
        onPointerCancel={handlePointerUpOrCancel}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        className={`relative flex-1 min-h-0 flex items-center justify-center overflow-hidden my-3 select-none ${
          isZoomed ? 'touch-none' : ''
        }`}
      >
        <div
          className="relative flex items-center justify-center"
          style={{
            transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${scale})`,
            transition: isDragging
              ? 'none'
              : 'transform 200ms cubic-bezier(0.22, 1, 0.36, 1)',
            transformOrigin: 'center center',
          }}
        >
          <img
            ref={imgRef}
            src={imageUrl}
            alt={title}
            draggable={false}
            referrerPolicy="no-referrer"
            onClick={handleImageSingleClick}
            onDoubleClick={handleImageDoubleClick}
            className={`max-w-[92vw] max-h-[70vh] rounded-2xl object-contain ${
              isZoomed
                ? isDragging
                  ? 'cursor-grabbing'
                  : 'cursor-grab'
                : 'cursor-zoom-in'
            }`}
          />

          {heartFlash && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 flex items-center justify-center"
            >
              <Heart className="w-20 h-20 text-rose-500 fill-rose-500 drop-shadow-2xl animate-ping" />
            </div>
          )}
        </div>
      </div>

      {/* Bottom Info & Reaction Bar */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-w-2xl w-full mx-auto rounded-[20px] bg-white/10 backdrop-blur-xl border border-white/15 px-4 py-3 flex items-center justify-between gap-3 text-white"
      >
        <div className="min-w-0 flex-1">
          {body ? (
            <p className="text-xs sm:text-sm text-white/90 line-clamp-2 leading-relaxed">
              {body}
            </p>
          ) : (
            <p className="text-xs text-white/75">
              اسحب للتحريك عند التكبير أو استخدم العجلة وأزرار + / -
            </p>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {onToggleLike && (
            <button
              type="button"
              onClick={() => {
                onToggleLike();
                if (!liked) triggerHeartFlash();
              }}
              aria-label={liked ? 'إلغاء الإعجاب' : 'إعجاب'}
              className={`min-h-[44px] px-3.5 rounded-full border text-xs font-bold flex items-center gap-1.5 transition-all ${
                liked
                  ? 'bg-rose-500 border-rose-400 text-white'
                  : 'bg-white/15 border-white/25 text-white hover:bg-white/25'
              }`}
            >
              <Heart className={`w-4 h-4 ${liked ? 'fill-current' : ''}`} />
              <span className="font-mono-nums">{likesCount}</span>
            </button>
          )}

          {onToggleDislike && (
            <button
              type="button"
              onClick={onToggleDislike}
              aria-label={disliked ? 'إلغاء عدم الإعجاب' : 'عدم إعجاب'}
              className={`min-h-[44px] px-3.5 rounded-full border text-xs font-bold flex items-center gap-1.5 transition-all ${
                disliked
                  ? 'bg-amber-500 border-amber-300 text-slate-950'
                  : 'bg-white/15 border-white/25 text-white hover:bg-white/25'
              }`}
            >
              <ThumbsDown
                className={`w-4 h-4 ${disliked ? 'fill-current' : ''}`}
              />
              <span className="font-mono-nums">{dislikesCount}</span>
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
