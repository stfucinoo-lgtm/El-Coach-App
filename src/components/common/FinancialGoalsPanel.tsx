import { useState } from 'react';
import { PiggyBank, Plus, Target } from 'lucide-react';
import { computeFinancialGoalBreakdown } from '../../logic/tacticalRules';
import { useClub } from '../../store/ClubContext';
import type { ClubGoal } from '../../types/club';
import { ActionModal } from '../common/ActionModal';
import { EmptyState } from '../ui/StudioPrimitives';

interface FinancialGoalsPanelProps {
  /** When true, displays only category === 'finance' goals; otherwise shows all club goals */
  financeOnly?: boolean;
  title?: string;
  subtitle?: string;
}

const GOAL_CATEGORY_LABELS: Record<ClubGoal['category'], string> = {
  finance: 'هدف مالي مشترك',
  trading: 'تداول',
  map: 'استكشاف الخريطة',
  league: 'الدوري',
};

export function FinancialGoalsPanel({
  financeOnly = false,
  title = 'الأهداف المالية المشتركة',
  subtitle = 'أنشئ صندوقاً لرحلة أو مشروع وتابع مساهمة كل عضو بالنسبة المئوية',
}: FinancialGoalsPanelProps) {
  const {
    members,
    activeMember,
    goals,
    addGoal,
    contributeToGoal,
    updateGoalProgress,
  } = useClub();

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [goalTitle, setGoalTitle] = useState('');
  const [goalDesc, setGoalDesc] = useState('');
  const [goalCategory, setGoalCategory] = useState<ClubGoal['category']>('finance');
  const [goalTarget, setGoalTarget] = useState('15000');
  const [goalUnit, setGoalUnit] = useState('DA');

  const [contributingGoal, setContributingGoal] = useState<ClubGoal | null>(null);
  const [contribAmount, setContribAmount] = useState('1000');
  const [deductPersonal, setDeductPersonal] = useState(false);

  const visibleGoals = financeOnly
    ? goals.filter((g) => g.category === 'finance')
    : goals;

  const handleCreateGoal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!goalTitle.trim()) return;
    addGoal({
      title: goalTitle.trim(),
      description: goalDesc.trim() || 'صندوق تمويل مشترك للثلاثي.',
      category: financeOnly ? 'finance' : goalCategory,
      targetValue: Math.max(1, Number(goalTarget) || 1000),
      unit: goalUnit.trim() || 'DA',
    });
    setGoalTitle('');
    setGoalDesc('');
    setShowCreateModal(false);
  };

  const handleContributeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!contributingGoal) return;
    const amt = Number(contribAmount);
    if (!amt || amt <= 0) return;
    contributeToGoal(contributingGoal.id, amt, deductPersonal);
    setContribAmount('1000');
    setDeductPersonal(false);
    setContributingGoal(null);
  };

  return (
    <section className="clean-card rounded-[20px] p-5 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          {financeOnly ? (
            <PiggyBank className="w-5 h-5 text-[var(--accent-primary)]" />
          ) : (
            <Target className="w-5 h-5 text-[var(--accent-primary)]" />
          )}
          <div>
            <h3 className="text-base font-bold font-display text-[var(--text-primary)]">
              {title} ({visibleGoals.length})
            </h3>
            <p className="text-xs text-[var(--text-muted)]">{subtitle}</p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setGoalCategory('finance');
            setGoalUnit('DA');
            setGoalTarget('15000');
            setShowCreateModal(true);
          }}
          className="btn-cta-emerald min-h-[44px] px-4 rounded-full text-xs font-bold flex items-center gap-1.5 whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          <span>{financeOnly ? 'هدف مالي جديد' : 'هدف جديد'}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {visibleGoals.length === 0 ? (
          <div className="md:col-span-2">
            <EmptyState
              icon={financeOnly ? PiggyBank : Target}
              title="لا توجد أهداف مشتركة بعد"
              description="أنشئ صندوقاً لرحلة قادمة أو مشروع مشترك مع تتبع مساهمة كل عضو بالنسبة المئوية."
            />
          </div>
        ) : (
          visibleGoals.map((goal) => {
            const breakdown = computeFinancialGoalBreakdown(goal, members);
            const isFinance = goal.category === 'finance';
            const step = goal.targetValue >= 1000 ? 500 : 1;

            return (
              <article
                key={goal.id}
                className="clean-card-interactive rounded-[20px] p-4 space-y-3 flex flex-col justify-between"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="text-xs font-semibold text-[var(--accent-primary)]">
                        {GOAL_CATEGORY_LABELS[goal.category]}
                      </span>
                      <h4 className="text-sm font-bold text-[var(--text-primary)] mt-0.5 truncate">
                        {goal.title}
                      </h4>
                    </div>
                    <span className="text-sm font-mono-nums tabular-nums font-bold text-[var(--text-primary)] shrink-0">
                      {breakdown.completionPercent}%
                    </span>
                  </div>

                  <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                    {goal.description}
                  </p>

                  {/* Segmented Progress Bar */}
                  <div className="space-y-1.5">
                    <div className="w-full h-2.5 bg-[var(--bg-chip)] rounded-full overflow-hidden flex">
                      {breakdown.totalAttributed > 0 ? (
                        breakdown.byMember.map((entry) => {
                          if (entry.amount <= 0) return null;
                          return (
                            <div
                              key={entry.memberId}
                              title={`${entry.name}: ${entry.amount.toLocaleString('en-US')} ${goal.unit}`}
                              style={{
                                width: `${entry.percentOfTarget}%`,
                                backgroundColor: entry.accentColor,
                              }}
                              className="h-full transition-all duration-300"
                            />
                          );
                        })
                      ) : (
                        <div
                          className="h-full bg-[var(--accent-primary)] rounded-full transition-all duration-300"
                          style={{ width: `${breakdown.completionPercent}%` }}
                        />
                      )}
                    </div>

                    <div className="flex items-center justify-between text-xs text-[var(--text-secondary)] font-mono-nums tabular-nums">
                      <span>
                        {breakdown.currentValue.toLocaleString('en-US')} /{' '}
                        {breakdown.targetValue.toLocaleString('en-US')} {goal.unit}
                      </span>
                      <span className="text-xs text-[var(--text-muted)]">
                        المتبقي: {breakdown.remainingValue.toLocaleString('en-US')} {goal.unit}
                      </span>
                    </div>
                  </div>

                  {/* Unboxed Hairline Per-Member Contribution Strip */}
                  {(isFinance || breakdown.totalAttributed > 0) && (
                    <div className="pt-2 border-t border-[var(--border-subtle)] grid grid-cols-3 divide-x rtl:divide-x-reverse divide-[var(--border-subtle)]">
                      {breakdown.byMember.map((entry) => (
                        <div
                          key={entry.memberId}
                          className="px-2 py-1.5 text-center space-y-0.5"
                        >
                          <div className="flex items-center justify-center gap-1 text-xs font-semibold text-[var(--text-primary)]">
                            <span
                              className="w-2 h-2 rounded-full shrink-0"
                              style={{ backgroundColor: entry.accentColor }}
                              aria-hidden="true"
                            />
                            <span className="truncate">{entry.name.split(' ')[0]}</span>
                          </div>
                          <div className="text-xs font-bold font-mono-nums tabular-nums text-[var(--accent-primary)]">
                            {entry.percentOfContributed}%
                          </div>
                          <div className="text-xs font-mono-nums tabular-nums text-[var(--text-muted)] truncate">
                            {entry.amount.toLocaleString('en-US')}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="pt-2 border-t border-[var(--border-subtle)] flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setContributingGoal(goal);
                      setContribAmount(isFinance ? '1000' : String(step));
                      setDeductPersonal(false);
                    }}
                    className="btn-surface-pill flex-1 min-h-[44px] px-3 rounded-xl text-xs font-bold text-[var(--accent-primary)] flex items-center justify-center gap-1.5"
                  >
                    <Plus className="w-4 h-4" />
                    <span>مساهمة باسم {activeMember.name}</span>
                  </button>

                  {!isFinance && (
                    <button
                      type="button"
                      aria-label={`زيادة تقدم ${goal.title}`}
                      onClick={() => updateGoalProgress(goal.id, step)}
                      className="btn-surface-pill min-h-[44px] px-3.5 rounded-xl text-xs font-mono-nums font-bold"
                    >
                      +{step}
                    </button>
                  )}
                </div>
              </article>
            );
          })
        )}
      </div>

      {/* Modal: Create Shared Goal */}
      <ActionModal
        open={showCreateModal}
        onClose={() => setShowCreateModal(false)}
        title={financeOnly ? 'إنشاء هدف مالي مشترك جديد' : 'إضافة هدف مشترك جديد'}
        subtitle="يُحسب تلقائياً بنسبة مساهمة كل عضو من الثلاثي"
      >
        <form onSubmit={handleCreateGoal} className="space-y-4">
          <div>
            <label
              htmlFor="fin-goal-title"
              className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5"
            >
              عنوان الهدف
            </label>
            <input
              id="fin-goal-title"
              type="text"
              required
              autoFocus
              value={goalTitle}
              onChange={(e) => setGoalTitle(e.target.value)}
              placeholder="مثال: رحلة قادمة، تجهيز مشروع التداول..."
              className="w-full min-h-[44px] bg-[var(--bg-input)] border border-[var(--border-subtle)] focus:border-[var(--accent-primary)] rounded-xl px-3.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-faint)] outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="fin-goal-desc"
              className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5"
            >
              الوصف والتفاصيل
            </label>
            <input
              id="fin-goal-desc"
              type="text"
              value={goalDesc}
              onChange={(e) => setGoalDesc(e.target.value)}
              placeholder="الهدف والميزانية المطلوبة لتحقيقه"
              className="w-full min-h-[44px] bg-[var(--bg-input)] border border-[var(--border-subtle)] focus:border-[var(--accent-primary)] rounded-xl px-3.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-faint)] outline-none"
            />
          </div>

          <div className="grid grid-cols-3 gap-2">
            {financeOnly ? (
              <div className="min-h-[44px] bg-[var(--bg-surface-soft)] border border-[var(--border-subtle)] rounded-xl px-3 flex items-center text-xs text-[var(--accent-primary)] font-semibold">
                مالي مشترك
              </div>
            ) : (
              <select
                aria-label="تصنيف الهدف"
                value={goalCategory}
                onChange={(e) =>
                  setGoalCategory(e.target.value as ClubGoal['category'])
                }
                className="min-h-[44px] bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-xl px-2.5 text-xs text-[var(--text-primary)] outline-none"
              >
                <option value="finance">مالي</option>
                <option value="trading">تداول</option>
                <option value="map">الخريطة</option>
                <option value="league">الدوري</option>
              </select>
            )}
            <input
              type="number"
              min={1}
              required
              aria-label="المبلغ أو القيمة المستهدفة"
              value={goalTarget}
              onChange={(e) => setGoalTarget(e.target.value)}
              placeholder="الهدف"
              className="min-h-[44px] bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-xl px-3 text-xs text-[var(--text-primary)] font-mono-nums outline-none"
            />
            <input
              type="text"
              aria-label="الوحدة"
              value={goalUnit}
              onChange={(e) => setGoalUnit(e.target.value)}
              placeholder="DA"
              className="min-h-[44px] bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-xl px-3 text-xs text-[var(--text-primary)] outline-none"
            />
          </div>

          <div className="flex items-center gap-2 pt-1">
            <button
              type="submit"
              className="btn-cta-emerald flex-1 min-h-[44px] rounded-xl text-sm font-bold"
            >
              إنشاء الهدف المشترك
            </button>
            <button
              type="button"
              onClick={() => setShowCreateModal(false)}
              className="btn-surface-pill min-h-[44px] px-4 rounded-xl text-xs font-semibold"
            >
              إلغاء
            </button>
          </div>
        </form>
      </ActionModal>

      {/* Modal: Contribute to Shared Goal */}
      <ActionModal
        open={Boolean(contributingGoal)}
        onClose={() => setContributingGoal(null)}
        title={`مساهمة في: ${contributingGoal?.title ?? ''}`}
        subtitle={`باسم: ${activeMember.name} · محفظتك الحالية: ${activeMember.personalBalance.toLocaleString('en-US')} DA`}
      >
        <form onSubmit={handleContributeSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="goal-contrib-amt"
              className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5"
            >
              مبلغ أو قيمة المساهمة ({contributingGoal?.unit ?? 'DA'})
            </label>
            <input
              id="goal-contrib-amt"
              type="number"
              min={1}
              required
              autoFocus
              value={contribAmount}
              onChange={(e) => setContribAmount(e.target.value)}
              className="w-full min-h-[44px] bg-[var(--bg-input)] border border-[var(--border-subtle)] focus:border-[var(--accent-primary)] rounded-xl px-3.5 text-sm text-[var(--text-primary)] font-mono-nums outline-none"
            />
          </div>

          {contributingGoal?.category === 'finance' && (
            <label className="flex items-center gap-2.5 text-xs text-[var(--text-secondary)] cursor-pointer select-none bg-[var(--bg-surface-soft)] border border-[var(--border-subtle)] rounded-xl px-3.5 py-3 min-h-[44px]">
              <input
                type="checkbox"
                checked={deductPersonal}
                onChange={(e) => setDeductPersonal(e.target.checked)}
                className="w-4 h-4 accent-[var(--accent-primary)] rounded"
              />
              <span>خصم المبلغ من محفظتي الشخصية وتسجيله في السجل</span>
            </label>
          )}

          <div className="flex items-center gap-2 pt-1">
            <button
              type="submit"
              className="btn-cta-emerald flex-1 min-h-[44px] rounded-xl text-sm font-bold"
            >
              تأكيد المساهمة
            </button>
            <button
              type="button"
              onClick={() => setContributingGoal(null)}
              className="btn-surface-pill min-h-[44px] px-4 rounded-xl text-xs font-semibold"
            >
              إلغاء
            </button>
          </div>
        </form>
      </ActionModal>
    </section>
  );
}
