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
import { computeFinancialGoalBreakdown } from '../../logic/tacticalRules';
import { useClub } from '../../store/ClubContext';
import type { MemberId } from '../../types/club';
import { compressPhotoFile } from '../../utils/imageResize';
import { ActionModal } from '../common/ActionModal';
import { BadgesGrid } from '../common/BadgesGrid';
import { MemberAvatar } from '../common/MemberAvatar';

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
    snaps,
    words,
    achievements,
    addPrivatePost,
    togglePostAcknowledge,
    toggleSnapReaction,
    setActiveSection,
  } = useClub();

  const [feedTab, setFeedTab] = useState<ProfileFeedTab>('posts');
  const [showAllBadgesModal, setShowAllBadgesModal] = useState(false);
  const [showPostModal, setShowPostModal] = useState(false);
  const [postTitle, setPostTitle] = useState('');
  const [postBody, setPostBody] = useState('');
  const [postImage, setPostImage] = useState('');
  const [postUploading, setPostUploading] = useState(false);
  const [postUploadError, setPostUploadError] = useState<string | null>(null);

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
  const memberSnaps = snaps.filter((s) => s.senderId === member.id);
  const memberWords = words.filter((w) => w.authorId === member.id);
  const memberAchievements = achievements.filter((a) => a.authorId === member.id);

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
        className="rounded-full bg-white/[0.04] border border-white/10 p-1 grid grid-cols-3 gap-1"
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
                  ? 'bg-white/15 border border-white/20 shadow-[inset_0_1px_0_rgba(255,255,255,0.24)] text-[#EDF1F7]'
                  : 'border border-transparent text-[#94A3B8] hover:text-[#EDF1F7] hover:bg-white/[0.04]'
              }`}
            >
              <MemberAvatar
                name={m.name}
                avatarUrl={m.avatarUrl}
                accentColor={m.accentColor}
                size="sm"
                rounded="full"
              />
              <div className="min-w-0 hidden sm:block">
                <div className="text-xs font-bold truncate">{m.name}</div>
                <div className={`text-[10px] truncate ${pMeta.colorClass}`}>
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
      <section className="rounded-3xl bg-[#11151E] border border-white/10 overflow-hidden">
        {/* Vibrant Accent Cover Banner */}
        <div
          className="relative h-28 sm:h-36 overflow-hidden border-b border-white/10"
          style={{
            background: `radial-gradient(circle at 82% 24%, ${member.accentColor}75 0%, ${member.accentColor}26 42%, #11151E 100%)`,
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
              strokeWidth="1.8"
            />
            <path
              d="M0 118 Q 200 72, 410 105 T 600 82"
              fill="none"
              stroke="#ffffff"
              strokeOpacity="0.22"
              strokeWidth="1"
            />
          </svg>
        </div>

        <div className="px-5 sm:px-6 pb-5 sm:pb-6 space-y-5">
          {/* Overlapping Square-Rounded Avatar + Floating Status Note Bubble + Actions */}
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 -mt-9 sm:-mt-11 relative z-10">
            <div className="flex items-end gap-3.5 min-w-0">
              <div
                className="rounded-2xl p-1 bg-[#11151E] shrink-0 shadow-xl"
                style={{ boxShadow: `0 0 0 2px ${presenceMeta.dotColor}` }}
              >
                <MemberAvatar
                  name={member.name}
                  avatarUrl={member.avatarUrl}
                  accentColor={member.accentColor}
                  size="lg"
                  rounded="xl"
                  hasGoldenPen={standing?.hasGoldenPen}
                />
              </div>

              {member.customStatus && (
                <div className="mb-1 max-w-[260px] rounded-2xl rounded-br-sm bg-[#1A2235]/95 backdrop-blur-md border border-white/15 px-3 py-1.5 text-xs text-[#EDF1F7] shadow-lg truncate">
                  «{member.customStatus}»
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {isOwnProfile && (
                <button
                  type="button"
                  onClick={() => setShowPostModal(true)}
                  className="min-h-[42px] px-4 rounded-full bg-[#E5A93C] hover:bg-[#d6992d] text-[#0B0E14] text-xs font-bold flex items-center gap-1.5 whitespace-nowrap transition-colors"
                >
                  <Plus className="w-4 h-4" />
                  <span>منشور جديد</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => onOpenSettings(member.id)}
                className="min-h-[42px] px-3.5 rounded-full bg-white/[0.06] hover:bg-white/[0.1] border border-white/12 text-xs font-semibold text-[#EDF1F7] flex items-center gap-1.5 whitespace-nowrap transition-colors"
              >
                <Edit3 className="w-3.5 h-3.5 text-[#E5A93C]" />
                <span>تعديل الملف والأوسمة</span>
              </button>

              <button
                type="button"
                onClick={() => setActiveSection('comms')}
                className="min-h-[42px] px-3.5 rounded-full bg-white/[0.06] hover:bg-white/[0.1] border border-white/12 text-xs font-semibold text-[#CBD5E1] flex items-center gap-1.5 whitespace-nowrap transition-colors"
              >
                <MessageSquare className="w-3.5 h-3.5 text-[#94A3B8]" />
                <span>الدردشة</span>
              </button>
            </div>
          </div>

          {/* Identity & Bio */}
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-2xl font-extrabold font-display text-[#EDF1F7]">
                {member.name}
              </h2>
              <span className={`text-xs font-semibold ${presenceMeta.colorClass}`}>
                {presenceMeta.label}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-xs text-[#94A3B8]">
              <span className="text-[#E5A93C] font-medium">
                {member.loreTitle || 'عضو الثلاثي'}
              </span>
              {member.deviceLabel && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{member.deviceLabel}</span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 text-[#CBD5E1]">
                <MapPin className="w-3.5 h-3.5 text-[#E5A93C] shrink-0" />
                <span>{member.location.lorePlaceName}</span>
              </span>
            </div>

            {member.bio ? (
              <p className="text-sm text-[#CBD5E1] leading-relaxed max-w-2xl pt-1">
                {member.bio}
              </p>
            ) : (
              <p className="text-xs text-[#64748B] pt-1">
                {isOwnProfile
                  ? 'لم تضف نبذة شخصية بعد — أضف نبذة من زر تعديل الملف.'
                  : 'لا توجد نبذة شخصية مكتوبة لهذا العضو بعد.'}
              </p>
            )}
          </div>

          {/* Unified Unboxed Hairline Metrics Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x rtl:sm:divide-x-reverse divide-white/10 rounded-2xl bg-white/[0.03] border border-white/8 overflow-hidden">
            <div className="p-3.5 space-y-0.5">
              <div className="flex items-center justify-between text-[11px] text-[#94A3B8]">
                <span>الدوري</span>
                <Trophy className="w-3.5 h-3.5 text-[#E5A93C]" />
              </div>
              <div className="text-sm sm:text-base font-bold font-mono-nums text-[#EDF1F7]">
                {standing?.totalPoints ?? 0} نقطة · #{rank}
              </div>
            </div>

            <div className="p-3.5 space-y-0.5">
              <div className="flex items-center justify-between text-[11px] text-[#94A3B8]">
                <span>الرصيد الشخصي</span>
                <Wallet className="w-3.5 h-3.5 text-emerald-400" />
              </div>
              <div className="text-sm sm:text-base font-bold font-mono-nums text-[#EDF1F7]">
                {member.personalBalance.toLocaleString('en-US')} DA
              </div>
              {totalGoalContribution > 0 && (
                <div className="text-[10px] font-mono-nums text-[#94A3B8]">
                  الأهداف: {totalGoalContribution.toLocaleString('en-US')} DA
                </div>
              )}
            </div>

            <div className="p-3.5 space-y-0.5">
              <div className="flex items-center justify-between text-[11px] text-[#94A3B8]">
                <span>المنشورات والصور</span>
                <FileText className="w-3.5 h-3.5 text-sky-400" />
              </div>
              <div className="text-sm sm:text-base font-bold font-mono-nums text-[#EDF1F7]">
                {memberPosts.length} منشور · {memberSnaps.length} صورة
              </div>
            </div>

            <div className="p-3.5 space-y-0.5">
              <div className="flex items-center justify-between text-[11px] text-[#94A3B8]">
                <span>الأوسمة</span>
                <Award className="w-3.5 h-3.5 text-[#E5A93C]" />
              </div>
              <div
                dir="ltr"
                className="text-sm sm:text-base font-bold font-mono-nums text-[#E5A93C] text-right"
              >
                {earnedBadgesCount} / {memberBadges.length}
              </div>
            </div>
          </div>

          {/* 3. Compact Horizontal Badges Showcase (Posts stay right near the fold!) */}
          <div className="space-y-2.5 pt-1">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold text-[#CBD5E1] flex items-center gap-1.5">
                <Award className="w-3.5 h-3.5 text-[#E5A93C]" />
                <span>أوسمة وألقاب {member.name}</span>
              </h3>
              <button
                type="button"
                onClick={() => setShowAllBadgesModal(true)}
                className="text-[11px] font-semibold text-[#E5A93C] hover:underline flex items-center gap-0.5"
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
          className="rounded-2xl bg-[#11151E] border border-white/10 grid grid-cols-3 divide-x rtl:divide-x-reverse divide-white/10 overflow-hidden"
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
                    ? 'bg-white/[0.06] text-[#EDF1F7]'
                    : 'text-[#94A3B8] hover:text-[#EDF1F7] hover:bg-white/[0.03]'
                }`}
              >
                <span className="text-xl sm:text-2xl font-extrabold font-mono-nums tracking-tight">
                  {item.count}
                </span>
                <span className="flex items-center gap-1 text-[11px] sm:text-xs font-medium whitespace-nowrap">
                  <Icon
                    className={`w-3 h-3 shrink-0 ${active ? 'text-[#E5A93C]' : 'text-[#64748B]'}`}
                  />
                  <span>{item.label}</span>
                </span>
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-4 bottom-0 h-0.5 rounded-full bg-[#E5A93C]"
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
              <div className="lg:col-span-2 rounded-3xl bg-[#121724]/60 border border-dashed border-white/15 p-8 text-center space-y-3">
                <p className="text-xs text-[#94A3B8]">
                  لم ينشر {member.name} أي منشورات خاصة بعد.
                </p>
                {isOwnProfile && (
                  <button
                    type="button"
                    onClick={() => setShowPostModal(true)}
                    className="min-h-[42px] px-5 rounded-full bg-[#E5A93C] hover:bg-[#d6992d] text-[#0B0E14] text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <Plus className="w-4 h-4" />
                    <span>نشر أول منشور في ملفي</span>
                  </button>
                )}
              </div>
            ) : (
              memberPosts.map((post) => {
                const acked = post.acknowledgedBy.includes(activeMember.id);
                return (
                  <article
                    key={post.id}
                    className="rounded-3xl bg-[#121724]/82 backdrop-blur-xl border border-white/10 p-5 space-y-3"
                  >
                    <div>
                      <h4 className="text-base font-bold font-display text-[#EDF1F7]">
                        {post.title}
                      </h4>
                      <div className="text-xs text-[#94A3B8] mt-0.5">
                        {member.name} · {post.createdAt}
                      </div>
                    </div>

                    <p className="text-sm text-[#CBD5E1] leading-relaxed whitespace-pre-line">
                      {post.body}
                    </p>

                    {post.imageUrl && (
                      <div className="aspect-[16/9] rounded-2xl overflow-hidden bg-[#0B0E14] border border-white/10">
                        <img
                          src={post.imageUrl}
                          alt={post.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      </div>
                    )}

                    <div className="pt-2.5 border-t border-white/10 flex items-center justify-between text-xs text-[#94A3B8]">
                      <span>اطّلع عليها: {post.acknowledgedBy.length} / 3 أعضاء</span>
                      <button
                        type="button"
                        onClick={() => togglePostAcknowledge(post.id)}
                        className={`min-h-[36px] px-3.5 rounded-full border transition-colors ${
                          acked
                            ? 'bg-[#E5A93C]/15 border-[#E5A93C]/50 text-[#E5A93C]'
                            : 'bg-white/[0.04] border-white/12 text-[#CBD5E1]'
                        }`}
                      >
                        {acked ? 'تم الاطلاع ✓' : 'تأكيد الاطلاع'}
                      </button>
                    </div>
                  </article>
                );
              })
            )}
          </div>
        )}

        {/* Feed Tab 2: Instant Snaps 2–3 Column Photo Gallery */}
        {feedTab === 'snaps' && (
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3 sm:gap-4">
            {memberSnaps.length === 0 ? (
              <div className="col-span-2 md:col-span-3 rounded-3xl bg-[#121724]/60 border border-dashed border-white/15 p-8 text-center text-xs text-[#94A3B8]">
                لا توجد صور فورية مرسلة من {member.name} حتى الآن.
              </div>
            ) : (
              memberSnaps.map((snap) => (
                <article
                  key={snap.id}
                  className="group relative aspect-[3/4] sm:aspect-[4/5] rounded-3xl overflow-hidden bg-[#0B0E14] border border-white/10"
                >
                  <img
                    src={snap.imageUrl}
                    alt={snap.caption}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-black/25 pointer-events-none" />

                  <div className="absolute top-3 right-3 left-3 flex items-center justify-between gap-2 text-[11px] text-white/90">
                    <span className="truncate font-semibold drop-shadow">
                      {snap.districtName}
                    </span>
                    <button
                      type="button"
                      onClick={() => toggleSnapReaction(snap.id)}
                      aria-label={`إعجاب بالصورة ${snap.caption}`}
                      className={`min-h-[34px] px-2.5 rounded-full backdrop-blur-md border text-xs flex items-center gap-1 shrink-0 ${
                        snap.reactions.includes(activeMember.id)
                          ? 'bg-rose-500/30 border-rose-400/60 text-rose-200'
                          : 'bg-black/45 border-white/20 text-white'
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
                    <span className="text-[10px] font-mono-nums text-white/75">
                      {snap.createdAt}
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
            <div className="rounded-3xl bg-[#121724]/82 backdrop-blur-xl border border-white/10 p-5 space-y-3">
              <h4 className="text-sm font-bold font-display text-[#EDF1F7]">
                كلمات المعجم ({memberWords.length})
              </h4>
              {memberWords.length === 0 ? (
                <p className="text-xs text-[#64748B]">لم يضف كلمات للمعجم بعد.</p>
              ) : (
                <div className="divide-y divide-white/10">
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
                          <span className="text-sm font-bold text-[#E5A93C]">
                            {word.term}
                          </span>
                          <span className="text-xs font-mono-nums text-[#CBD5E1]">
                            {avg}/100
                          </span>
                        </div>
                        <p className="text-xs text-[#CBD5E1]">{word.meaning}</p>
                        {word.example && (
                          <p className="text-[11px] text-[#94A3B8]">
                            مثال: «{word.example}»
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="rounded-3xl bg-[#121724]/82 backdrop-blur-xl border border-white/10 p-5 space-y-3">
              <h4 className="text-sm font-bold font-display text-[#EDF1F7]">
                إنجازات الدوري المقترحة ({memberAchievements.length})
              </h4>
              {memberAchievements.length === 0 ? (
                <p className="text-xs text-[#64748B]">لم يسجل إنجازات في الدوري بعد.</p>
              ) : (
                <div className="divide-y divide-white/10">
                  {memberAchievements.map((ach) => {
                    const score = Object.values(ach.votes).reduce<number>(
                      (sum, v) => sum + (v ?? 0),
                      0
                    );
                    return (
                      <div key={ach.id} className="py-3 first:pt-0 last:pb-0 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-bold text-[#EDF1F7]">
                            {ach.title}
                          </span>
                          <span className="text-xs font-mono-nums text-emerald-300">
                            {score >= 0 ? `+${score}` : score} نقطة
                          </span>
                        </div>
                        <p className="text-xs text-[#94A3B8]">{ach.description}</p>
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
            className="w-full min-h-[44px] bg-[#0B0E14] border border-white/12 rounded-xl px-3.5 text-sm text-[#EDF1F7]"
          />
          <textarea
            required
            rows={4}
            aria-label="محتوى المنشور"
            value={postBody}
            onChange={(e) => setPostBody(e.target.value)}
            placeholder="اكتب ما تريد مشاركته في ملفك الشخصي مع الثلاثي..."
            className="w-full bg-[#0B0E14] border border-white/12 rounded-xl p-3.5 text-sm text-[#EDF1F7]"
          />

          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#CBD5E1]">
                إرفاق صورة (اختياري)
              </span>
              <div className="flex items-center gap-2">
                <label className="min-h-[36px] px-3 rounded-full bg-white/[0.06] hover:bg-white/[0.1] border border-white/15 text-xs font-medium text-[#EDF1F7] flex items-center gap-1.5 cursor-pointer transition-colors">
                  <ImagePlus className="w-3.5 h-3.5 text-[#E5A93C]" />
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
                    className="min-h-[36px] px-3 rounded-full bg-rose-500/15 border border-rose-500/35 text-xs text-rose-300 flex items-center gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>إزالة</span>
                  </button>
                )}
              </div>
            </div>

            {postImage && (
              <div className="aspect-[16/9] rounded-xl overflow-hidden bg-[#0B0E14] border border-white/12">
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
                  className={`px-3 py-1 rounded-full border text-[11px] ${
                    postImage === img.url
                      ? 'bg-[#E5A93C]/15 border-[#E5A93C] text-[#E5A93C]'
                      : 'bg-[#0B0E14] border-white/12 text-[#94A3B8]'
                  }`}
                >
                  {img.label}
                </button>
              ))}
            </div>

            {postUploadError && (
              <div
                role="alert"
                className="flex items-center gap-2 rounded-xl bg-rose-500/10 border border-rose-500/35 px-3 py-2 text-xs text-rose-300"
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
              className="flex-1 min-h-[44px] rounded-xl bg-[#E5A93C] hover:bg-[#d6992d] disabled:opacity-60 text-[#0B0E14] text-sm font-bold flex items-center justify-center gap-1.5"
            >
              <Check className="w-4 h-4" />
              <span>نشر في الملف</span>
            </button>
            <button
              type="button"
              onClick={() => setShowPostModal(false)}
              className="min-h-[44px] px-4 rounded-xl bg-white/[0.06] text-xs text-[#CBD5E1]"
            >
              إلغاء
            </button>
          </div>
        </form>
      </ActionModal>
    </div>
  );
}
