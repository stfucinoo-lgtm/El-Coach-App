import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Heart,
  ImagePlus,
  Maximize2,
  MessageCircle,
  Send,
  ThumbsDown,
  X,
} from 'lucide-react';
import type { Member, MemberId, PostComment, PrivatePost } from '../../types/club';
import { compressPhotoFile } from '../../utils/imageResize';
import { MemberAvatar } from './MemberAvatar';

interface PostFeedCardProps {
  post: PrivatePost;
  author?: Member;
  members?: Member[];
  comments?: PostComment[];
  activeMemberId: MemberId;
  onToggleLike: (postId: string, options?: { fromDoubleTap?: boolean }) => void;
  onToggleDislike?: (postId: string) => void;
  onToggleAck: (postId: string) => void;
  onAddComment?: (postId: string, input: { text: string; imageUrl?: string }) => void;
  onToggleCommentLike?: (commentId: string) => void;
  onToggleCommentDislike?: (commentId: string) => void;
  onOpenZoom: (post: PrivatePost, author?: Member) => void;
  onOpenCommentZoom?: (comment: PostComment, author?: Member) => void;
  onOpenAuthorProfile?: (memberId: MemberId) => void;
}

export function PostFeedCard({
  post,
  author,
  members = [],
  comments = [],
  activeMemberId,
  onToggleLike,
  onToggleDislike,
  onToggleAck,
  onAddComment,
  onToggleCommentLike,
  onToggleCommentDislike,
  onOpenZoom,
  onOpenCommentZoom,
  onOpenAuthorProfile,
}: PostFeedCardProps) {
  const [heartBurst, setHeartBurst] = useState(false);
  const [showAllComments, setShowAllComments] = useState(false);
  const [commentText, setCommentText] = useState('');
  const [commentImage, setCommentImage] = useState('');
  const [commentUploading, setCommentUploading] = useState(false);
  const [commentUploadError, setCommentUploadError] = useState<string | null>(null);

  const singleTapTimerRef = useRef<number | null>(null);
  const lastTouchTapRef = useRef<number>(0);
  const commentInputRef = useRef<HTMLInputElement | null>(null);

  const likes = post.likes ?? [];
  const dislikes = post.dislikes ?? [];
  const isLiked = likes.includes(activeMemberId);
  const isDisliked = dislikes.includes(activeMemberId);
  const acked = post.acknowledgedBy.includes(activeMemberId);

  const sortedComments = [...comments].sort(
    (a, b) => (a.createdAtMs ?? 0) - (b.createdAtMs ?? 0) || a.id.localeCompare(b.id)
  );
  const hiddenCommentsCount =
    !showAllComments && sortedComments.length > 2 ? sortedComments.length - 2 : 0;
  const visibleComments =
    hiddenCommentsCount > 0 ? sortedComments.slice(-2) : sortedComments;

  useEffect(() => {
    return () => {
      if (singleTapTimerRef.current !== null) {
        window.clearTimeout(singleTapTimerRef.current);
      }
    };
  }, []);

  const triggerLikeWithBurst = () => {
    onToggleLike(post.id, { fromDoubleTap: true });
    setHeartBurst(true);
    window.setTimeout(() => setHeartBurst(false), 620);
  };

  const handleImageClick = () => {
    if (singleTapTimerRef.current !== null) {
      window.clearTimeout(singleTapTimerRef.current);
      singleTapTimerRef.current = null;
    }

    const now = Date.now();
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

  const handleCommentFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setCommentUploadError(null);
    setCommentUploading(true);
    try {
      const compressed = await compressPhotoFile(file, 800);
      setCommentImage(compressed);
    } catch (err) {
      setCommentUploadError(
        err instanceof Error ? err.message : 'تعذر قراءة الصورة المختارة.'
      );
    } finally {
      setCommentUploading(false);
    }
  };

  const handleSubmitComment = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onAddComment || commentUploading) return;
    const cleanText = commentText.trim();
    if (!cleanText && !commentImage) return;
    onAddComment(post.id, {
      text: cleanText,
      imageUrl: commentImage || undefined,
    });
    setCommentText('');
    setCommentImage('');
    setCommentUploadError(null);
    setShowAllComments(true);
  };

  const canSubmitComment = Boolean(commentText.trim() || commentImage) && !commentUploading;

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

      {/* Footer: Like + Dislike + Comments Count + Seen Count + Acknowledge */}
      <div className="pt-2.5 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-2">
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

          {onToggleDislike && (
            <button
              type="button"
              onClick={() => onToggleDislike(post.id)}
              aria-label={isDisliked ? 'إلغاء عدم الإعجاب بالمنشور' : 'عدم إعجاب بالمنشور'}
              className={`min-h-[36px] px-3 rounded-full border font-semibold flex items-center gap-1.5 transition-all ${
                isDisliked
                  ? 'bg-amber-500/15 border-amber-500/40 text-amber-700 dark:text-amber-300'
                  : 'btn-surface-pill text-[var(--text-secondary)]'
              }`}
            >
              <ThumbsDown className={`w-3.5 h-3.5 ${isDisliked ? 'fill-current' : ''}`} />
              <span className="font-mono-nums">{dislikes.length}</span>
            </button>
          )}

          {onAddComment && (
            <button
              type="button"
              onClick={() => {
                setShowAllComments(true);
                commentInputRef.current?.focus();
              }}
              aria-label={`التعليقات على المنشور (${sortedComments.length})`}
              className="min-h-[36px] px-3 rounded-full border btn-surface-pill text-[var(--text-secondary)] font-semibold flex items-center gap-1.5"
            >
              <MessageCircle className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
              <span className="font-mono-nums">{sortedComments.length}</span>
            </button>
          )}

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

      {/* Comments Section (Text + Optional Image + Like/Dislike on each Comment) */}
      {(sortedComments.length > 0 || onAddComment) && (
        <div className="pt-2.5 border-t border-[var(--border-subtle)] space-y-2.5">
          {hiddenCommentsCount > 0 && (
            <button
              type="button"
              onClick={() => setShowAllComments(true)}
              className="text-[11px] font-semibold text-[var(--accent-primary)] hover:underline"
            >
              عرض كل التعليقات ({sortedComments.length})
            </button>
          )}

          {visibleComments.length > 0 && (
            <div className="space-y-2">
              {visibleComments.map((comment) => {
                const cAuthor = members.find((m) => m.id === comment.authorId);
                const cLikes = comment.likes ?? [];
                const cDislikes = comment.dislikes ?? [];
                const cLiked = cLikes.includes(activeMemberId);
                const cDisliked = cDislikes.includes(activeMemberId);

                return (
                  <div
                    key={comment.id}
                    className="rounded-2xl bg-[var(--bg-surface-soft)] border border-[var(--border-subtle)] p-2.5 sm:p-3 flex items-start gap-2.5"
                  >
                    {cAuthor && (
                      <button
                        type="button"
                        onClick={() => onOpenAuthorProfile?.(cAuthor.id)}
                        aria-label={`ملف ${cAuthor.name}`}
                        className="shrink-0 mt-0.5"
                      >
                        <MemberAvatar
                          name={cAuthor.name}
                          avatarUrl={cAuthor.avatarUrl}
                          accentColor={cAuthor.accentColor}
                          size="sm"
                          rounded="full"
                          presence={cAuthor.presence}
                        />
                      </button>
                    )}

                    <div className="flex-1 min-w-0 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <button
                            type="button"
                            onClick={() => cAuthor && onOpenAuthorProfile?.(cAuthor.id)}
                            className="text-xs font-bold text-[var(--text-primary)] hover:text-[var(--accent-primary)] truncate"
                          >
                            {cAuthor?.name ?? comment.authorId}
                          </button>
                          <span className="text-[10px] text-[var(--text-faint)] font-mono-nums shrink-0">
                            · {comment.createdAt}
                          </span>
                        </div>
                      </div>

                      {comment.text && (
                        <p className="text-xs sm:text-[13px] text-[var(--text-secondary)] leading-relaxed whitespace-pre-line break-words">
                          {comment.text}
                        </p>
                      )}

                      {comment.imageUrl && (
                        <button
                          type="button"
                          onClick={() => {
                            if (onOpenCommentZoom) {
                              onOpenCommentZoom(comment, cAuthor);
                            }
                          }}
                          aria-label={`تكبير صورة تعليق ${cAuthor?.name ?? ''}`}
                          className="block rounded-xl overflow-hidden border border-[var(--border-subtle)] bg-[var(--bg-surface)] max-w-[220px] group"
                        >
                          <img
                            src={comment.imageUrl}
                            alt={comment.text || `صورة تعليق ${cAuthor?.name ?? ''}`}
                            referrerPolicy="no-referrer"
                            className="max-h-44 w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                          />
                        </button>
                      )}

                      {(onToggleCommentLike || onToggleCommentDislike) && (
                        <div className="flex items-center gap-1.5 pt-0.5">
                          {onToggleCommentLike && (
                            <button
                              type="button"
                              onClick={() => onToggleCommentLike(comment.id)}
                              aria-label={
                                cLiked ? 'إلغاء الإعجاب بالتعليق' : 'إعجاب بالتعليق'
                              }
                              className={`min-h-[28px] px-2.5 rounded-full border text-[11px] font-semibold flex items-center gap-1 transition-all ${
                                cLiked
                                  ? 'bg-rose-500/12 border-rose-500/35 text-rose-600 dark:text-rose-300'
                                  : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                              }`}
                            >
                              <Heart
                                className={`w-3 h-3 ${cLiked ? 'fill-current' : ''}`}
                              />
                              <span className="font-mono-nums">{cLikes.length}</span>
                            </button>
                          )}

                          {onToggleCommentDislike && (
                            <button
                              type="button"
                              onClick={() => onToggleCommentDislike(comment.id)}
                              aria-label={
                                cDisliked
                                  ? 'إلغاء عدم الإعجاب بالتعليق'
                                  : 'عدم إعجاب بالتعليق'
                              }
                              className={`min-h-[28px] px-2.5 rounded-full border text-[11px] font-semibold flex items-center gap-1 transition-all ${
                                cDisliked
                                  ? 'bg-amber-500/15 border-amber-500/40 text-amber-700 dark:text-amber-300'
                                  : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                              }`}
                            >
                              <ThumbsDown
                                className={`w-3 h-3 ${cDisliked ? 'fill-current' : ''}`}
                              />
                              <span className="font-mono-nums">{cDislikes.length}</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {onAddComment && (
            <form onSubmit={handleSubmitComment} className="space-y-2">
              {commentImage && (
                <div className="relative inline-block rounded-xl overflow-hidden border border-[var(--border-subtle)] bg-[var(--bg-surface-soft)]">
                  <img
                    src={commentImage}
                    alt="معاينة صورة التعليق"
                    referrerPolicy="no-referrer"
                    className="h-24 w-auto max-w-[200px] object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      setCommentImage('');
                      setCommentUploadError(null);
                    }}
                    aria-label="إزالة صورة التعليق"
                    className="absolute top-1 left-1 w-6 h-6 rounded-full bg-black/65 text-white flex items-center justify-center hover:bg-black/80"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {commentUploadError && (
                <div
                  role="alert"
                  className="flex items-center gap-1.5 rounded-xl bg-rose-500/10 border border-rose-500/35 px-3 py-1.5 text-[11px] text-rose-700 dark:text-rose-300"
                >
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{commentUploadError}</span>
                </div>
              )}

              <div className="flex items-center gap-1.5 rounded-2xl bg-[var(--bg-input)] border border-[var(--border-subtle)] focus-within:border-[var(--accent-primary)] px-2.5 py-1.5">
                <input
                  ref={commentInputRef}
                  type="text"
                  maxLength={800}
                  aria-label="اكتب تعليقاً على المنشور"
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  placeholder="اكتب تعليقاً أو أرفق صورة..."
                  className="flex-1 min-w-0 bg-transparent text-xs sm:text-sm text-[var(--text-primary)] placeholder:text-[var(--text-faint)] outline-none px-1.5 py-1"
                />

                <label
                  title="إرفاق صورة للتعليق"
                  className="w-8 h-8 rounded-full btn-surface-pill flex items-center justify-center cursor-pointer shrink-0"
                >
                  <ImagePlus className="w-4 h-4 text-[var(--accent-primary)]" />
                  <span className="sr-only">إرفاق صورة في التعليق</span>
                  <input
                    type="file"
                    accept="image/*"
                    aria-label="رفع صورة للتعليق"
                    disabled={commentUploading}
                    onChange={handleCommentFileUpload}
                    className="sr-only"
                  />
                </label>

                <button
                  type="submit"
                  disabled={!canSubmitComment}
                  aria-label="إرسال التعليق"
                  className="w-8 h-8 rounded-full btn-cta-emerald disabled:opacity-40 flex items-center justify-center shrink-0"
                >
                  <Send className="w-3.5 h-3.5" />
                </button>
              </div>
            </form>
          )}
        </div>
      )}
    </article>
  );
}
