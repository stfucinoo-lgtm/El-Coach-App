import { useState } from 'react';
import {
  AlertCircle,
  Award,
  BookmarkCheck,
  BookmarkPlus,
  BookOpen,
  Camera,
  Check,
  ChevronLeft,
  Edit3,
  Expand,
  FileText,
  Heart,
  ImagePlus,
  MapPin,
  MessageSquare,
  Plus,
  Trash2,
  Trophy,
  Wallet,
} from 'lucide-react';
import { PRESENCE_META } from '../../data/seedData';
import { useDraftStorage } from '../../hooks/useDraftStorage';
import {
  computeFinancialGoalBreakdown,
  filterActiveStories,
  formatRemainingStoryHours,
} from '../../logic/tacticalRules';
import { useClub } from '../../store/ClubContext';
import type { Member } from '../../types/club';
import { prepareOriginalAndPreviewMedia } from '../../utils/originalMediaStore';
import { ActionModal, FloatingTextEditorModal } from '../common/ActionModal';
import { BadgesGrid, PinnedBadgeFlair } from '../common/BadgesGrid';
import { ImageLightboxModal } from '../common/ImageLightboxModal';
import { MemberAvatar } from '../common/MemberAvatar';
import { OudnaMonthlyVoteCard } from '../common/OudnaMonthlyVoteCard';
import { PostFeedCard } from '../common/PostFeedCard';
import { SavedMemoriesModal } from '../common/SavedMemoriesModal';
import { EmptyState, SegmentedControl } from '../ui/StudioPrimitives';

type ProfileFeedTab = 'posts' | 'snaps' | 'contributions';

const PRESET_POST_IMAGES = [
  {
    label: 'إطلالة السطح الليلية',
    url: '/src/assets/images/instant_rooftop_night_1796428451052.jpg',
  },
  {
    label: 'مكتب جلسة التداول',
    url: '/src/assets/images/instant_trading_desk_1796428453471.jpg',
  },
];

interface MemberProfileSectionProps {
  onOpenSettings: () => void;
}

export function MemberProfileSection({
  onOpenSettings,
}: MemberProfileSectionProps) {
  const {
    members,
    activeMember,
    onlineByMember,
    selectedProfileId,
    setSelectedProfileId,
    leaderboard,
    badgesByMember,
    goals,
    posts,
    postComments,
    snaps,
    savedMemories,
    words,
    achievements,
    setPinnedBadge,
    saveSnapToMemories,
    addPrivatePost,
    togglePostLike,
    togglePostDislike,
    addPostComment,
    toggleCommentLike,
    toggleCommentDislike,
    toggleSnapReaction,
    setActiveSection,
    openMemberProfile,
  } = useClub();

  const [feedTab, setFeedTab] = useState<ProfileFeedTab>('posts');
  const [showAllBadgesModal, setShowAllBadgesModal] = useState(false);
  const [showMemoriesModal, setShowMemoriesModal] = useState(false);
  const [showPostModal, setShowPostModal] = useState(false);
  const [postTitle, setPostTitle, clearPostTitleDraft] = useDraftStorage<string>(
    `profile_post_title_${activeMember.id}`,
    ''
  );
  const [postBody, setPostBody, clearPostBodyDraft, hasSavedPostDraft] =
    useDraftStorage<string>(`profile_post_body_${activeMember.id}`, '');
  const [postAlbum, setPostAlbum] = useState<
    { previewUrl: string; mediaId?: string; originalDataUrl?: string }[]
  >([]);
  const [postUploading, setPostUploading] = useState(false);
  const [postUploadError, setPostUploadError] = useState<string | null>(null);
  const [postEditorOpen, setPostEditorOpen] = useState(false);
  const [zoomTarget, setZoomTarget] = useState<
    | { kind: 'post'; id: string; author?: Member; initialIndex?: number }
    | { kind: 'comment'; id: string; author?: Member }
    | null
  >(null);

  const member =
    members.find((m) => m.id === selectedProfileId) ?? activeMember;
  const isOwnProfile = member.id === activeMember.id;
  const standingIdx = leaderboard.findIndex((s) => s.memberId === member.id);
  const standing = standingIdx >= 0 ? leaderboard[standingIdx] : undefined;
  const rank = standingIdx >= 0 ? standingIdx + 1 : 1;
  const memberBadges = badgesByMember[member.id] ?? [];
  const earnedBadgesCount = memberBadges.filter((b) => b.earned).length;
  const presenceMeta = PRESENCE_META[member.presence];
  const savedSnapIds = new Set(
    savedMemories.map((mem) => mem.snapId).filter((id): id is string => Boolean(id))
  );

  const memberPosts = posts.filter((p) => p.authorId === member.id);
  const memberSnaps = filterActiveStories(snaps).filter(
    (s) => s.senderId === member.id
  );
  const memberWords = words.filter((w) => w.authorId === member.id);
  const memberAchievements = achievements.filter(
    (a) => a.authorId === member.id
  );
  const zoomedPost =
    zoomTarget?.kind === 'post'
      ? posts.find((p) => p.id === zoomTarget.id)
      : undefined;
  const zoomedComment =
    zoomTarget?.kind === 'comment'
      ? postComments.find((c) => c.id === zoomTarget.id)
      : undefined;

  const totalGoalContribution = goals
    .filter((g) => g.category === 'finance' || g.category === 'trading')
    .reduce((sum, g) => {
      const breakdown = computeFinancialGoalBreakdown(g, members);
      const item = breakdown.byMember.find((i) => i.memberId === member.id);
      return sum + (item?.amount ?? 0);
    }, 0);

  const handlePostFileUpload = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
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
      const preparedItems = await Promise.all(
        files.slice(0, remainingSlots).map((file) => prepareOriginalAndPreviewMedia(file))
      );
      setPostAlbum((prev) => [
        ...prev,
        ...preparedItems.map((item) => ({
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
    setFeedTab('posts');
  };

  return (
    <div className="space-y-5">
      {/* 1. Interactive Liquid Glass Member Switcher */}
      <div
        role="tablist"
        aria-label="اختيار الملف الشخصي"
        className="liquid-glass rounded-full p-1 grid grid-cols-3 gap-1"
      >
        {members.map((m) => {
          const active = m.id === member.id;
          return (
            <button
              key={m.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSelectedProfileId(m.id)}
              className={`min-h-[44px] px-2.5 sm:px-3 py-1.5 rounded-full flex items-center justify-center sm:justify-start gap-2 text-right transition-all ${
                active
                  ? 'btn-cta-solid shadow-sm'
                  : 'border border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
              }`}
            >
              <MemberAvatar
                name={m.name}
                avatarUrl={m.avatarUrl}
                accentColor={m.accentColor}
                size="sm"
                rounded="full"
                presence={m.presence}
                online={onlineByMember[m.id]}
              />
              <span className="text-xs font-bold truncate">
                {m.name.split(' ')[0]}
              </span>
            </button>
          );
        })}
      </div>

      {/* 2. Clean Identity Hero Card */}
      <section className="rounded-[24px] clean-card overflow-hidden">
        <div
          className="relative h-28 sm:h-36 overflow-hidden border-b border-[var(--border-subtle)]"
          style={{
            background: `radial-gradient(circle at 82% 24%, ${member.accentColor}34 0%, ${member.accentColor}10 46%, var(--bg-surface-soft) 100%)`,
          }}
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 600 140"
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-0 w-full h-full opacity-35"
          >
            <path
              d="M0 95 Q 140 45, 290 85 T 600 55"
              fill="none"
              stroke={member.accentColor}
              strokeWidth="2"
            />
          </svg>
        </div>

        <div className="px-5 sm:px-6 pb-5 sm:pb-6 space-y-5">
          {/* Portrait + Status Note + Unified Single Action Row */}
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 -mt-9 sm:-mt-11 relative z-10">
            <div className="flex items-end gap-3.5 min-w-0">
              <div className="rounded-2xl p-1 bg-[var(--bg-surface)] shrink-0 shadow-lg border border-[var(--border-subtle)]">
                <MemberAvatar
                  name={member.name}
                  avatarUrl={member.avatarUrl}
                  accentColor={member.accentColor}
                  size="lg"
                  rounded="xl"
                  hasGoldenPen={standing?.hasGoldenPen}
                  presence={member.presence}
                  online={onlineByMember[member.id]}
                />
              </div>

              {member.customStatus && (
                <div className="mb-1 max-w-[240px] rounded-2xl rounded-br-sm bg-[var(--bg-surface)] border border-[var(--border-strong)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] shadow-sm truncate">
                  «{member.customStatus}»
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {isOwnProfile && (
                <>
                  <button
                    type="button"
                    onClick={() => setShowPostModal(true)}
                    className="btn-cta-emerald min-h-[44px] px-3.5 sm:px-4 rounded-full text-xs font-bold flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Plus className="w-4 h-4" />
                    <span>منشور جديد</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onOpenSettings()}
                    className="btn-surface-pill min-h-[44px] px-3 sm:px-3.5 rounded-full text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Edit3 className="w-4 h-4 text-[var(--accent-primary)]" />
                    <span className="sm:hidden">تعديل الملف</span>
                    <span className="hidden sm:inline">تعديل الملف الشخصي</span>
                  </button>
                </>
              )}

              <button
                type="button"
                aria-label="الانتقال إلى الدردشة"
                onClick={() => setActiveSection('comms')}
                className="btn-surface-pill w-11 h-11 rounded-full flex items-center justify-center shrink-0"
              >
                <MessageSquare className="w-4 h-4 text-[var(--text-muted)]" />
              </button>
            </div>
          </div>

          {/* Inline Name + Pinned Badge + Role + Metadata */}
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <h2 className="text-2xl font-extrabold font-display text-[var(--text-primary)]">
                {member.name}
              </h2>
              <PinnedBadgeFlair
                badgeId={member.pinnedBadgeId}
                badges={memberBadges}
                size="sm"
              />
              <span className="text-sm font-semibold text-[var(--accent-primary)]">
                {member.loreTitle || 'عضو الثلاثي'}
              </span>
              <span
                className={`text-xs font-semibold ${
                  onlineByMember[member.id] ? 'text-[var(--success)]' : 'text-[var(--text-faint)]'
                }`}
              >
                · {onlineByMember[member.id] ? 'متصل الآن' : 'غير متصل'}
              </span>
              <span className={`text-xs font-semibold ${presenceMeta.colorClass}`}>
                · {presenceMeta.label}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
              {member.deviceLabel && (
                <>
                  <span>{member.deviceLabel}</span>
                  <span aria-hidden="true">·</span>
                </>
              )}
              <span className="inline-flex items-center gap-1 text-[var(--text-secondary)]">
                <MapPin className="w-3.5 h-3.5 text-[var(--accent-primary)] shrink-0" />
                <span>{member.location.lorePlaceName}</span>
              </span>
            </div>

            {member.bio ? (
              <p className="text-sm text-[var(--text-secondary)] leading-relaxed max-w-2xl pt-1">
                {member.bio}
              </p>
            ) : (
              <p className="text-xs text-[var(--text-faint)] pt-1">
                {isOwnProfile
                  ? 'لم تضف نبذة شخصية بعد — أضف نبذة من زر تعديل الملف.'
                  : 'لا توجد نبذة شخصية مكتوبة لهذا العضو بعد.'}
              </p>
            )}
          </div>

          {/* Unboxed Hairline Metrics Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x rtl:sm:divide-x-reverse divide-[var(--border-subtle)] rounded-2xl bg-[var(--bg-surface-soft)] border border-[var(--border-subtle)] overflow-hidden">
            <div className="p-3.5 space-y-0.5">
              <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
                <span>الدوري</span>
                <Trophy className="w-4 h-4 text-[var(--accent-primary)]" />
              </div>
              <div className="text-sm sm:text-base font-bold font-mono-nums tabular-nums text-[var(--text-primary)]">
                {standing?.totalPoints ?? 0} نقطة · #{rank}
              </div>
            </div>

            <div className="p-3.5 space-y-0.5">
              <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
                <span>الرصيد الشخصي</span>
                <Wallet className="w-4 h-4 text-[var(--success)]" />
              </div>
              <div className="text-sm sm:text-base font-bold font-mono-nums tabular-nums text-[var(--text-primary)]">
                {member.personalBalance.toLocaleString('en-US')} DA
              </div>
              {totalGoalContribution > 0 && (
                <div className="text-xs font-mono-nums text-[var(--text-muted)]">
                  الأهداف: {totalGoalContribution.toLocaleString('en-US')} DA
                </div>
              )}
            </div>

            <div className="p-3.5 space-y-0.5">
              <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
                <span>المنشورات والصور</span>
                <FileText className="w-4 h-4 text-[var(--info)]" />
              </div>
              <div className="text-sm sm:text-base font-bold font-mono-nums tabular-nums text-[var(--text-primary)]">
                {memberPosts.length} منشور · {memberSnaps.length} صورة
              </div>
            </div>

            <div className="p-3.5 space-y-0.5">
              <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
                <span>الأوسمة</span>
                <Award className="w-4 h-4 text-[var(--accent-primary)]" />
              </div>
              <div
                dir="ltr"
                className="text-sm sm:text-base font-bold font-mono-nums tabular-nums text-[var(--accent-primary)] text-right"
              >
                {earnedBadgesCount} / {memberBadges.length}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Clean Badges Showcase */}
      <section className="rounded-[24px] clean-card p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Award className="w-4 h-4 text-[var(--accent-primary)] shrink-0" />
            <h3 className="text-sm font-bold font-display text-[var(--text-primary)] truncate">
              أوسمة {member.name.split(' ')[0]}
            </h3>
            <span
              dir="ltr"
              className="text-xs font-mono-nums font-bold text-[var(--accent-primary)] shrink-0"
            >
              {earnedBadgesCount}/{memberBadges.length}
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowMemoriesModal(true)}
              className="min-h-[36px] px-3 rounded-full btn-surface-pill text-xs font-semibold flex items-center gap-1.5"
            >
              <BookmarkCheck className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
              <span>أرشيف الذكريات ({savedMemories.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setShowAllBadgesModal(true)}
              className="min-h-[36px] px-2.5 rounded-full hover:bg-[var(--bg-hover)] text-xs font-semibold text-[var(--accent-primary)] flex items-center gap-0.5 transition-colors"
            >
              <span>عرض الكل</span>
              <ChevronLeft className="w-4 h-4" />
            </button>
          </div>
        </div>

        <BadgesGrid
          badges={memberBadges}
          variant="profile"
          pinnedBadgeId={member.pinnedBadgeId}
          onPinBadge={isOwnProfile ? setPinnedBadge : undefined}
          onShowAll={() => setShowAllBadgesModal(true)}
        />
      </section>

      <OudnaMonthlyVoteCard />

      {/* 4. Member Content Feed */}
      <section className="space-y-4">
        <SegmentedControl
          ariaLabel="أقسام نشاط الملف الشخصي"
          value={feedTab}
          onChange={setFeedTab}
          options={[
            {
              id: 'posts',
              label: 'المنشورات',
              icon: FileText,
              badge: memberPosts.length,
            },
            {
              id: 'snaps',
              label: 'الصور الفورية',
              icon: Camera,
              badge: memberSnaps.length,
            },
            {
              id: 'contributions',
              label: 'المعجم والإنجازات',
              icon: BookOpen,
              badge: memberWords.length + memberAchievements.length,
            },
          ]}
        />

        {feedTab === 'posts' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {memberPosts.length === 0 ? (
              <div className="lg:col-span-2">
                <EmptyState
                  icon={FileText}
                  title={`لم ينشر ${member.name.split(' ')[0]} منشورات بعد`}
                  description="ستظهر هنا كل اليوميات والمنشورات الخاصة بهذا العضو."
                  action={
                    isOwnProfile ? (
                      <button
                        type="button"
                        onClick={() => setShowPostModal(true)}
                        className="btn-cta-emerald min-h-[44px] px-5 rounded-full text-xs font-bold inline-flex items-center gap-1.5"
                      >
                        <Plus className="w-4 h-4" />
                        <span>نشر أول منشور في ملفي</span>
                      </button>
                    ) : undefined
                  }
                />
              </div>
            ) : (
              memberPosts.map((post) => (
                <PostFeedCard
                  key={post.id}
                  post={post}
                  author={member}
                  members={members}
                  comments={postComments.filter((c) => c.postId === post.id)}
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
                      author: a ?? member,
                      initialIndex,
                    })
                  }
                  onOpenCommentZoom={(c, a) =>
                    setZoomTarget({ kind: 'comment', id: c.id, author: a })
                  }
                />
              ))
            )}
          </div>
        )}

        {feedTab === 'snaps' && (
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3 sm:gap-4">
            {memberSnaps.length === 0 ? (
              <div className="col-span-2 md:col-span-3">
                <EmptyState
                  icon={Camera}
                  title="لا توجد صور فورية نشطة"
                  description={`تظهر هنا الصور الفورية المرسلة من ${member.name} خلال آخر 24 ساعة.`}
                />
              </div>
            ) : (
              memberSnaps.map((snap) => {
                const isSaved = savedSnapIds.has(snap.id);
                return (
                  <article
                    key={snap.id}
                    className="group relative aspect-[3/4] sm:aspect-[4/5] rounded-[24px] overflow-hidden bg-slate-900 border border-[var(--border-subtle)] shadow-sm"
                  >
                    <img
                      src={snap.imageUrl}
                      alt={snap.caption}
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-black/25 pointer-events-none" />

                    <div className="absolute top-3 right-3 left-3 flex items-center justify-between gap-1.5 text-xs text-white/95">
                      <span className="truncate font-semibold drop-shadow">
                        {snap.districtName}
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            saveSnapToMemories(snap.id);
                          }}
                          disabled={isSaved}
                          aria-label={isSaved ? 'محفوظة في الذكريات' : 'حفظ في الذكريات'}
                          className={`min-h-[34px] px-2 rounded-full backdrop-blur-md border text-[11px] font-bold flex items-center gap-1 ${
                            isSaved
                              ? 'bg-emerald-500/85 border-emerald-300 text-slate-950'
                              : 'bg-black/50 border-white/25 text-white hover:bg-black/75'
                          }`}
                        >
                          {isSaved ? (
                            <BookmarkCheck className="w-3.5 h-3.5" />
                          ) : (
                            <BookmarkPlus className="w-3.5 h-3.5" />
                          )}
                          <span>{isSaved ? 'محفوظة' : 'حفظ'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleSnapReaction(snap.id)}
                          aria-label={`إعجاب بالصورة ${snap.caption}`}
                          className={`min-h-[34px] px-2.5 rounded-full backdrop-blur-md border text-xs flex items-center gap-1 shrink-0 ${
                            snap.reactions.includes(activeMember.id)
                              ? 'bg-rose-500/35 border-rose-400/70 text-rose-100'
                              : 'bg-black/45 border-white/25 text-white'
                          }`}
                        >
                          <Heart className="w-3.5 h-3.5" />
                          <span className="font-mono-nums">
                            {snap.reactions.length}
                          </span>
                        </button>
                      </div>
                    </div>

                    <div className="absolute bottom-3 right-3 left-3 space-y-0.5">
                      <p className="text-xs sm:text-sm font-semibold text-white line-clamp-2 drop-shadow">
                        {snap.caption}
                      </p>
                      <span className="text-xs font-mono-nums text-white/85">
                        {formatRemainingStoryHours(snap)}
                      </span>
                    </div>
                  </article>
                );
              })
            )}
          </div>
        )}

        {feedTab === 'contributions' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="clean-card rounded-[20px] p-5 space-y-3">
              <h4 className="text-sm font-bold font-display text-[var(--text-primary)]">
                كلمات المعجم ({memberWords.length})
              </h4>
              {memberWords.length === 0 ? (
                <p className="text-xs text-[var(--text-faint)]">
                  لم يضف كلمات للمعجم بعد.
                </p>
              ) : (
                <div className="divide-y divide-[var(--border-subtle)]">
                  {memberWords.map((word) => {
                    const ratings = Object.values(word.ratings).filter(
                      (r): r is number => typeof r === 'number'
                    );
                    const avg =
                      ratings.length > 0
                        ? Math.round(
                            ratings.reduce((a, b) => a + b, 0) / ratings.length
                          )
                        : 0;
                    return (
                      <div
                        key={word.id}
                        className="py-3 first:pt-0 last:pb-0 space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-bold text-[var(--accent-primary)]">
                            {word.term}
                          </span>
                          <span className="text-xs font-mono-nums text-[var(--text-secondary)]">
                            {avg}/100
                          </span>
                        </div>
                        <p className="text-xs text-[var(--text-secondary)]">
                          {word.meaning}
                        </p>
                        {word.example && (
                          <p className="text-xs text-[var(--text-muted)]">
                            مثال: «{word.example}»
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="clean-card rounded-[20px] p-5 space-y-3">
              <h4 className="text-sm font-bold font-display text-[var(--text-primary)]">
                إنجازات الدوري المقترحة ({memberAchievements.length})
              </h4>
              {memberAchievements.length === 0 ? (
                <p className="text-xs text-[var(--text-faint)]">
                  لم يسجل إنجازات في الدوري بعد.
                </p>
              ) : (
                <div className="divide-y divide-[var(--border-subtle)]">
                  {memberAchievements.map((ach) => {
                    const score = Object.values(ach.votes).reduce<number>(
                      (sum, v) => sum + (v ?? 0),
                      0
                    );
                    return (
                      <div
                        key={ach.id}
                        className="py-3 first:pt-0 last:pb-0 space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-bold text-[var(--text-primary)]">
                            {ach.title}
                          </span>
                          <span className="text-xs font-mono-nums font-semibold text-[var(--success)]">
                            {score >= 0 ? `+${score}` : score} نقطة
                          </span>
                        </div>
                        <p className="text-xs text-[var(--text-muted)]">
                          {ach.description}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </section>

      <ActionModal
        open={showAllBadgesModal}
        onClose={() => setShowAllBadgesModal(false)}
        title={`أوسمة وألقاب ${member.name}`}
        subtitle={`المكتسبة: ${earnedBadgesCount} من ${memberBadges.length}`}
      >
        <div className="space-y-5">
          <BadgesGrid
            badges={memberBadges}
            pinnedBadgeId={member.pinnedBadgeId}
            onPinBadge={isOwnProfile ? setPinnedBadge : undefined}
          />
          <OudnaMonthlyVoteCard />
        </div>
      </ActionModal>

      <SavedMemoriesModal
        open={showMemoriesModal}
        onClose={() => setShowMemoriesModal(false)}
      />

      <ActionModal
        open={showPostModal}
        onClose={() => setShowPostModal(false)}
        title="نشر منشور جديد في ملفك الشخصي"
        subtitle={`باسم: ${activeMember.name}${hasSavedPostDraft ? ' · تم حفظ المسودة تلقائياً' : ''}`}
      >
        <form onSubmit={handleCreatePost} className="space-y-4">
          <input
            type="text"
            required
            autoFocus
            aria-label="عنوان المنشور"
            value={postTitle}
            onChange={(e) => setPostTitle(e.target.value)}
            placeholder="عنوان المنشور أو اليومية"
            className="w-full min-h-[44px] bg-[var(--bg-input)] border border-[var(--border-subtle)] focus:border-[var(--accent-primary)] rounded-xl px-3.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-faint)] outline-none"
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
              placeholder="اكتب ما تريد مشاركته في ملفك الشخصي مع الثلاثي..."
              className="w-full bg-[var(--bg-input)] border border-[var(--border-subtle)] focus:border-[var(--accent-primary)] rounded-xl p-3.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-faint)] outline-none"
            />
          </div>

          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[var(--text-secondary)]">
                ألبوم صور المنشور ({postAlbum.length}/4) — حفظ بالدقة الأصلية
              </span>
              <div className="flex items-center gap-2">
                <label className="btn-surface-pill min-h-[40px] px-3 rounded-full text-xs font-medium flex items-center gap-1.5 cursor-pointer">
                  <ImagePlus className="w-4 h-4 text-[var(--accent-primary)]" />
                  <span>
                    {postUploading ? 'جاري المعالجة...' : 'إضافة صور (حتى 4)'}
                  </span>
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
                    className="relative aspect-square rounded-xl overflow-hidden bg-[var(--bg-surface-soft)] border border-[var(--border-subtle)]"
                  >
                    <img
                      src={item.previewUrl}
                      alt={`معاينة صورة ${idx + 1}`}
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
              {PRESET_POST_IMAGES.map((img) => {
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
                        : 'bg-[var(--bg-surface-soft)] border-[var(--border-subtle)] text-[var(--text-muted)]'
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
                className="flex items-center gap-2 rounded-xl bg-[var(--danger-soft)] border border-[var(--danger-border)] px-3 py-2 text-xs text-[var(--danger)]"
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
              className="btn-cta-emerald flex-1 min-h-[44px] rounded-xl disabled:opacity-60 text-sm font-bold flex items-center justify-center gap-1.5"
            >
              <Check className="w-4 h-4" />
              <span>نشر في الملف</span>
            </button>
            <button
              type="button"
              onClick={() => setShowPostModal(false)}
              className="btn-surface-pill min-h-[44px] px-4 rounded-xl text-xs font-semibold"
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
            ? `${zoomTarget?.author?.name ?? member.name} · ${zoomedPost.createdAt}`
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
            ? zoomedPost.likes?.length ?? 0
            : zoomedComment?.likes?.length ?? 0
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
            ? zoomedPost.dislikes?.length ?? 0
            : zoomedComment?.dislikes?.length ?? 0
        }
        onToggleDislike={
          zoomedPost
            ? () => togglePostDislike(zoomedPost.id)
            : zoomedComment
              ? () => toggleCommentDislike(zoomedComment.id)
              : undefined
        }
      />
    </div>
  );
}
