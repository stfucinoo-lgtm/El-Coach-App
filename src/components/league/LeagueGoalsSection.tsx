import { useState } from 'react';
import {
  Award,
  Feather,
  Plus,
  Target,
  ThumbsDown,
  ThumbsUp,
  Trophy,
} from 'lucide-react';
import { calculateAchievementPoints } from '../../logic/tacticalRules';
import { useClub } from '../../store/ClubContext';
import type { Achievement, ClubGoal, VoteValue } from '../../types/club';
import { ActionModal } from '../common/ActionModal';
import { MemberAvatar } from '../common/MemberAvatar';

const ACH_CATEGORY_LABELS: Record<Achievement['category'], string> = {
  lore: 'قصة وخريطة',
  field: 'ميداني',
  finance: 'مالي وتداول',
  discipline: 'التزام',
};

const GOAL_CATEGORY_LABELS: Record<ClubGoal['category'], string> = {
  finance: 'مالي',
  trading: 'تداول',
  map: 'استكشاف الخريطة',
  league: 'الدوري',
};

export function LeagueGoalsSection() {
  const {
    members,
    activeMember,
    leaderboard,
    achievements,
    goals,
    addAchievement,
    castVote,
    updateGoalProgress,
    addGoal,
  } = useClub();

  const [showAchModal, setShowAchModal] = useState(false);
  const [achTitle, setAchTitle] = useState('');
  const [achDesc, setAchDesc] = useState('');
  const [achCategory, setAchCategory] = useState<Achievement['category']>('field');
  const [selfVote, setSelfVote] = useState<VoteValue>(1);

  const [showGoalModal, setShowGoalModal] = useState(false);
  const [goalTitle, setGoalTitle] = useState('');
  const [goalDesc, setGoalDesc] = useState('');
  const [goalCategory, setGoalCategory] = useState<ClubGoal['category']>('finance');
  const [goalTarget, setGoalTarget] = useState('1000');
  const [goalUnit, setGoalUnit] = useState('DA');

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

  const handleGoalSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!goalTitle.trim()) return;
    addGoal({
      title: goalTitle.trim(),
      description: goalDesc.trim() || 'هدف مشترك للثلاثي.',
      category: goalCategory,
      targetValue: Number(goalTarget) || 100,
      unit: goalUnit.trim() || 'نقطة',
    });
    setGoalTitle('');
    setGoalDesc('');
    setShowGoalModal(false);
  };

  return (
    <div className="space-y-6">
      {/* League Standings Table */}
      <section className="bg-[#131822] border border-[#242D3F] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#242D3F] flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Trophy className="w-5 h-5 text-[#E5A93C]" />
            <h2 className="text-lg font-bold font-display text-[#EDF1F7]">
              جدول ترتيب الدوري الوهمي
            </h2>
          </div>
          <span className="text-xs text-[#94A3B8]">
            يُحسب تلقائياً من الإنجازات + المساهمات + الكلمات + القلم الذهبي
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-right border-collapse">
            <thead>
              <tr className="border-b border-[#242D3F] text-xs text-[#94A3B8] bg-[#0E131C]">
                <th className="py-3 px-4 font-medium">المركز</th>
                <th className="py-3 px-4 font-medium">العضو</th>
                <th className="py-3 px-4 font-medium">تصويت الإنجازات</th>
                <th className="py-3 px-4 font-medium">صندوق النقد الدولي</th>
                <th className="py-3 px-4 font-medium">نقاط المعجم</th>
                <th className="py-3 px-4 font-medium">مكافأة القلم</th>
                <th className="py-3 px-4 font-medium">المجموع</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1E2636] text-sm">
              {leaderboard.map((row, idx) => {
                const member = members.find((m) => m.id === row.memberId);
                if (!member) return null;
                return (
                  <tr key={row.memberId} className="hover:bg-[#171E2B]/60 transition-colors">
                    <td className="py-3.5 px-4 font-mono-nums font-bold text-[#E5A93C]">
                      #{idx + 1}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-3">
                        <MemberAvatar
                          name={member.name}
                          avatarUrl={member.avatarUrl}
                          accentColor={member.accentColor}
                          size="sm"
                          hasGoldenPen={row.hasGoldenPen}
                        />
                        <div>
                          <div className="font-semibold text-[#EDF1F7] flex items-center gap-1.5">
                            <span>{member.name}</span>
                            {row.hasGoldenPen && (
                              <Feather className="w-3.5 h-3.5 text-[#E5A93C]" aria-label="القلم الذهبي" />
                            )}
                          </div>
                          <div className="text-xs text-[#94A3B8]">{member.loreTitle}</div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 font-mono-nums text-[#CBD5E1]">
                      <span dir="ltr" className="inline-block">
                        {row.achievementPoints >= 0 ? `+${row.achievementPoints}` : row.achievementPoints}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 font-mono-nums text-emerald-400">
                      <span dir="ltr" className="inline-block">+{row.walletDepositPoints}</span>
                    </td>
                    <td className="py-3.5 px-4 font-mono-nums text-sky-400">
                      <span dir="ltr" className="inline-block">+{row.wordPoints}</span>
                    </td>
                    <td className="py-3.5 px-4 font-mono-nums text-[#E5A93C]">
                      <span dir="ltr" className="inline-block">
                        {row.goldenPenBonus > 0 ? `+${row.goldenPenBonus}` : '—'}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 font-mono-nums font-bold text-base text-[#EDF1F7]">
                      {row.totalPoints}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Two-Column Split: Achievements History First + Shared Goals Board */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Achievements History & 3-Member Voting */}
        <section className="xl:col-span-7 bg-[#131822] border border-[#242D3F] rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <Award className="w-5 h-5 text-[#E5A93C]" />
              <div>
                <h3 className="text-base font-bold font-display text-[#EDF1F7]">
                  سجل الإنجازات والتصويت الثلاثي ({achievements.length})
                </h3>
                <p className="text-xs text-[#94A3B8]">
                  الإنجازات السابقة والحالية للتصويت الفوري
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowAchModal(true)}
              className="min-h-[40px] px-3.5 py-1.5 rounded-lg bg-[#E5A93C] hover:bg-[#d6992d] text-[#0B0E14] text-xs font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>إضافة إنجاز جديد</span>
            </button>
          </div>

          {/* Achievements History List */}
          <div className="space-y-3">
            {achievements.length === 0 ? (
              <div className="bg-[#0B0E14] border border-dashed border-[#242D3F] rounded-xl p-6 text-center text-xs text-[#94A3B8]">
                لا توجد إنجازات مسجلة بعد — أضف أول إنجاز ليصوّت عليه الثلاثي.
              </div>
            ) : achievements.map((ach) => {
              const author = members.find((m) => m.id === ach.authorId);
              const calc = calculateAchievementPoints(ach);
              const currentMemberVote = ach.votes[activeMember.id];

              return (
                <article
                  key={ach.id}
                  className="bg-[#0B0E14] border border-[#242D3F] rounded-xl p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 text-xs text-[#94A3B8]">
                        <span className="text-[#E5A93C] font-medium">
                          {author?.name}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{ACH_CATEGORY_LABELS[ach.category]}</span>
                        <span aria-hidden="true">·</span>
                        <span>{ach.createdAt}</span>
                      </div>
                      <h4 className="text-base font-bold font-display text-[#EDF1F7]">
                        {ach.title}
                      </h4>
                      <p className="text-sm text-[#CBD5E1]">{ach.description}</p>
                    </div>

                    <div className="text-left shrink-0">
                      <span
                        className={`text-base font-bold font-mono-nums ${
                          calc.netVotes > 0
                            ? 'text-emerald-400'
                            : calc.netVotes < 0
                              ? 'text-rose-400'
                              : 'text-[#94A3B8]'
                        }`}
                      >
                        {calc.netVotes > 0 ? `+${calc.netVotes}` : calc.netVotes} نقطة
                      </span>
                      <div className="text-[11px] text-[#94A3B8] mt-0.5">
                        {calc.status === 'approved'
                          ? 'معتمد'
                          : calc.status === 'rejected'
                            ? 'مرفوض'
                            : 'بانتظار الأصوات'}
                      </div>
                    </div>
                  </div>

                  {/* 3 Member Vote Breakdown + Interactive Vote Controls for Active Member */}
                  <div className="pt-3 border-t border-[#1E2636] flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-3 text-xs text-[#94A3B8]">
                      {members.map((m) => {
                        const v = ach.votes[m.id];
                        return (
                          <span key={m.id} className="font-mono-nums">
                            {m.name.split(' ')[0]}:{' '}
                            <strong
                              className={
                                v === 1
                                  ? 'text-emerald-400'
                                  : v === -1
                                    ? 'text-rose-400'
                                    : 'text-[#64748B]'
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
                        aria-label={`تصويت إيجابي لإنجاز ${ach.title}`}
                        onClick={() => castVote(ach.id, activeMember.id, 1)}
                        className={`min-h-[38px] px-3 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 transition-colors ${
                          currentMemberVote === 1
                            ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-300'
                            : 'bg-[#131822] border-[#242D3F] text-[#CBD5E1] hover:border-emerald-500/40'
                        }`}
                      >
                        <ThumbsUp className="w-3.5 h-3.5" />
                        <span className="font-mono-nums">+1</span>
                      </button>

                      <button
                        type="button"
                        aria-label={`تصويت سلبي لإنجاز ${ach.title}`}
                        onClick={() => castVote(ach.id, activeMember.id, -1)}
                        className={`min-h-[38px] px-3 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 transition-colors ${
                          currentMemberVote === -1
                            ? 'bg-rose-500/15 border-rose-500/50 text-rose-300'
                            : 'bg-[#131822] border-[#242D3F] text-[#CBD5E1] hover:border-rose-500/40'
                        }`}
                      >
                        <ThumbsDown className="w-3.5 h-3.5" />
                        <span className="font-mono-nums">-1</span>
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* Shared Goals Board */}
        <section className="xl:col-span-5 bg-[#131822] border border-[#242D3F] rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Target className="w-5 h-5 text-[#E5A93C]" />
              <h3 className="text-base font-bold font-display text-[#EDF1F7]">
                لوحة الأهداف المشتركة
              </h3>
            </div>
            <button
              type="button"
              onClick={() => setShowGoalModal(true)}
              className="min-h-[38px] px-3 py-1.5 rounded-lg bg-[#0B0E14] border border-[#242D3F] hover:border-[#E5A93C]/50 text-xs font-semibold text-[#E5A93C] flex items-center gap-1 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>هدف جديد</span>
            </button>
          </div>

          <div className="space-y-4">
            {goals.length === 0 ? (
              <div className="bg-[#0B0E14] border border-dashed border-[#242D3F] rounded-xl p-6 text-center text-xs text-[#94A3B8]">
                لا توجد أهداف مشتركة بعد — أضف هدفاً جديداً للثلاثي.
              </div>
            ) : goals.map((goal) => {
              const pct = Math.min(
                100,
                Math.round((goal.currentValue / Math.max(1, goal.targetValue)) * 100)
              );
              const step = goal.targetValue >= 1000 ? 250 : 1;

              return (
                <div
                  key={goal.id}
                  className="bg-[#0B0E14] border border-[#242D3F] rounded-lg p-3.5 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-xs text-[#E5A93C]">
                        {GOAL_CATEGORY_LABELS[goal.category]}
                      </span>
                      <h4 className="text-sm font-bold text-[#EDF1F7] mt-0.5">
                        {goal.title}
                      </h4>
                    </div>
                    <span className="text-xs font-mono-nums font-bold text-[#EDF1F7]">
                      {pct}%
                    </span>
                  </div>

                  <p className="text-xs text-[#94A3B8] leading-relaxed">
                    {goal.description}
                  </p>

                  <div className="w-full h-2 bg-[#1A2130] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#E5A93C] rounded-full transition-all duration-300"
                      style={{ width: `${pct}%` }}
                    />
                  </div>

                  <div className="flex items-center justify-between text-xs text-[#CBD5E1] font-mono-nums pt-0.5">
                    <span>
                      {goal.currentValue.toLocaleString('en-US')} /{' '}
                      {goal.targetValue.toLocaleString('en-US')} {goal.unit}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        aria-label={`زيادة تقدم ${goal.title}`}
                        onClick={() => updateGoalProgress(goal.id, step)}
                        className="px-2 py-1 rounded bg-[#1A2130] hover:bg-[#232C40] border border-[#2F3B52] text-[11px]"
                      >
                        +{step}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>
      {/* Pop-up Modal: Add Achievement */}
      <ActionModal
        open={showAchModal}
        onClose={() => setShowAchModal(false)}
        title="إضافة إنجاز جديد للتصويت الثلاثي"
        subtitle={`باسم: ${activeMember.name}`}
      >
        <form onSubmit={handleAchievementSubmit} className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label htmlFor="ach-title" className="block text-xs text-[#CBD5E1] mb-1">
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
                className="w-full min-h-[42px] bg-[#0B0E14] border border-[#242D3F] rounded-lg px-3 text-sm text-[#EDF1F7]"
              />
            </div>
            <div>
              <label htmlFor="ach-cat" className="block text-xs text-[#CBD5E1] mb-1">
                التصنيف
              </label>
              <select
                id="ach-cat"
                value={achCategory}
                onChange={(e) => setAchCategory(e.target.value as Achievement['category'])}
                className="w-full min-h-[42px] bg-[#0B0E14] border border-[#242D3F] rounded-lg px-3 text-sm text-[#EDF1F7]"
              >
                <option value="field">ميداني</option>
                <option value="finance">مالي وتداول</option>
                <option value="lore">قصة وخريطة</option>
                <option value="discipline">التزام</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="ach-desc" className="block text-xs text-[#CBD5E1] mb-1">
              تفاصيل مختصرة
            </label>
            <input
              id="ach-desc"
              type="text"
              value={achDesc}
              onChange={(e) => setAchDesc(e.target.value)}
              placeholder="السياق أو الدليل لإقناع العضوين الآخرين..."
              className="w-full min-h-[42px] bg-[#0B0E14] border border-[#242D3F] rounded-lg px-3 text-sm text-[#EDF1F7]"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex items-center gap-2 text-xs text-[#CBD5E1]">
              <span>تصويتك الأولي:</span>
              <button
                type="button"
                onClick={() => setSelfVote(1)}
                className={`min-h-[36px] px-3 rounded-lg border font-mono-nums ${
                  selfVote === 1
                    ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-300'
                    : 'bg-[#0B0E14] border-[#242D3F] text-[#94A3B8]'
                }`}
              >
                إيجاب (+1)
              </button>
              <button
                type="button"
                onClick={() => setSelfVote(-1)}
                className={`min-h-[36px] px-3 rounded-lg border font-mono-nums ${
                  selfVote === -1
                    ? 'bg-rose-500/15 border-rose-500/50 text-rose-300'
                    : 'bg-[#0B0E14] border-[#242D3F] text-[#94A3B8]'
                }`}
              >
                سلب (-1)
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2 pt-1">
            <button
              type="submit"
              className="flex-1 min-h-[42px] px-5 rounded-lg bg-[#E5A93C] hover:bg-[#d6992d] text-[#0B0E14] text-sm font-bold transition-colors"
            >
              طرح للتصويت
            </button>
            <button
              type="button"
              onClick={() => setShowAchModal(false)}
              className="min-h-[42px] px-4 rounded-lg bg-[#1A2130] text-xs text-[#CBD5E1]"
            >
              إلغاء
            </button>
          </div>
        </form>
      </ActionModal>

      {/* Pop-up Modal: Add Shared Goal */}
      <ActionModal
        open={showGoalModal}
        onClose={() => setShowGoalModal(false)}
        title="إضافة هدف مشترك جديد"
      >
        <form onSubmit={handleGoalSubmit} className="space-y-3">
          <input
            type="text"
            required
            autoFocus
            aria-label="عنوان الهدف"
            value={goalTitle}
            onChange={(e) => setGoalTitle(e.target.value)}
            placeholder="عنوان الهدف المشترك"
            className="w-full min-h-[42px] bg-[#0B0E14] border border-[#242D3F] rounded-lg px-3 text-sm text-[#EDF1F7]"
          />
          <input
            type="text"
            aria-label="وصف الهدف"
            value={goalDesc}
            onChange={(e) => setGoalDesc(e.target.value)}
            placeholder="وصف الشرط المستهدف"
            className="w-full min-h-[42px] bg-[#0B0E14] border border-[#242D3F] rounded-lg px-3 text-sm text-[#EDF1F7]"
          />
          <div className="grid grid-cols-3 gap-2">
            <select
              aria-label="تصنيف الهدف"
              value={goalCategory}
              onChange={(e) => setGoalCategory(e.target.value as ClubGoal['category'])}
              className="min-h-[42px] bg-[#0B0E14] border border-[#242D3F] rounded-lg px-2 text-xs text-[#EDF1F7]"
            >
              <option value="finance">مالي</option>
              <option value="trading">تداول</option>
              <option value="map">الخريطة</option>
              <option value="league">الدوري</option>
            </select>
            <input
              type="number"
              min={1}
              required
              aria-label="القيمة المستهدفة"
              value={goalTarget}
              onChange={(e) => setGoalTarget(e.target.value)}
              placeholder="الهدف"
              className="min-h-[42px] bg-[#0B0E14] border border-[#242D3F] rounded-lg px-2 text-xs text-[#EDF1F7] font-mono-nums"
            />
            <input
              type="text"
              aria-label="الوحدة"
              value={goalUnit}
              onChange={(e) => setGoalUnit(e.target.value)}
              placeholder="الوحدة"
              className="min-h-[42px] bg-[#0B0E14] border border-[#242D3F] rounded-lg px-2 text-xs text-[#EDF1F7]"
            />
          </div>
          <div className="flex items-center gap-2 pt-1">
            <button
              type="submit"
              className="flex-1 min-h-[42px] rounded-lg bg-[#E5A93C] text-[#0B0E14] text-sm font-bold"
            >
              إضافة الهدف للوحة
            </button>
            <button
              type="button"
              onClick={() => setShowGoalModal(false)}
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
