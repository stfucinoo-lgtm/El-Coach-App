import { useEffect, useState } from 'react';
import {
  Activity,
  AlertCircle,
  ArrowUpLeft,
  Camera,
  Check,
  Edit3,
  Feather,
  ImagePlus,
  Moon,
  Plus,
  RotateCcw,
  Sun,
  Target,
  Trash2,
  TrendingDown,
  TrendingUp,
  UserRound,
  Wallet,
} from 'lucide-react';
import { PRESENCE_META } from '../../data/seedData';
import type { AppTheme } from '../../hooks/useTheme';
import {
  computeFinancialGoalBreakdown,
  filterActiveStories,
} from '../../logic/tacticalRules';
import { useClub } from '../../store/ClubContext';
import type { Member, MemberId, PresenceCode, PrivatePost } from '../../types/club';
import { compressPhotoFile } from '../../utils/imageResize';
import { ActionModal } from '../common/ActionModal';
import { ImageLightboxModal } from '../common/ImageLightboxModal';
import { MemberAvatar } from '../common/MemberAvatar';
import { PostFeedCard } from '../common/PostFeedCard';
import { StoryViewerModal } from '../common/StoryViewerModal';
import {
  ActivityDotMatrix,
  SparklineCurve,
  SquadComparisonBars,
} from '../common/TelemetryCharts';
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
  theme: AppTheme;
  onToggleTheme: () => void;
}

export function OverviewSection({ theme, onToggleTheme }: OverviewSectionProps) {
  const {
    members,
    activeMember,
    districts,
    leaderboard,
    goals,
    transactions,
    trades,
    messages,
    snaps,
    posts,
    words,
    monthlyWrapped,
    sharedWalletBalance,
    tradingBalance,
    goldenPenInfo,
    updateMemberPresence,
    addPrivatePost,
    togglePostAcknowledge,
    togglePostLike,
    sendInstantSnap,
    toggleSnapReaction,
    setActiveSection,
    openMemberProfile,
    resetDemoData,
  } = useClub();

  // Status modal state
  const [showStatusModal, setShowStatusModal] = useState(false);
  const [draftPresence, setDraftPresence] = useState<PresenceCode>(activeMember.presence);
  const [customInput, setCustomInput] = useState(activeMember.customStatus);

  // 2-option avatar menu (Profile vs Instant Story)
  const [menuMemberId, setMenuMemberId] = useState<MemberId | null>(null);
  const [storyMemberId, setStoryMemberId] = useState<MemberId | null>(null);

  // Feed post composer modal
  const [showPostModal, setShowPostModal] = useState(false);
  const [postTitle, setPostTitle] = useState('');
  const [postBody, setPostBody] = useState('');
  const [postImage, setPostImage] = useState('');
  const [postUploading, setPostUploading] = useState(false);
  const [postUploadError, setPostUploadError] = useState<string | null>(null);

  // 24h Story (Instant Snap) composer modal
  const [showSnapModal, setShowSnapModal] = useState(false);
  const [snapCaption, setSnapCaption] = useState('');
  const [snapDistrict, setSnapDistrict] = useState(districts[0]?.loreName ?? 'ولاية وهران');
  const [snapImage, setSnapImage] = useState(PRESET_MEDIA_IMAGES[0].url);
  const [snapUploading, setSnapUploading] = useState(false);
  const [snapUploadError, setSnapUploadError] = useState<string | null>(null);

  // Post image zoom lightbox
  const [zoomPostId, setZoomPostId] = useState<string | null>(null);
  const [zoomAuthor, setZoomAuthor] = useState<Member | undefined>(undefined);

  useEffect(() => {
    setDraftPresence(activeMember.presence);
    setCustomInput(activeMember.customStatus);
  }, [activeMember.id, activeMember.presence, activeMember.customStatus]);

  const otherMembers = members.filter((m) => m.id !== activeMember.id);
  const orderedPulseMembers = [activeMember, ...otherMembers];
  const activeStories = filterActiveStories(snaps);

  const goldenWinnerName =
    members.find((m) => m.id === goldenPenInfo.winnerId)?.name ?? 'غير محدد';

  const topFinancialGoal =
    goals.find((g) => g.category === 'finance' || g.category === 'trading') ??
    goals[0];
  const topGoalBreakdown = topFinancialGoal
    ? computeFinancialGoalBreakdown(topFinancialGoal, members)
    : null;

  const sharedTxs = transactions.filter((t) => t.walletType === 'shared');
  const sharedCurve = (() => {
    if (sharedTxs.length === 0) return [sharedWalletBalance, sharedWalletBalance];
    const pts: number[] = [sharedWalletBalance];
    let back = sharedWalletBalance;
    for (const tx of sharedTxs.slice(0, 8)) {
      back = Math.max(0, back - (tx.direction === 'in' ? tx.amount : -tx.amount));
      pts.unshift(back);
    }
    return pts;
  })();

  const netTradesPnl = trades.reduce((sum, t) => sum + t.pnlChange, 0);
  const latestSharedTx = sharedTxs[0];
  const vaultTrendingUp = !latestSharedTx || latestSharedTx.direction === 'in';
  const emeraldHex = theme === 'dark' ? '#10B981' : '#059669';

  const squadEntries = leaderboard.map((s) => {
    const m = members.find((mem) => mem.id === s.memberId) ?? members[0];
    return {
      member: m,
      value: s.totalPoints,
      unitLabel: 'ن',
    };
  });

  const totalClubActions =
    messages.length + activeStories.length + trades.length + transactions.length + words.length;

  const sortedPosts = [...posts].sort((a, b) => (b.createdAtMs ?? 0) - (a.createdAtMs ?? 0));
  const menuMember = menuMemberId ? members.find((m) => m.id === menuMemberId) ?? null : null;
  const menuMemberStories = menuMemberId
    ? activeStories.filter((s) => s.senderId === menuMemberId)
    : [];
  const storyMember = storyMemberId ? members.find((m) => m.id === storyMemberId) ?? null : null;
  const storyMemberStories = storyMemberId
    ? activeStories.filter((s) => s.senderId === storyMemberId)
    : [];
  const zoomedPost: PrivatePost | undefined = zoomPostId
    ? posts.find((p) => p.id === zoomPostId)
    : undefined;

  const handleOpenStatusModal = () => {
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
  };

  const handleSnapFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setSnapUploadError(null);
    setSnapUploading(true);
    try {
      const compressed = await compressPhotoFile(file, 800);
      setSnapImage(compressed);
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
    });
    setSnapCaption('');
    setSnapUploadError(null);
    setShowSnapModal(false);
  };

  return (
    <div className="space-y-5">
      {/* 1. Top Member Bar: Live Status (Messenger Dot) + Personal Wallet Balance (DA) */}
      <section
        aria-label="حالة الثلاثي ومحافظهم الشخصية"
        className="clean-card rounded-3xl p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
      >
        <div className="grid grid-cols-3 gap-2.5 sm:gap-5 flex-1">
          {orderedPulseMembers.map((m) => {
            const isSelf = m.id === activeMember.id;
            const pMeta = PRESENCE_META[m.presence];
            const firstName = m.name.split(' ')[0];
            const noteText = m.customStatus ? m.customStatus : pMeta.label;
            const memberStoriesCount = activeStories.filter((s) => s.senderId === m.id).length;

            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setMenuMemberId(m.id)}
                aria-label={`خيارات ${firstName}: الملف الشخصي أو اللحظة الفورية`}
                className="group rounded-2xl bg-[var(--bg-surface-soft)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)] hover:border-[var(--accent-primary-border)] px-2.5 py-3 flex flex-col items-center gap-1.5 text-center transition-all"
              >
                <span className="max-w-full truncate rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-2.5 py-0.5 text-[10px] font-medium text-[var(--text-secondary)]">
                  {noteText}
                </span>

                <div className="relative transition-transform duration-150 group-hover:scale-105 my-0.5">
                  <MemberAvatar
                    name={m.name}
                    avatarUrl={m.avatarUrl}
                    accentColor={m.accentColor}
                    size="md"
                    rounded="full"
                    presence={m.presence}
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

                <div className="space-y-0.5 min-w-0 w-full">
                  <div className="text-xs font-bold text-[var(--text-primary)] truncate">
                    {isSelf ? `أنت (${firstName})` : firstName}
                  </div>
                  <div className={`text-[10px] font-semibold truncate ${pMeta.colorClass}`}>
                    {pMeta.label}
                  </div>
                  <div className="inline-flex items-center justify-center gap-1 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-2 py-0.5 text-[10px] font-bold font-mono-nums text-[var(--text-primary)] mt-0.5">
                    <Wallet className="w-2.5 h-2.5 text-[var(--accent-primary)] shrink-0" />
                    <span>{m.personalBalance.toLocaleString('en-US')}</span>
                    <span className="text-[9px] font-normal text-[var(--text-muted)]">DA</span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        {/* Quick Controls */}
        <div className="flex flex-wrap items-center gap-2 shrink-0 border-t lg:border-t-0 lg:border-r border-[var(--border-subtle)] pt-3 lg:pt-0 lg:pr-4">
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'light' ? 'التبديل للوضع الداكن' : 'التبديل للوضع الفاتح'}
            className="min-h-[40px] px-3.5 rounded-full btn-surface-pill text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
          >
            {theme === 'light' ? (
              <>
                <Moon className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                <span>ليلي</span>
              </>
            ) : (
              <>
                <Sun className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                <span>نهاري</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => setShowSnapModal(true)}
            className="min-h-[40px] px-3.5 rounded-full btn-surface-pill text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
          >
            <Camera className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
            <span>لحظة (24س)</span>
          </button>

          <button
            type="button"
            onClick={handleOpenStatusModal}
            className="min-h-[40px] px-4 rounded-full btn-cta-emerald text-xs font-bold flex items-center gap-1.5 whitespace-nowrap"
          >
            <Edit3 className="w-3.5 h-3.5" />
            <span>تحديث حالتي</span>
          </button>

          <button
            type="button"
            onClick={resetDemoData}
            aria-label="إعادة ضبط"
            title="إعادة ضبط البيانات"
            className="min-h-[40px] px-3 rounded-full text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] flex items-center gap-1 whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>إعادة ضبط</span>
          </button>
        </div>
      </section>

      {/* 2. Main Home Workspace: Social Media Posts Feed + Secondary Squad Telemetry */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Primary Column: Social Feed of Posts */}
        <section aria-label="منشورات الثلاثي" className="lg:col-span-7 space-y-4">
          {/* Quick Inline Composer Prompt */}
          <div className="clean-card rounded-3xl p-4 flex items-center gap-3">
            <MemberAvatar
              name={activeMember.name}
              avatarUrl={activeMember.avatarUrl}
              accentColor={activeMember.accentColor}
              size="md"
              rounded="full"
              presence={activeMember.presence}
            />
            <button
              type="button"
              onClick={() => setShowPostModal(true)}
              className="flex-1 min-h-[44px] rounded-full bg-[var(--bg-input)] hover:bg-[var(--bg-hover)] border border-[var(--border-subtle)] px-4 text-right text-xs sm:text-sm text-[var(--text-muted)] transition-colors"
            >
              ماذا تريد أن تشارك مع الثلاثي يا {activeMember.name.split(' ')[0]}؟
            </button>
            <button
              type="button"
              onClick={() => setShowPostModal(true)}
              className="min-h-[44px] px-4 rounded-full btn-cta-emerald text-xs font-bold flex items-center gap-1.5 whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              <span className="hidden sm:inline">منشور جديد</span>
              <span className="sm:hidden">نشر</span>
            </button>
          </div>

          {/* Feed Cards */}
          {sortedPosts.length === 0 ? (
            <div className="clean-card border-dashed rounded-3xl p-8 text-center space-y-3">
              <p className="text-xs text-[var(--text-muted)]">
                لا توجد منشورات بعد — شارك أول منشور أو صورة في الصفحة الرئيسية.
              </p>
              <button
                type="button"
                onClick={() => setShowPostModal(true)}
                className="min-h-[40px] px-4 rounded-full btn-cta-emerald text-xs font-bold inline-flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>نشر أول منشور</span>
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {sortedPosts.map((post) => {
                const author = members.find((m) => m.id === post.authorId);
                return (
                  <PostFeedCard
                    key={post.id}
                    post={post}
                    author={author}
                    activeMemberId={activeMember.id}
                    onToggleLike={togglePostLike}
                    onToggleAck={togglePostAcknowledge}
                    onOpenAuthorProfile={openMemberProfile}
                    onOpenZoom={(p, a) => {
                      setZoomPostId(p.id);
                      setZoomAuthor(a);
                    }}
                  />
                );
              })}
            </div>
          )}
        </section>

        {/* Secondary Column: Shared Vault, Squad Comparison & Monthly Wrapped */}
        <aside className="lg:col-span-5 flex flex-col gap-4">
          {/* Telemetry Shared Vault + Trading Card */}
          <button
            type="button"
            onClick={() => setActiveSection('vault')}
            className="clean-card-interactive text-right rounded-3xl p-5 space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-xs text-[var(--text-muted)] font-medium">
                  <Wallet className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                  <span>صندوق النقد المشترك</span>
                </div>
                <p className="mt-1.5 text-2xl sm:text-3xl font-bold font-mono-nums text-[var(--text-primary)] tracking-tight">
                  {sharedWalletBalance.toLocaleString('en-US')}{' '}
                  <span className="text-xs font-semibold text-[var(--text-muted)]">DA</span>
                </p>
                <div className="mt-1 flex items-center gap-2 text-[11px] font-mono-nums">
                  <span
                    className={`inline-flex items-center gap-0.5 font-semibold ${
                      vaultTrendingUp
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-rose-700 dark:text-rose-400'
                    }`}
                  >
                    {vaultTrendingUp ? (
                      <TrendingUp className="w-3 h-3" />
                    ) : (
                      <TrendingDown className="w-3 h-3" />
                    )}
                    <span>
                      {latestSharedTx
                        ? `${latestSharedTx.direction === 'in' ? '+' : '-'}${latestSharedTx.amount.toLocaleString('en-US')} DA`
                        : 'مستقر'}
                    </span>
                  </span>
                  <span className="text-[var(--text-faint)]">·</span>
                  <span className="text-[var(--accent-secondary)] font-semibold">
                    تداول: ${tradingBalance.toLocaleString('en-US')}
                    {netTradesPnl !== 0
                      ? ` (${netTradesPnl > 0 ? '+' : ''}$${netTradesPnl})`
                      : ''}
                  </span>
                </div>
              </div>

              <SparklineCurve
                values={sharedCurve}
                color={emeraldHex}
                height={42}
                className="w-24 sm:w-28 shrink-0"
              />
            </div>

            {topFinancialGoal && topGoalBreakdown ? (
              <div className="pt-3 border-t border-[var(--border-subtle)] space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-[var(--text-secondary)] flex items-center gap-1.5 truncate">
                    <Target className="w-3.5 h-3.5 text-[var(--accent-primary)] shrink-0" />
                    <span className="truncate">{topFinancialGoal.title}</span>
                  </span>
                  <span className="font-mono-nums font-bold text-[var(--accent-primary)] shrink-0">
                    {topGoalBreakdown.completionPercent}%
                  </span>
                </div>
                <div className="h-2 rounded-full bg-[var(--bg-chip)] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-gradient-to-l from-emerald-600 to-teal-400 transition-all duration-300"
                    style={{ width: `${topGoalBreakdown.completionPercent}%` }}
                  />
                </div>
              </div>
            ) : (
              <div className="pt-3 border-t border-[var(--border-subtle)] text-xs text-[var(--text-muted)]">
                افتح المحافظ لإضافة هدف مالي مشترك للثلاثي.
              </div>
            )}
          </button>

          {/* Golden Pen + Squad League Card */}
          <section
            aria-label="مؤشرات الثلاثي والدوري"
            className="clean-card rounded-3xl p-5 space-y-4"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
                  <Activity className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                  <span>ترتيب الدوري ونبض النشاط</span>
                </div>
                <p className="mt-1 text-base font-bold font-display text-[var(--text-primary)]">
                  مقارنة الثلاثي
                </p>
              </div>
              <div className="flex flex-col items-end gap-1 shrink-0">
                <ActivityDotMatrix
                  activeCount={Math.min(24, Math.max(4, totalClubActions))}
                />
                <span className="text-[10px] font-mono-nums text-[var(--text-muted)]">
                  {totalClubActions} تفاعل مسجّل
                </span>
              </div>
            </div>

            <SquadComparisonBars entries={squadEntries} />

            <button
              type="button"
              onClick={() => setActiveSection('lexicon')}
              className="w-full pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between gap-3 text-right hover:opacity-85 transition-opacity"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-8 h-8 rounded-full bg-[var(--accent-primary-soft)] border border-[var(--accent-primary-border)] flex items-center justify-center shrink-0">
                  <Feather className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                </div>
                <div className="min-w-0">
                  <div className="text-[10px] text-[var(--text-muted)]">حامل القلم الذهبي</div>
                  <div className="text-sm font-bold font-display text-[var(--text-primary)] truncate">
                    {goldenWinnerName}
                  </div>
                </div>
              </div>
              <ArrowUpLeft className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
            </button>
          </section>

          <MonthlyWrappedCard
            wrapped={monthlyWrapped}
            onNavigate={(sec) => setActiveSection(sec)}
          />
        </aside>
      </div>

      {/* Modal 1: 2-Option Avatar Menu (Profile vs 24h Instant Story) */}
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
              className="w-full min-h-[54px] px-4 py-3 rounded-2xl btn-cta-emerald flex items-center justify-between gap-3 text-right"
            >
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-black/15 flex items-center justify-center shrink-0">
                  <Camera className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-sm font-bold">
                    {menuMember.id === activeMember.id && menuMemberStories.length === 0
                      ? 'إضافة لحظة فورية (Instant · 24 ساعة)'
                      : 'عرض اللحظة الفورية (Instant)'}
                  </div>
                  <div className="text-[11px] opacity-85">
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
              className="w-full min-h-[54px] px-4 py-3 rounded-2xl btn-surface-pill flex items-center justify-between gap-3 text-right"
            >
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-[var(--bg-chip)] flex items-center justify-center shrink-0">
                  <UserRound className="w-4 h-4 text-[var(--accent-primary)]" />
                </div>
                <div>
                  <div className="text-sm font-bold text-[var(--text-primary)]">
                    دخول الملف الشخصي
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)]">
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
        onAddStory={() => setShowSnapModal(true)}
      />

      {/* Modal 3: Post Image Zoom Lightbox (Double-tap to Like) */}
      <ImageLightboxModal
        open={Boolean(zoomedPost?.imageUrl)}
        onClose={() => setZoomPostId(null)}
        imageUrl={zoomedPost?.imageUrl ?? ''}
        title={zoomedPost?.title ?? ''}
        subtitle={
          zoomedPost
            ? `${zoomAuthor?.name ?? ''} · ${zoomedPost.createdAt}`
            : undefined
        }
        body={zoomedPost?.body}
        liked={
          zoomedPost
            ? (zoomedPost.likes ?? []).includes(activeMember.id)
            : false
        }
        likesCount={zoomedPost?.likes?.length ?? 0}
        onToggleLike={
          zoomedPost ? () => togglePostLike(zoomedPost.id) : undefined
        }
      />

      {/* Modal 4: Create New Post Directly on Home */}
      <ActionModal
        open={showPostModal}
        onClose={() => setShowPostModal(false)}
        title="نشر منشور جديد في الرئيسية"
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
            className="w-full min-h-[44px] bg-[var(--bg-input)] border border-[var(--border-subtle)] focus:border-[var(--accent-primary)] rounded-xl px-3.5 text-sm text-[var(--text-primary)] outline-none"
          />
          <textarea
            required
            rows={4}
            aria-label="محتوى المنشور"
            value={postBody}
            onChange={(e) => setPostBody(e.target.value)}
            placeholder="اكتب التفاصيل التي تظهر في الصفحة الرئيسية للثلاثي..."
            className="w-full bg-[var(--bg-input)] border border-[var(--border-subtle)] focus:border-[var(--accent-primary)] rounded-xl p-3.5 text-sm text-[var(--text-primary)] outline-none"
          />

          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[var(--text-secondary)]">
                إرفاق صورة (اختياري)
              </span>
              <div className="flex items-center gap-2">
                <label className="btn-surface-pill min-h-[36px] px-3 rounded-full text-xs font-medium flex items-center gap-1.5 cursor-pointer">
                  <ImagePlus className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                  <span>{postUploading ? 'جاري المعالجة...' : 'رفع صورة'}</span>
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
              {PRESET_MEDIA_IMAGES.map((img) => (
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
                      : 'btn-surface-pill'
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
              <span>نشر في الرئيسية</span>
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

      {/* Modal 5: Create 24h Ephemeral Story (Instant Snap) */}
      <ActionModal
        open={showSnapModal}
        onClose={() => setShowSnapModal(false)}
        title="إضافة لحظة فورية (تختفي بعد 24 ساعة)"
        subtitle={`باسم: ${activeMember.name}`}
      >
        <form onSubmit={handleSendSnap} className="space-y-3.5">
          <div className="aspect-[4/3] rounded-2xl overflow-hidden bg-[var(--bg-input)] border border-[var(--border-subtle)]">
            <img
              src={snapImage}
              alt="معاينة القصة"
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
                  setSnapUploadError(null);
                }}
                className={`px-2.5 py-1.5 rounded-xl border text-xs font-medium ${
                  snapImage === preset.url
                    ? 'bg-[var(--accent-primary-soft)] border-[var(--accent-primary)] text-[var(--accent-primary)] font-semibold'
                    : 'btn-surface-pill'
                }`}
              >
                {preset.label}
              </button>
            ))}
            <label className="px-2.5 py-1.5 rounded-xl btn-surface-pill text-xs font-medium flex items-center gap-1.5 cursor-pointer">
              <ImagePlus className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
              <span>{snapUploading ? 'جاري الضغط...' : 'رفع صورة'}</span>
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
              className="flex items-center gap-2 rounded-xl bg-rose-500/10 border border-rose-500/35 px-3 py-2 text-xs text-rose-700 dark:text-rose-300"
            >
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{snapUploadError}</span>
            </div>
          )}

          <select
            aria-label="المنطقة"
            value={snapDistrict}
            onChange={(e) => setSnapDistrict(e.target.value)}
            className="w-full min-h-[42px] bg-[var(--bg-input)] border border-[var(--border-subtle)] focus:border-[var(--accent-primary)] rounded-xl px-3 text-sm text-[var(--text-primary)] outline-none"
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
            className="w-full min-h-[42px] bg-[var(--bg-input)] border border-[var(--border-subtle)] focus:border-[var(--accent-primary)] rounded-xl px-3 text-sm text-[var(--text-primary)] outline-none"
          />

          <div className="flex items-center gap-2 pt-1">
            <button
              type="submit"
              disabled={snapUploading}
              className="flex-1 min-h-[42px] rounded-xl btn-cta-emerald disabled:opacity-60 text-sm font-bold"
            >
              نشر القصة (24 ساعة)
            </button>
            <button
              type="button"
              onClick={() => setShowSnapModal(false)}
              className="min-h-[42px] px-4 rounded-xl btn-surface-pill text-xs font-medium"
            >
              إلغاء
            </button>
          </div>
        </form>
      </ActionModal>

      {/* Modal 6: Update Own Presence & Short Note */}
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
                    className={`min-h-[42px] px-3.5 py-1.5 rounded-full border text-xs font-semibold flex items-center gap-2 whitespace-nowrap ${
                      isSelected
                        ? `${meta.badgeBg} ${meta.colorClass}`
                        : 'bg-[var(--bg-input)] border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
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
            <label htmlFor="custom-status-input" className="block text-xs text-[var(--text-secondary)] mb-1">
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
              className="w-full min-h-[44px] bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-2xl px-3.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-faint)] focus:outline-none focus:border-[var(--accent-primary)]"
            />
          </div>

          <div className="flex items-center gap-2 pt-1">
            <button
              type="submit"
              className="flex-1 min-h-[44px] px-4 rounded-2xl btn-cta-emerald text-sm font-bold flex items-center justify-center gap-1.5"
            >
              <Check className="w-4 h-4" />
              <span>حفظ الحالة</span>
            </button>
            <button
              type="button"
              onClick={() => setShowStatusModal(false)}
              className="min-h-[44px] px-4 rounded-2xl btn-surface-pill text-xs font-semibold"
            >
              إلغاء
            </button>
          </div>
        </form>
      </ActionModal>
    </div>
  );
}
