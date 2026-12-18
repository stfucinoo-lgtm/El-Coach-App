import { useEffect, useState } from 'react';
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
import { EmptyState, StatusDot } from '../ui/StudioPrimitives';
import { CoverCropSheet } from './CoverCropSheet';

type ProfileFeedTab = 'posts' | 'badges' | 'memories' | 'contributions';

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
    updateMemberCover,
    removeMemberCover,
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

  const [showCoverSheet, setShowCoverSheet] = useState(false);
  const [coverLoaded, setCoverLoaded] = useState(false);
  const [coverError, setCoverError] = useState(false);

  const member =
    members.find((m) => m.id === selectedProfileId) ?? activeMember;
  const activeCoverUrl = member.coverUrl ?? null;
  const isOwnProfile = member.id === activeMember.id;

  useEffect(() => {
    setCoverLoaded(false);
    setCoverError(false);
  }, [activeCoverUrl]);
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
  const memberMemories = savedMemories.filter(
    (mem) => mem.senderId === member.id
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

  const profileTabs: { id: ProfileFeedTab; label: string; count: number }[] = [
    { id: 'posts', label: 'المنشورات', count: memberPosts.length },
    { id: 'badges', label: 'الأوسمة', count: earnedBadgesCount },
    {
      id: 'memories',
      label: 'الذكريات',
      count: memberSnaps.length + memberMemories.length,
    },
    {
      id: 'contributions',
      label: 'المساهمات',
      count: memberWords.length + memberAchievements.length,
    },
  ];

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      {/* 1. Sleek 3-Member Switcher */}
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
              className={`min-h-[44px] px-2.5 sm:px-3.5 py-1.5 rounded-full flex items-center justify-center sm:justify-start gap-2 text-start transition-all duration-150 ease-out active:scale-[0.97] ${
                active
                  ? 'bg-[var(--accent-primary-soft)] text-[var(--accent-primary)] font-bold'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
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
              <span className="text-sm font-semibold truncate">
                {m.name.split(' ')[0]}
              </span>
            </button>
          );
        })}
      </div>

      {/* 2. Ref 2 Profile Hero: Fading Cover, Centered Overlapping Avatar, Name + Badges, 3-Stat Hairline Row, Action Buttons */}
      <section className="overflow-hidden">
        {/* Cover Image / Gradient Fallback (3:1) Fading Smoothly into Canvas Background */}
        <div
          className="relative aspect-[3/1] w-full rounded-t-[24px] overflow-hidden"
          style={{
            background: `radial-gradient(ellipse 85% 95% at 50% 18%, ${member.accentColor}48 0%, ${member.accentColor}16 48%, var(--bg-canvas) 100%)`,
          }}
        >
          {activeCoverUrl && !coverError ? (
            <>
              {!coverLoaded && (
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-[var(--bg-surface-soft)] animate-skeleton"
                />
              )}
              <img
                key={activeCoverUrl}
                src={activeCoverUrl}
                alt={`صورة غلاف ${member.name}`}
                decoding="async"
                onLoad={() => {
                  setCoverLoaded(true);
                  setCoverError(false);
                }}
                onError={() => {
                  setCoverError(true);
                  setCoverLoaded(false);
                }}
                className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-200 ease-out ${
                  coverLoaded ? 'opacity-100' : 'opacity-0'
                }`}
              />
            </>
          ) : (
            <svg
              aria-hidden="true"
              viewBox="0 0 800 180"
              preserveAspectRatio="none"
              className="pointer-events-none absolute inset-0 w-full h-full opacity-25"
            >
              <path
                d="M0 115 Q 200 40, 420 105 T 800 65"
                fill="none"
                stroke={member.accentColor}
                strokeWidth="2"
              />
            </svg>
          )}

          {/* Smooth fade into canvas */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'linear-gradient(to bottom, transparent 15%, var(--bg-canvas) 100%)',
            }}
          />

          {/* Own Profile Edit Cover Button (44x44) */}
          {isOwnProfile && (
            <button
              type="button"
              onClick={() => setShowCoverSheet(true)}
              aria-label="تعديل صورة الغلاف"
              title="تعديل صورة الغلاف"
              className="absolute top-3 end-3 z-10 w-11 h-11 rounded-full bg-black/55 hover:bg-black/70 backdrop-blur-md border border-white/15 text-white flex items-center justify-center transition-all duration-150 ease-out active:scale-[0.97]"
            >
              <Camera className="w-5 h-5" strokeWidth={1.9} />
            </button>
          )}
        </div>

        {/* Centered Overlapping Avatar + Identity */}
        <div className="relative z-10 -mt-12 sm:-mt-14 flex flex-col items-center text-center px-4 space-y-5">
          <div className="rounded-full p-1 bg-[var(--bg-canvas)]">
            <MemberAvatar
              name={member.name}
              avatarUrl={member.avatarUrl}
              accentColor={member.accentColor}
              size="xl"
              rounded="full"
              hasGoldenPen={standing?.hasGoldenPen}
              presence={member.presence}
              online={onlineByMember[member.id]}
            />
          </div>

          <div className="space-y-2.5 max-w-xl">
            <h1 className="text-[28px] sm:text-[34px] font-bold font-display text-[var(--text-primary)] leading-[1.3]">
              {member.name}
            </h1>

            {/* ONE Primary Badge (role/founder) + Muted Chips for Other Roles & Status */}
            <div className="flex flex-wrap items-center justify-center gap-2">
              <span className="inline-flex items-center px-3 py-1 rounded-full bg-[var(--accent-primary-soft)] text-[var(--accent-primary)] text-xs font-bold">
                {member.loreTitle || 'عضو الثلاثي'}
              </span>

              <PinnedBadgeFlair
                badgeId={member.pinnedBadgeId}
                badges={memberBadges}
                size="sm"
              />

              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--bg-chip)] text-xs text-[var(--text-secondary)]">
                <StatusDot
                  variant={onlineByMember[member.id] ? 'online' : 'offline'}
                  size="xs"
                  ring={false}
                />
                <span>
                  {onlineByMember[member.id] ? 'متصل' : 'غير متصل'} · {presenceMeta.label}
                </span>
              </span>

              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--bg-chip)] text-xs text-[var(--text-secondary)]">
                <MapPin className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" strokeWidth={1.85} />
                <span>{member.location.lorePlaceName}</span>
              </span>
            </div>

            {member.customStatus && (
              <p className="text-sm font-medium text-[var(--text-primary)]">
                «{member.customStatus}»
              </p>
            )}

            {member.bio && (
              <p className="text-sm sm:text-base text-[var(--text-secondary)] leading-[1.6]">
                {member.bio}
              </p>
            )}
          </div>

          {/* 3 Large Stats Row Separated by Thin Hairline Dividers (No Nested Cards) */}
          <div className="w-full max-w-lg grid grid-cols-3 divide-x rtl:divide-x-reverse divide-[var(--border-subtle)] pt-2">
            <div className="px-2 sm:px-4 space-y-0.5">
              <div className="text-[24px] sm:text-[28px] font-bold font-display tabular-nums text-[var(--text-primary)] leading-[1.2]">
                {standing?.totalPoints ?? 0}
              </div>
              <div className="text-xs text-[var(--text-muted)]">
                الدوري · #{rank}
              </div>
            </div>

            <div className="px-2 sm:px-4 space-y-0.5">
              <div className="text-[24px] sm:text-[28px] font-bold font-display tabular-nums text-[var(--text-primary)] leading-[1.2]">
                {member.personalBalance.toLocaleString('en-US')}
              </div>
              <div className="text-xs text-[var(--text-muted)]">
                د.ج
                {totalGoalContribution > 0
                  ? ` · أهداف ${totalGoalContribution.toLocaleString('en-US')}`
                  : ' · الرصيد'}
              </div>
            </div>

            <div className="px-2 sm:px-4 space-y-0.5">
              <div
                dir="ltr"
                className="text-[24px] sm:text-[28px] font-bold font-display tabular-nums text-[var(--accent-primary)] leading-[1.2]"
              >
                {earnedBadgesCount}/{memberBadges.length}
              </div>
              <div className="text-xs text-[var(--text-muted)]">الأوسمة</div>
            </div>
          </div>

          {/* Action Buttons Row: One Filled Primary + One Muted Secondary (+ Chat Icon) */}
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            {isOwnProfile ? (
              <>
                <button
                  type="button"
                  onClick={() => setShowPostModal(true)}
                  className="btn-cta-emerald min-h-[44px] px-6 rounded-full text-sm font-bold inline-flex items-center gap-2 whitespace-nowrap transition-transform duration-150 ease-out active:scale-[0.97]"
                >
                  <Plus className="w-4 h-4" strokeWidth={2.2} />
                  <span>منشور جديد</span>
                </button>

                <button
                  type="button"
                  onClick={() => onOpenSettings()}
                  className="btn-surface-pill min-h-[44px] px-5 rounded-full text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap transition-transform duration-150 ease-out active:scale-[0.97]"
                >
                  <Edit3 className="w-4 h-4 text-[var(--text-secondary)]" strokeWidth={1.85} />
                  <span>تعديل الملف</span>
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setActiveSection('comms')}
                className="btn-cta-emerald min-h-[44px] px-6 rounded-full text-sm font-bold inline-flex items-center gap-2 whitespace-nowrap transition-transform duration-150 ease-out active:scale-[0.97]"
              >
                <MessageSquare className="w-4 h-4" strokeWidth={1.9} />
                <span>الدردشة</span>
              </button>
            )}

            {isOwnProfile && (
              <button
                type="button"
                aria-label="الانتقال إلى الدردشة"
                onClick={() => setActiveSection('comms')}
                className="btn-surface-pill w-11 h-11 rounded-full inline-flex items-center justify-center shrink-0 transition-transform duration-150 ease-out active:scale-[0.97]"
              >
                <MessageSquare className="w-4 h-4 text-[var(--text-secondary)]" strokeWidth={1.85} />
              </button>
            )}
          </div>
        </div>
      </section>

      {/* 3. Underlined Tabs (Ref 2 style) */}
      <section className="space-y-5">
        <div
          role="tablist"
          aria-label="أقسام نشاط الملف الشخصي"
          className="flex items-center gap-1 sm:gap-2 overflow-x-auto no-scrollbar border-b border-[var(--border-subtle)]"
        >
          {profileTabs.map((t) => {
            const active = feedTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFeedTab(t.id)}
                className={`relative min-h-[48px] px-3.5 sm:px-5 text-sm font-semibold whitespace-nowrap inline-flex items-center gap-1.5 transition-colors duration-150 shrink-0 ${
                  active
                    ? 'text-[var(--text-primary)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                <span>{t.label}</span>
                <span
                  className={`text-xs font-mono-nums tabular-nums ${
                    active ? 'text-[var(--accent-primary)]' : 'text-[var(--text-faint)]'
                  }`}
                >
                  {t.count}
                </span>
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-2 bottom-0 h-[2px] rounded-full bg-[var(--accent-primary)]"
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* Tab 1: Posts */}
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
                        className="btn-cta-emerald min-h-[44px] px-5 rounded-full text-sm font-bold inline-flex items-center gap-1.5"
                      >
                        <Plus className="w-4 h-4" strokeWidth={2.2} />
                        <span>نشر أول منشور</span>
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

        {/* Tab 2: Badges (Horizontal Scroller + Monthly Oudna Vote) */}
        {feedTab === 'badges' && (
          <div className="space-y-6">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Award className="w-4 h-4 text-[var(--accent-primary)] shrink-0" strokeWidth={1.85} />
                  <h2 className="text-base font-bold font-display text-[var(--text-primary)] truncate">
                    أوسمة {member.name.split(' ')[0]}
                  </h2>
                  <span
                    dir="ltr"
                    className="text-xs font-mono-nums tabular-nums font-bold text-[var(--accent-primary)] shrink-0"
                  >
                    {earnedBadgesCount}/{memberBadges.length}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => setShowAllBadgesModal(true)}
                  className="min-h-[44px] px-3 rounded-full hover:bg-[var(--bg-hover)] text-xs font-semibold text-[var(--accent-primary)] inline-flex items-center gap-0.5 transition-colors"
                >
                  <span>عرض الكل</span>
                  <ChevronLeft className="w-4 h-4" strokeWidth={1.85} />
                </button>
              </div>

              <BadgesGrid
                badges={memberBadges}
                variant="profile"
                pinnedBadgeId={member.pinnedBadgeId}
                onPinBadge={isOwnProfile ? setPinnedBadge : undefined}
                onShowAll={() => setShowAllBadgesModal(true)}
              />
            </div>

            <OudnaMonthlyVoteCard />
          </div>
        )}

        {/* Tab 3: Memories (3-Column Media Grid with Small Counters) */}
        {feedTab === 'memories' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm text-[var(--text-muted)]">
                اللحظات الفورية والذكريات المحفوظة
              </span>
              <button
                type="button"
                onClick={() => setShowMemoriesModal(true)}
                className="min-h-[44px] px-4 rounded-full btn-surface-pill text-xs font-semibold inline-flex items-center gap-1.5"
              >
                <BookmarkCheck className="w-4 h-4 text-[var(--accent-primary)]" strokeWidth={1.85} />
                <span>الأرشيف الشهري ({savedMemories.length})</span>
              </button>
            </div>

            {memberSnaps.length === 0 && memberMemories.length === 0 ? (
              <EmptyState
                icon={Camera}
                title="لا توجد ذكريات أو صور بعد"
                description={`تظهر هنا الصور الفورية والذكريات المحفوظة لـ ${member.name.split(' ')[0]}.`}
              />
            ) : (
              <div className="grid grid-cols-3 gap-1.5 sm:gap-2.5">
                {memberSnaps.map((snap) => {
                  const isSaved = savedSnapIds.has(snap.id);
                  return (
                    <article
                      key={`snap_${snap.id}`}
                      className="group relative aspect-[4/5] sm:aspect-square rounded-[12px] overflow-hidden bg-slate-900"
                    >
                      <img
                        src={snap.imageUrl}
                        alt={snap.caption}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover transition-transform duration-200 ease-out group-hover:scale-[1.03]"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/25 pointer-events-none" />

                      <button
                        type="button"
                        onClick={() => saveSnapToMemories(snap.id)}
                        disabled={isSaved}
                        aria-label={isSaved ? 'محفوظة في الذكريات' : 'حفظ في الذكريات'}
                        className={`absolute top-2 end-2 w-8 h-8 rounded-full backdrop-blur-md flex items-center justify-center transition-transform duration-150 active:scale-[0.95] ${
                          isSaved
                            ? 'bg-[var(--accent-primary)] text-white'
                            : 'bg-black/50 text-white hover:bg-black/75'
                        }`}
                      >
                        {isSaved ? (
                          <BookmarkCheck className="w-4 h-4" strokeWidth={2} />
                        ) : (
                          <BookmarkPlus className="w-4 h-4" strokeWidth={1.85} />
                        )}
                      </button>

                      <div className="absolute bottom-2 inset-x-2 flex items-center justify-between gap-1 text-white">
                        <span className="text-[11px] font-mono-nums tabular-nums text-white/90 truncate">
                          {formatRemainingStoryHours(snap)}
                        </span>
                        <button
                          type="button"
                          onClick={() => toggleSnapReaction(snap.id)}
                          aria-label={`إعجاب بالصورة ${snap.caption}`}
                          className={`min-h-[26px] px-2 rounded-full backdrop-blur-md text-[11px] inline-flex items-center gap-1 shrink-0 ${
                            snap.reactions.includes(activeMember.id)
                              ? 'bg-[var(--danger)]/85 text-white'
                              : 'bg-black/50 text-white'
                          }`}
                        >
                          <Heart
                            className={`w-3 h-3 ${
                              snap.reactions.includes(activeMember.id) ? 'fill-current' : ''
                            }`}
                            strokeWidth={2}
                          />
                          <span className="font-mono-nums tabular-nums">
                            {snap.reactions.length}
                          </span>
                        </button>
                      </div>
                    </article>
                  );
                })}

                {memberMemories.map((mem) => (
                  <button
                    key={`mem_${mem.id}`}
                    type="button"
                    onClick={() => setShowMemoriesModal(true)}
                    className="group relative aspect-[4/5] sm:aspect-square rounded-[12px] overflow-hidden bg-slate-900 text-start"
                  >
                    <img
                      src={mem.imageUrl}
                      alt={mem.caption}
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover transition-transform duration-200 ease-out group-hover:scale-[1.03]"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-transparent pointer-events-none" />
                    <span className="absolute top-2 end-2 w-7 h-7 rounded-full bg-black/50 backdrop-blur-md text-white flex items-center justify-center">
                      <BookmarkCheck className="w-3.5 h-3.5 text-[var(--gold)]" strokeWidth={2} />
                    </span>
                    <span className="absolute bottom-2 inset-x-2 text-[11px] font-medium text-white truncate">
                      {mem.districtName || mem.caption}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Tab 4: Lexicon & Achievements Contributions */}
        {feedTab === 'contributions' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-[var(--accent-primary)]" strokeWidth={1.85} />
                <h2 className="text-base font-bold font-display text-[var(--text-primary)]">
                  كلمات المعجم ({memberWords.length})
                </h2>
              </div>
              {memberWords.length === 0 ? (
                <p className="text-sm text-[var(--text-muted)]">
                  لم يضف كلمات للمعجم بعد.
                </p>
              ) : (
                <div className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)]">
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
                      <div key={word.id} className="py-3.5 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-bold text-[var(--accent-primary)]">
                            {word.term}
                          </span>
                          <span className="text-xs font-mono-nums tabular-nums text-[var(--text-secondary)]">
                            {avg}/100
                          </span>
                        </div>
                        <p className="text-sm text-[var(--text-secondary)]">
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

            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <Award className="w-4 h-4 text-[var(--accent-primary)]" strokeWidth={1.85} />
                <h2 className="text-base font-bold font-display text-[var(--text-primary)]">
                  إنجازات الدوري ({memberAchievements.length})
                </h2>
              </div>
              {memberAchievements.length === 0 ? (
                <p className="text-sm text-[var(--text-muted)]">
                  لم يسجل إنجازات في الدوري بعد.
                </p>
              ) : (
                <div className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)]">
                  {memberAchievements.map((ach) => {
                    const score = Object.values(ach.votes).reduce<number>(
                      (sum, v) => sum + (v ?? 0),
                      0
                    );
                    return (
                      <div key={ach.id} className="py-3.5 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-bold text-[var(--text-primary)]">
                            {ach.title}
                          </span>
                          <span className="text-xs font-mono-nums tabular-nums font-semibold text-[var(--success)]">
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

      <CoverCropSheet
        open={showCoverSheet}
        hasExistingCover={Boolean(activeCoverUrl && !coverError)}
        onClose={() => setShowCoverSheet(false)}
        onSaveCover={async (blob, _previewDataUrl, onProgress) => {
          setCoverLoaded(false);
          setCoverError(false);
          return updateMemberCover(blob, onProgress);
        }}
        onRemoveCover={async () => {
          setCoverLoaded(false);
          setCoverError(false);
          return removeMemberCover();
        }}
      />
    </div>
  );
}
