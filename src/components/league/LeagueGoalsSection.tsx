import { useState } from 'react';
import {
  Award,
  Check,
  Feather,
  Flame,
  History,
  Plus,
  ThumbsDown,
  ThumbsUp,
  Trophy,
} from 'lucide-react';
import { calculateAchievementPoints } from '../../logic/tacticalRules';
import { useClub } from '../../store/ClubContext';
import type { Achievement, VoteValue } from '../../types/club';
import { ActionModal } from '../common/ActionModal';
import { FinancialGoalsPanel } from '../common/FinancialGoalsPanel';
import { HallOfFameModal } from '../common/HallOfFameModal';
import { MemberAvatar } from '../common/MemberAvatar';
import { OudnaMonthlyVoteCard } from '../common/OudnaMonthlyVoteCard';
import { EmptyState, PageHeader, StatTile } from '../ui/StudioPrimitives';

const ACH_CATEGORY_LABELS: Record<Achievement['category'], string> = {
  lore: 'قصة وخريطة',
  field: 'ميداني',
  finance: 'مالي وتداول',
  discipline: 'التزام',
};

const PRESET_CHALLENGES = [
  { title: 'زيارة حي جديد في وهران', description: 'اكتشاف معلم أو حي جديد وتوثيقه على الخريطة', points: 4 },
  { title: 'جلسة تداول منضبطة ورابحة', description: 'الالتزام بالخطة دون تسرع وتسجيل الملخص', points: 5 },
  { title: 'التزام بهدف الادخار الأسبوعي', description: 'إيداع أو توفير المبلغ المتفق عليه هذا الأسبوع', points: 4 },
];

export function LeagueGoalsSection() {
  const {
    members,
    activeMember,
    leaderboard,
    achievements,
    weeklyChallenges,
    activeWeekKey,
    addAchievement,
    castVote,
    addWeeklyChallenge,
    toggleWeeklyChallengeComplete,
  } = useClub();

  const [showAchModal, setShowAchModal] = useState(false);
  const [achTitle, setAchTitle] = useState('');
  const [achDesc, setAchDesc] = useState('');
  const [achCategory, setAchCategory] = useState<Achievement['category']>('field');
  const [selfVote, setSelfVote] = useState<VoteValue>(1);

  const [showHallOfFame, setShowHallOfFame] = useState(false);
  const [showChallengeModal, setShowChallengeModal] = useState(false);
  const [challengeTitle, setChallengeTitle] = useState('');
  const [challengeDesc, setChallengeDesc] = useState('');
  const [challengePoints, setChallengePoints] = useState('4');

  const leaderRow = leaderboard[0];
  const leaderMember = leaderRow
    ? members.find((m) => m.id === leaderRow.memberId)
    : undefined;
  const goldenPenRow = leaderboard.find((row) => row.hasGoldenPen);
  const goldenPenMember = goldenPenRow
    ? members.find((m) => m.id === goldenPenRow.memberId)
    : undefined;

  const handleAchievementSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!achTitle.trim()) return;
    addAchievement({
      title: achTitle.trim(),
      description: achDesc.trim() || 'إنجاز مسجل للتصويت الثلاثي.',
      category: achCategory,
      selfVote,
    });
    setAchTitle('');
    setAchDesc('');
    setShowAchModal(false);
  };

  const handleChallengeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!challengeTitle.trim()) return;
    addWeeklyChallenge({
      title: challengeTitle.trim(),
      description: challengeDesc.trim() || 'مهمة أسبوعية سريعة للثلاثي',
      points: Math.max(1, Math.min(20, Math.round(Number(challengePoints) || 3))),
    });
    setChallengeTitle('');
    setChallengeDesc('');
    setChallengePoints('4');
    setShowChallengeModal(false);
  };

  const activeWeekChallenges = weeklyChallenges.filter((c) => c.weekKey === activeWeekKey);

  return (
    <div className="space-y-6">
      <PageHeader
        title="الدوري الوهمي والأهداف"
        subtitle="الترتيب التلقائي من الإنجازات والمساهمات والمعجم والتحديات الأسبوعية والتضامن"
        action={
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowHallOfFame(true)}
              className="btn-surface-pill min-h-[44px] px-3.5 rounded-full text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap"
            >
              <History className="w-4 h-4 text-[var(--gold)]" />
              <span>سجل الشرف التاريخي</span>
            </button>
            <button
              type="button"
              onClick={() => setShowAchModal(true)}
              className="btn-cta-emerald min-h-[44px] px-4 rounded-full text-xs font-bold flex items-center gap-1.5 whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>إضافة إنجاز جديد</span>
            </button>
          </div>
        }
      />

      {/* 3-KPI Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <StatTile
          label="المتصدر حالياً"
          value={leaderMember ? leaderMember.name.split(' ')[0] : '—'}
          hint={leaderRow ? `${leaderRow.totalPoints} نقطة` : 'بانتظار النقاط'}
          tone="accent"
          icon={Trophy}
        />
        <StatTile
          label="الإنجازات المطروحة"
          value={achievements.length}
          hint="تصويت ثلاثي مباشر"
          icon={Award}
        />
        <StatTile
          label="القلم الذهبي"
          value={goldenPenMember ? goldenPenMember.name.split(' ')[0] : '—'}
          hint={
            goldenPenRow && goldenPenRow.goldenPenBonus > 0
              ? `+${goldenPenRow.goldenPenBonus} نقطة إضافية`
              : 'لم يُحسم بعد'
          }
          tone="gold"
          icon={Feather}
        />
      </div>

      {/* Monthly Oudna User Voting */}
      <OudnaMonthlyVoteCard />

      {/* League Standings Table */}
      <section className="clean-card rounded-[20px] overflow-hidden">
        <div className="px-5 py-4 border-b border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Trophy className="w-5 h-5 text-[var(--accent-primary)]" />
            <h2 className="text-base sm:text-lg font-bold font-display text-[var(--text-primary)]">
              جدول ترتيب الدوري الوهمي
            </h2>
          </div>
          <span className="text-xs text-[var(--text-muted)]">
            محدّث لحظياً حسب النقاط المعتمدة
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-right border-collapse">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] text-xs text-[var(--text-muted)] bg-[var(--bg-surface-soft)]">
                <th className="py-3 px-4 font-semibold whitespace-nowrap">المركز</th>
                <th className="py-3 px-4 font-semibold whitespace-nowrap">العضو</th>
                <th className="py-3 px-4 font-semibold whitespace-nowrap">الإنجازات</th>
                <th className="py-3 px-4 font-semibold whitespace-nowrap">الصندوق</th>
                <th className="py-3 px-4 font-semibold whitespace-nowrap">المعجم</th>
                <th className="py-3 px-4 font-semibold whitespace-nowrap">التحديات</th>
                <th className="py-3 px-4 font-semibold whitespace-nowrap">التضامن</th>
                <th className="py-3 px-4 font-semibold whitespace-nowrap">القلم الذهبي</th>
                <th className="py-3 px-4 font-semibold whitespace-nowrap">المجموع</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)] text-sm">
              {leaderboard.map((row, idx) => {
                const member = members.find((m) => m.id === row.memberId);
                if (!member) return null;
                return (
                  <tr
                    key={row.memberId}
                    className="hover:bg-[var(--bg-hover)] transition-colors"
                  >
                    <td className="py-3.5 px-4 font-mono-nums font-bold text-[var(--accent-primary)] whitespace-nowrap">
                      #{idx + 1}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-3 min-w-[160px]">
                        <MemberAvatar
                          name={member.name}
                          avatarUrl={member.avatarUrl}
                          accentColor={member.accentColor}
                          size="sm"
                          hasGoldenPen={row.hasGoldenPen}
                        />
                        <div className="min-w-0">
                          <div className="font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                            <span className="truncate">{member.name}</span>
                            {row.hasGoldenPen && (
                              <Feather
                                className="w-3.5 h-3.5 text-[var(--gold)] shrink-0"
                                aria-label="القلم الذهبي"
                              />
                            )}
                          </div>
                          <div className="text-xs text-[var(--text-muted)] truncate">
                            {member.loreTitle}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td
                      className={`py-3.5 px-4 font-mono-nums whitespace-nowrap ${
                        row.achievementPoints > 0
                          ? 'font-semibold text-[var(--success)]'
                          : row.achievementPoints < 0
                            ? 'font-semibold text-[var(--danger)]'
                            : 'text-[var(--text-faint)]'
                      }`}
                    >
                      <span dir="ltr" className="inline-block">
                        {row.achievementPoints > 0
                          ? `+${row.achievementPoints}`
                          : row.achievementPoints}
                      </span>
                    </td>
                    <td
                      className={`py-3.5 px-4 font-mono-nums whitespace-nowrap ${
                        row.walletDepositPoints > 0
                          ? 'font-semibold text-[var(--success)]'
                          : 'text-[var(--text-faint)]'
                      }`}
                    >
                      <span dir="ltr" className="inline-block">
                        {row.walletDepositPoints > 0
                          ? `+${row.walletDepositPoints}`
                          : '0'}
                      </span>
                    </td>
                    <td
                      className={`py-3.5 px-4 font-mono-nums whitespace-nowrap ${
                        row.wordPoints > 0
                          ? 'font-semibold text-[var(--info)]'
                          : 'text-[var(--text-faint)]'
                      }`}
                    >
                      <span dir="ltr" className="inline-block">
                        {row.wordPoints > 0 ? `+${row.wordPoints}` : '0'}
                      </span>
                    </td>
                    <td
                      className={`py-3.5 px-4 font-mono-nums whitespace-nowrap ${
                        row.challengePoints > 0
                          ? 'font-semibold text-[var(--accent-primary)]'
                          : 'text-[var(--text-faint)]'
                      }`}
                    >
                      <span dir="ltr" className="inline-block">
                        {row.challengePoints > 0 ? `+${row.challengePoints}` : '0'}
                      </span>
                    </td>
                    <td
                      className={`py-3.5 px-4 font-mono-nums whitespace-nowrap ${
                        row.solidarityPoints > 0
                          ? 'font-semibold text-[var(--success)]'
                          : 'text-[var(--text-faint)]'
                      }`}
                    >
                      <span dir="ltr" className="inline-block">
                        {row.solidarityPoints > 0 ? `+${row.solidarityPoints}` : '0'}
                      </span>
                    </td>
                    <td
                      className={`py-3.5 px-4 font-mono-nums whitespace-nowrap ${
                        row.goldenPenBonus > 0
                          ? 'font-semibold text-[var(--gold)]'
                          : 'text-[var(--text-faint)]'
                      }`}
                    >
                      <span dir="ltr" className="inline-block">
                        {row.goldenPenBonus > 0 ? `+${row.goldenPenBonus}` : '—'}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 font-mono-nums font-bold text-base text-[var(--text-primary)] whitespace-nowrap">
                      {row.totalPoints}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Weekly Quick Challenges */}
      <section
        aria-label="التحديات الأسبوعية السريعة"
        className="clean-card rounded-[20px] p-5 sm:p-6 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Flame className="w-5 h-5 text-[var(--accent-primary)]" />
            <div>
              <h3 className="text-base font-bold font-display text-[var(--text-primary)]">
                تحديات أسبوعية سريعة ({activeWeekKey})
              </h3>
              <p className="text-xs text-[var(--text-muted)]">
                مهام خفيفة بينكم تمنح نقاطاً إضافية مباشرة في الدوري عند إتمامها
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowChallengeModal(true)}
            className="btn-surface-pill min-h-[44px] px-4 rounded-full text-xs font-bold flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-4 h-4 text-[var(--accent-primary)]" />
            <span>طرح تحدٍّ أسبوعي</span>
          </button>
        </div>

        {activeWeekChallenges.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] p-5 text-center text-xs text-[var(--text-muted)]">
            لا توجد تحديات مسجلة لهذا الأسبوع بعد — أضف تحدياً سريعاً ليبدأ السباق.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {activeWeekChallenges.map((ch) => {
              const isCompletedByMe = ch.completedBy.includes(activeMember.id);
              return (
                <article
                  key={ch.id}
                  className={`rounded-2xl border p-4 flex flex-col justify-between gap-3 transition-colors ${
                    isCompletedByMe
                      ? 'border-[var(--success-border)] bg-[var(--success-soft)]/35'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface-soft)]'
                  }`}
                >
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <h4 className="text-sm font-bold text-[var(--text-primary)]">
                        {ch.title}
                      </h4>
                      <span
                        dir="ltr"
                        className="px-2.5 py-0.5 rounded-full bg-[var(--accent-primary-soft)] border border-[var(--accent-primary-border)] text-xs font-mono-nums font-bold text-[var(--accent-primary)] shrink-0"
                      >
                        +{ch.points}
                      </span>
                    </div>
                    <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                      {ch.description}
                    </p>
                  </div>

                  <div className="space-y-2 pt-2 border-t border-[var(--border-subtle)]">
                    <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                      <span>أنجزه:</span>
                      {ch.completedBy.length === 0 ? (
                        <span className="text-[var(--text-faint)]">لا أحد بعد</span>
                      ) : (
                        ch.completedBy.map((mid) => {
                          const m = members.find((item) => item.id === mid);
                          return (
                            <span
                              key={mid}
                              className="px-2 py-0.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] font-semibold text-[var(--text-primary)]"
                            >
                              {m?.name.split(' ')[0] ?? mid}
                            </span>
                          );
                        })
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => toggleWeeklyChallengeComplete(ch.id)}
                      aria-pressed={isCompletedByMe}
                      className={`w-full min-h-[40px] rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-colors ${
                        isCompletedByMe
                          ? 'bg-[var(--success)] border-[var(--success)] text-white'
                          : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-primary)] hover:border-[var(--accent-primary)]'
                      }`}
                    >
                      <Check className="w-4 h-4" />
                      <span>{isCompletedByMe ? 'تم إنجاز التحدي' : 'تأكيد إتمام التحدي'}</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Two-Column Split: Achievements History First + Shared Goals Board */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <section className="xl:col-span-7 clean-card rounded-[20px] p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Award className="w-5 h-5 text-[var(--accent-primary)]" />
              <div>
                <h3 className="text-base font-bold font-display text-[var(--text-primary)]">
                  سجل الإنجازات والتصويت الثلاثي ({achievements.length})
                </h3>
                <p className="text-xs text-[var(--text-muted)]">
                  الإنجازات السابقة والحالية للتصويت الفوري
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-3">
            {achievements.length === 0 ? (
              <EmptyState
                icon={Award}
                title="لا توجد إنجازات مسجلة بعد"
                description="أضف أول إنجاز ميداني أو مالي ليصوّت عليه الثلاثي ويحتسب في الترتيب."
                action={
                  <button
                    type="button"
                    onClick={() => setShowAchModal(true)}
                    className="btn-cta-emerald min-h-[44px] px-5 rounded-full text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <Plus className="w-4 h-4" />
                    <span>إضافة أول إنجاز</span>
                  </button>
                }
              />
            ) : (
              achievements.map((ach) => {
                const author = members.find((m) => m.id === ach.authorId);
                const calc = calculateAchievementPoints(ach);
                const currentMemberVote = ach.votes[activeMember.id];

                return (
                  <article
                    key={ach.id}
                    className="clean-card-interactive rounded-[20px] p-4 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-muted)]">
                          <span className="text-[var(--accent-primary)] font-semibold">
                            {author?.name}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{ACH_CATEGORY_LABELS[ach.category]}</span>
                          <span aria-hidden="true">·</span>
                          <span>{ach.createdAt}</span>
                        </div>
                        <h4 className="text-base font-bold font-display text-[var(--text-primary)]">
                          {ach.title}
                        </h4>
                        <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                          {ach.description}
                        </p>
                      </div>

                      <div className="text-left shrink-0">
                        <span
                          className={`text-base font-bold font-mono-nums ${
                            calc.netVotes > 0
                              ? 'text-[var(--success)]'
                              : calc.netVotes < 0
                                ? 'text-[var(--danger)]'
                                : 'text-[var(--text-muted)]'
                          }`}
                        >
                          {calc.netVotes > 0 ? `+${calc.netVotes}` : calc.netVotes} نقطة
                        </span>
                        <div className="text-xs text-[var(--text-muted)] mt-0.5">
                          {calc.status === 'approved'
                            ? 'معتمد'
                            : calc.status === 'rejected'
                              ? 'مرفوض'
                              : 'بانتظار الأصوات'}
                        </div>
                      </div>
                    </div>

                    {/* 3 Member Vote Breakdown + Interactive Vote Controls */}
                    <div className="pt-3 border-t border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--text-muted)]">
                        {members.map((m) => {
                          const v = ach.votes[m.id];
                          return (
                            <span key={m.id} className="font-mono-nums">
                              {m.name.split(' ')[0]}:{' '}
                              <strong
                                className={
                                  v === 1
                                    ? 'text-[var(--success)]'
                                    : v === -1
                                      ? 'text-[var(--danger)]'
                                      : 'text-[var(--text-faint)]'
                                }
                              >
                                {v === 1 ? '+1' : v === -1 ? '-1' : '—'}
                              </strong>
                            </span>
                          );
                        })}
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          aria-pressed={currentMemberVote === 1}
                          aria-label={`تصويت إيجابي لإنجاز ${ach.title}`}
                          onClick={() => castVote(ach.id, activeMember.id, 1)}
                          className={`min-h-[44px] px-3.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                            currentMemberVote === 1
                              ? 'bg-[var(--success-soft)] border-[var(--success-border)] text-[var(--success)]'
                              : 'btn-surface-pill'
                          }`}
                        >
                          <ThumbsUp className="w-4 h-4" />
                          <span className="font-mono-nums">+1</span>
                        </button>

                        <button
                          type="button"
                          aria-pressed={currentMemberVote === -1}
                          aria-label={`تصويت سلبي لإنجاز ${ach.title}`}
                          onClick={() => castVote(ach.id, activeMember.id, -1)}
                          className={`min-h-[44px] px-3.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-colors ${
                            currentMemberVote === -1
                              ? 'bg-[var(--danger-soft)] border-[var(--danger-border)] text-[var(--danger)]'
                              : 'btn-surface-pill'
                          }`}
                        >
                          <ThumbsDown className="w-4 h-4" />
                          <span className="font-mono-nums">-1</span>
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })
            )}
          </div>
        </section>

        <div className="xl:col-span-5">
          <FinancialGoalsPanel
            financeOnly={false}
            title="لوحة الأهداف المشتركة"
            subtitle="تتبع الأهداف المالية والتكتيكية ونسبة مساهمة كل عضو"
          />
        </div>
      </div>

      {/* Pop-up Modal: Add Achievement */}
      <ActionModal
        open={showAchModal}
        onClose={() => setShowAchModal(false)}
        title="إضافة إنجاز جديد للتصويت الثلاثي"
        subtitle={`باسم: ${activeMember.name}`}
      >
        <form onSubmit={handleAchievementSubmit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label
                htmlFor="ach-title"
                className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5"
              >
                عنوان الإنجاز
              </label>
              <input
                id="ach-title"
                type="text"
                required
                autoFocus
                value={achTitle}
                onChange={(e) => setAchTitle(e.target.value)}
                placeholder="مثال: إنهاء مراجعة الأسبوع أو كشف منطقة جديدة"
                className="w-full min-h-[44px] bg-[var(--bg-input)] border border-[var(--border-subtle)] focus:border-[var(--accent-primary)] rounded-xl px-3.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-faint)] outline-none"
              />
            </div>
            <div>
              <label
                htmlFor="ach-cat"
                className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5"
              >
                التصنيف
              </label>
              <select
                id="ach-cat"
                value={achCategory}
                onChange={(e) =>
                  setAchCategory(e.target.value as Achievement['category'])
                }
                className="w-full min-h-[44px] bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-xl px-3 text-sm text-[var(--text-primary)] outline-none"
              >
                <option value="field">ميداني</option>
                <option value="finance">مالي وتداول</option>
                <option value="lore">قصة وخريطة</option>
                <option value="discipline">التزام</option>
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="ach-desc"
              className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5"
            >
              تفاصيل مختصرة
            </label>
            <input
              id="ach-desc"
              type="text"
              value={achDesc}
              onChange={(e) => setAchDesc(e.target.value)}
              placeholder="السياق أو الدليل لإقناع العضوين الآخرين..."
              className="w-full min-h-[44px] bg-[var(--bg-input)] border border-[var(--border-subtle)] focus:border-[var(--accent-primary)] rounded-xl px-3.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-faint)] outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)]">
            <span>تصويتك الأولي:</span>
            <button
              type="button"
              onClick={() => setSelfVote(1)}
              className={`min-h-[44px] px-4 rounded-xl border font-mono-nums font-semibold ${
                selfVote === 1
                  ? 'bg-[var(--success-soft)] border-[var(--success-border)] text-[var(--success)]'
                  : 'btn-surface-pill'
              }`}
            >
              إيجاب (+1)
            </button>
            <button
              type="button"
              onClick={() => setSelfVote(-1)}
              className={`min-h-[44px] px-4 rounded-xl border font-mono-nums font-semibold ${
                selfVote === -1
                  ? 'bg-[var(--danger-soft)] border-[var(--danger-border)] text-[var(--danger)]'
                  : 'btn-surface-pill'
              }`}
            >
              سلب (-1)
            </button>
          </div>

          <div className="flex items-center gap-2 pt-1">
            <button
              type="submit"
              className="btn-cta-emerald flex-1 min-h-[44px] px-5 rounded-xl text-sm font-bold"
            >
              طرح للتصويت
            </button>
            <button
              type="button"
              onClick={() => setShowAchModal(false)}
              className="btn-surface-pill min-h-[44px] px-4 rounded-xl text-xs font-semibold"
            >
              إلغاء
            </button>
          </div>
        </form>
      </ActionModal>

      {/* Pop-up Modal: Add Weekly Challenge */}
      <ActionModal
        open={showChallengeModal}
        onClose={() => setShowChallengeModal(false)}
        title="إضافة تحدٍّ أسبوعي سريع"
        subtitle={`الأسبوع: ${activeWeekKey}`}
      >
        <form onSubmit={handleChallengeSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <span className="block text-xs font-semibold text-[var(--text-secondary)]">
              أفكار سريعة بنقرة واحدة:
            </span>
            <div className="flex flex-wrap gap-1.5">
              {PRESET_CHALLENGES.map((preset) => (
                <button
                  key={preset.title}
                  type="button"
                  onClick={() => {
                    setChallengeTitle(preset.title);
                    setChallengeDesc(preset.description);
                    setChallengePoints(String(preset.points));
                  }}
                  className="min-h-[34px] px-3 rounded-full btn-surface-pill text-xs font-medium"
                >
                  {preset.title} (+{preset.points})
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label
                htmlFor="challenge-title"
                className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5"
              >
                عنوان التحدي
              </label>
              <input
                id="challenge-title"
                type="text"
                required
                autoFocus
                value={challengeTitle}
                onChange={(e) => setChallengeTitle(e.target.value)}
                placeholder="مثال: زيارة حي جديد أو جولة تداول رابحة"
                className="w-full min-h-[44px] bg-[var(--bg-input)] border border-[var(--border-subtle)] focus:border-[var(--accent-primary)] rounded-xl px-3.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-faint)] outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="challenge-points"
                className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5"
              >
                النقاط (+)
              </label>
              <input
                id="challenge-points"
                type="number"
                min={1}
                max={20}
                required
                value={challengePoints}
                onChange={(e) => setChallengePoints(e.target.value)}
                className="w-full min-h-[44px] bg-[var(--bg-input)] border border-[var(--border-subtle)] focus:border-[var(--accent-primary)] rounded-xl px-3 text-sm text-[var(--text-primary)] font-mono-nums outline-none"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="challenge-desc"
              className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5"
            >
              تفاصيل المهمة
            </label>
            <input
              id="challenge-desc"
              type="text"
              value={challengeDesc}
              onChange={(e) => setChallengeDesc(e.target.value)}
              placeholder="شرح مختصر لشرط إتمام التحدي..."
              className="w-full min-h-[44px] bg-[var(--bg-input)] border border-[var(--border-subtle)] focus:border-[var(--accent-primary)] rounded-xl px-3.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-faint)] outline-none"
            />
          </div>

          <div className="flex items-center gap-2 pt-1">
            <button
              type="submit"
              className="btn-cta-emerald flex-1 min-h-[44px] px-5 rounded-xl text-sm font-bold"
            >
              إطلاق التحدي
            </button>
            <button
              type="button"
              onClick={() => setShowChallengeModal(false)}
              className="btn-surface-pill min-h-[44px] px-4 rounded-xl text-xs font-semibold"
            >
              إلغاء
            </button>
          </div>
        </form>
      </ActionModal>

      <HallOfFameModal open={showHallOfFame} onClose={() => setShowHallOfFame(false)} />
    </div>
  );
}
