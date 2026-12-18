import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BookmarkCheck,
  BookmarkPlus,
  Camera,
  Heart,
  Plus,
} from 'lucide-react';
import { formatRemainingStoryHours } from '../../logic/tacticalRules';
import type { InstantSnap, Member, MemberId, SavedMemory } from '../../types/club';
import { MemberAvatar } from '../common/MemberAvatar';
import { StoryRing } from '../ui/CommsPrimitives';
import { StoryViewer } from './StoryViewer';

function EmptyMomentsIllustration() {
  return (
    <svg
      width="124"
      height="124"
      viewBox="0 0 124 124"
      fill="none"
      aria-hidden="true"
      className="mx-auto"
    >
      <defs>
        <radialGradient id="momentGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#10B981" stopOpacity="0.28" />
          <stop offset="70%" stopColor="#10B981" stopOpacity="0.06" />
          <stop offset="100%" stopColor="#10B981" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="62" cy="62" r="58" fill="url(#momentGlow)" />
      <circle
        cx="62"
        cy="62"
        r="38"
        fill="var(--bg-surface)"
        stroke="var(--accent-primary-border)"
        strokeWidth="1.5"
      />
      <rect
        x="43"
        y="49"
        width="38"
        height="28"
        rx="8"
        stroke="var(--accent-primary)"
        strokeWidth="2.4"
      />
      <path
        d="M52 49l2.4-4.5a3 3 0 0 1 2.65-1.6h9.9a3 3 0 0 1 2.65 1.6L72 49"
        stroke="var(--accent-primary)"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle
        cx="62"
        cy="63"
        r="7.5"
        stroke="var(--accent-primary)"
        strokeWidth="2.4"
      />
      <circle cx="92" cy="34" r="4" fill="var(--gold)" fillOpacity="0.85" />
      <circle cx="32" cy="84" r="2.5" fill="var(--accent-primary)" fillOpacity="0.7" />
    </svg>
  );
}

export interface StoriesViewProps {
  members: Member[];
  activeMember: Member;
  activeSnaps: InstantSnap[];
  savedMemories: SavedMemory[];
  savedSnapIds: Set<string>;
  uploadingProgress?: number;
  isLoading?: boolean;
  onOpenCreate: () => void;
  onOpenMemories: () => void;
  onSaveToMemories: (snapId: string) => void;
  onToggleReaction: (snapId: string) => void;
  onSendReply: (text: string) => void;
}

export function StoriesView({
  members,
  activeMember,
  activeSnaps,
  savedMemories,
  savedSnapIds,
  uploadingProgress,
  isLoading = false,
  onOpenCreate,
  onOpenMemories,
  onSaveToMemories,
  onToggleReaction,
  onSendReply,
}: StoriesViewProps) {
  const storageKey = `elcoach_seen_snaps_${activeMember.id}`;
  const [seenIds, setSeenIds] = useState<string[]>(() => {
    try {
      const raw = window.localStorage.getItem(storageKey);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(seenIds));
    } catch {
      // Ignore storage quota issues
    }
  }, [storageKey, seenIds]);

  const seenSet = useMemo(() => new Set(seenIds), [seenIds]);

  const markSeen = useCallback((snapId: string) => {
    setSeenIds((prev) => (prev.includes(snapId) ? prev : [...prev, snapId]));
  }, []);

  const snapsByMember = useMemo(() => {
    const map = new Map<MemberId, InstantSnap[]>();
    for (const s of activeSnaps) {
      const list = map.get(s.senderId) ?? [];
      list.push(s);
      map.set(s.senderId, list);
    }
    return map;
  }, [activeSnaps]);

  const openMemberStory = (memberId: MemberId) => {
    const firstIdx = activeSnaps.findIndex((s) => s.senderId === memberId);
    if (firstIdx >= 0) {
      setViewerIndex(firstIdx);
    } else if (memberId === activeMember.id) {
      onOpenCreate();
    }
  };

  const ownSnaps = snapsByMember.get(activeMember.id) ?? [];
  const ownRingState: 'unseen' | 'seen' | 'none' =
    ownSnaps.length === 0
      ? 'none'
      : ownSnaps.some((s) => !seenSet.has(s.id))
        ? 'unseen'
        : 'seen';

  const otherMembers = members.filter((m) => m.id !== activeMember.id);

  return (
    <section className="space-y-6 max-w-3xl mx-auto">
      {/* 1. Stories Row: "Your Moment" (+) + Yassin / Yasser / Seifou Circles */}
      <div className="flex items-start gap-4 sm:gap-5 overflow-x-auto no-scrollbar pb-1 pt-1">
        {/* Active Member Circle ("لحظتك") */}
        <div className="flex flex-col items-center gap-1.5 shrink-0 w-[76px]">
          <StoryRing
            state={ownRingState}
            uploadingProgress={uploadingProgress}
            badge={
              <button
                type="button"
                onClick={onOpenCreate}
                aria-label="إضافة لحظة جديدة"
                className="w-6 h-6 rounded-full bg-[var(--accent-primary)] text-[var(--accent-ink)] ring-2 ring-[var(--bg-canvas)] flex items-center justify-center transition-transform active:scale-[0.95]"
              >
                <Plus className="w-3.5 h-3.5" strokeWidth={2.5} />
              </button>
            }
          >
            <button
              type="button"
              onClick={() =>
                ownSnaps.length > 0 ? openMemberStory(activeMember.id) : onOpenCreate()
              }
              aria-label={ownSnaps.length > 0 ? 'عرض لحظتك' : 'إرسال أول لحظة لك'}
              className="rounded-full flex items-center justify-center transition-transform active:scale-[0.96]"
            >
              <MemberAvatar
                name={activeMember.name}
                avatarUrl={activeMember.avatarUrl}
                accentColor={activeMember.accentColor}
                size="lg"
                rounded="full"
              />
            </button>
          </StoryRing>
          <span className="text-xs font-semibold text-[var(--text-primary)] truncate w-full text-center">
            لحظتك
          </span>
        </div>

        {/* Other Members' Story Circles */}
        {otherMembers.map((m) => {
          const list = snapsByMember.get(m.id) ?? [];
          const hasUnseen = list.some((s) => !seenSet.has(s.id));
          const ringState: 'unseen' | 'seen' | 'none' =
            list.length === 0 ? 'none' : hasUnseen ? 'unseen' : 'seen';

          return (
            <button
              key={m.id}
              type="button"
              disabled={list.length === 0}
              onClick={() => openMemberStory(m.id)}
              aria-label={
                list.length > 0
                  ? `عرض لحظات ${m.name} (${list.length})`
                  : `${m.name} لا يملك لحظة نشطة`
              }
              className={`flex flex-col items-center gap-1.5 shrink-0 w-[76px] transition-opacity ${
                list.length === 0 ? 'opacity-55 cursor-default' : 'cursor-pointer'
              }`}
            >
              <StoryRing state={ringState}>
                <MemberAvatar
                  name={m.name}
                  avatarUrl={m.avatarUrl}
                  accentColor={m.accentColor}
                  size="lg"
                  rounded="full"
                />
              </StoryRing>
              <span className="text-xs font-medium text-[var(--text-secondary)] truncate w-full text-center">
                {m.name.split(' ')[0]}
              </span>
            </button>
          );
        })}
      </div>

      {/* 2. Active Moments · 24h Section */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-base sm:text-lg font-bold font-display text-[var(--text-primary)]">
            اللحظات النشطة · 24 ساعة
            <span className="ms-1.5 text-sm font-mono-nums tabular-nums text-[var(--text-muted)]">
              ({activeSnaps.length})
            </span>
          </h2>

          <button
            type="button"
            onClick={onOpenCreate}
            className="min-h-[40px] px-4 rounded-full btn-cta-emerald text-xs font-bold inline-flex items-center gap-1.5 shrink-0 transition-transform active:scale-[0.97]"
          >
            <Plus className="w-4 h-4" strokeWidth={2.2} />
            <span>إرسال لحظة</span>
          </button>
        </div>

        {isLoading ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-3.5" aria-label="جاري تحميل اللحظات">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="aspect-[3/4] rounded-[20px] bg-[var(--bg-surface)] animate-skeleton"
              />
            ))}
          </div>
        ) : activeSnaps.length === 0 ? (
          <div className="rounded-[24px] bg-[var(--bg-surface)] px-6 py-10 text-center space-y-4">
            <EmptyMomentsIllustration />
            <div className="space-y-1 max-w-xs mx-auto">
              <h3 className="text-base font-bold font-display text-[var(--text-primary)]">
                لا توجد لحظات نشطة خلال 24 ساعة
              </h3>
              <p className="text-sm text-[var(--text-muted)]">
                التقط أول لحظة ليراها الثلاثي الآن.
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenCreate}
              className="min-h-[48px] px-6 rounded-full btn-cta-emerald text-sm font-bold inline-flex items-center gap-2 transition-transform active:scale-[0.97]"
            >
              <Camera className="w-4 h-4" strokeWidth={2} />
              <span>إرسال لحظة</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-3.5">
            {activeSnaps.map((snap, idx) => {
              const sender = members.find((m) => m.id === snap.senderId);
              const reacted = snap.reactions.includes(activeMember.id);
              const isSaved = savedSnapIds.has(snap.id);
              const isSeen = seenSet.has(snap.id);

              return (
                <article
                  key={snap.id}
                  className="group relative aspect-[3/4] rounded-[20px] overflow-hidden bg-[var(--call-stage)]"
                >
                  <button
                    type="button"
                    onClick={() => setViewerIndex(idx)}
                    aria-label={`فتح لحظة ${sender?.name ?? ''} — ${snap.caption}`}
                    className="absolute inset-0 w-full h-full cursor-pointer"
                  >
                    <img
                      src={snap.imageUrl}
                      alt={snap.caption}
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.03]"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/15 to-black/35 pointer-events-none" />
                  </button>

                  {/* Top author avatar dot + save button */}
                  <div className="absolute top-2.5 inset-x-2.5 flex items-center justify-between gap-2 pointer-events-none">
                    <div className="inline-flex items-center gap-1.5 min-w-0">
                      {sender && (
                        <span
                          className={`rounded-full p-[1.5px] shrink-0 ${
                            isSeen
                              ? 'bg-white/40'
                              : 'bg-[var(--accent-primary)]'
                          }`}
                        >
                          <MemberAvatar
                            name={sender.name}
                            avatarUrl={sender.avatarUrl}
                            accentColor={sender.accentColor}
                            size="xs"
                            rounded="full"
                          />
                        </span>
                      )}
                      <span className="text-xs font-bold text-white truncate drop-shadow">
                        {sender?.name.split(' ')[0]}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSaveToMemories(snap.id);
                      }}
                      disabled={isSaved}
                      aria-label={isSaved ? 'محفوظة في الذكريات' : 'حفظ في الذكريات'}
                      className={`pointer-events-auto w-9 h-9 rounded-full backdrop-blur-md flex items-center justify-center shrink-0 transition-transform active:scale-[0.95] ${
                        isSaved
                          ? 'bg-[var(--accent-primary)] text-[var(--accent-ink)]'
                          : 'bg-black/45 hover:bg-black/70 text-white'
                      }`}
                    >
                      {isSaved ? (
                        <BookmarkCheck className="w-4 h-4" strokeWidth={2} />
                      ) : (
                        <BookmarkPlus className="w-4 h-4" strokeWidth={1.9} />
                      )}
                    </button>
                  </div>

                  {/* Bottom caption + remaining hours + heart counter */}
                  <div className="pointer-events-none absolute bottom-2.5 inset-x-2.5 space-y-1.5">
                    <p className="text-xs sm:text-sm font-semibold text-white line-clamp-2 leading-[1.4] drop-shadow">
                      {snap.caption}
                    </p>
                    <div className="flex items-center justify-between gap-2 text-[11px] text-white/85">
                      <span className="font-mono-nums tabular-nums truncate">
                        {formatRemainingStoryHours(snap)}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleReaction(snap.id);
                        }}
                        aria-label={`تفاعل على لحظة ${sender?.name ?? ''}`}
                        className={`pointer-events-auto min-h-[28px] px-2 rounded-full backdrop-blur-md inline-flex items-center gap-1 shrink-0 ${
                          reacted
                            ? 'bg-[var(--danger)] text-white'
                            : 'bg-black/45 text-white'
                        }`}
                      >
                        <Heart
                          className={`w-3 h-3 ${reacted ? 'fill-current' : ''}`}
                          strokeWidth={2}
                        />
                        <span className="font-mono-nums tabular-nums">
                          {snap.reactions.length}
                        </span>
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* 3. Permanent Memories Archive (3-Column Grid of Rounded Thumbnails with Date Labels) */}
      <div className="pt-4 border-t border-[var(--border-subtle)] space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <BookmarkCheck className="w-4 h-4 text-[var(--gold)] shrink-0" strokeWidth={2} />
            <h2 className="text-base sm:text-lg font-bold font-display text-[var(--text-primary)] truncate">
              الذكريات
              <span className="ms-1.5 text-sm font-mono-nums tabular-nums text-[var(--text-muted)]">
                ({savedMemories.length})
              </span>
            </h2>
          </div>

          <button
            type="button"
            onClick={onOpenMemories}
            className="min-h-[40px] px-3.5 rounded-full btn-surface-pill text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
          >
            <span>عرض الكل</span>
          </button>
        </div>

        {savedMemories.length === 0 ? (
          <p className="text-sm text-[var(--text-muted)] py-3">
            احفظ لحظاتك المميزة لتبقى هنا للأبد بعد انتهاء الـ 24 ساعة.
          </p>
        ) : (
          <div className="grid grid-cols-3 gap-2">
            {savedMemories.slice(0, 9).map((mem) => (
              <button
                key={mem.id}
                type="button"
                onClick={onOpenMemories}
                aria-label={`فتح ذكرى ${mem.caption}`}
                className="group relative aspect-square rounded-[16px] overflow-hidden bg-[var(--call-stage)] text-start transition-transform active:scale-[0.97]"
              >
                <img
                  src={mem.imageUrl}
                  alt={mem.caption}
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover transition-transform duration-300 ease-out group-hover:scale-[1.04]"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent pointer-events-none" />
                <span className="absolute bottom-2 inset-x-2 text-[11px] font-medium text-white truncate">
                  {mem.createdAt || mem.monthKey}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Full-Screen Story Viewer */}
      <StoryViewer
        open={viewerIndex !== null}
        snaps={activeSnaps}
        initialIndex={viewerIndex ?? 0}
        members={members}
        activeMemberId={activeMember.id}
        savedSnapIds={savedSnapIds}
        onClose={() => setViewerIndex(null)}
        onMarkSeen={markSeen}
        onToggleReaction={onToggleReaction}
        onSaveToMemories={onSaveToMemories}
        onSendReply={onSendReply}
      />
    </section>
  );
}
