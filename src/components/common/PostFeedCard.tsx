import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Download,
  Expand,
  Heart,
  ImagePlus,
  Images,
  Maximize2,
  MessageCircle,
  Send,
  ThumbsDown,
  X,
} from 'lucide-react';
import { useDraftStorage } from '../../hooks/useDraftStorage';
import { useClub } from '../../store/ClubContext';
import type { Member, MemberId, PostComment, PrivatePost } from '../../types/club';
import { downloadImageFile } from '../../utils/imageMedia';
import { prepareOriginalAndPreviewMedia } from '../../utils/originalMediaStore';
import { FloatingTextEditorModal } from './ActionModal';
import { PinnedBadgeFlair } from './BadgesGrid';
import { MemberAvatar } from './MemberAvatar';

interface PostFeedCardProps {
  post: PrivatePost;
  author?: Member;
  members?: Member[];
  comments?: PostComment[];
  activeMemberId: MemberId;
  onToggleLike: (postId: string, options?: { fromDoubleTap?: boolean }) => void;
  onToggleDislike?: (postId: string) => void;
  onAddComment?: (
    postId: string,
    input: {
      text: string;
      imageUrl?: string;
      mediaId?: string;
      originalDataUrl?: string;
    }
  ) => void;
  onToggleCommentLike?: (commentId: string) => void;
  onToggleCommentDislike?: (commentId: string) => void;
  onOpenZoom: (post: PrivatePost, author?: Member, initialIndex?: number) => void;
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
  onAddComment,
  onToggleCommentLike,
  onToggleCommentDislike,
  onOpenZoom,
  onOpenCommentZoom,
  onOpenAuthorProfile,
}: PostFeedCardProps) {
  const { badgesByMember, resolveOriginalImage } = useClub();

  const [heartBurst, setHeartBurst] = useState(false);
  const [showAllComments, setShowAllComments] = useState(false);
  const [commentText, setCommentText, clearCommentDraft, hasSavedDraft] =
    useDraftStorage<string>(`comment_${activeMemberId}_${post.id}`, '');
  const [commentImage, setCommentImage] = useState('');
  const [commentMediaId, setCommentMediaId] = useState<string | undefined>(undefined);
  const [commentOriginalUrl, setCommentOriginalUrl] = useState<string | undefined>(undefined);
  const [commentUploading, setCommentUploading] = useState(false);
  const [commentUploadError, setCommentUploadError] = useState<string | null>(null);
  const [imageDownloaded, setImageDownloaded] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);

  const singleTapTimerRef = useRef<number | null>(null);
  const lastTouchTapRef = useRef<number>(0);
  const commentInputRef = useRef<HTMLInputElement | null>(null);

  const albumImages =
    post.imageUrls && post.imageUrls.length > 0
      ? post.imageUrls.slice(0, 4)
      : post.imageUrl
        ? [post.imageUrl]
        : [];
  const hasMedia = albumImages.length > 0;
  const primaryMediaId = post.mediaIds?.[0];

  const likes = post.likes ?? [];
  const dislikes = post.dislikes ?? [];
  const isLiked = likes.includes(activeMemberId);
  const isDisliked = dislikes.includes(activeMemberId);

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

  const handleImageClick = (index = 0) => {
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
      onOpenZoom(post, author, index);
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
      const prepared = await prepareOriginalAndPreviewMedia(file);
      setCommentImage(prepared.previewDataUrl);
      setCommentMediaId(prepared.mediaId);
      setCommentOriginalUrl(prepared.originalDataUrl);
    } catch (err) {
      setCommentUploadError(
        err instanceof Error ? err.message : 'تعذر قراءة الصورة المختارة.'
      );
    } finally {
      setCommentUploading(false);
    }
  };

  const submitCommentNow = () => {
    if (!onAddComment || commentUploading) return;
    const cleanText = commentText.trim();
    if (!cleanText && !commentImage) return;
    onAddComment(post.id, {
      text: cleanText,
      imageUrl: commentImage || undefined,
      mediaId: commentMediaId,
      originalDataUrl: commentOriginalUrl,
    });
    clearCommentDraft();
    setCommentImage('');
    setCommentMediaId(undefined);
    setCommentOriginalUrl(undefined);
    setCommentUploadError(null);
    setShowAllComments(true);
    setEditorOpen(false);
  };

  const handleSubmitComment = (e: React.FormEvent) => {
    e.preventDefault();
    submitCommentNow();
  };

  const canSubmitComment = Boolean(commentText.trim() || commentImage) && !commentUploading;

  return (
    <article className="clean-card rounded-[24px] overflow-hidden">
      {/* Image-First Hero with Dark Gradient Scrim & Overlaid Author/Title/Stats */}
      {hasMedia && (
        <div className="relative select-none bg-[var(--bg-surface-soft)]">
          {albumImages.length === 1 ? (
            <div className="group relative aspect-[4/3] sm:aspect-[16/10] w-full overflow-hidden">
              <button
                type="button"
                onClick={() => handleImageClick(0)}
                onDoubleClick={handleImageDoubleClick}
                aria-label={`تكبير أو الإعجاب بصورة: ${post.title}`}
                className="block w-full h-full cursor-zoom-in"
              >
                <img
                  src={albumImages[0]}
                  alt={post.title}
                  width={800}
                  height={500}
                  loading="lazy"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  draggable={false}
                  className="w-full h-full object-cover transition-transform duration-250 ease-out group-hover:scale-[1.02]"
                />
              </button>

              {/* Top Floating Utility Controls */}
              <div className="absolute top-3 end-3 z-20 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onOpenZoom(post, author, 0)}
                  aria-label={`تكبير صورة: ${post.title}`}
                  title="تكبير الصورة"
                  className="w-11 h-11 lg:w-10 lg:h-10 rounded-full bg-black/55 hover:bg-black/75 backdrop-blur-md text-white flex items-center justify-center transition-all duration-150 ease-out active:scale-[0.97]"
                >
                  <Maximize2 className="w-4 h-4" strokeWidth={1.85} />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const url = albumImages[0];
                    if (!url) return;
                    void resolveOriginalImage(primaryMediaId, url).then((bestUrl) =>
                      downloadImageFile(bestUrl || url, post.title).then(() => {
                        setImageDownloaded(true);
                        window.setTimeout(() => setImageDownloaded(false), 2000);
                      })
                    );
                  }}
                  aria-label={`تحميل صورة: ${post.title}`}
                  title="تحميل الصورة بالجودة الأصلية"
                  className={`w-11 h-11 lg:w-10 lg:h-10 rounded-full backdrop-blur-md flex items-center justify-center transition-all duration-150 ease-out active:scale-[0.97] ${
                    imageDownloaded
                      ? 'bg-[var(--accent-primary)] text-[var(--accent-ink)]'
                      : 'bg-black/55 hover:bg-black/75 text-white'
                  }`}
                >
                  {imageDownloaded ? (
                    <Check className="w-4 h-4" strokeWidth={2} />
                  ) : (
                    <Download className="w-4 h-4" strokeWidth={1.85} />
                  )}
                </button>
              </div>
            </div>
          ) : (
            <div className="relative grid grid-cols-2 gap-0.5 overflow-hidden">
              {albumImages.map((imgUrl, idx) => {
                const isThreeLead = albumImages.length === 3 && idx === 0;
                return (
                  <button
                    key={`${post.id}_img_${idx}`}
                    type="button"
                    onClick={() => handleImageClick(idx)}
                    onDoubleClick={handleImageDoubleClick}
                    aria-label={`عرض الصورة ${idx + 1} من ${albumImages.length} في: ${post.title}`}
                    className={`group relative overflow-hidden bg-[var(--bg-surface-soft)] cursor-zoom-in ${
                      isThreeLead ? 'row-span-2 min-h-[260px] sm:min-h-[300px]' : 'aspect-[4/3]'
                    }`}
                  >
                    <img
                      src={imgUrl}
                      alt={`${post.title} — ${idx + 1}`}
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      draggable={false}
                      className="w-full h-full object-cover transition-transform duration-250 ease-out group-hover:scale-[1.02]"
                    />
                  </button>
                );
              })}

              <div className="pointer-events-none absolute top-3 start-3 z-20 px-2.5 py-1 rounded-full bg-black/60 backdrop-blur-md text-white text-xs font-semibold tabular-nums flex items-center gap-1.5">
                <Images className="w-3.5 h-3.5" strokeWidth={1.85} />
                <span>{albumImages.length}</span>
              </div>
            </div>
          )}

          {/* Double-tap heart burst */}
          {heartBurst && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-black/15"
            >
              <Heart className="w-16 h-16 text-[var(--danger)] fill-[var(--danger)] drop-shadow-xl" />
            </div>
          )}

          {/* Bottom Gradient Overlay with Author, Title, and Stats (Ref 1) */}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 bg-gradient-to-t from-black/85 via-black/45 to-transparent px-4 sm:px-5 pt-14 pb-4 space-y-1.5">
            <div className="flex items-end justify-between gap-3">
              <div className="min-w-0 space-y-1">
                <div className="flex items-center gap-2 pointer-events-auto">
                  {author && (
                    <button
                      type="button"
                      onClick={() => onOpenAuthorProfile?.(author.id)}
                      aria-label={`فتح ملف ${author.name}`}
                      className="shrink-0 rounded-full flex items-center gap-2 text-start group"
                    >
                      <MemberAvatar
                        name={author.name}
                        avatarUrl={author.avatarUrl}
                        accentColor={author.accentColor}
                        size="sm"
                        rounded="full"
                        presence={author.presence}
                      />
                      <span className="text-sm font-semibold text-white group-hover:text-[var(--accent-primary-hover)] transition-colors truncate">
                        {author.name}
                      </span>
                    </button>
                  )}
                  {author && (
                    <PinnedBadgeFlair
                      badgeId={author.pinnedBadgeId}
                      badges={badgesByMember[author.id]}
                      size="xs"
                    />
                  )}
                  <span className="text-xs text-white/75 tabular-nums shrink-0">
                    · {post.createdAt}
                  </span>
                </div>

                <h3 className="text-lg sm:text-[20px] font-bold font-display text-white leading-[1.3]">
                  {post.title}
                </h3>
              </div>

              <div className="hidden sm:flex items-center gap-3 text-xs font-semibold text-white/90 tabular-nums shrink-0 pb-0.5">
                <span className="inline-flex items-center gap-1">
                  <Heart className="w-3.5 h-3.5" strokeWidth={1.85} />
                  {likes.length}
                </span>
                <span className="inline-flex items-center gap-1">
                  <MessageCircle className="w-3.5 h-3.5" strokeWidth={1.85} />
                  {sortedComments.length}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Body & Controls Container */}
      <div className="p-4 sm:p-5 space-y-4">
        {/* Clean Author Header (Text-Only Posts) */}
        {!hasMedia && (
          <div className="space-y-2">
            <div className="flex items-center gap-3 min-w-0">
              {author && (
                <button
                  type="button"
                  onClick={() => onOpenAuthorProfile?.(author.id)}
                  aria-label={`فتح ملف ${author.name}`}
                  className="shrink-0 min-w-[44px] min-h-[44px] flex items-center justify-center rounded-full"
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
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  {author && (
                    <button
                      type="button"
                      onClick={() => onOpenAuthorProfile?.(author.id)}
                      className="text-sm font-semibold text-[var(--text-primary)] hover:text-[var(--accent-primary)] transition-colors"
                    >
                      {author.name}
                    </button>
                  )}
                  {author && (
                    <PinnedBadgeFlair
                      badgeId={author.pinnedBadgeId}
                      badges={badgesByMember[author.id]}
                      size="xs"
                    />
                  )}
                  <span className="text-xs text-[var(--text-faint)] tabular-nums">
                    · {post.createdAt}
                  </span>
                </div>
              </div>
            </div>

            <h3 className="text-[20px] font-bold font-display text-[var(--text-primary)] leading-[1.3]">
              {post.title}
            </h3>
          </div>
        )}

        {/* Post Body Copy */}
        <p className="text-base text-[var(--text-secondary)] leading-[1.6] whitespace-pre-line">
          {post.body}
        </p>

        {/* Clean Action Row (Like / Dislike / Comment) */}
        <div className="pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onToggleLike(post.id)}
              aria-pressed={isLiked}
              aria-label={isLiked ? 'إلغاء الإعجاب بالمنشور' : 'إعجاب بالمنشور'}
              className={`min-h-[44px] px-3.5 rounded-full text-sm font-semibold inline-flex items-center gap-1.5 transition-all duration-150 ease-out active:scale-[0.97] ${
                isLiked
                  ? 'bg-[var(--danger-soft)] text-[var(--danger)]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
              }`}
            >
              <Heart className={`w-4 h-4 ${isLiked ? 'fill-current' : ''}`} strokeWidth={1.85} />
              <span className="font-mono-nums tabular-nums">{likes.length}</span>
            </button>

            {onToggleDislike && (
              <button
                type="button"
                onClick={() => onToggleDislike(post.id)}
                aria-pressed={isDisliked}
                aria-label={
                  isDisliked ? 'إلغاء عدم الإعجاب بالمنشور' : 'عدم إعجاب بالمنشور'
                }
                className={`min-h-[44px] px-3.5 rounded-full text-sm font-semibold inline-flex items-center gap-1.5 transition-all duration-150 ease-out active:scale-[0.97] ${
                  isDisliked
                    ? 'bg-[var(--warning-soft)] text-[var(--warning)]'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]'
                }`}
              >
                <ThumbsDown
                  className={`w-4 h-4 ${isDisliked ? 'fill-current' : ''}`}
                  strokeWidth={1.85}
                />
                <span className="font-mono-nums tabular-nums">{dislikes.length}</span>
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
                className="min-h-[44px] px-3.5 rounded-full text-sm font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] inline-flex items-center gap-1.5 transition-all duration-150 ease-out active:scale-[0.97]"
              >
                <MessageCircle className="w-4 h-4" strokeWidth={1.85} />
                <span className="font-mono-nums tabular-nums">{sortedComments.length}</span>
              </button>
            )}
          </div>
        </div>

        {/* Hairline-Divided Comments */}
        {(sortedComments.length > 0 || onAddComment) && (
          <div className="pt-3 border-t border-[var(--border-subtle)] space-y-3">
            {hiddenCommentsCount > 0 && (
              <button
                type="button"
                onClick={() => setShowAllComments(true)}
                className="min-h-[44px] lg:min-h-[36px] text-sm font-semibold text-[var(--accent-primary)] hover:underline"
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
                      className="py-3 first:pt-1 last:pb-1 flex items-start gap-3"
                    >
                      {cAuthor && (
                        <button
                          type="button"
                          onClick={() => onOpenAuthorProfile?.(cAuthor.id)}
                          aria-label={`ملف ${cAuthor.name}`}
                          className="shrink-0 mt-0.5 rounded-full"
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
                        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                          <button
                            type="button"
                            onClick={() => cAuthor && onOpenAuthorProfile?.(cAuthor.id)}
                            className="text-sm font-semibold text-[var(--text-primary)] hover:text-[var(--accent-primary)] truncate"
                          >
                            {cAuthor?.name ?? comment.authorId}
                          </button>
                          {cAuthor && (
                            <PinnedBadgeFlair
                              badgeId={cAuthor.pinnedBadgeId}
                              badges={badgesByMember[cAuthor.id]}
                              size="xs"
                            />
                          )}
                          <span className="text-xs text-[var(--text-faint)] tabular-nums shrink-0">
                            · {comment.createdAt}
                          </span>
                        </div>

                        {comment.text && (
                          <p className="text-sm text-[var(--text-secondary)] leading-[1.6] whitespace-pre-line break-words">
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
                            className="block rounded-[12px] overflow-hidden bg-[var(--bg-surface-soft)] max-w-[220px] group"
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
                          <div className="flex items-center gap-2 pt-0.5">
                            {onToggleCommentLike && (
                              <button
                                type="button"
                                onClick={() => onToggleCommentLike(comment.id)}
                                aria-pressed={cLiked}
                                aria-label={
                                  cLiked ? 'إلغاء الإعجاب بالتعليق' : 'إعجاب بالتعليق'
                                }
                                className={`min-h-[44px] lg:min-h-[34px] px-2.5 rounded-full text-xs font-semibold inline-flex items-center gap-1 transition-all duration-150 active:scale-[0.97] ${
                                  cLiked
                                    ? 'bg-[var(--danger-soft)] text-[var(--danger)]'
                                    : 'text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                                }`}
                              >
                                <Heart
                                  className={`w-3.5 h-3.5 ${cLiked ? 'fill-current' : ''}`}
                                  strokeWidth={1.85}
                                />
                                <span className="font-mono-nums tabular-nums">{cLikes.length}</span>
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
                                className={`min-h-[44px] lg:min-h-[34px] px-2.5 rounded-full text-xs font-semibold inline-flex items-center gap-1 transition-all duration-150 active:scale-[0.97] ${
                                  cDisliked
                                    ? 'bg-[var(--warning-soft)] text-[var(--warning)]'
                                    : 'text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                                }`}
                              >
                                <ThumbsDown
                                  className={`w-3.5 h-3.5 ${cDisliked ? 'fill-current' : ''}`}
                                  strokeWidth={1.85}
                                />
                                <span className="font-mono-nums tabular-nums">{cDislikes.length}</span>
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
                  <div className="relative inline-block rounded-[12px] overflow-hidden bg-[var(--bg-surface-soft)]">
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
                        setCommentMediaId(undefined);
                        setCommentOriginalUrl(undefined);
                        setCommentUploadError(null);
                      }}
                      aria-label="إزالة صورة التعليق"
                      className="absolute top-1.5 end-1.5 w-8 h-8 rounded-full bg-black/70 text-white flex items-center justify-center hover:bg-black/85"
                    >
                      <X className="w-4 h-4" strokeWidth={1.85} />
                    </button>
                  </div>
                )}

                {commentUploadError && (
                  <div
                    role="alert"
                    className="flex items-center gap-2 rounded-[12px] bg-[var(--danger-soft)] px-3 py-2 text-xs text-[var(--danger)]"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0" strokeWidth={1.85} />
                    <span>{commentUploadError}</span>
                  </div>
                )}

                <div className="flex items-center gap-2 rounded-full bg-[var(--bg-input)] border border-[var(--border-subtle)] focus-within:border-[var(--accent-primary)] ps-4 pe-1.5 py-1">
                  <input
                    ref={commentInputRef}
                    type="text"
                    maxLength={800}
                    aria-label="اكتب تعليقاً على المنشور"
                    value={commentText}
                    onChange={(e) => setCommentText(e.target.value)}
                    placeholder="اكتب تعليقاً أو أرفق صورة..."
                    className="flex-1 min-w-0 min-h-[40px] bg-transparent text-base lg:text-sm text-[var(--text-primary)] placeholder:text-[var(--text-faint)] outline-none"
                  />

                  <button
                    type="button"
                    onClick={() => setEditorOpen(true)}
                    aria-label="فتح المحرر المريح للتعليق"
                    title="فتح شريط التحرير العائم"
                    className="w-11 h-11 lg:w-9 lg:h-9 rounded-full hover:bg-[var(--bg-hover)] text-[var(--text-muted)] hover:text-[var(--text-primary)] flex items-center justify-center shrink-0 transition-colors"
                  >
                    <Expand className="w-4 h-4" strokeWidth={1.85} />
                  </button>

                  <label
                    title="إرفاق صورة للتعليق"
                    className="w-11 h-11 lg:w-9 lg:h-9 rounded-full hover:bg-[var(--bg-hover)] flex items-center justify-center cursor-pointer shrink-0 transition-colors"
                  >
                    <ImagePlus className="w-4 h-4 text-[var(--accent-primary)]" strokeWidth={1.85} />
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
                    className="w-11 h-11 lg:w-9 lg:h-9 rounded-full btn-cta-emerald disabled:opacity-40 flex items-center justify-center shrink-0"
                  >
                    <Send className="w-4 h-4 rtl:-scale-x-100" strokeWidth={1.85} />
                  </button>
                </div>

                {hasSavedDraft && commentText.trim().length > 0 && (
                  <div className="text-xs text-[var(--text-faint)] px-3">
                    تم حفظ مسودة التعليق تلقائياً
                  </div>
                )}
              </form>
            )}
          </div>
        )}
      </div>

      <FloatingTextEditorModal
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        title={`تحرير تعليق على: ${post.title}`}
        value={commentText}
        onChange={setCommentText}
        maxLength={800}
        placeholder="اكتب تعليقك بحرية..."
        onConfirm={canSubmitComment ? submitCommentNow : undefined}
        confirmLabel="نشر التعليق"
      />
    </article>
  );
}
