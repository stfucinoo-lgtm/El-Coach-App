import { useEffect, useRef, useState } from 'react';
import {
  BookmarkCheck,
  BookmarkPlus,
  Clock,
  Eye,
  Heart,
  MapPin,
  Pause,
  Send,
  X,
} from 'lucide-react';
import { formatRemainingStoryHours } from '../../logic/tacticalRules';
import type { InstantSnap, Member, MemberId } from '../../types/club';
import { MemberAvatar } from '../common/MemberAvatar';
import { ProgressSegments } from '../ui/CommsPrimitives';

const STORY_DURATION_MS = 6000;
const QUICK_EMOJIS = ['🔥', '😂', '👏'];

export interface StoryViewerProps {
  open: boolean;
  snaps: InstantSnap[];
  initialIndex: number;
  members: Member[];
  activeMemberId: MemberId;
  savedSnapIds: Set<string>;
  onClose: () => void;
  onMarkSeen: (snapId: string) => void;
  onToggleReaction: (snapId: string) => void;
  onSaveToMemories: (snapId: string) => void;
  onSendReply: (text: string) => void;
}

export function StoryViewer({
  open,
  snaps,
  initialIndex,
  members,
  activeMemberId,
  savedSnapIds,
  onClose,
  onMarkSeen,
  onToggleReaction,
  onSaveToMemories,
  onSendReply,
}: StoryViewerProps) {
  const [index, setIndex] = useState(initialIndex);
  const [progress, setProgress] = useState(0);
  const [paused, setPaused] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [showViewersSheet, setShowViewersSheet] = useState(false);
  const [feedbackToast, setFeedbackToast] = useState<string | null>(null);
  const [dragOffsetY, setDragOffsetY] = useState(0);

  const elapsedRef = useRef(0);
  const lastTickRef = useRef<number | null>(null);
  const holdTimerRef = useRef<number | null>(null);
  const isHoldingRef = useRef(false);
  const swipeStartYRef = useRef<number | null>(null);
  const swipeStartXRef = useRef<number | null>(null);
  const inputFocusedRef = useRef(false);

  useEffect(() => {
    if (open) {
      const clamped = Math.max(0, Math.min(snaps.length - 1, initialIndex));
      setIndex(clamped);
      setProgress(0);
      elapsedRef.current = 0;
      setPaused(false);
      setReplyText('');
      setShowViewersSheet(false);
      setDragOffsetY(0);
    }
  }, [open, initialIndex, snaps.length]);

  const currentSnap = open ? snaps[index] : undefined;
  const sender = currentSnap
    ? members.find((m) => m.id === currentSnap.senderId)
    : undefined;
  const isOwner = Boolean(currentSnap && currentSnap.senderId === activeMemberId);
  const reacted = Boolean(currentSnap && currentSnap.reactions.includes(activeMemberId));
  const isSaved = Boolean(currentSnap && savedSnapIds.has(currentSnap.id));

  // Mark current story as seen in client UI state
  useEffect(() => {
    if (open && currentSnap) {
      onMarkSeen(currentSnap.id);
    }
  }, [open, currentSnap, onMarkSeen]);

  // Keyboard navigation (Escape, ArrowLeft = next in RTL, ArrowRight = prev in RTL)
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (inputFocusedRef.current) return;
      if (e.key === 'ArrowLeft') goNext();
      if (e.key === 'ArrowRight') goPrev();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  });

  const goNext = () => {
    if (index < snaps.length - 1) {
      setIndex((i) => i + 1);
      elapsedRef.current = 0;
      setProgress(0);
      setShowViewersSheet(false);
    } else {
      onClose();
    }
  };

  const goPrev = () => {
    if (index > 0) {
      setIndex((i) => i - 1);
      elapsedRef.current = 0;
      setProgress(0);
      setShowViewersSheet(false);
    } else {
      elapsedRef.current = 0;
      setProgress(0);
    }
  };

  // Auto-advance timer (pauses cleanly while holding, typing, or viewing sheet)
  useEffect(() => {
    if (!open || !currentSnap || paused || showViewersSheet) {
      lastTickRef.current = null;
      return;
    }

    lastTickRef.current = performance.now();
    const timer = window.setInterval(() => {
      const now = performance.now();
      const dt = lastTickRef.current !== null ? now - lastTickRef.current : 0;
      lastTickRef.current = now;
      elapsedRef.current += dt;
      const ratio = Math.min(1, elapsedRef.current / STORY_DURATION_MS);
      setProgress(ratio);
      if (ratio >= 1) {
        if (index < snaps.length - 1) {
          setIndex((i) => i + 1);
          elapsedRef.current = 0;
          setProgress(0);
          setShowViewersSheet(false);
        } else {
          onClose();
        }
      }
    }, 60);

    return () => window.clearInterval(timer);
  }, [open, currentSnap, paused, showViewersSheet, index, snaps.length, onClose]);

  const showToast = (msg: string) => {
    setFeedbackToast(msg);
    window.setTimeout(() => setFeedbackToast(null), 1600);
  };

  const handleStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    swipeStartYRef.current = e.clientY;
    swipeStartXRef.current = e.clientX;
    isHoldingRef.current = false;
    if (holdTimerRef.current !== null) window.clearTimeout(holdTimerRef.current);
    holdTimerRef.current = window.setTimeout(() => {
      isHoldingRef.current = true;
      setPaused(true);
    }, 180);
  };

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (swipeStartYRef.current === null) return;
    const dy = e.clientY - swipeStartYRef.current;
    if (dy > 8) {
      setDragOffsetY(dy);
    }
  };

  const handleStagePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }

    const startY = swipeStartYRef.current;
    const startX = swipeStartXRef.current;
    swipeStartYRef.current = null;
    swipeStartXRef.current = null;

    if (isHoldingRef.current) {
      isHoldingRef.current = false;
      if (!inputFocusedRef.current) setPaused(false);
      setDragOffsetY(0);
      return;
    }

    if (startY !== null && e.clientY - startY > 90) {
      setDragOffsetY(0);
      onClose();
      return;
    }
    setDragOffsetY(0);

    if (startX !== null && Math.abs(e.clientX - startX) < 16) {
      // Mirrored RTL tap zones: tap RIGHT side (inline-start) = previous, tap LEFT side = next
      const rect = e.currentTarget.getBoundingClientRect();
      const tapX = e.clientX - rect.left;
      if (tapX > rect.width * 0.62) {
        goPrev();
      } else if (tapX < rect.width * 0.38) {
        goNext();
      } else {
        goNext();
      }
    }
  };

  const handleReplySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = replyText.trim();
    if (!trimmed || !currentSnap) return;
    onSendReply(`رد على لحظة «${currentSnap.caption.slice(0, 32)}»: ${trimmed}`);
    setReplyText('');
    showToast('تم إرسال ردك في الدردشة');
    inputFocusedRef.current = false;
    setPaused(false);
  };

  if (!open || !currentSnap) return null;

  const reactedMembers = currentSnap.reactions
    .map((id) => members.find((m) => m.id === id))
    .filter((m): m is Member => Boolean(m));

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`عارض لحظة ${sender?.name ?? ''}`}
      className="fixed inset-0 z-50 flex flex-col bg-[var(--story-overlay)] text-white overflow-hidden select-none"
    >
      <div
        className="relative flex-1 min-h-0 flex flex-col transition-transform duration-150 ease-out"
        style={{
          transform: dragOffsetY > 0 ? `translate3d(0, ${dragOffsetY}px, 0)` : undefined,
        }}
      >
        {/* Full-bleed Story Media Surface with tap zones, press-and-hold, and swipe-down */}
        <div
          onPointerDown={handleStagePointerDown}
          onPointerMove={handleStagePointerMove}
          onPointerUp={handleStagePointerUp}
          onPointerCancel={() => {
            if (holdTimerRef.current !== null) window.clearTimeout(holdTimerRef.current);
            setDragOffsetY(0);
            if (!inputFocusedRef.current) setPaused(false);
          }}
          className="absolute inset-0 bg-[var(--call-stage)] touch-none"
        >
          <img
            key={currentSnap.id}
            src={currentSnap.imageUrl}
            alt={currentSnap.caption}
            draggable={false}
            referrerPolicy="no-referrer"
            className="w-full h-full object-contain sm:object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-black/75 via-transparent to-black/85 pointer-events-none" />
        </div>

        {/* Top Chrome: RTL Segmented Progress Bars + Author Header + Close */}
        <header className="relative z-20 shrink-0 px-3.5 sm:px-5 pt-[max(0.75rem,env(safe-area-inset-top))] space-y-2.5">
          <ProgressSegments
            count={snaps.length}
            activeIndex={index}
            progress={progress}
            onSelect={(idx) => {
              setIndex(idx);
              elapsedRef.current = 0;
              setProgress(0);
            }}
          />

          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              {sender && (
                <MemberAvatar
                  name={sender.name}
                  avatarUrl={sender.avatarUrl}
                  accentColor={sender.accentColor}
                  size="sm"
                  rounded="full"
                />
              )}
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold truncate drop-shadow">
                    {sender?.name ?? currentSnap.senderId}
                  </span>
                  <span className="text-xs text-white/75 shrink-0">
                    {currentSnap.createdAt}
                  </span>
                </div>
                <div className="flex items-center gap-2 text-[11px] text-white/80">
                  <span className="inline-flex items-center gap-1 truncate">
                    <MapPin className="w-3 h-3 text-[var(--accent-primary)] shrink-0" />
                    <span className="truncate">{currentSnap.districtName}</span>
                  </span>
                  <span className="inline-flex items-center gap-1 shrink-0 rounded-full bg-black/45 backdrop-blur-md px-2 py-0.5 font-mono-nums tabular-nums">
                    <Clock className="w-3 h-3" />
                    <span>{formatRemainingStoryHours(currentSnap)}</span>
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {paused && (
                <span className="inline-flex items-center gap-1 rounded-full bg-black/55 backdrop-blur-md px-2.5 py-1 text-[11px] font-semibold text-white/90">
                  <Pause className="w-3 h-3" />
                  <span>متوقف</span>
                </span>
              )}

              <button
                type="button"
                onClick={() => onSaveToMemories(currentSnap.id)}
                disabled={isSaved}
                aria-label={isSaved ? 'محفوظة في الذكريات' : 'حفظ في الذكريات'}
                className={`w-11 h-11 rounded-full backdrop-blur-md flex items-center justify-center transition-transform active:scale-[0.97] ${
                  isSaved
                    ? 'bg-[var(--accent-primary)] text-[var(--accent-ink)]'
                    : 'bg-black/45 hover:bg-black/65 text-white'
                }`}
              >
                {isSaved ? (
                  <BookmarkCheck className="w-5 h-5" strokeWidth={2} />
                ) : (
                  <BookmarkPlus className="w-5 h-5" strokeWidth={1.9} />
                )}
              </button>

              <button
                type="button"
                onClick={onClose}
                aria-label="إغلاق عارض اللحظات"
                className="w-11 h-11 rounded-full bg-black/45 hover:bg-black/65 backdrop-blur-md text-white flex items-center justify-center transition-transform active:scale-[0.97]"
              >
                <X className="w-5 h-5" strokeWidth={1.9} />
              </button>
            </div>
          </div>
        </header>

        {/* Centered Feedback Toast */}
        {feedbackToast && (
          <div className="pointer-events-none relative z-30 mt-auto mb-2 mx-auto rounded-full bg-black/75 backdrop-blur-md px-4 py-1.5 text-xs font-semibold text-white">
            {feedbackToast}
          </div>
        )}

        {/* Bottom Overlay: Caption + Viewers (owner) + Quick Reactions + Reply Pill */}
        <footer className="relative z-20 shrink-0 mt-auto px-4 sm:px-5 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))] space-y-3">
          {currentSnap.caption && (
            <p className="text-sm sm:text-base font-medium text-white leading-[1.55] drop-shadow max-w-xl">
              {currentSnap.caption}
            </p>
          )}

          {/* Owner engagement / viewer list pill */}
          {isOwner && (
            <button
              type="button"
              onClick={() => setShowViewersSheet((prev) => !prev)}
              aria-expanded={showViewersSheet}
              className="min-h-[38px] px-3.5 rounded-full bg-black/55 hover:bg-black/75 backdrop-blur-md text-xs font-semibold text-white inline-flex items-center gap-1.5"
            >
              <Eye className="w-3.5 h-3.5 text-[var(--accent-primary)]" strokeWidth={2} />
              <span>التفاعلات والمشاهدات ({reactedMembers.length})</span>
            </button>
          )}

          {isOwner && showViewersSheet && (
            <div className="rounded-[16px] bg-[var(--call-tile-bg)]/95 border border-white/15 p-3.5 space-y-2 backdrop-blur-md max-w-sm">
              <div className="text-xs font-bold text-white/90">
                تفاعلوا مع لحظتك
              </div>
              {reactedMembers.length === 0 ? (
                <p className="text-xs text-white/60">
                  لا توجد تفاعلات مسجلة بعد.
                </p>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  {reactedMembers.map((rm) => (
                    <div
                      key={rm.id}
                      className="inline-flex items-center gap-2 rounded-full bg-white/10 ps-1 pe-3 py-1 text-xs font-medium"
                    >
                      <MemberAvatar
                        name={rm.name}
                        avatarUrl={rm.avatarUrl}
                        accentColor={rm.accentColor}
                        size="xs"
                        rounded="full"
                      />
                      <span>{rm.name.split(' ')[0]}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Quick Reactions Row */}
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => onToggleReaction(currentSnap.id)}
              aria-pressed={reacted}
              aria-label={reacted ? 'إلغاء الإعجاب باللحظة' : 'إعجاب باللحظة'}
              className={`min-h-[44px] px-4 rounded-full backdrop-blur-md text-xs font-bold inline-flex items-center gap-1.5 shrink-0 transition-all duration-150 active:scale-[0.97] ${
                reacted
                  ? 'bg-[var(--danger)] text-white'
                  : 'bg-white/15 hover:bg-white/25 text-white'
              }`}
            >
              <Heart
                className={`w-4 h-4 ${reacted ? 'fill-current' : ''}`}
                strokeWidth={2}
              />
              <span className="font-mono-nums tabular-nums">
                {currentSnap.reactions.length}
              </span>
            </button>

            {QUICK_EMOJIS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                aria-label={`إرسال رد سريع ${emoji}`}
                onClick={() => {
                  onSendReply(
                    `${emoji} · رد على لحظة «${currentSnap.caption.slice(0, 28)}»`
                  );
                  showToast(`تم إرسال ${emoji}`);
                }}
                className="w-11 h-11 rounded-full bg-white/15 hover:bg-white/25 backdrop-blur-md text-lg flex items-center justify-center shrink-0 transition-transform duration-150 active:scale-[0.97]"
              >
                <span aria-hidden="true">{emoji}</span>
              </button>
            ))}
          </div>

          {/* Reply Pill Input */}
          <form onSubmit={handleReplySubmit} className="flex items-center gap-2">
            <input
              type="text"
              value={replyText}
              onFocus={() => {
                inputFocusedRef.current = true;
                setPaused(true);
              }}
              onBlur={() => {
                inputFocusedRef.current = false;
                setPaused(false);
              }}
              onChange={(e) => setReplyText(e.target.value)}
              aria-label="الرد على اللحظة"
              placeholder="اكتب رداً سريعاً..."
              className="flex-1 min-w-0 min-h-[46px] rounded-full bg-white/12 border border-white/20 focus:border-[var(--accent-primary)] px-4 text-sm text-white placeholder:text-white/65 outline-none backdrop-blur-md"
            />
            <button
              type="submit"
              disabled={!replyText.trim()}
              aria-label="إرسال الرد"
              className="w-12 h-12 rounded-full bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] disabled:opacity-40 text-[var(--accent-ink)] flex items-center justify-center shrink-0 transition-transform active:scale-[0.97]"
            >
              <Send className="w-5 h-5 rtl:-scale-x-100" strokeWidth={2} />
            </button>
          </form>
        </footer>
      </div>
    </div>
  );
}
