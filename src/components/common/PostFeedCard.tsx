import { useEffect, useRef, useState } from 'react';
import { Check, Heart, Maximize2 } from 'lucide-react';
import type { Member, MemberId, PrivatePost } from '../../types/club';
import { MemberAvatar } from './MemberAvatar';

interface PostFeedCardProps {
  post: PrivatePost;
  author?: Member;
  activeMemberId: MemberId;
  onToggleLike: (postId: string) => void;
  onToggleAck: (postId: string) => void;
  onOpenZoom: (post: PrivatePost, author?: Member) => void;
  onOpenAuthorProfile?: (memberId: MemberId) => void;
}

export function PostFeedCard({
  post,
  author,
  activeMemberId,
  onToggleLike,
  onToggleAck,
  onOpenZoom,
  onOpenAuthorProfile,
}: PostFeedCardProps) {
  const [heartBurst, setHeartBurst] = useState(false);
  const singleTapTimerRef = useRef<number | null>(null);
  const lastTouchTapRef = useRef<number>(0);

  const likes = post.likes ?? [];
  const isLiked = likes.includes(activeMemberId);
  const acked = post.acknowledgedBy.includes(activeMemberId);

  useEffect(() => {
    return () => {
      if (singleTapTimerRef.current !== null) {
        window.clearTimeout(singleTapTimerRef.current);
      }
    };
  }, []);

  const triggerLikeWithBurst = () => {
    if (!isLiked) {
      onToggleLike(post.id);
    }
    setHeartBurst(true);
    window.setTimeout(() => setHeartBurst(false), 620);
  };

  const handleImageClick = () => {
    if (singleTapTimerRef.current !== null) {
      window.clearTimeout(singleTapTimerRef.current);
      singleTapTimerRef.current = null;
    }

    const now = Date.now();
    // Touch/fast double-tap safeguard for mobile devices where dblclick may lag
    if (now - lastTouchTapRef.current < 260) {
      lastTouchTapRef.current = 0;
      triggerLikeWithBurst();
      return;
    }
    lastTouchTapRef.current = now;

    singleTapTimerRef.current = window.setTimeout(() => {
      singleTapTimerRef.current = null;
      onOpenZoom(post, author);
    }, 240);
  };

  const handleImageDoubleClick = () => {
    if (singleTapTimerRef.current !== null) {
      window.clearTimeout(singleTapTimerRef.current);
      singleTapTimerRef.current = null;
    }
    lastTouchTapRef.current = 0;
    triggerLikeWithBurst();
  };

  return (
    <article className="clean-card rounded-3xl p-4 sm:p-5 space-y-3.5">
      {/* Author Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          {author && (
            <button
              type="button"
              onClick={() => onOpenAuthorProfile?.(author.id)}
              aria-label={`فتح ملف ${author.name}`}
              className="shrink-0"
            >
              <MemberAvatar
                name={author.name}
                avatarUrl={author.avatarUrl}
                accentColor={author.accentColor}
                size="sm"
                rounded="full"
                presence={author.presence}
              />
            </button>
          )}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              {author && (
                <button
                  type="button"
                  onClick={() => onOpenAuthorProfile?.(author.id)}
                  className="text-xs font-bold text-[var(--text-primary)] hover:text-[var(--accent-primary)] transition-colors"
                >
                  {author.name}
                </button>
              )}
              <span className="text-[11px] text-[var(--text-faint)] font-mono-nums">
                · {post.createdAt}
              </span>
            </div>
            <h3 className="text-base font-bold font-display text-[var(--text-primary)] leading-snug mt-0.5">
              {post.title}
            </h3>
          </div>
        </div>
      </div>

      {/* Body */}
      <p className="text-sm text-[var(--text-secondary)] leading-relaxed whitespace-pre-line">
        {post.body}
      </p>

      {/* Interactive Image (Single-Tap Zoom Lightbox / Double-Tap Like) */}
      {post.imageUrl && (
        <div
          onClick={handleImageClick}
          onDoubleClick={handleImageDoubleClick}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onOpenZoom(post, author);
            }
          }}
          aria-label={`تكبير أو الإعجاب بصورة: ${post.title}`}
          className="group relative aspect-[16/10] sm:aspect-[16/9] rounded-2xl overflow-hidden bg-[var(--bg-surface-soft)] border border-[var(--border-subtle)] cursor-pointer select-none"
        >
          <img
            src={post.imageUrl}
            alt={post.title}
            referrerPolicy="no-referrer"
            draggable={false}
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
          />

          <span className="pointer-events-none absolute top-2.5 left-2.5 w-8 h-8 rounded-full bg-black/45 backdrop-blur-md border border-white/20 text-white flex items-center justify-center opacity-85 group-hover:opacity-100 transition-opacity">
            <Maximize2 className="w-3.5 h-3.5" />
          </span>

          {heartBurst && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/15"
            >
              <Heart className="w-16 h-16 text-rose-500 fill-rose-500 drop-shadow-xl animate-bounce" />
            </div>
          )}
        </div>
      )}

      {/* Footer: Like + Seen Count + Acknowledge */}
      <div className="pt-2.5 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => onToggleLike(post.id)}
            aria-label={isLiked ? 'إلغاء الإعجاب بالمنشور' : 'إعجاب بالمنشور'}
            className={`min-h-[36px] px-3 rounded-full border font-semibold flex items-center gap-1.5 transition-all ${
              isLiked
                ? 'bg-rose-500/12 border-rose-500/35 text-rose-600 dark:text-rose-300'
                : 'btn-surface-pill text-[var(--text-secondary)]'
            }`}
          >
            <Heart className={`w-3.5 h-3.5 ${isLiked ? 'fill-current' : ''}`} />
            <span className="font-mono-nums">{likes.length}</span>
          </button>

          <span className="text-[11px] text-[var(--text-muted)]">
            اطّلع عليها: {post.acknowledgedBy.length} / 3
          </span>
        </div>

        <button
          type="button"
          onClick={() => onToggleAck(post.id)}
          className={`min-h-[36px] px-3.5 rounded-full border font-semibold flex items-center gap-1 transition-colors ${
            acked
              ? 'bg-[var(--accent-primary-soft)] border-[var(--accent-primary-border)] text-[var(--accent-primary)]'
              : 'btn-surface-pill'
          }`}
        >
          {acked && <Check className="w-3.5 h-3.5" />}
          <span>{acked ? 'تم الاطلاع' : 'تأكيد الاطلاع'}</span>
        </button>
      </div>
    </article>
  );
}
