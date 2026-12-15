import { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowUpLeft,
  BookmarkCheck,
  Camera,
  Check,
  Edit3,
  Expand,
  Gavel,
  History,
  ImagePlus,
  MessageSquare,
  MoreHorizontal,
  Plus,
  Receipt,
  RotateCcw,
  Sparkles,
  Trash2,
  UserRound,
  X,
} from 'lucide-react';
import { PRESENCE_META } from '../../data/seedData';
import { useDraftStorage } from '../../hooks/useDraftStorage';
import type { AppTheme } from '../../hooks/useTheme';
import { filterActiveStories } from '../../logic/tacticalRules';
import { useClub } from '../../store/ClubContext';
import type { Member, MemberId, PresenceCode } from '../../types/club';
import { prepareOriginalAndPreviewMedia } from '../../utils/originalMediaStore';
import { ActionModal, FloatingTextEditorModal } from '../common/ActionModal';
import { HallOfFameModal } from '../common/HallOfFameModal';
import { ImageLightboxModal } from '../common/ImageLightboxModal';
import { MemberAvatar } from '../common/MemberAvatar';
import { PostFeedCard } from '../common/PostFeedCard';
import { SavedMemoriesModal } from '../common/SavedMemoriesModal';
import { StoryViewerModal } from '../common/StoryViewerModal';
import { EmptyState } from '../ui/StudioPrimitives';
import { MonthlyWrappedCard } from './MonthlyWrappedCard';

const PRESENCE_OPTIONS: PresenceCode[] = [
  'available',
  'busy',
  'mission',
  'trading',
  'enroute',
];

const PRESET_MEDIA_IMAGES = [
  {
    label: 'إطلالة السطح الليلية',
    url: '/src/assets/images/instant_rooftop_night_1796428451052.jpg',
  },
  {
    label: 'مكتب جلسة التداول',
    url: '/src/assets/images/instant_trading_desk_1796428453471.jpg',
  },
];

interface OverviewSectionProps {
  theme?: AppTheme;
  onToggleTheme?: () => void;
}

export function OverviewSection(_props: OverviewSectionProps) {
  const {
    members,
    activeMember,
    onlineByMember,
    districts,
    snaps,
    savedMemories,
    posts,
    postComments,
    monthlyWrapped,
    catchUpSummary,
    catchUpDismissed,
    dismissCatchUp,
    saveSnapToMemories,
    updateMemberPresence,
    addPrivatePost,
    togglePostLike,
    togglePostDislike,
    addPostComment,
    toggleCommentLike,
    toggleCommentDislike,
    sendInstantSnap,
    toggleSnapReaction,
    setActiveSection,
    openMemberProfile,
    resetDemoData,
  } = useClub();

  const [showMoreActions, setShowMoreActions] = useState(false);
  const [showHallOfFame, setShowHallOfFame] = useState(false);
  const [showMemoriesModal, setShowMemoriesModal] = useState(false);
  const [showStatusModal, setShowStatusModal] = useState(false);
  const [draftPresence, setDraftPresence] = useState<PresenceCode>(activeMember.presence);
  const [customInput, setCustomInput] = useState(activeMember.customStatus);

  const [menuMemberId, setMenuMemberId] = useState<MemberId | null>(null);
  const [storyMemberId, setStoryMemberId] = useState<MemberId | null>(null);

  const [showPostModal, setShowPostModal] = useState(false);
  const [postTitle, setPostTitle, clearPostTitleDraft] = useDraftStorage<string>(
    `overview_post_title_${activeMember.id}`,
    ''
  );
  const [postBody, setPostBody, clearPostBodyDraft, hasSavedPostDraft] =
    useDraftStorage<string>(`overview_post_body_${activeMember.id}`, '');
  const [postAlbum, setPostAlbum] = useState<
    { previewUrl: string; mediaId?: string; originalDataUrl?: string }[]
  >([]);
  const [postUploading, setPostUploading] = useState(false);
  const [postUploadError, setPostUploadError] = useState<string | null>(null);
  const [postEditorOpen, setPostEditorOpen] = useState(false);

  const [showSnapModal, setShowSnapModal] = useState(false);
  const [snapCaption, setSnapCaption] = useState('');
  const [snapDistrict, setSnapDistrict] = useState(districts[0]?.loreName ?? 'ولاية وهران');
  const [snapImage, setSnapImage] = useState(PRESET_MEDIA_IMAGES[0].url);
  const [snapMediaId, setSnapMediaId] = useState<string | undefined>(undefined);
  const [snapOriginalDataUrl, setSnapOriginalDataUrl] = useState<string | undefined>(undefined);
  const [snapUploading, setSnapUploading] = useState(false);
  const [snapUploadError, setSnapUploadError] = useState<string | null>(null);

  const [zoomTarget, setZoomTarget] = useState<
    | { kind: 'post'; id: string; author?: Member; initialIndex?: number }
    | { kind: 'comment'; id: string; author?: Member }
    | null
  >(null);

  useEffect(() => {
    if (showStatusModal) return;
    setDraftPresence(activeMember.presence);
    setCustomInput(activeMember.customStatus);
  }, [activeMember.id, activeMember.presence, activeMember.customStatus, showStatusModal]);

  const otherMembers = members.filter((m) => m.id !== activeMember.id);
  const orderedPulseMembers = [activeMember, ...otherMembers];
  const activeStories = filterActiveStories(snaps);
  const savedSnapIds = new Set(
    savedMemories.map((mem) => mem.snapId).filter((id): id is string => Boolean(id))
  );

  const sortedPosts = [...posts].sort((a, b) => (b.createdAtMs ?? 0) - (a.createdAtMs ?? 0));
  const menuMember = menuMemberId ? members.find((m) => m.id === menuMemberId) ?? null : null;
  const menuMemberStories = menuMemberId
    ? activeStories.filter((s) => s.senderId === menuMemberId)
    : [];
  const storyMember = storyMemberId ? members.find((m) => m.id === storyMemberId) ?? null : null;
  const storyMemberStories = storyMemberId
    ? activeStories.filter((s) => s.senderId === storyMemberId)
    : [];
  const zoomedPost =
    zoomTarget?.kind === 'post'
      ? posts.find((p) => p.id === zoomTarget.id)
      : undefined;
  const zoomedComment =
    zoomTarget?.kind === 'comment'
      ? postComments.find((c) => c.id === zoomTarget.id)
      : undefined;

  const handleOpenStatusModal = () => {
    setShowMoreActions(false);
    setDraftPresence(activeMember.presence);
    setCustomInput(activeMember.customStatus);
    setShowStatusModal(true);
  };

  const handleStatusSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    updateMemberPresence(activeMember.id, draftPresence, customInput.trim());
    setShowStatusModal(false);
  };

  const handlePostFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (files.length === 0) return;
    const remainingSlots = Math.max(0, 4 - postAlbum.length);
    if (remainingSlots === 0) {
      setPostUploadError('الحد الأقصى 4 صور في المنشور الواحد.');
      return;
    }
    setPostUploadError(null);
    setPostUploading(true);
    try {
      const prepared = await Promise.all(
        files.slice(0, remainingSlots).map((file) => prepareOriginalAndPreviewMedia(file))
      );
      setPostAlbum((prev) => [
        ...prev,
        ...prepared.map((item) => ({
          previewUrl: item.previewDataUrl,
          mediaId: item.mediaId,
          originalDataUrl: item.originalDataUrl,
        })),
      ]);
    } catch (err) {
      setPostUploadError(
        err instanceof Error ? err.message : 'تعذر قراءة الصور المختارة.'
      );
    } finally {
      setPostUploading(false);
    }
  };

  const handleCreatePost = (e: React.FormEvent) => {
    e.preventDefault();
    if (!postTitle.trim() || !postBody.trim() || postUploading) return;
    const urls = postAlbum.map((item) => item.previewUrl);
    const mediaIds = postAlbum.map((item) => item.mediaId ?? '');
    const originals = postAlbum.map((item) => item.originalDataUrl ?? '');
    addPrivatePost({
      title: postTitle.trim(),
      body: postBody.trim(),
      imageUrl: urls[0] || undefined,
      imageUrls: urls.length > 0 ? urls : undefined,
      mediaIds: urls.length > 0 ? mediaIds : undefined,
      originalDataUrls: urls.length > 0 ? originals : undefined,
    });
    clearPostTitleDraft();
    clearPostBodyDraft();
    setPostAlbum([]);
    setPostUploadError(null);
    setShowPostModal(false);
  };

  const handleSnapFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setSnapUploadError(null);
    setSnapUploading(true);
    try {
      const prepared = await prepareOriginalAndPreviewMedia(file);
      setSnapImage(prepared.previewDataUrl);
      setSnapMediaId(prepared.mediaId);
      setSnapOriginalDataUrl(prepared.originalDataUrl);
    } catch (err) {
      setSnapUploadError(
        err instanceof Error ? err.message : 'تعذر قراءة الصورة المختارة.'
      );
    } finally {
      setSnapUploading(false);
    }
  };

  const handleSendSnap = (e: React.FormEvent) => {
    e.preventDefault();
    if (!snapCaption.trim() || snapUploading) return;
    sendInstantSnap({
      caption: snapCaption.trim(),
      imageUrl: snapImage,
      districtName: snapDistrict,
      mediaId: snapMediaId,
      originalDataUrl: snapOriginalDataUrl,
    });
    setSnapCaption('');
    setSnapMediaId(undefined);
    setSnapOriginalDataUrl(undefined);
    setSnapUploadError(null);
    setShowSnapModal(false);
  };

  return (
    <div className="space-y-5">
      {/* 1. Calm Studio Pulse Strip: 48px Avatars + 12px Status + Secondary Balance + 1 Primary CTA + Overflow */}
      <section
        aria-label="حالة الثلاثي ومحافظهم الشخصية"
        className="clean-card rounded-[20px] p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
      >
        <div className="grid grid-cols-3 gap-2.5 sm:gap-4 flex-1">
          {orderedPulseMembers.map((m) => {
            const isSelf = m.id === activeMember.id;
            const isOnline = onlineByMember[m.id];
            const pMeta = PRESENCE_META[m.presence];
            const firstName = m.name.split(' ')[0];
            const noteText = m.customStatus
              ? m.customStatus
              : isOnline
                ? `متصل الآن · ${pMeta.label}`
                : 'غير متصل';
            const memberStoriesCount = activeStories.filter((s) => s.senderId === m.id).length;

            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setMenuMemberId(m.id)}
                aria-label={`خيارات ${firstName}: الملف الشخصي أو اللحظة الفورية`}
                className="group rounded-[16px] bg-[var(--bg-surface-soft)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)] hover:border-[var(--accent-primary-border)] px-2.5 py-3 flex flex-col items-center gap-2 text-center transition-all"
              >
                <div className="relative transition-transform duration-150 group-hover:scale-105">
                  <MemberAvatar
                    name={m.name}
                    avatarUrl={m.avatarUrl}
                    accentColor={m.accentColor}
                    size="md"
                    rounded="full"
                    presence={m.presence}
                    online={isOnline}
                  />
                  {memberStoriesCount > 0 && (
                    <span
                      title={`${memberStoriesCount} قصة نشطة (24 ساعة)`}
                      className="absolute -top-1 -left-1 w-5 h-5 rounded-full bg-[var(--accent-primary)] text-[var(--accent-ink)] border-2 border-[var(--bg-surface)] flex items-center justify-center shadow-xs"
                    >
                      <Camera className="w-2.5 h-2.5" />
                    </span>
                  )}
                </div>

                <div className="space-y-1 min-w-0 w-full">
                  <div className="text-sm font-semibold text-[var(--text-primary)] truncate">
                    {isSelf ? `أنت (${firstName})` : firstName}
                  </div>
                  <div className="max-w-full truncate text-xs text-[var(--text-secondary)] flex items-center justify-center gap-1">
                    <span
                      className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                        isOnline ? 'bg-emerald-500' : 'bg-slate-400/70'
                      }`}
                      aria-hidden="true"
                    />
                    <span className="truncate">{noteText}</span>
                  </div>
                  <div className="text-xs font-mono-nums text-[var(--text-faint)] truncate">
                    {m.personalBalance.toLocaleString('en-US')} DA
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Single Primary Action + Secondary Overflow Menu */}
        <div className="relative flex items-center justify-end gap-2 shrink-0 border-t lg:border-t-0 lg:border-r border-[var(--border-subtle)] pt-3 lg:pt-0 lg:pr-4">
          <button
            type="button"
            onClick={() => setShowPostModal(true)}
            className="flex-1 lg:flex-initial min-h-[44px] lg:min-h-[38px] px-4 rounded-full btn-cta-emerald text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>منشور جديد</span>
          </button>

          <button
            type="button"
            onClick={() => setShowMoreActions((prev) => !prev)}
            aria-label="خيارات إضافية"
            aria-expanded={showMoreActions}
            className="w-11 h-11 lg:w-10 lg:h-10 rounded-full btn-surface-pill flex items-center justify-center shrink-0"
          >
            <MoreHorizontal className="w-4 h-4" />
          </button>

          {showMoreActions && (
            <>
              <div
                aria-hidden="true"
                onClick={() => setShowMoreActions(false)}
                className="fixed inset-0 z-20"
              />
              <div
                role="menu"
                aria-label="إجراءات سريعة"
                className="animate-sheet-up absolute top-full left-0 mt-2 w-52 z-30 liquid-glass rounded-[16px] p-1.5 space-y-1"
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={handleOpenStatusModal}
                  className="w-full min-h-[44px] px-3 rounded-[12px] text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)] flex items-center gap-2.5 text-right"
                >
                  <Edit3 className="w-4 h-4 text-[var(--accent-primary)] shrink-0" />
                  <span>تحديث حالتي</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setShowMoreActions(false);
                    setShowSnapModal(true);
                  }}
                  className="w-full min-h-[44px] px-3 rounded-[12px] text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)] flex items-center gap-2.5 text-right"
                >
                  <Camera className="w-4 h-4 text-[var(--accent-primary)] shrink-0" />
                  <span>لحظة فورية (24س)</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setShowMoreActions(false);
                    setShowMemoriesModal(true);
                  }}
                  className="w-full min-h-[44px] px-3 rounded-[12px] text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)] flex items-center gap-2.5 text-right"
                >
                  <BookmarkCheck className="w-4 h-4 text-[var(--accent-primary)] shrink-0" />
                  <span>أرشيف الذكريات ({savedMemories.length})</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setShowMoreActions(false);
                    setShowHallOfFame(true);
                  }}
                  className="w-full min-h-[44px] px-3 rounded-[12px] text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)] flex items-center gap-2.5 text-right"
                >
                  <History className="w-4 h-4 text-[var(--gold)] shrink-0" />
                  <span>سجل الشرف التاريخي</span>
                </button>
                <div className="border-t border-[var(--border-subtle)] my-1" />
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setShowMoreActions(false);
                    resetDemoData();
                  }}
                  className="w-full min-h-[44px] px-3 rounded-[12px] text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] flex items-center gap-2.5 text-right"
                >
                  <RotateCcw className="w-4 h-4 shrink-0" />
                  <span>إعادة ضبط</span>
                </button>
              </div>
            </>
          )}
        </div>
      </section>

      {/* Smart Catch-Up Card ("ما فاتك اليوم") */}
      {catchUpSummary.hasUpdates && !catchUpDismissed && (
        <section
          aria-label="ملخص ما فاتك اليوم"
          className="rounded-[20px] border border-[var(--accent-primary-border)] bg-[var(--accent-primary-soft)]/50 p-4 space-y-3"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[var(--accent-primary)] shrink-0" />
              <h3 className="text-sm font-bold font-display text-[var(--text-primary)]">
                ما فاتك اليوم
              </h3>
            </div>
            <button
              type="button"
              onClick={dismissCatchUp}
              aria-label="إخفاء ملخص ما فاتك"
              className="min-h-[32px] px-2.5 rounded-full btn-surface-pill text-[11px] font-semibold flex items-center gap-1"
            >
              <X className="w-3.5 h-3.5" />
              <span>إخفاء</span>
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            {(catchUpSummary.newMessagesCount > 0 || catchUpSummary.mentionsCount > 0) && (
              <button
                type="button"
                onClick={() => setActiveSection('comms')}
                className="min-h-[38px] px-3.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--accent-primary)] text-xs font-semibold text-[var(--text-primary)] flex items-center gap-1.5"
              >
                <MessageSquare className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                <span>
                  {catchUpSummary.newMessagesCount} رسالة جديدة
                  {catchUpSummary.mentionsCount > 0
                    ? ` (${catchUpSummary.mentionsCount} إشارة @لك)`
                    : ''}
                </span>
              </button>
            )}

            {catchUpSummary.pendingUnVotesCount > 0 && (
              <button
                type="button"
                onClick={() => setActiveSection('un')}
                className="min-h-[38px] px-3.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--accent-primary)] text-xs font-semibold text-[var(--text-primary)] flex items-center gap-1.5"
              >
                <Gavel className="w-3.5 h-3.5 text-[var(--warning)]" />
                <span>{catchUpSummary.pendingUnVotesCount} تصويت معلّق في الأمم المتحدة</span>
              </button>
            )}

            {catchUpSummary.oudnaVotePending && (
              <button
                type="button"
                onClick={() => setActiveSection('league')}
                className="min-h-[38px] px-3.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--accent-primary)] text-xs font-semibold text-[var(--text-primary)] flex items-center gap-1.5"
              >
                <Sparkles className="w-3.5 h-3.5 text-[var(--gold)]" />
                <span>صوّت لوسام العودنة هذا الشهر</span>
              </button>
            )}

            {catchUpSummary.unsettledSplitsOwed > 0 && (
              <button
                type="button"
                onClick={() => setActiveSection('vault')}
                className="min-h-[38px] px-3.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--accent-primary)] text-xs font-semibold text-[var(--text-primary)] flex items-center gap-1.5"
              >
                <Receipt className="w-3.5 h-3.5 text-[var(--success)]" />
                <span>
                  مستحقات خرجات غير مسوّاة:{' '}
                  {catchUpSummary.unsettledSplitsOwed.toLocaleString('en-US')} DA
                </span>
              </button>
            )}

            {catchUpSummary.newPostsCount > 0 && (
              <span className="min-h-[38px] px-3.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-semibold text-[var(--text-secondary)] flex items-center gap-1.5">
                <span>{catchUpSummary.newPostsCount} منشور جديد في الخلاصة</span>
              </span>
            )}
          </div>
        </section>
      )}

      {/* 2. Clean Scrollable Social Feed */}
      <div className="max-w-2xl mx-auto w-full space-y-4">
        <section aria-label="منشورات الثلاثي" className="space-y-4">
          {/* Slim Composer Row (Avatar + Input Trigger + Photo Icon) */}
          <div className="clean-card rounded-[20px] p-3.5 sm:p-4 flex items-center gap-3">
            <MemberAvatar
              name={activeMember.name}
              avatarUrl={activeMember.avatarUrl}
              accentColor={activeMember.accentColor}
              size="sm"
              rounded="full"
              presence={activeMember.presence}
              online={onlineByMember[activeMember.id]}
            />
            <button
              type="button"
              onClick={() => setShowPostModal(true)}
              className="flex-1 min-h-[44px] rounded-full bg-[var(--bg-input)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)] px-4 text-right text-xs sm:text-sm text-[var(--text-muted)] transition-colors"
            >
              ماذا تريد أن تشارك يا {activeMember.name.split(' ')[0]}؟
            </button>
            <button
              type="button"
              onClick={() => setShowPostModal(true)}
              aria-label="إضافة صورة ومنشور"
              className="w-11 h-11 rounded-full btn-surface-pill flex items-center justify-center shrink-0"
            >
              <ImagePlus className="w-4 h-4 text-[var(--accent-primary)]" />
            </button>
          </div>

          {sortedPosts.length === 0 ? (
            <EmptyState
              icon={Plus}
              title="لا توجد منشورات بعد"
              description="شارك أول منشور أو صورة في الصفحة الرئيسية ليظهر للثلاثي."
              action={
                <button
                  type="button"
                  onClick={() => setShowPostModal(true)}
                  className="min-h-[44px] px-4 rounded-full btn-cta-emerald text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4" />
                  <span>نشر أول منشور</span>
                </button>
              }
            />
          ) : (
            <div className="space-y-4">
              {sortedPosts.map((post) => {
                const author = members.find((m) => m.id === post.authorId);
                const commentsForPost = postComments.filter((c) => c.postId === post.id);
                return (
                  <PostFeedCard
                    key={post.id}
                    post={post}
                    author={author}
                    members={members}
                    comments={commentsForPost}
                    activeMemberId={activeMember.id}
                    onToggleLike={togglePostLike}
                    onToggleDislike={togglePostDislike}
                    onAddComment={addPostComment}
                    onToggleCommentLike={toggleCommentLike}
                    onToggleCommentDislike={toggleCommentDislike}
                    onOpenAuthorProfile={openMemberProfile}
                    onOpenZoom={(p, a, initialIndex) =>
                      setZoomTarget({
                        kind: 'post',
                        id: p.id,
                        author: a,
                        initialIndex,
                      })
                    }
                    onOpenCommentZoom={(c, a) =>
                      setZoomTarget({ kind: 'comment', id: c.id, author: a })
                    }
                  />
                );
              })}
            </div>
          )}
        </section>

        <div className="space-y-3">
          <MonthlyWrappedCard
            wrapped={monthlyWrapped}
            onNavigate={(sec) => setActiveSection(sec)}
          />
          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowMemoriesModal(true)}
              className="min-h-[40px] px-3.5 rounded-full btn-surface-pill text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <BookmarkCheck className="w-4 h-4 text-[var(--accent-primary)]" />
              <span>أرشيف الذكريات ({savedMemories.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setShowHallOfFame(true)}
              className="min-h-[40px] px-3.5 rounded-full btn-surface-pill text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <History className="w-4 h-4 text-[var(--gold)]" />
              <span>سجل الشرف التاريخي</span>
            </button>
          </div>
        </div>
      </div>

      {/* Modal 1: 2-Option Avatar Menu */}
      <ActionModal
        open={Boolean(menuMember)}
        onClose={() => setMenuMemberId(null)}
        title={menuMember ? menuMember.name : ''}
        subtitle={
          menuMember
            ? `${PRESENCE_META[menuMember.presence].label} · ${menuMember.personalBalance.toLocaleString('en-US')} DA`
            : undefined
        }
      >
        {menuMember && (
          <div className="space-y-2.5">
            <button
              type="button"
              onClick={() => {
                const targetId = menuMember.id;
                const count = menuMemberStories.length;
                setMenuMemberId(null);
                if (targetId === activeMember.id && count === 0) {
                  setShowSnapModal(true);
                } else {
                  setStoryMemberId(targetId);
                }
              }}
              className="w-full min-h-[56px] px-4 py-3 rounded-[16px] btn-cta-emerald flex items-center justify-between gap-3 text-right"
            >
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-[12px] bg-black/15 flex items-center justify-center shrink-0">
                  <Camera className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-sm font-bold">
                    {menuMember.id === activeMember.id && menuMemberStories.length === 0
                      ? 'إضافة لحظة فورية (24 ساعة)'
                      : 'عرض اللحظة الفورية (Instant)'}
                  </div>
                  <div className="text-xs opacity-90">
                    {menuMemberStories.length > 0
                      ? `${menuMemberStories.length} قصة متاحة خلال آخر 24 ساعة`
                      : 'تختفي تلقائياً بعد 24 ساعة'}
                  </div>
                </div>
              </div>
              <ArrowUpLeft className="w-4 h-4 shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => {
                const targetId = menuMember.id;
                setMenuMemberId(null);
                openMemberProfile(targetId);
              }}
              className="w-full min-h-[56px] px-4 py-3 rounded-[16px] btn-surface-pill flex items-center justify-between gap-3 text-right"
            >
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-[12px] bg-[var(--bg-chip)] flex items-center justify-center shrink-0">
                  <UserRound className="w-4 h-4 text-[var(--accent-primary)]" />
                </div>
                <div>
                  <div className="text-sm font-bold text-[var(--text-primary)]">
                    دخول الملف الشخصي
                  </div>
                  <div className="text-xs text-[var(--text-muted)]">
                    عرض منشورات {menuMember.name.split(' ')[0]} وأوسمته ومعلوماته
                  </div>
                </div>
              </div>
              <ArrowUpLeft className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
            </button>
          </div>
        )}
      </ActionModal>

      {/* Modal 2: 24-Hour Story Viewer */}
      <StoryViewerModal
        open={Boolean(storyMember)}
        onClose={() => setStoryMemberId(null)}
        member={storyMember}
        activeMemberId={activeMember.id}
        stories={storyMemberStories}
        onToggleReaction={toggleSnapReaction}
        savedSnapIds={savedSnapIds}
        onSaveToMemory={(snap) => {
          saveSnapToMemories(snap.id);
        }}
        onAddStory={() => setShowSnapModal(true)}
      />

      <SavedMemoriesModal
        open={showMemoriesModal}
        onClose={() => setShowMemoriesModal(false)}
      />

      <HallOfFameModal
        open={showHallOfFame}
        onClose={() => setShowHallOfFame(false)}
      />

      {/* Modal 3: Post & Comment Image Zoom Lightbox */}
      <ImageLightboxModal
        open={Boolean(
          zoomedPost?.imageUrls?.length ||
            zoomedPost?.imageUrl ||
            zoomedComment?.imageUrl
        )}
        onClose={() => setZoomTarget(null)}
        imageUrl={zoomedPost?.imageUrl ?? zoomedComment?.imageUrl ?? ''}
        mediaId={zoomedPost?.mediaIds?.[0] ?? zoomedComment?.mediaId}
        images={
          zoomedPost
            ? (zoomedPost.imageUrls && zoomedPost.imageUrls.length > 0
                ? zoomedPost.imageUrls
                : zoomedPost.imageUrl
                  ? [zoomedPost.imageUrl]
                  : []
              ).map((url, idx) => ({
                url,
                mediaId: zoomedPost.mediaIds?.[idx],
              }))
            : undefined
        }
        initialIndex={zoomTarget?.kind === 'post' ? (zoomTarget.initialIndex ?? 0) : 0}
        title={
          zoomedPost
            ? zoomedPost.title
            : zoomTarget?.author?.name
              ? `صورة تعليق ${zoomTarget.author.name}`
              : 'صورة تعليق'
        }
        subtitle={
          zoomedPost
            ? `${zoomTarget?.author?.name ?? ''} · ${zoomedPost.createdAt}`
            : zoomedComment
              ? `${zoomTarget?.author?.name ?? ''} · ${zoomedComment.createdAt}`
              : undefined
        }
        body={zoomedPost?.body ?? (zoomedComment?.text || undefined)}
        liked={
          zoomedPost
            ? (zoomedPost.likes ?? []).includes(activeMember.id)
            : zoomedComment
              ? (zoomedComment.likes ?? []).includes(activeMember.id)
              : false
        }
        likesCount={
          zoomedPost
            ? (zoomedPost.likes?.length ?? 0)
            : (zoomedComment?.likes?.length ?? 0)
        }
        onToggleLike={
          zoomedPost
            ? () => togglePostLike(zoomedPost.id)
            : zoomedComment
              ? () => toggleCommentLike(zoomedComment.id)
              : undefined
        }
        onDoubleTapLike={
          zoomedPost
            ? () => togglePostLike(zoomedPost.id, { fromDoubleTap: true })
            : undefined
        }
        disliked={
          zoomedPost
            ? (zoomedPost.dislikes ?? []).includes(activeMember.id)
            : zoomedComment
              ? (zoomedComment.dislikes ?? []).includes(activeMember.id)
              : false
        }
        dislikesCount={
          zoomedPost
            ? (zoomedPost.dislikes?.length ?? 0)
            : (zoomedComment?.dislikes?.length ?? 0)
        }
        onToggleDislike={
          zoomedPost
            ? () => togglePostDislike(zoomedPost.id)
            : zoomedComment
              ? () => toggleCommentDislike(zoomedComment.id)
              : undefined
        }
      />

      {/* Modal 4: Create New Post */}
      <ActionModal
        open={showPostModal}
        onClose={() => setShowPostModal(false)}
        title="نشر منشور جديد في الرئيسية"
        subtitle={`باسم: ${activeMember.name}${hasSavedPostDraft ? ' · تم حفظ المسودة تلقائياً' : ''}`}
      >
        <form onSubmit={handleCreatePost} className="space-y-3.5">
          <input
            type="text"
            required
            autoFocus
            aria-label="عنوان المنشور"
            value={postTitle}
            onChange={(e) => setPostTitle(e.target.value)}
            placeholder="عنوان المنشور أو اليومية"
            className="w-full min-h-[44px] bg-[var(--bg-input)] border border-[var(--border-subtle)] focus:border-[var(--accent-primary)] rounded-[12px] px-3.5 text-sm text-[var(--text-primary)] outline-none"
          />

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[var(--text-secondary)]">
                محتوى المنشور
              </span>
              <button
                type="button"
                onClick={() => setPostEditorOpen(true)}
                className="text-xs font-semibold text-[var(--accent-primary)] inline-flex items-center gap-1 hover:underline"
              >
                <Expand className="w-3.5 h-3.5" />
                <span>محرر عائم مريح</span>
              </button>
            </div>
            <textarea
              required
              rows={4}
              aria-label="محتوى المنشور"
              value={postBody}
              onChange={(e) => setPostBody(e.target.value)}
              placeholder="اكتب التفاصيل التي تظهر في الصفحة الرئيسية للثلاثي..."
              className="w-full bg-[var(--bg-input)] border border-[var(--border-subtle)] focus:border-[var(--accent-primary)] rounded-[12px] p-3.5 text-sm text-[var(--text-primary)] outline-none"
            />
          </div>

          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[var(--text-secondary)]">
                ألبوم صور المنشور ({postAlbum.length}/4) — حفظ بالدقة الأصلية
              </span>
              <div className="flex items-center gap-2">
                <label className="btn-surface-pill min-h-[40px] px-3 rounded-full text-xs font-medium flex items-center gap-1.5 cursor-pointer">
                  <ImagePlus className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                  <span>{postUploading ? 'جاري المعالجة...' : 'إضافة صور (حتى 4)'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    disabled={postUploading || postAlbum.length >= 4}
                    onChange={handlePostFileUpload}
                    className="sr-only"
                  />
                </label>
                {postAlbum.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setPostAlbum([]);
                      setPostUploadError(null);
                    }}
                    className="min-h-[40px] px-3 rounded-full bg-[var(--danger-soft)] border border-[var(--danger-border)] text-xs text-[var(--danger)] flex items-center gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>مسح الكل</span>
                  </button>
                )}
              </div>
            </div>

            {postAlbum.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {postAlbum.map((item, idx) => (
                  <div
                    key={`${item.mediaId ?? 'preset'}_${idx}`}
                    className="relative aspect-square rounded-[12px] overflow-hidden bg-[var(--bg-surface-soft)] border border-[var(--border-subtle)]"
                  >
                    <img
                      src={item.previewUrl}
                      alt={`معاينة صورة ${idx + 1}`}
                      decoding="async"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                    <button
                      type="button"
                      aria-label={`إزالة صورة ${idx + 1}`}
                      onClick={() =>
                        setPostAlbum((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="absolute top-1.5 left-1.5 w-7 h-7 rounded-full bg-black/70 text-white flex items-center justify-center hover:bg-rose-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="flex flex-wrap gap-1.5">
              {PRESET_MEDIA_IMAGES.map((img) => {
                const alreadyAdded = postAlbum.some((item) => item.previewUrl === img.url);
                return (
                  <button
                    key={img.url}
                    type="button"
                    onClick={() => {
                      setPostUploadError(null);
                      setPostAlbum((prev) => {
                        if (prev.some((p) => p.previewUrl === img.url)) {
                          return prev.filter((p) => p.previewUrl !== img.url);
                        }
                        if (prev.length >= 4) return prev;
                        return [...prev, { previewUrl: img.url }];
                      });
                    }}
                    className={`min-h-[36px] px-3 py-1 rounded-full border text-xs font-medium ${
                      alreadyAdded
                        ? 'bg-[var(--accent-primary-soft)] border-[var(--accent-primary)] text-[var(--accent-primary)]'
                        : 'btn-surface-pill'
                    }`}
                  >
                    {img.label}
                  </button>
                );
              })}
            </div>

            {postUploadError && (
              <div
                role="alert"
                className="flex items-center gap-2 rounded-[12px] bg-[var(--danger-soft)] border border-[var(--danger-border)] px-3 py-2 text-xs text-[var(--danger)]"
              >
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{postUploadError}</span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 pt-1">
            <button
              type="submit"
              disabled={postUploading}
              className="btn-cta-emerald flex-1 min-h-[44px] rounded-[12px] disabled:opacity-60 text-sm font-bold flex items-center justify-center gap-1.5"
            >
              <Check className="w-4 h-4" />
              <span>نشر في الرئيسية</span>
            </button>
            <button
              type="button"
              onClick={() => setShowPostModal(false)}
              className="btn-surface-pill min-h-[44px] px-4 rounded-[12px] text-xs font-semibold"
            >
              إلغاء
            </button>
          </div>
        </form>
      </ActionModal>

      <FloatingTextEditorModal
        open={postEditorOpen}
        onClose={() => setPostEditorOpen(false)}
        title="تحرير محتوى المنشور"
        value={postBody}
        onChange={setPostBody}
        draftSavedLabel="تُحفظ المسودة تلقائياً ولو أغلقت التطبيق"
      />

      {/* Modal 5: Create 24h Ephemeral Story */}
      <ActionModal
        open={showSnapModal}
        onClose={() => setShowSnapModal(false)}
        title="إضافة لحظة فورية (تختفي بعد 24 ساعة)"
        subtitle={`باسم: ${activeMember.name}`}
      >
        <form onSubmit={handleSendSnap} className="space-y-3.5">
          <div className="aspect-[16/10] rounded-[16px] overflow-hidden bg-[var(--bg-input)] border border-[var(--border-subtle)]">
            <img
              src={snapImage}
              alt="معاينة القصة"
              decoding="async"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            {PRESET_MEDIA_IMAGES.map((preset) => (
              <button
                key={preset.url}
                type="button"
                onClick={() => {
                  setSnapImage(preset.url);
                  setSnapMediaId(undefined);
                  setSnapOriginalDataUrl(undefined);
                  setSnapUploadError(null);
                }}
                className={`min-h-[38px] px-3 py-1.5 rounded-[12px] border text-xs font-medium ${
                  snapImage === preset.url
                    ? 'bg-[var(--accent-primary-soft)] border-[var(--accent-primary)] text-[var(--accent-primary)] font-semibold'
                    : 'btn-surface-pill'
                }`}
              >
                {preset.label}
              </button>
            ))}
            <label className="min-h-[38px] px-3 py-1.5 rounded-[12px] btn-surface-pill text-xs font-medium flex items-center gap-1.5 cursor-pointer">
              <ImagePlus className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
              <span>{snapUploading ? 'جاري المعالجة...' : 'رفع صورة بالدقة الأصلية'}</span>
              <input
                type="file"
                accept="image/*"
                disabled={snapUploading}
                onChange={handleSnapFileUpload}
                className="sr-only"
              />
            </label>
          </div>

          {snapUploadError && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-[12px] bg-[var(--danger-soft)] border border-[var(--danger-border)] px-3 py-2 text-xs text-[var(--danger)]"
            >
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{snapUploadError}</span>
            </div>
          )}

          <select
            aria-label="المنطقة"
            value={snapDistrict}
            onChange={(e) => setSnapDistrict(e.target.value)}
            className="w-full min-h-[44px] bg-[var(--bg-input)] border border-[var(--border-subtle)] focus:border-[var(--accent-primary)] rounded-[12px] px-3 text-sm text-[var(--text-primary)] outline-none"
          >
            {districts.length === 0 ? (
              <option value="ولاية وهران">ولاية وهران</option>
            ) : (
              districts.map((d) => (
                <option key={d.id} value={d.loreName}>
                  {d.loreName}
                </option>
              ))
            )}
          </select>

          <input
            type="text"
            required
            autoFocus
            aria-label="تعليق اللحظة الفورية"
            value={snapCaption}
            onChange={(e) => setSnapCaption(e.target.value)}
            placeholder="تعليق سريع يظهر على قصتك..."
            className="w-full min-h-[44px] bg-[var(--bg-input)] border border-[var(--border-subtle)] focus:border-[var(--accent-primary)] rounded-[12px] px-3 text-sm text-[var(--text-primary)] outline-none"
          />

          <div className="flex items-center gap-2 pt-1">
            <button
              type="submit"
              disabled={snapUploading}
              className="flex-1 min-h-[44px] rounded-[12px] btn-cta-emerald disabled:opacity-60 text-sm font-bold"
            >
              نشر القصة (24 ساعة)
            </button>
            <button
              type="button"
              onClick={() => setShowSnapModal(false)}
              className="min-h-[44px] px-4 rounded-[12px] btn-surface-pill text-xs font-medium"
            >
              إلغاء
            </button>
          </div>
        </form>
      </ActionModal>

      {/* Modal 6: Update Own Presence */}
      <ActionModal
        open={showStatusModal}
        onClose={() => setShowStatusModal(false)}
        title="تحديث حالتك وملاحظتك"
        subtitle={`الحساب النشط: ${activeMember.name}`}
      >
        <form onSubmit={handleStatusSubmit} className="space-y-4">
          <div className="space-y-2">
            <span className="block text-xs text-[var(--text-secondary)]">اختر حالتك الآن</span>
            <div className="flex flex-wrap gap-2">
              {PRESENCE_OPTIONS.map((code) => {
                const meta = PRESENCE_META[code];
                const isSelected = draftPresence === code;
                return (
                  <button
                    key={code}
                    type="button"
                    onClick={() => setDraftPresence(code)}
                    className={`min-h-[44px] px-3.5 py-1.5 rounded-full border text-xs font-semibold flex items-center gap-2 whitespace-nowrap ${
                      isSelected
                        ? `${meta.badgeBg} ${meta.colorClass}`
                        : 'bg-[var(--bg-input)] border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: meta.dotColor }}
                      aria-hidden="true"
                    />
                    <span>{meta.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label
              htmlFor="custom-status-input"
              className="block text-xs text-[var(--text-secondary)] mb-1"
            >
              رسالة حالة قصيرة
            </label>
            <input
              id="custom-status-input"
              type="text"
              maxLength={60}
              autoFocus
              aria-label="رسالة حالة قصيرة"
              value={customInput}
              onChange={(e) => setCustomInput(e.target.value)}
              placeholder="أضف ملاحظة قصيرة لحالتك..."
              className="w-full min-h-[44px] bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-[12px] px-3.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-faint)] focus:outline-none focus:border-[var(--accent-primary)]"
            />
          </div>

          <div className="flex items-center gap-2 pt-1">
            <button
              type="submit"
              className="flex-1 min-h-[44px] px-4 rounded-[12px] btn-cta-emerald text-sm font-bold flex items-center justify-center gap-1.5"
            >
              <Check className="w-4 h-4" />
              <span>حفظ الحالة</span>
            </button>
            <button
              type="button"
              onClick={() => setShowStatusModal(false)}
              className="min-h-[44px] px-4 rounded-[12px] btn-surface-pill text-xs font-semibold"
            >
              إلغاء
            </button>
          </div>
        </form>
      </ActionModal>
    </div>
  );
}
