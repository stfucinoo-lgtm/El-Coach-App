import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Heart, ThumbsDown, X, ZoomIn, ZoomOut } from 'lucide-react';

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
  const [zoomed, setZoomed] = useState(false);
  const [heartFlash, setHeartFlash] = useState(false);
  const clickTimerRef = useRef<number | null>(null);
  const lastTouchTapRef = useRef<number>(0);

  useEffect(() => {
    if (!open) {
      setZoomed(false);
      setHeartFlash(false);
      return;
    }
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('keydown', handleKey);
      if (clickTimerRef.current !== null) {
        window.clearTimeout(clickTimerRef.current);
      }
    };
  }, [open, onClose]);

  if (!open || typeof document === 'undefined') return null;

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
      setZoomed((z) => !z);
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
        className="flex items-center justify-between gap-3 text-white z-10"
      >
        <div className="min-w-0">
          <h3 className="text-sm sm:text-base font-bold font-display truncate">
            {title}
          </h3>
          {subtitle && (
            <p className="text-xs text-white/75 truncate">{subtitle}</p>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setZoomed((z) => !z)}
            aria-label={zoomed ? 'تصغير الصورة' : 'تكبير الصورة'}
            className="w-11 h-11 rounded-full bg-white/15 hover:bg-white/25 border border-white/20 flex items-center justify-center text-white transition-colors"
          >
            {zoomed ? (
              <ZoomOut className="w-4 h-4" />
            ) : (
              <ZoomIn className="w-4 h-4" />
            )}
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

      {/* Centered Zoomable Image Stage */}
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative flex-1 min-h-0 flex items-center justify-center overflow-auto my-3 select-none"
      >
        <div className="relative flex items-center justify-center">
          <img
            src={imageUrl}
            alt={title}
            referrerPolicy="no-referrer"
            onClick={handleImageSingleClick}
            onDoubleClick={handleImageDoubleClick}
            className={`max-w-full max-h-[72vh] rounded-2xl object-contain transition-transform duration-300 cursor-zoom-in ${
              zoomed ? 'scale-150 cursor-zoom-out' : 'scale-100'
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
              اضغط مرتين على الصورة للإعجاب أو مرة واحدة للتكبير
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
