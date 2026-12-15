import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  BookmarkCheck,
  BookmarkPlus,
  Camera,
  ChevronLeft,
  ChevronRight,
  Clock,
  Heart,
  Plus,
  X,
} from 'lucide-react';
import { formatRemainingStoryHours } from '../../logic/tacticalRules';
import { useClub } from '../../store/ClubContext';
import type { InstantSnap, Member, MemberId } from '../../types/club';
import { MemberAvatar } from './MemberAvatar';

interface StoryViewerModalProps {
  open: boolean;
  onClose: () => void;
  member: Member | null;
  activeMemberId: MemberId;
  stories: InstantSnap[];
  onToggleReaction: (snapId: string) => void;
  savedSnapIds?: Set<string>;
  onSaveToMemory?: (snap: InstantSnap) => void;
  onAddStory?: () => void;
}

export function StoryViewerModal({
  open,
  onClose,
  member,
  activeMemberId,
  stories,
  onToggleReaction,
  savedSnapIds,
  onSaveToMemory,
  onAddStory,
}: StoryViewerModalProps) {
  const { resolveOriginalImage } = useClub();
  const [index, setIndex] = useState(0);
  const [resolvedUrl, setResolvedUrl] = useState<string>('');

  useEffect(() => {
    setIndex(0);
  }, [member?.id, open]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowLeft')
        setIndex((i) => Math.min(stories.length - 1, i + 1));
      if (e.key === 'ArrowRight') setIndex((i) => Math.max(0, i - 1));
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, stories.length, onClose]);

  const safeIdx = Math.min(index, Math.max(0, stories.length - 1));
  const current = stories[safeIdx];

  useEffect(() => {
    if (!open || !current) {
      setResolvedUrl('');
      return;
    }
    setResolvedUrl(current.imageUrl);
    if (!current.mediaId) return;
    let cancelled = false;
    void resolveOriginalImage(current.mediaId, current.imageUrl).then((best) => {
      if (!cancelled && best) setResolvedUrl(best);
    });
    return () => {
      cancelled = true;
    };
  }, [open, current, resolveOriginalImage]);

  if (!open || !member || typeof document === 'undefined') return null;

  const isSelf = member.id === activeMemberId;
  const isSaved = current ? Boolean(savedSnapIds?.has(current.id)) : false;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`قصة ${member.name}`}
      onClick={onClose}
      className="fixed inset-0 z-[95] bg-black/92 backdrop-blur-md flex items-center justify-center p-2 sm:p-6"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-md h-[86dvh] max-h-[760px] rounded-[28px] overflow-hidden bg-[#0B0E14] border border-white/15 shadow-2xl flex flex-col justify-between"
      >
        {current ? (
          <>
            <img
              src={resolvedUrl || current.imageUrl}
              alt={current.caption}
              referrerPolicy="no-referrer"
              className="absolute inset-0 w-full h-full object-cover"
            />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/88 via-black/15 to-black/75" />

            {/* Top Progress + Author */}
            <div className="relative z-10 p-4 space-y-3">
              <div className="flex items-center gap-1.5">
                {stories.map((st, idx) => (
                  <div
                    key={st.id}
                    className="flex-1 h-1 rounded-full bg-white/25 overflow-hidden"
                  >
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        idx <= safeIdx ? 'bg-white w-full' : 'w-0'
                      }`}
                    />
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-between gap-2 text-white">
                <div className="flex items-center gap-2.5 min-w-0">
                  <MemberAvatar
                    name={member.name}
                    avatarUrl={member.avatarUrl}
                    accentColor={member.accentColor}
                    size="sm"
                    rounded="full"
                    presence={member.presence}
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-bold truncate">
                      {member.name}
                    </div>
                    <div className="flex items-center gap-1.5 text-xs text-white/80 font-mono-nums">
                      <Clock className="w-3.5 h-3.5 shrink-0" />
                      <span>{formatRemainingStoryHours(current)}</span>
                      <span>· {current.districtName}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {isSelf && onAddStory && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onAddStory();
                      }}
                      className="min-h-[44px] px-3.5 rounded-full bg-emerald-500 text-slate-950 text-xs font-bold flex items-center gap-1"
                    >
                      <Plus className="w-4 h-4" />
                      <span>جديد</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="إغلاق القصة"
                    className="w-11 h-11 rounded-full bg-black/50 border border-white/20 text-white flex items-center justify-center"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* Tap Navigation Prev / Next Controls */}
            {stories.length > 1 && (
              <div className="relative z-10 flex items-center justify-between px-3">
                <button
                  type="button"
                  onClick={() => setIndex((i) => Math.max(0, i - 1))}
                  disabled={safeIdx === 0}
                  aria-label="القصة السابقة"
                  className="w-11 h-11 rounded-full bg-black/50 border border-white/20 text-white disabled:opacity-30 flex items-center justify-center"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setIndex((i) => Math.min(stories.length - 1, i + 1))
                  }
                  disabled={safeIdx === stories.length - 1}
                  aria-label="القصة التالية"
                  className="w-11 h-11 rounded-full bg-black/50 border border-white/20 text-white disabled:opacity-30 flex items-center justify-center"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
              </div>
            )}

            {/* Bottom Caption + Save to Memories + Reaction */}
            <div className="relative z-10 p-4 flex items-end justify-between gap-2.5 text-white">
              <div className="min-w-0 flex-1 space-y-1">
                <p className="text-sm font-semibold leading-relaxed">
                  {current.caption}
                </p>
                <span className="block text-xs text-white/75 font-mono-nums">
                  {current.createdAt}
                </span>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {onSaveToMemory && (
                  <button
                    type="button"
                    onClick={() => onSaveToMemory(current)}
                    disabled={isSaved}
                    aria-label={
                      isSaved ? 'محفوظة في الذكريات' : 'حفظ في الذكريات الدائمة'
                    }
                    className={`min-h-[44px] px-3 rounded-full backdrop-blur-md border text-xs font-bold flex items-center gap-1.5 transition-colors ${
                      isSaved
                        ? 'bg-emerald-500/90 border-emerald-300 text-slate-950'
                        : 'bg-black/55 border-white/25 text-white hover:bg-black/75'
                    }`}
                  >
                    {isSaved ? (
                      <BookmarkCheck className="w-4 h-4 shrink-0" />
                    ) : (
                      <BookmarkPlus className="w-4 h-4 shrink-0" />
                    )}
                    <span>{isSaved ? 'محفوظة' : 'حفظ في الذكريات'}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => onToggleReaction(current.id)}
                  aria-label="إعجاب باللحظة الفورية"
                  className={`min-h-[44px] px-3.5 rounded-full backdrop-blur-md border text-xs font-bold flex items-center gap-1.5 shrink-0 ${
                    current.reactions.includes(activeMemberId)
                      ? 'bg-rose-500 border-rose-300 text-white'
                      : 'bg-black/50 border-white/25 text-white hover:bg-black/70'
                  }`}
                >
                  <Heart
                    className={`w-4 h-4 ${
                      current.reactions.includes(activeMemberId)
                        ? 'fill-current'
                        : ''
                    }`}
                  />
                  <span className="font-mono-nums">
                    {current.reactions.length}
                  </span>
                </button>
              </div>
            </div>
          </>
        ) : (
          <div className="relative flex-1 flex flex-col items-center justify-center text-center p-6 space-y-4 text-white">
            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق القصة"
              className="absolute top-4 left-4 w-11 h-11 rounded-full bg-white/15 border border-white/20 text-white flex items-center justify-center hover:bg-white/25"
            >
              <X className="w-4 h-4" />
            </button>
            <div className="w-16 h-16 rounded-full bg-white/10 border border-white/20 flex items-center justify-center">
              <Camera className="w-7 h-7 text-emerald-400" />
            </div>
            <div className="space-y-1">
              <h3 className="text-base font-bold font-display">
                لا توجد لحظة فورية لـ {member.name.split(' ')[0]}
              </h3>
              <p className="text-xs text-white/75 leading-relaxed">
                تختفي اللحظات الفورية تلقائياً بعد 24 ساعة من نشرها.
              </p>
            </div>
            <div className="flex items-center gap-2 pt-2">
              {isSelf && onAddStory && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onAddStory();
                  }}
                  className="min-h-[44px] px-5 rounded-full btn-cta-emerald text-xs font-bold flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4" />
                  <span>إضافة لحظة (24 ساعة)</span>
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] px-4 rounded-full bg-white/15 border border-white/20 text-xs font-semibold"
              >
                إغلاق
              </button>
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}
