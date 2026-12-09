import { useState } from 'react';
import {
  AlertCircle,
  Award,
  BookOpen,
  Camera,
  Check,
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
    <div className="space-y-6">
      {/* 1. Member Selector Bar */}
      <div
        role="tablist"
        aria-label="اختيار الملف الشخصي"
        className="grid grid-cols-3 gap-2.5"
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
              className={`min-h-[56px] px-3 py-2 rounded-2xl border flex items-center gap-2.5 text-right transition-colors ${
                active
                  ? 'bg-[#131822] border-[#E5A93C] text-[#EDF1F7]'
                  : 'bg-[#0E131C] border-[#242D3F] text-[#94A3B8] hover:border-[#36435C] hover:text-[#EDF1F7]'
              }`}
            >
              <MemberAvatar
                name={m.name}
                avatarUrl={m.avatarUrl}
                accentColor={m.accentColor}
                size="sm"
              />
              <div className="min-w-0 flex-1">
                <div className="text-xs sm:text-sm font-bold truncate">{m.name}</div>
                <div className={`text-[10px] sm:text-[11px] truncate ${pMeta.colorClass}`}>
                  {pMeta.label}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* 2. Profile Hero Card */}
      <section className="bg-[#131822] border border-[#242D3F] rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
          <div className="flex items-start gap-4 min-w-0">
            <MemberAvatar
              name={member.name}
              avatarUrl={member.avatarUrl}
              accentColor={member.accentColor}
              size="lg"
              hasGoldenPen={standing?.hasGoldenPen}
            />
            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-xl sm:text-2xl font-extrabold font-display text-[#EDF1F7]">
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

              {member.customStatus && (
                <p className="text-xs text-[#94A3B8]">
                  الحالة الحالية: «{member.customStatus}»
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {isOwnProfile && (
              <button
                type="button"
                onClick={() => setShowPostModal(true)}
                className="min-h-[42px] px-4 rounded-xl bg-[#E5A93C] hover:bg-[#d6992d] text-[#0B0E14] text-xs font-bold flex items-center gap-1.5 whitespace-nowrap transition-colors"
              >
                <Plus className="w-4 h-4" />
                <span>منشور جديد</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => onOpenSettings(member.id)}
              className="min-h-[42px] px-3.5 rounded-xl bg-[#0B0E14] border border-[#242D3F] hover:border-[#E5A93C]/50 text-xs font-semibold text-[#EDF1F7] flex items-center gap-1.5 whitespace-nowrap transition-colors"
            >
              <Edit3 className="w-3.5 h-3.5 text-[#E5A93C]" />
              <span>تعديل الملف والأوسمة</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveSection('comms')}
              className="min-h-[42px] px-3.5 rounded-xl bg-[#0B0E14] border border-[#242D3F] hover:border-[#E5A93C]/50 text-xs font-semibold text-[#CBD5E1] flex items-center gap-1.5 whitespace-nowrap transition-colors"
            >
              <MessageSquare className="w-3.5 h-3.5 text-[#94A3B8]" />
              <span>الدردشة</span>
            </button>
          </div>
        </div>

        {/* Metrics Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 border-t border-[#1E2636]">
          <div className="rounded-xl bg-[#0B0E14] border border-[#242D3F] p-3 space-y-1">
            <div className="flex items-center justify-between text-[11px] text-[#94A3B8]">
              <span>الدوري</span>
              <Trophy className="w-3.5 h-3.5 text-[#E5A93C]" />
            </div>
            <div className="text-sm sm:text-base font-bold font-mono-nums text-[#EDF1F7]">
              {standing?.totalPoints ?? 0} نقطة · #{rank}
            </div>
          </div>

          <div className="rounded-xl bg-[#0B0E14] border border-[#242D3F] p-3 space-y-1">
            <div className="flex items-center justify-between text-[11px] text-[#94A3B8]">
              <span>الرصيد الشخصي</span>
              <Wallet className="w-3.5 h-3.5 text-emerald-400" />
            </div>
            <div className="text-sm sm:text-base font-bold font-mono-nums text-[#EDF1F7]">
              {member.personalBalance.toLocaleString('en-US')} DA
            </div>
            {totalGoalContribution > 0 && (
              <div className="text-[10px] font-mono-nums text-[#94A3B8]">
                مساهمة الأهداف: {totalGoalContribution.toLocaleString('en-US')} DA
              </div>
            )}
          </div>

          <div className="rounded-xl bg-[#0B0E14] border border-[#242D3F] p-3 space-y-1">
            <div className="flex items-center justify-between text-[11px] text-[#94A3B8]">
              <span>المنشورات والصور</span>
              <FileText className="w-3.5 h-3.5 text-sky-400" />
            </div>
            <div className="text-sm sm:text-base font-bold font-mono-nums text-[#EDF1F7]">
              {memberPosts.length} منشور · {memberSnaps.length} صورة
            </div>
          </div>

          <div className="rounded-xl bg-[#0B0E14] border border-[#242D3F] p-3 space-y-1">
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
      </section>

      {/* 3. Member Badges Showcase */}
      <section className="bg-[#131822] border border-[#242D3F] rounded-2xl p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-base font-bold font-display text-[#EDF1F7] flex items-center gap-2">
            <Award className="w-4 h-4 text-[#E5A93C]" />
            <span>أوسمة وألقاب {member.name}</span>
          </h3>
        </div>
        <BadgesGrid badges={memberBadges} />
      </section>

      {/* 4. Member Feed: Posts / Instant Snaps / Contributions */}
      <section className="space-y-4">
        <div className="bg-[#131822] border border-[#242D3F] rounded-xl p-1.5 flex flex-wrap gap-1.5">
          {[
            {
              id: 'posts' as const,
              label: `المنشورات الخاصة (${memberPosts.length})`,
              icon: FileText,
            },
            {
              id: 'snaps' as const,
              label: `الصور الفورية (${memberSnaps.length})`,
              icon: Camera,
            },
            {
              id: 'contributions' as const,
              label: `المعجم والإنجازات (${memberWords.length + memberAchievements.length})`,
              icon: BookOpen,
            },
          ].map((item) => {
            const Icon = item.icon;
            const active = feedTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setFeedTab(item.id)}
                className={`flex-1 min-w-[140px] min-h-[42px] px-3 py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#E5A93C] text-[#0B0E14]'
                    : 'text-[#94A3B8] hover:text-[#EDF1F7] hover:bg-[#1A2130]'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        {/* Feed Tab 1: Posts */}
        {feedTab === 'posts' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {memberPosts.length === 0 ? (
              <div className="lg:col-span-2 bg-[#131822] border border-dashed border-[#242D3F] rounded-2xl p-8 text-center space-y-3">
                <p className="text-xs text-[#94A3B8]">
                  لم ينشر {member.name} أي منشورات خاصة بعد.
                </p>
                {isOwnProfile && (
                  <button
                    type="button"
                    onClick={() => setShowPostModal(true)}
                    className="min-h-[40px] px-4 rounded-xl bg-[#E5A93C] hover:bg-[#d6992d] text-[#0B0E14] text-xs font-bold inline-flex items-center gap-1.5"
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
                    className="bg-[#131822] border border-[#242D3F] rounded-2xl p-5 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <h4 className="text-base font-bold font-display text-[#EDF1F7]">
                          {post.title}
                        </h4>
                        <div className="text-xs text-[#94A3B8] mt-0.5">
                          {member.name} · {post.createdAt}
                        </div>
                      </div>
                    </div>

                    <p className="text-sm text-[#CBD5E1] leading-relaxed whitespace-pre-line">
                      {post.body}
                    </p>

                    {post.imageUrl && (
                      <div className="aspect-[16/9] rounded-xl overflow-hidden bg-[#0B0E14] border border-[#242D3F]">
                        <img
                          src={post.imageUrl}
                          alt={post.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      </div>
                    )}

                    <div className="pt-2 border-t border-[#1E2636] flex items-center justify-between text-xs text-[#94A3B8]">
                      <span>اطّلع عليها: {post.acknowledgedBy.length} / 3 أعضاء</span>
                      <button
                        type="button"
                        onClick={() => togglePostAcknowledge(post.id)}
                        className={`min-h-[36px] px-3 rounded-lg border transition-colors ${
                          acked
                            ? 'bg-[#E5A93C]/15 border-[#E5A93C]/50 text-[#E5A93C]'
                            : 'bg-[#0B0E14] border-[#242D3F] text-[#CBD5E1]'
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

        {/* Feed Tab 2: Instant Snaps */}
        {feedTab === 'snaps' && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {memberSnaps.length === 0 ? (
              <div className="md:col-span-2 lg:col-span-3 bg-[#131822] border border-dashed border-[#242D3F] rounded-2xl p-8 text-center text-xs text-[#94A3B8]">
                لا توجد صور فورية مرسلة من {member.name} حتى الآن.
              </div>
            ) : (
              memberSnaps.map((snap) => (
                <article
                  key={snap.id}
                  className="bg-[#131822] border border-[#242D3F] rounded-2xl overflow-hidden flex flex-col"
                >
                  <div className="aspect-[4/3] relative bg-[#0B0E14]">
                    <img
                      src={snap.imageUrl}
                      alt={snap.caption}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/80 via-black/35 to-transparent" />
                    <div className="absolute bottom-2.5 right-3 left-3 flex items-center justify-between text-xs text-white">
                      <span className="font-semibold">{snap.districtName}</span>
                      <span className="font-mono-nums">{snap.createdAt}</span>
                    </div>
                  </div>
                  <div className="p-4 flex items-center justify-between gap-3">
                    <p className="text-sm text-[#EDF1F7]">{snap.caption}</p>
                    <button
                      type="button"
                      onClick={() => toggleSnapReaction(snap.id)}
                      className={`min-h-[38px] px-3 rounded-lg border text-xs flex items-center gap-1.5 shrink-0 ${
                        snap.reactions.includes(activeMember.id)
                          ? 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                          : 'bg-[#0B0E14] border-[#242D3F] text-[#94A3B8]'
                      }`}
                    >
                      <Heart className="w-3.5 h-3.5" />
                      <span className="font-mono-nums">{snap.reactions.length}</span>
                    </button>
                  </div>
                </article>
              ))
            )}
          </div>
        )}

        {/* Feed Tab 3: Lexicon Words & Achievements */}
        {feedTab === 'contributions' && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-[#131822] border border-[#242D3F] rounded-2xl p-5 space-y-3">
              <h4 className="text-sm font-bold font-display text-[#EDF1F7]">
                كلمات المعجم ({memberWords.length})
              </h4>
              {memberWords.length === 0 ? (
                <p className="text-xs text-[#64748B]">لم يضف كلمات للمعجم بعد.</p>
              ) : (
                <div className="space-y-2.5">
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
                        className="rounded-xl bg-[#0B0E14] border border-[#242D3F] p-3.5 space-y-1"
                      >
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

            <div className="bg-[#131822] border border-[#242D3F] rounded-2xl p-5 space-y-3">
              <h4 className="text-sm font-bold font-display text-[#EDF1F7]">
                إنجازات الدوري المقترحة ({memberAchievements.length})
              </h4>
              {memberAchievements.length === 0 ? (
                <p className="text-xs text-[#64748B]">لم يسجل إنجازات في الدوري بعد.</p>
              ) : (
                <div className="space-y-2.5">
                  {memberAchievements.map((ach) => {
                    const score = Object.values(ach.votes).reduce<number>(
                      (sum, v) => sum + (v ?? 0),
                      0
                    );
                    return (
                      <div
                        key={ach.id}
                        className="rounded-xl bg-[#0B0E14] border border-[#242D3F] p-3.5 space-y-1"
                      >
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

      {/* Modal: Publish Private Post Directly From Profile */}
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
            className="w-full min-h-[42px] bg-[#0B0E14] border border-[#242D3F] rounded-lg px-3 text-sm text-[#EDF1F7]"
          />
          <textarea
            required
            rows={4}
            aria-label="محتوى المنشور"
            value={postBody}
            onChange={(e) => setPostBody(e.target.value)}
            placeholder="اكتب ما تريد مشاركته في ملفك الشخصي مع الثلاثي..."
            className="w-full bg-[#0B0E14] border border-[#242D3F] rounded-lg p-3 text-sm text-[#EDF1F7]"
          />

          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#CBD5E1]">
                إرفاق صورة (اختياري)
              </span>
              <div className="flex items-center gap-2">
                <label className="min-h-[34px] px-3 rounded-lg bg-[#1A2130] hover:bg-[#232D42] border border-[#2F3B52] text-xs font-medium text-[#EDF1F7] flex items-center gap-1.5 cursor-pointer transition-colors">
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
                    className="min-h-[34px] px-2.5 rounded-lg bg-rose-500/10 border border-rose-500/35 text-xs text-rose-300 flex items-center gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>إزالة</span>
                  </button>
                )}
              </div>
            </div>

            {postImage && (
              <div className="aspect-[16/9] rounded-lg overflow-hidden bg-[#0B0E14] border border-[#242D3F]">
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
                  className={`px-2.5 py-1 rounded-lg border text-[11px] ${
                    postImage === img.url
                      ? 'bg-[#E5A93C]/15 border-[#E5A93C] text-[#E5A93C]'
                      : 'bg-[#0B0E14] border-[#242D3F] text-[#94A3B8]'
                  }`}
                >
                  {img.label}
                </button>
              ))}
            </div>

            {postUploadError && (
              <div
                role="alert"
                className="flex items-center gap-2 rounded-lg bg-rose-500/10 border border-rose-500/35 px-3 py-2 text-xs text-rose-300"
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
              className="flex-1 min-h-[42px] rounded-lg bg-[#E5A93C] hover:bg-[#d6992d] disabled:opacity-60 text-[#0B0E14] text-sm font-bold flex items-center justify-center gap-1.5"
            >
              <Check className="w-4 h-4" />
              <span>نشر في الملف</span>
            </button>
            <button
              type="button"
              onClick={() => setShowPostModal(false)}
              className="min-h-[42px] px-4 rounded-lg bg-[#1A2130] text-xs text-[#CBD5E1]"
            >
              إلغاء
            </button>
          </div>
        </form>
      </ActionModal>
    </div>
  );
}
