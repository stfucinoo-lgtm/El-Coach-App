import { useState } from 'react';
import {
  Check,
  Gavel,
  Plus,
  Scale,
  ShieldAlert,
  X,
} from 'lucide-react';
import { ACTIVE_MONTH_KEY } from '../../data/seedData';
import {
  evaluateUnResolution,
  getMemberMonthlyVetoUsage,
} from '../../logic/tacticalRules';
import { useClub } from '../../store/ClubContext';
import { ActionModal } from '../common/ActionModal';
import { MemberAvatar } from '../common/MemberAvatar';
import { EmptyState, PageHeader, SegmentedControl } from '../ui/StudioPrimitives';

type UnFilter = 'all' | 'open' | 'passed' | 'rejected_or_vetoed';

export function UnitedNationsSection() {
  const {
    members,
    activeMember,
    resolutions,
    proposeResolution,
    voteResolution,
    vetoResolution,
  } = useClub();

  const [filter, setFilter] = useState<UnFilter>('all');
  const [showProposalModal, setShowProposalModal] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [vetoTargetId, setVetoTargetId] = useState<string | null>(null);

  const myVetoUsage = getMemberMonthlyVetoUsage(
    resolutions,
    activeMember.id,
    ACTIVE_MONTH_KEY
  );

  const filteredResolutions = resolutions.filter((res) => {
    if (filter === 'all') return true;
    const status = evaluateUnResolution(res).status;
    if (filter === 'open') return status === 'open';
    if (filter === 'passed') return status === 'passed';
    return status === 'rejected' || status === 'vetoed';
  });

  const vetoTargetResolution = vetoTargetId
    ? resolutions.find((r) => r.id === vetoTargetId) ?? null
    : null;

  const handleProposeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    proposeResolution({
      title: title.trim(),
      description: description.trim(),
    });
    setTitle('');
    setDescription('');
    setShowProposalModal(false);
  };

  const handleConfirmVeto = () => {
    if (!vetoTargetId) return;
    vetoResolution(vetoTargetId);
    setVetoTargetId(null);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="مجلس الأمم المتحدة"
        subtitle="تصويت الثلاثي بالأغلبية مع حق نقض (فيتو) واحد شهرياً لكل عضو"
        action={
          <button
            type="button"
            onClick={() => setShowProposalModal(true)}
            className="btn-cta-emerald min-h-[44px] px-4 rounded-full text-xs font-bold flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>قرار / اقتراح جديد</span>
          </button>
        }
      />

      {/* Monthly Veto Ledger (1 Veto / Month / Member) */}
      <section className="clean-card rounded-[20px] p-5 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
          <span className="flex items-center gap-1.5 font-semibold text-[var(--accent-primary)]">
            <Scale className="w-4 h-4" />
            <span>رصيد حق النقض لشهر {ACTIVE_MONTH_KEY}</span>
          </span>
          <span className="font-mono-nums text-[var(--text-secondary)]">
            1 فيتو / عضو شهرياً
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {members.map((m) => {
            const usage = getMemberMonthlyVetoUsage(
              resolutions,
              m.id,
              ACTIVE_MONTH_KEY
            );
            const isMe = m.id === activeMember.id;
            return (
              <div
                key={m.id}
                className={`bg-[var(--bg-surface-soft)] border rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-3 ${
                  isMe
                    ? 'border-[var(--accent-primary-border)]'
                    : 'border-[var(--border-subtle)]'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <MemberAvatar
                    name={m.name}
                    avatarUrl={m.avatarUrl}
                    accentColor={m.accentColor}
                    size="sm"
                  />
                  <span className="text-xs font-semibold text-[var(--text-primary)] truncate">
                    {m.name}
                  </span>
                </div>
                <span
                  className={`text-xs font-mono-nums font-bold whitespace-nowrap ${
                    usage.used ? 'text-[var(--danger)]' : 'text-[var(--success)]'
                  }`}
                >
                  {usage.remaining} / 1 {usage.used ? 'مُستخدم' : 'متاح'}
                </span>
              </div>
            );
          })}
        </div>
      </section>

      {/* Resolutions Filter + List */}
      <section className="space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Gavel className="w-4 h-4 text-[var(--accent-primary)]" />
            <h2 className="text-base font-bold font-display text-[var(--text-primary)]">
              سجل القرارات والاقتراحات ({filteredResolutions.length})
            </h2>
          </div>

          <div className="w-full md:w-auto md:min-w-[360px]">
            <SegmentedControl
              ariaLabel="تصفية قرارات المجلس"
              value={filter}
              onChange={setFilter}
              scrollable
              options={[
                { id: 'all', label: 'الكل' },
                { id: 'open', label: 'قيد التصويت' },
                { id: 'passed', label: 'مُعتمد' },
                { id: 'rejected_or_vetoed', label: 'مرفوض / فيتو' },
              ]}
            />
          </div>
        </div>

        {filteredResolutions.length === 0 ? (
          <EmptyState
            icon={Gavel}
            title="لا توجد قرارات ضمن هذا التصنيف"
            description="يمكنك طرح قرار جديد أو تبديل فلتر العرض لمشاهدة بقية القرارات."
          />
        ) : (
          <div className="space-y-4">
            {filteredResolutions.map((res) => {
              const author = members.find((m) => m.id === res.authorId);
              const vetoMember = res.vetoedBy
                ? members.find((m) => m.id === res.vetoedBy)
                : null;
              const evaluation = evaluateUnResolution(res);
              const myVote = res.votes[activeMember.id];

              const statusText =
                evaluation.status === 'vetoed'
                  ? `مرفوض بالفيتو (${vetoMember?.name ?? ''})`
                  : evaluation.status === 'passed'
                    ? 'قرار مُعتمد'
                    : evaluation.status === 'rejected'
                      ? 'مرفوض بالأغلبية'
                      : 'قيد التصويت';

              const statusClass =
                evaluation.status === 'passed'
                  ? 'text-[var(--success)]'
                  : evaluation.status === 'vetoed' || evaluation.status === 'rejected'
                    ? 'text-[var(--danger)]'
                    : 'text-[var(--accent-primary)]';

              return (
                <article
                  key={res.id}
                  className={`clean-card-interactive rounded-[20px] p-5 space-y-4 ${
                    evaluation.status === 'vetoed'
                      ? 'border-[var(--danger-border)]'
                      : evaluation.status === 'passed'
                        ? 'border-[var(--success-border)]'
                        : ''
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      {author && (
                        <MemberAvatar
                          name={author.name}
                          avatarUrl={author.avatarUrl}
                          accentColor={author.accentColor}
                          size="sm"
                        />
                      )}
                      <div className="min-w-0 text-xs">
                        <span className="font-semibold text-[var(--text-primary)]">
                          {author?.name}
                        </span>
                        <span className="text-[var(--text-muted)]">
                          {' '}
                          · {res.createdAt} · شهر {res.monthKey}
                        </span>
                      </div>
                    </div>

                    <div className={`text-xs font-bold ${statusClass}`}>
                      {statusText}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <h3 className="text-base sm:text-lg font-bold font-display text-[var(--text-primary)]">
                      {res.title}
                    </h3>
                    {res.description && (
                      <p className="text-sm text-[var(--text-secondary)] leading-relaxed">
                        {res.description}
                      </p>
                    )}
                  </div>

                  {/* Hairline Stance Row (no nested cards) */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x rtl:sm:divide-x-reverse divide-[var(--border-subtle)] rounded-2xl bg-[var(--bg-surface-soft)] border border-[var(--border-subtle)] overflow-hidden">
                    {members.map((m) => {
                      const isVetoer = res.vetoedBy === m.id;
                      const choice = res.votes[m.id];
                      const stanceText = isVetoer
                        ? 'استخدم الفيتو'
                        : choice === 'yes'
                          ? 'صوّت: نعم'
                          : choice === 'no'
                            ? 'صوّت: لا'
                            : 'لم يصوّت بعد';
                      const stanceColor = isVetoer
                        ? 'text-[var(--danger)]'
                        : choice === 'yes'
                          ? 'text-[var(--success)]'
                          : choice === 'no'
                            ? 'text-[var(--danger)]'
                            : 'text-[var(--text-faint)]';

                      return (
                        <div
                          key={m.id}
                          className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs"
                        >
                          <span className="font-medium text-[var(--text-secondary)] truncate">
                            {m.name}
                          </span>
                          <span className={`font-semibold whitespace-nowrap ${stanceColor}`}>
                            {stanceText}
                          </span>
                        </div>
                      );
                    })}
                  </div>

                  {/* Voting + Monthly Veto Controls */}
                  <div className="border-t border-[var(--border-subtle)] pt-3.5 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        aria-pressed={myVote === 'yes'}
                        disabled={Boolean(res.vetoedBy)}
                        onClick={() => voteResolution(res.id, 'yes')}
                        className={`min-h-[44px] px-4 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-45 disabled:cursor-not-allowed ${
                          myVote === 'yes'
                            ? 'bg-[var(--success-soft)] border-[var(--success-border)] text-[var(--success)]'
                            : 'btn-surface-pill'
                        }`}
                      >
                        <Check className="w-4 h-4" />
                        <span>نعم</span>
                        <span className="font-mono-nums text-xs opacity-85">
                          ({evaluation.yesCount})
                        </span>
                      </button>

                      <button
                        type="button"
                        aria-pressed={myVote === 'no'}
                        disabled={Boolean(res.vetoedBy)}
                        onClick={() => voteResolution(res.id, 'no')}
                        className={`min-h-[44px] px-4 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-45 disabled:cursor-not-allowed ${
                          myVote === 'no'
                            ? 'bg-[var(--danger-soft)] border-[var(--danger-border)] text-[var(--danger)]'
                            : 'btn-surface-pill'
                        }`}
                      >
                        <X className="w-4 h-4" />
                        <span>لا</span>
                        <span className="font-mono-nums text-xs opacity-85">
                          ({evaluation.noCount})
                        </span>
                      </button>
                    </div>

                    <div className="flex items-center gap-2">
                      {res.vetoedBy ? (
                        <span className="text-xs text-[var(--danger)] font-semibold flex items-center gap-1.5">
                          <ShieldAlert className="w-4 h-4" />
                          <span>أُلغي بحق النقض ({vetoMember?.name})</span>
                        </span>
                      ) : myVetoUsage.used ? (
                        <button
                          type="button"
                          disabled
                          className="min-h-[44px] px-3.5 rounded-xl bg-[var(--bg-surface-soft)] border border-[var(--border-subtle)] text-xs text-[var(--text-faint)] cursor-not-allowed flex items-center gap-1.5"
                        >
                          <ShieldAlert className="w-4 h-4" />
                          <span>استُنفد الفيتو الشهري</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setVetoTargetId(res.id)}
                          className="min-h-[44px] px-4 rounded-xl bg-[var(--danger-soft)] border border-[var(--danger-border)] hover:opacity-90 text-xs font-semibold text-[var(--danger)] flex items-center gap-1.5 transition-colors whitespace-nowrap"
                        >
                          <ShieldAlert className="w-4 h-4" />
                          <span>حق النقض (فيتو)</span>
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Modal: Confirm Monthly Veto */}
      <ActionModal
        open={Boolean(vetoTargetResolution)}
        onClose={() => setVetoTargetId(null)}
        title="تأكيد استخدام حق النقض (الفيتو)"
        subtitle={`لديك فيتو واحد فقط خلال شهر ${ACTIVE_MONTH_KEY}`}
      >
        <div className="space-y-4">
          <div className="rounded-2xl bg-[var(--danger-soft)] border border-[var(--danger-border)] p-4 text-xs sm:text-sm text-[var(--text-primary)] leading-relaxed">
            سيتم رفض القرار <strong className="font-bold">«{vetoTargetResolution?.title}»</strong> فوراً وإلغاء نتيجة التصويت، ولن تتمكن من استخدام الفيتو مجدداً حتى الشهر القادم.
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleConfirmVeto}
              className="flex-1 min-h-[44px] rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-bold flex items-center justify-center gap-2"
            >
              <ShieldAlert className="w-4 h-4" />
              <span>تأكيد الفيتو الشهري</span>
            </button>
            <button
              type="button"
              onClick={() => setVetoTargetId(null)}
              className="btn-surface-pill min-h-[44px] px-4 rounded-xl text-xs font-semibold"
            >
              تراجع
            </button>
          </div>
        </div>
      </ActionModal>

      {/* Pop-up Modal: Propose New Resolution */}
      <ActionModal
        open={showProposalModal}
        onClose={() => setShowProposalModal(false)}
        title="طرح قرار أو اقتراح جديد في الأمم المتحدة"
        subtitle={`مقدّم الاقتراح: ${activeMember.name} · يُسجّل تصويتك المبدئي تلقائياً بـ (نعم)`}
      >
        <form onSubmit={handleProposeSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="un-title"
              className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5"
            >
              عنوان القرار أو الاقتراح
            </label>
            <input
              id="un-title"
              type="text"
              required
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="مثال: تحديد موعد اجتماع التداول الأسبوعي..."
              className="w-full min-h-[44px] bg-[var(--bg-input)] border border-[var(--border-subtle)] focus:border-[var(--accent-primary)] rounded-xl px-3.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-faint)] outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="un-desc"
              className="block text-xs font-semibold text-[var(--text-secondary)] mb-1.5"
            >
              التفاصيل وبنود الاقتراح
            </label>
            <textarea
              id="un-desc"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="اشرح تفاصيل القرار ليصوّت عليه البقية بـ نعم أو لا..."
              className="w-full bg-[var(--bg-input)] border border-[var(--border-subtle)] focus:border-[var(--accent-primary)] rounded-xl p-3.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-faint)] outline-none"
            />
          </div>

          <div className="flex items-center gap-2 pt-1">
            <button
              type="submit"
              className="btn-cta-emerald flex-1 min-h-[44px] rounded-xl text-sm font-bold"
            >
              طرح القرار للتصويت
            </button>
            <button
              type="button"
              onClick={() => setShowProposalModal(false)}
              className="btn-surface-pill min-h-[44px] px-4 rounded-xl text-xs font-semibold"
            >
              إلغاء
            </button>
          </div>
        </form>
      </ActionModal>
    </div>
  );
}
