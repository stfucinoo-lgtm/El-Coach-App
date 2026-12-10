import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Download,
  Heart,
  ImagePlus,
  Maximize2,
  MessageCircle,
  Send,
  ThumbsDown,
  X,
} from 'lucide-react';
import type { Member, MemberId, PostComment, PrivatePost } from '../../types/club';
import { downloadImageFile } from '../../utils/imageMedia';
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
  const [imageDownloaded, setImageDownloaded] = useState(false);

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
    <article className="clean-card rounded-[20px] p-4 sm:p-5 space-y-3.5">
      {/* Author Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          {author && (
            <button
              type="button"
              onClick={() => onOpenAuthorProfile?.(author.id)}
              aria-label={`فتح ملف ${author.name}`}
              className="shrink-0 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-full"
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
                  className="text-sm font-semibold text-[var(--text-primary)] hover:text-[var(--accent-primary)] transition-colors"
                >
                  {author.name}
                </button>
              )}
              <span className="text-xs text-[var(--text-faint)] font-mono-nums">
                · {post.createdAt}
              </span>
            </div>
            <h3 className="text-base sm:text-[17px] font-bold font-display text-[var(--text-primary)] leading-snug mt-0.5">
              {post.title}
            </h3>
          </div>
        </div>
      </div>

      {/* Body */}
      <p className="text-[15px] text-[var(--text-secondary)] leading-[1.7] whitespace-pre-line">
        {post.body}
      </p>

      {/* Interactive Media (16:10 explicit dimensions for zero CLS) */}
      {post.imageUrl && (
        <div className="group relative aspect-[16/10] rounded-[14px] overflow-hidden bg-[var(--bg-surface-soft)] border border-[var(--border-subtle)] select-none">
          <button
            type="button"
            onClick={handleImageClick}
            onDoubleClick={handleImageDoubleClick}
            aria-label={`تكبير أو الإعجاب بصورة: ${post.title}`}
            className="block w-full h-full cursor-zoom-in"
          >
            <img
              src={post.imageUrl}
              alt={post.title}
              width={800}
              height={500}
              loading="lazy"
              decoding="async"
              referrerPolicy="no-referrer"
              draggable={false}
              className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
            />

            {heartBurst && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/15"
              >
                <Heart className="w-16 h-16 text-rose-500 fill-rose-500 drop-shadow-xl animate-bounce" />
              </div>
            )}
          </button>

          <div className="absolute top-2.5 left-2.5 z-10 flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onOpenZoom(post, author)}
              aria-label={`تكبير صورة: ${post.title}`}
              title="تكبير الصورة"
              className="w-9 h-9 rounded-full bg-black/55 hover:bg-black/75 backdrop-blur-md border border-white/20 text-white flex items-center justify-center transition-colors"
            >
              <Maximize2 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                if (!post.imageUrl) return;
                void downloadImageFile(post.imageUrl, post.title).then(() => {
                  setImageDownloaded(true);
                  window.setTimeout(() => setImageDownloaded(false), 2000);
                });
              }}
              aria-label={`تحميل صورة: ${post.title}`}
              title="تحميل الصورة"
              className={`w-9 h-9 rounded-full backdrop-blur-md border flex items-center justify-center transition-colors ${
                imageDownloaded
                  ? 'bg-emerald-500 border-emerald-300 text-slate-950'
                  : 'bg-black/55 hover:bg-black/75 border-white/20 text-white'
              }`}
            >
              {imageDownloaded ? (
                <Check className="w-4 h-4" />
              ) : (
                <Download className="w-4 h-4" />
              )}
            </button>
          </div>
        </div>
      )}

      {/* Clean Single-Color-Budget Reaction Bar */}
      <div className="pt-2.5 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => onToggleLike(post.id)}
            aria-pressed={isLiked}
            aria-label={isLiked ? 'إلغاء الإعجاب بالمنشور' : 'إعجاب بالمنشور'}
            className={`min-h-[44px] lg:min-h-[36px] px-3 rounded-full border font-semibold flex items-center gap-1.5 transition-all ${
              isLiked
                ? 'bg-[var(--danger-soft)] border-[var(--danger-border)] text-[var(--danger)]'
                : 'btn-surface-pill text-[var(--text-secondary)]'
            }`}
          >
            <Heart className={`w-4 h-4 ${isLiked ? 'fill-current' : ''}`} />
            <span className="font-mono-nums">{likes.length}</span>
          </button>

          {onToggleDislike && (
            <button
              type="button"
              onClick={() => onToggleDislike(post.id)}
              aria-pressed={isDisliked}
              aria-label={
                isDisliked ? 'إلغاء عدم الإعجاب بالمنشور' : 'عدم إعجاب بالمنشور'
              }
              className={`min-h-[44px] lg:min-h-[36px] px-3 rounded-full border font-semibold flex items-center gap-1.5 transition-all ${
                isDisliked
                  ? 'bg-[var(--warning-soft)] border-[var(--warning-border)] text-[var(--warning)]'
                  : 'btn-surface-pill text-[var(--text-secondary)]'
              }`}
            >
              <ThumbsDown className={`w-4 h-4 ${isDisliked ? 'fill-current' : ''}`} />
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
              className="min-h-[44px] lg:min-h-[36px] px-3 rounded-full border btn-surface-pill text-[var(--text-secondary)] font-semibold flex items-center gap-1.5"
            >
              <MessageCircle className="w-4 h-4" />
              <span className="font-mono-nums">{sortedComments.length}</span>
            </button>
          )}

          <span className="text-xs text-[var(--text-muted)] px-1 font-mono-nums">
            اطّلع: {post.acknowledgedBy.length}/3
          </span>
        </div>

        <button
          type="button"
          onClick={() => onToggleAck(post.id)}
          aria-pressed={acked}
          className={`min-h-[44px] lg:min-h-[36px] px-3.5 rounded-full border font-semibold flex items-center gap-1.5 transition-colors ${
            acked
              ? 'bg-[var(--success-soft)] border-[var(--success-border)] text-[var(--success)]'
              : 'btn-surface-pill text-[var(--text-secondary)]'
          }`}
        >
          {acked && <Check className="w-4 h-4" />}
          <span>{acked ? 'تم الاطلاع' : 'تأكيد الاطلاع'}</span>
        </button>
      </div>

      {/* Hairline-Divided Comments (No Cards-Inside-Cards) */}
      {(sortedComments.length > 0 || onAddComment) && (
        <div className="pt-2.5 border-t border-[var(--border-subtle)] space-y-2">
          {hiddenCommentsCount > 0 && (
            <button
              type="button"
              onClick={() => setShowAllComments(true)}
              className="min-h-[36px] text-xs font-semibold text-[var(--accent-primary)] hover:underline"
            >
              عرض كل التعليقات ({sortedComments.length})
            </button>
          )}

          {visibleComments.length > 0 && (
            <div className="divide-y divide-[var(--border-subtle)]">
              {visibleComments.map((comment) => {
                const cAuthor = members.find((m) => m.id === comment.authorId);
                const cLikes = comment.likes ?? [];
                const cDislikes = comment.dislikes ?? [];
                const cLiked = cLikes.includes(activeMemberId);
                const cDisliked = cDislikes.includes(activeMemberId);

                return (
                  <div
                    key={comment.id}
                    className="py-2.5 first:pt-1 last:pb-1 flex items-start gap-2.5"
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
                      <div className="flex items-center gap-1.5 min-w-0">
                        <button
                          type="button"
                          onClick={() => cAuthor && onOpenAuthorProfile?.(cAuthor.id)}
                          className="text-xs font-bold text-[var(--text-primary)] hover:text-[var(--accent-primary)] truncate"
                        >
                          {cAuthor?.name ?? comment.authorId}
                        </button>
                        <span className="text-xs text-[var(--text-faint)] font-mono-nums shrink-0">
                          · {comment.createdAt}
                        </span>
                      </div>

                      {comment.text && (
                        <p className="text-[13px] text-[var(--text-secondary)] leading-relaxed whitespace-pre-line break-words">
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
                          className="block rounded-[12px] overflow-hidden border border-[var(--border-subtle)] bg-[var(--bg-surface-soft)] max-w-[220px] group"
                        >
                          <img
                            src={comment.imageUrl}
                            alt={comment.text || `صورة تعليق ${cAuthor?.name ?? ''}`}
                            loading="lazy"
                            decoding="async"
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
                              aria-pressed={cLiked}
                              aria-label={
                                cLiked ? 'إلغاء الإعجاب بالتعليق' : 'إعجاب بالتعليق'
                              }
                              className={`min-h-[36px] px-2.5 rounded-full border text-xs font-semibold flex items-center gap-1 transition-all ${
                                cLiked
                                  ? 'bg-[var(--danger-soft)] border-[var(--danger-border)] text-[var(--danger)]'
                                  : 'bg-[var(--bg-surface-soft)] border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                              }`}
                            >
                              <Heart className={`w-3.5 h-3.5 ${cLiked ? 'fill-current' : ''}`} />
                              <span className="font-mono-nums">{cLikes.length}</span>
                            </button>
                          )}

                          {onToggleCommentDislike && (
                            <button
                              type="button"
                              onClick={() => onToggleCommentDislike(comment.id)}
                              aria-pressed={cDisliked}
                              aria-label={
                                cDisliked
                                  ? 'إلغاء عدم الإعجاب بالتعليق'
                                  : 'عدم إعجاب بالتعليق'
                              }
                              className={`min-h-[36px] px-2.5 rounded-full border text-xs font-semibold flex items-center gap-1 transition-all ${
                                cDisliked
                                  ? 'bg-[var(--warning-soft)] border-[var(--warning-border)] text-[var(--warning)]'
                                  : 'bg-[var(--bg-surface-soft)] border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                              }`}
                            >
                              <ThumbsDown
                                className={`w-3.5 h-3.5 ${cDisliked ? 'fill-current' : ''}`}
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
            <form onSubmit={handleSubmitComment} className="space-y-2 pt-1">
              {commentImage && (
                <div className="relative inline-block rounded-[12px] overflow-hidden border border-[var(--border-subtle)] bg-[var(--bg-surface-soft)]">
                  <img
                    src={commentImage}
                    alt="معاينة صورة التعليق"
                    decoding="async"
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
                    className="absolute top-1 left-1 w-7 h-7 rounded-full bg-black/65 text-white flex items-center justify-center hover:bg-black/80"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {commentUploadError && (
                <div
                  role="alert"
                  className="flex items-center gap-1.5 rounded-[12px] bg-[var(--danger-soft)] border border-[var(--danger-border)] px-3 py-1.5 text-xs text-[var(--danger)]"
                >
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{commentUploadError}</span>
                </div>
              )}

              <div className="flex items-center gap-1.5 rounded-full bg-[var(--bg-input)] border border-[var(--border-subtle)] focus-within:border-[var(--accent-primary)] px-3 py-1">
                <input
                  ref={commentInputRef}
                  type="text"
                  maxLength={800}
                  aria-label="اكتب تعليقاً على المنشور"
                  value={commentText}
                  onChange={(e) => setCommentText(e.target.value)}
                  placeholder="اكتب تعليقاً أو أرفق صورة..."
                  className="flex-1 min-w-0 min-h-[38px] bg-transparent text-xs sm:text-sm text-[var(--text-primary)] placeholder:text-[var(--text-faint)] outline-none px-1"
                />

                <label
                  title="إرفاق صورة للتعليق"
                  className="w-10 h-10 lg:w-9 lg:h-9 rounded-full btn-surface-pill flex items-center justify-center cursor-pointer shrink-0"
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
                  className="w-10 h-10 lg:w-9 lg:h-9 rounded-full btn-cta-emerald disabled:opacity-40 flex items-center justify-center shrink-0"
                >
                  <Send className="w-4 h-4" />
                </button>
              </div>
            </form>
          )}
        </div>
      )}
    </article>
  );
}
