import { useState } from 'react';
import {
  AlertCircle,
  Award,
  BookOpen,
  Camera,
  Check,
  ChevronLeft,
  Edit3,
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
import {
  computeFinancialGoalBreakdown,
  filterActiveStories,
  formatRemainingStoryHours,
} from '../../logic/tacticalRules';
import { useClub } from '../../store/ClubContext';
import type { Member, MemberId } from '../../types/club';
import { compressPhotoFile } from '../../utils/imageResize';
import { ActionModal } from '../common/ActionModal';
import { BadgesGrid } from '../common/BadgesGrid';
import { ImageLightboxModal } from '../common/ImageLightboxModal';
import { MemberAvatar } from '../common/MemberAvatar';
import { PostFeedCard } from '../common/PostFeedCard';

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
  onOpenSettings: (memberId: MemberId) => void;
}

export function MemberProfileSection({ onOpenSettings }: MemberProfileSectionProps) {
  const {
    members,
    activeMember,
    selectedProfileId,
    setSelectedProfileId,
    leaderboard,
    badgesByMember,
    goals,
    posts,
    postComments,
    snaps,
    words,
    achievements,
    addPrivatePost,
    togglePostAcknowledge,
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
  const [showPostModal, setShowPostModal] = useState(false);
  const [postTitle, setPostTitle] = useState('');
  const [postBody, setPostBody] = useState('');
  const [postImage, setPostImage] = useState('');
  const [postUploading, setPostUploading] = useState(false);
  const [postUploadError, setPostUploadError] = useState<string | null>(null);
  const [zoomTarget, setZoomTarget] = useState<
    | { kind: 'post'; id: string; author?: Member }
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

  const memberPosts = posts.filter((p) => p.authorId === member.id);
  const memberSnaps = filterActiveStories(snaps).filter(
    (s) => s.senderId === member.id
  );
  const memberWords = words.filter((w) => w.authorId === member.id);
  const memberAchievements = achievements.filter((a) => a.authorId === member.id);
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

  const handlePostFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPostUploadError(null);
    setPostUploading(true);
    try {
      const compressed = await compressPhotoFile(file, 800);
      setPostImage(compressed);
    } catch (err) {
      setPostUploadError(
        err instanceof Error ? err.message : 'تعذر قراءة الصورة المختارة.'
      );
    } finally {
      setPostUploading(false);
    }
  };

  const handleCreatePost = (e: React.FormEvent) => {
    e.preventDefault();
    if (!postTitle.trim() || !postBody.trim() || postUploading) return;
    addPrivatePost({
      title: postTitle.trim(),
      body: postBody.trim(),
      imageUrl: postImage || undefined,
    });
    setPostTitle('');
    setPostBody('');
    setPostImage('');
    setPostUploadError(null);
    setShowPostModal(false);
    setFeedTab('posts');
  };

  return (
    <div className="space-y-5">
      {/* 1. Segmented Member Switcher Pill */}
      <div
        role="tablist"
        aria-label="اختيار الملف الشخصي"
        className="rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-1 grid grid-cols-3 gap-1 shadow-xs"
      >
        {members.map((m) => {
          const active = m.id === member.id;
          const pMeta = PRESENCE_META[m.presence];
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
              />
              <div className="min-w-0 hidden sm:block">
                <div className="text-xs font-bold truncate">{m.name}</div>
                <div
                  className={`text-[10px] truncate ${
                    active ? 'opacity-80' : pMeta.colorClass
                  }`}
                >
                  {pMeta.label}
                </div>
              </div>
              <span className="sm:hidden text-xs font-bold truncate">
                {m.name.split(' ')[0]}
              </span>
            </button>
          );
        })}
      </div>

      {/* 2. Signature Accent Hero Card + Overlapping Square-Rounded Portrait */}
      <section className="rounded-3xl clean-card overflow-hidden">
        {/* Subtle Accent Cover Banner */}
        <div
          className="relative h-28 sm:h-36 overflow-hidden border-b border-[var(--border-subtle)]"
          style={{
            background: `radial-gradient(circle at 82% 24%, ${member.accentColor}38 0%, ${member.accentColor}12 46%, var(--bg-surface-soft) 100%)`,
          }}
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 600 140"
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-0 w-full h-full opacity-40"
          >
            <path
              d="M0 95 Q 140 45, 290 85 T 600 55"
              fill="none"
              stroke={member.accentColor}
              strokeWidth="2"
            />
            <path
              d="M0 118 Q 200 72, 410 105 T 600 82"
              fill="none"
              stroke={member.accentColor}
              strokeOpacity="0.28"
              strokeWidth="1.2"
            />
          </svg>
        </div>

        <div className="px-5 sm:px-6 pb-5 sm:pb-6 space-y-5">
          {/* Overlapping Square-Rounded Avatar + Floating Status Note Bubble + Actions */}
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 -mt-9 sm:-mt-11 relative z-10">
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
                />
              </div>

              {member.customStatus && (
                <div className="mb-1 max-w-[260px] rounded-2xl rounded-br-sm bg-[var(--bg-surface)] backdrop-blur-md border border-[var(--border-strong)] px-3 py-1.5 text-xs font-medium text-[var(--text-primary)] shadow-md truncate">
                  «{member.customStatus}»
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {isOwnProfile && (
                <button
                  type="button"
                  onClick={() => setShowPostModal(true)}
                  className="btn-cta-emerald min-h-[42px] px-4 rounded-full text-xs font-bold flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" />
                  <span>منشور جديد</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => onOpenSettings(member.id)}
                className="btn-surface-pill min-h-[42px] px-3.5 rounded-full text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
              >
                <Edit3 className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                <span>تعديل الملف والأوسمة</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveSection('comms')}
                className="btn-surface-pill min-h-[42px] px-3.5 rounded-full text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
              >
                <MessageSquare className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                <span>الدردشة</span>
              </button>
            </div>
          </div>

          {/* Identity & Bio */}
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-2xl font-extrabold font-display text-[var(--text-primary)]">
                {member.name}
              </h2>
              <span className={`text-xs font-semibold ${presenceMeta.colorClass}`}>
                {presenceMeta.label}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-xs text-[var(--text-muted)]">
              <span className="text-[var(--accent-primary)] font-semibold">
                {member.loreTitle || 'عضو الثلاثي'}
              </span>
              {member.deviceLabel && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{member.deviceLabel}</span>
                </>
              )}
              <span aria-hidden="true">·</span>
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

          {/* Unified Unboxed Hairline Metrics Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x rtl:sm:divide-x-reverse divide-[var(--border-subtle)] rounded-2xl bg-[var(--bg-surface-soft)] border border-[var(--border-subtle)] overflow-hidden">
            <div className="p-3.5 space-y-0.5">
              <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                <span>الدوري</span>
                <Trophy className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
              </div>
              <div className="text-sm sm:text-base font-bold font-mono-nums text-[var(--text-primary)]">
                {standing?.totalPoints ?? 0} نقطة · #{rank}
              </div>
            </div>

            <div className="p-3.5 space-y-0.5">
              <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                <span>الرصيد الشخصي</span>
                <Wallet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              </div>
              <div className="text-sm sm:text-base font-bold font-mono-nums text-[var(--text-primary)]">
                {member.personalBalance.toLocaleString('en-US')} DA
              </div>
              {totalGoalContribution > 0 && (
                <div className="text-[10px] font-mono-nums text-[var(--text-muted)]">
                  الأهداف: {totalGoalContribution.toLocaleString('en-US')} DA
                </div>
              )}
            </div>

            <div className="p-3.5 space-y-0.5">
              <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                <span>المنشورات والصور</span>
                <FileText className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
              </div>
              <div className="text-sm sm:text-base font-bold font-mono-nums text-[var(--text-primary)]">
                {memberPosts.length} منشور · {memberSnaps.length} صورة
              </div>
            </div>

            <div className="p-3.5 space-y-0.5">
              <div className="flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                <span>الأوسمة</span>
                <Award className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
              </div>
              <div
                dir="ltr"
                className="text-sm sm:text-base font-bold font-mono-nums text-[var(--accent-primary)] text-right"
              >
                {earnedBadgesCount} / {memberBadges.length}
              </div>
            </div>
          </div>

          {/* 3. Compact Horizontal Badges Showcase */}
          <div className="space-y-2.5 pt-1">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold text-[var(--text-secondary)] flex items-center gap-1.5">
                <Award className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                <span>أوسمة وألقاب {member.name}</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowAllBadgesModal(true)}
                className="text-[11px] font-semibold text-[var(--accent-primary)] hover:underline flex items-center gap-0.5"
              >
                <span>عرض الكل</span>
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
            </div>
            <BadgesGrid badges={memberBadges} variant="horizontal" />
          </div>
        </div>
      </section>

      {/* 4. Member Content Feed: 3-Column Big-Count Tabs + Gallery / Posts / Contributions */}
      <section className="space-y-4">
        <div
          role="tablist"
          aria-label="أقسام نشاط الملف الشخصي"
          className="rounded-2xl clean-card grid grid-cols-3 divide-x rtl:divide-x-reverse divide-[var(--border-subtle)] overflow-hidden"
        >
          {[
            {
              id: 'posts' as const,
              count: memberPosts.length,
              label: 'المنشورات',
              icon: FileText,
            },
            {
              id: 'snaps' as const,
              count: memberSnaps.length,
              label: 'الصور الفورية',
              icon: Camera,
            },
            {
              id: 'contributions' as const,
              count: memberWords.length + memberAchievements.length,
              label: 'المعجم والإنجازات',
              icon: BookOpen,
            },
          ].map((item) => {
            const Icon = item.icon;
            const active = feedTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFeedTab(item.id)}
                className={`relative py-3 px-2 flex flex-col items-center justify-center gap-0.5 transition-colors ${
                  active
                    ? 'bg-[var(--bg-surface-soft)] text-[var(--text-primary)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                }`}
              >
                <span className="text-xl sm:text-2xl font-extrabold font-mono-nums tracking-tight">
                  {item.count}
                </span>
                <span className="flex items-center gap-1 text-[11px] sm:text-xs font-medium whitespace-nowrap">
                  <Icon
                    className={`w-3 h-3 shrink-0 ${
                      active ? 'text-[var(--accent-primary)]' : 'text-[var(--text-faint)]'
                    }`}
                  />
                  <span>{item.label}</span>
                </span>
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-4 bottom-0 h-0.5 rounded-full bg-[var(--accent-primary)]"
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* Feed Tab 1: Posts */}
        {feedTab === 'posts' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {memberPosts.length === 0 ? (
              <div className="lg:col-span-2 rounded-3xl bg-[var(--bg-surface-soft)] border border-dashed border-[var(--border-strong)] p-8 text-center space-y-3">
                <p className="text-xs text-[var(--text-muted)]">
                  لم ينشر {member.name} أي منشورات خاصة بعد.
                </p>
                {isOwnProfile && (
                  <button
                    type="button"
                    onClick={() => setShowPostModal(true)}
                    className="btn-cta-emerald min-h-[42px] px-5 rounded-full text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <Plus className="w-4 h-4" />
                    <span>نشر أول منشور في ملفي</span>
                  </button>
                )}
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
                  onToggleAck={togglePostAcknowledge}
                  onAddComment={addPostComment}
                  onToggleCommentLike={toggleCommentLike}
                  onToggleCommentDislike={toggleCommentDislike}
                  onOpenAuthorProfile={openMemberProfile}
                  onOpenZoom={(p, a) =>
                    setZoomTarget({ kind: 'post', id: p.id, author: a ?? member })
                  }
                  onOpenCommentZoom={(c, a) =>
                    setZoomTarget({ kind: 'comment', id: c.id, author: a })
                  }
                />
              ))
            )}
          </div>
        )}

        {/* Feed Tab 2: Instant Snaps 2–3 Column Photo Gallery (keep crisp dark scrim for text readability) */}
        {feedTab === 'snaps' && (
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3 sm:gap-4">
            {memberSnaps.length === 0 ? (
              <div className="col-span-2 md:col-span-3 rounded-3xl bg-[var(--bg-surface-soft)] border border-dashed border-[var(--border-strong)] p-8 text-center text-xs text-[var(--text-muted)]">
                لا توجد صور فورية مرسلة من {member.name} حتى الآن.
              </div>
            ) : (
              memberSnaps.map((snap) => (
                <article
                  key={snap.id}
                  className="group relative aspect-[3/4] sm:aspect-[4/5] rounded-3xl overflow-hidden bg-slate-900 border border-[var(--border-subtle)] shadow-sm"
                >
                  <img
                    src={snap.imageUrl}
                    alt={snap.caption}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-black/25 pointer-events-none" />

                  <div className="absolute top-3 right-3 left-3 flex items-center justify-between gap-2 text-[11px] text-white/95">
                    <span className="truncate font-semibold drop-shadow">
                      {snap.districtName}
                    </span>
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
                      <span className="font-mono-nums">{snap.reactions.length}</span>
                    </button>
                  </div>

                  <div className="absolute bottom-3 right-3 left-3 space-y-0.5">
                    <p className="text-xs sm:text-sm font-semibold text-white line-clamp-2 drop-shadow">
                      {snap.caption}
                    </p>
                    <span className="text-[10px] font-mono-nums text-white/80">
                      {formatRemainingStoryHours(snap)}
                    </span>
                  </div>
                </article>
              ))
            )}
          </div>
        )}

        {/* Feed Tab 3: Lexicon Words & Achievements */}
        {feedTab === 'contributions' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="clean-card rounded-3xl p-5 space-y-3">
              <h4 className="text-sm font-bold font-display text-[var(--text-primary)]">
                كلمات المعجم ({memberWords.length})
              </h4>
              {memberWords.length === 0 ? (
                <p className="text-xs text-[var(--text-faint)]">لم يضف كلمات للمعجم بعد.</p>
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
                      <div key={word.id} className="py-3 first:pt-0 last:pb-0 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-bold text-[var(--accent-primary)]">
                            {word.term}
                          </span>
                          <span className="text-xs font-mono-nums text-[var(--text-secondary)]">
                            {avg}/100
                          </span>
                        </div>
                        <p className="text-xs text-[var(--text-secondary)]">{word.meaning}</p>
                        {word.example && (
                          <p className="text-[11px] text-[var(--text-muted)]">
                            مثال: «{word.example}»
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="clean-card rounded-3xl p-5 space-y-3">
              <h4 className="text-sm font-bold font-display text-[var(--text-primary)]">
                إنجازات الدوري المقترحة ({memberAchievements.length})
              </h4>
              {memberAchievements.length === 0 ? (
                <p className="text-xs text-[var(--text-faint)]">لم يسجل إنجازات في الدوري بعد.</p>
              ) : (
                <div className="divide-y divide-[var(--border-subtle)]">
                  {memberAchievements.map((ach) => {
                    const score = Object.values(ach.votes).reduce<number>(
                      (sum, v) => sum + (v ?? 0),
                      0
                    );
                    return (
                      <div key={ach.id} className="py-3 first:pt-0 last:pb-0 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-bold text-[var(--text-primary)]">
                            {ach.title}
                          </span>
                          <span className="text-xs font-mono-nums font-semibold text-emerald-700 dark:text-emerald-400">
                            {score >= 0 ? `+${score}` : score} نقطة
                          </span>
                        </div>
                        <p className="text-xs text-[var(--text-muted)]">{ach.description}</p>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Bottom Sheet / Modal: Full Badges Showcase */}
      <ActionModal
        open={showAllBadgesModal}
        onClose={() => setShowAllBadgesModal(false)}
        title={`أوسمة وألقاب ${member.name}`}
        subtitle={`المكتسبة: ${earnedBadgesCount} من ${memberBadges.length}`}
      >
        <BadgesGrid badges={memberBadges} />
      </ActionModal>

      {/* Bottom Sheet / Modal: Publish Private Post Directly From Profile */}
      <ActionModal
        open={showPostModal}
        onClose={() => setShowPostModal(false)}
        title="نشر منشور جديد في ملفك الشخصي"
        subtitle={`باسم: ${activeMember.name}`}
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
            className="w-full min-h-[44px] bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-xl px-3.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-faint)]"
          />
          <textarea
            required
            rows={4}
            aria-label="محتوى المنشور"
            value={postBody}
            onChange={(e) => setPostBody(e.target.value)}
            placeholder="اكتب ما تريد مشاركته في ملفك الشخصي مع الثلاثي..."
            className="w-full bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-xl p-3.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-faint)]"
          />

          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[var(--text-secondary)]">
                إرفاق صورة (اختياري)
              </span>
              <div className="flex items-center gap-2">
                <label className="btn-surface-pill min-h-[36px] px-3 rounded-full text-xs font-medium flex items-center gap-1.5 cursor-pointer">
                  <ImagePlus className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                  <span>{postUploading ? 'جاري المعالجة...' : 'رفع صورة من الجهاز'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    disabled={postUploading}
                    onChange={handlePostFileUpload}
                    className="sr-only"
                  />
                </label>
                {postImage && (
                  <button
                    type="button"
                    onClick={() => {
                      setPostImage('');
                      setPostUploadError(null);
                    }}
                    className="min-h-[36px] px-3 rounded-full bg-rose-500/12 border border-rose-500/35 text-xs text-rose-600 dark:text-rose-300 flex items-center gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>إزالة</span>
                  </button>
                )}
              </div>
            </div>

            {postImage && (
              <div className="aspect-[16/9] rounded-xl overflow-hidden bg-[var(--bg-surface-soft)] border border-[var(--border-subtle)]">
                <img
                  src={postImage}
                  alt="معاينة صورة المنشور"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            )}

            <div className="flex flex-wrap gap-1.5">
              {PRESET_POST_IMAGES.map((img) => (
                <button
                  key={img.url}
                  type="button"
                  onClick={() => {
                    setPostImage(img.url);
                    setPostUploadError(null);
                  }}
                  className={`px-3 py-1 rounded-full border text-[11px] font-medium ${
                    postImage === img.url
                      ? 'bg-[var(--accent-primary-soft)] border-[var(--accent-primary)] text-[var(--accent-primary)]'
                      : 'bg-[var(--bg-surface-soft)] border-[var(--border-subtle)] text-[var(--text-muted)]'
                  }`}
                >
                  {img.label}
                </button>
              ))}
            </div>

            {postUploadError && (
              <div
                role="alert"
                className="flex items-center gap-2 rounded-xl bg-rose-500/10 border border-rose-500/35 px-3 py-2 text-xs text-rose-700 dark:text-rose-300"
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

      <ImageLightboxModal
        open={Boolean(zoomedPost?.imageUrl || zoomedComment?.imageUrl)}
        onClose={() => setZoomTarget(null)}
        imageUrl={zoomedPost?.imageUrl ?? zoomedComment?.imageUrl ?? ''}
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
    </div>
  );
}
