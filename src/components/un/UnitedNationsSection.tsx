import { useState } from 'react';
import {
  Check,
  Filter,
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
  const [confirmVetoId, setConfirmVetoId] = useState<string | null>(null);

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

  const handleConfirmVeto = (resolutionId: string) => {
    vetoResolution(resolutionId);
    setConfirmVetoId(null);
  };

  return (
    <div className="space-y-6">
      {/* Council Summary & Monthly Veto Ledger (1 Veto / Month / Member) */}
      <section className="bg-[#131822] border border-[#242D3F] rounded-xl p-5 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-xs text-[#E5A93C] font-semibold">
              <Scale className="w-4 h-4" />
              <span>مجلس الأمم المتحدة · نظام التصويت والفيتو الشهري</span>
            </div>
            <p className="text-xs sm:text-sm text-[#CBD5E1]">
              يطرح أي عضو قراراً أو اقتراحاً ويُعتمد بأغلبية الأصوات (نعم / لا)، مع حق نقض واحد فقط لكل عضو شهرياً.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setShowProposalModal(true)}
            className="min-h-[42px] px-4 py-2 rounded-lg bg-[#E5A93C] hover:bg-[#d6992d] text-[#0B0E14] text-xs font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>قرار / اقتراح جديد</span>
          </button>
        </div>

        <div className="border-t border-[#242D3F] pt-4 space-y-2.5">
          <div className="flex items-center justify-between text-xs text-[#94A3B8]">
            <span>رصيد حق النقض (الفيتو) لشهر {ACTIVE_MONTH_KEY}</span>
            <span className="font-mono-nums text-[#CBD5E1]">1 فيتو / عضو شهرياً</span>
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
                  className={`bg-[#0B0E14] border rounded-lg px-3.5 py-2.5 flex items-center justify-between gap-3 ${
                    isMe ? 'border-[#E5A93C]/50' : 'border-[#242D3F]'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <MemberAvatar
                      name={m.name}
                      avatarUrl={m.avatarUrl}
                      accentColor={m.accentColor}
                      size="sm"
                    />
                    <span className="text-xs font-semibold text-[#EDF1F7] truncate">
                      {m.name}
                    </span>
                  </div>
                  <span
                    className={`text-xs font-mono-nums font-bold whitespace-nowrap ${
                      usage.used ? 'text-rose-400' : 'text-emerald-400'
                    }`}
                  >
                    {usage.remaining} / 1 {usage.used ? 'مُستخدم' : 'متاح'}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Resolutions History First + Filter Controls */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Gavel className="w-4 h-4 text-[#E5A93C]" />
            <h2 className="text-base font-bold font-display text-[#EDF1F7]">
              سجل القرارات والاقتراحات ({filteredResolutions.length})
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <Filter className="w-3.5 h-3.5 text-[#94A3B8] ml-1" />
            {(
              [
                { id: 'all', label: 'الكل' },
                { id: 'open', label: 'قيد التصويت' },
                { id: 'passed', label: 'مُعتمد' },
                { id: 'rejected_or_vetoed', label: 'مرفوض / فيتو' },
              ] as { id: UnFilter; label: string }[]
            ).map((tab) => {
              const active = filter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`min-h-[34px] px-3 rounded-lg border transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[#1A2130] border-[#E5A93C]/60 text-[#E5A93C] font-semibold'
                      : 'bg-[#131822] border-[#242D3F] text-[#94A3B8] hover:text-[#EDF1F7]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {filteredResolutions.length === 0 ? (
          <div className="bg-[#131822] border border-[#242D3F] rounded-xl p-8 text-center text-xs text-[#94A3B8]">
            لا توجد قرارات ضمن هذا التصنيف حالياً.
          </div>
        ) : (
          <div className="space-y-4">
            {filteredResolutions.map((res) => {
              const author = members.find((m) => m.id === res.authorId);
              const vetoMember = res.vetoedBy
                ? members.find((m) => m.id === res.vetoedBy)
                : null;
              const evaluation = evaluateUnResolution(res);
              const myVote = res.votes[activeMember.id];
              const isConfirmingVeto = confirmVetoId === res.id;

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
                  ? 'text-emerald-400'
                  : evaluation.status === 'vetoed' || evaluation.status === 'rejected'
                    ? 'text-rose-400'
                    : 'text-[#E5A93C]';

              return (
                <article
                  key={res.id}
                  className={`bg-[#131822] border rounded-xl p-5 space-y-4 ${
                    evaluation.status === 'vetoed'
                      ? 'border-rose-500/40'
                      : evaluation.status === 'passed'
                        ? 'border-emerald-500/35'
                        : 'border-[#242D3F]'
                  }`}
                >
                  {/* Card Top Metadata */}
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
                        <span className="font-semibold text-[#EDF1F7]">
                          {author?.name}
                        </span>
                        <span className="text-[#94A3B8]">
                          {' '}
                          · {res.createdAt} · شهر {res.monthKey}
                        </span>
                      </div>
                    </div>

                    <div className={`text-xs font-bold ${statusClass}`}>
                      {statusText}
                    </div>
                  </div>

                  {/* Resolution Title & Body */}
                  <div className="space-y-1.5">
                    <h3 className="text-base font-bold font-display text-[#EDF1F7]">
                      {res.title}
                    </h3>
                    <p className="text-xs sm:text-sm text-[#CBD5E1] leading-relaxed">
                      {res.description}
                    </p>
                  </div>

                  {/* 3-Member Stance Grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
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
                        ? 'text-rose-400'
                        : choice === 'yes'
                          ? 'text-emerald-400'
                          : choice === 'no'
                            ? 'text-rose-300'
                            : 'text-[#64748B]';

                      return (
                        <div
                          key={m.id}
                          className="bg-[#0B0E14] border border-[#1E2636] rounded-lg px-3 py-2 flex items-center justify-between gap-2 text-xs"
                        >
                          <span className="font-medium text-[#CBD5E1] truncate">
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
                  <div className="border-t border-[#242D3F] pt-3.5 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={Boolean(res.vetoedBy)}
                        onClick={() => voteResolution(res.id, 'yes')}
                        className={`min-h-[38px] px-3.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-45 disabled:cursor-not-allowed ${
                          myVote === 'yes'
                            ? 'bg-emerald-500/20 border-emerald-500/60 text-emerald-300'
                            : 'bg-[#0B0E14] border-[#242D3F] hover:border-emerald-500/40 text-[#CBD5E1]'
                        }`}
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>نعم</span>
                        <span className="font-mono-nums text-[11px] text-[#94A3B8]">
                          ({evaluation.yesCount})
                        </span>
                      </button>

                      <button
                        type="button"
                        disabled={Boolean(res.vetoedBy)}
                        onClick={() => voteResolution(res.id, 'no')}
                        className={`min-h-[38px] px-3.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-45 disabled:cursor-not-allowed ${
                          myVote === 'no'
                            ? 'bg-rose-500/20 border-rose-500/60 text-rose-300'
                            : 'bg-[#0B0E14] border-[#242D3F] hover:border-rose-500/40 text-[#CBD5E1]'
                        }`}
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>لا</span>
                        <span className="font-mono-nums text-[11px] text-[#94A3B8]">
                          ({evaluation.noCount})
                        </span>
                      </button>
                    </div>

                    {/* Veto Action Area (1 per month per member) */}
                    <div className="flex items-center gap-2">
                      {res.vetoedBy ? (
                        <span className="text-xs text-rose-400 font-semibold flex items-center gap-1.5">
                          <ShieldAlert className="w-4 h-4" />
                          <span>أُلغي بحق النقض ({vetoMember?.name})</span>
                        </span>
                      ) : myVetoUsage.used ? (
                        <button
                          type="button"
                          disabled
                          className="min-h-[38px] px-3 rounded-lg bg-[#0B0E14] border border-[#242D3F] text-xs text-[#64748B] cursor-not-allowed flex items-center gap-1.5"
                        >
                          <ShieldAlert className="w-3.5 h-3.5" />
                          <span>استُنفد الفيتو الشهري</span>
                        </button>
                      ) : isConfirmingVeto ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleConfirmVeto(res.id)}
                            className="min-h-[38px] px-3 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold transition-colors whitespace-nowrap"
                          >
                            تأكيد الفيتو الشهري
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmVetoId(null)}
                            className="min-h-[38px] px-3 rounded-lg bg-[#1A2130] text-xs text-[#CBD5E1]"
                          >
                            تراجع
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmVetoId(res.id)}
                          className="min-h-[38px] px-3.5 rounded-lg bg-[#0B0E14] border border-rose-500/45 hover:bg-rose-500/15 text-xs font-semibold text-rose-400 flex items-center gap-1.5 transition-colors whitespace-nowrap"
                        >
                          <ShieldAlert className="w-3.5 h-3.5" />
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

      {/* Pop-up Modal: Propose New Resolution */}
      <ActionModal
        open={showProposalModal}
        onClose={() => setShowProposalModal(false)}
        title="طرح قرار أو اقتراح جديد في الأمم المتحدة"
        subtitle={`مقدّم الاقتراح: ${activeMember.name} · يُسجّل تصويتك المبدئي تلقائياً بـ (نعم)`}
      >
        <form onSubmit={handleProposeSubmit} className="space-y-3.5">
          <div>
            <label htmlFor="un-title" className="block text-xs text-[#CBD5E1] mb-1">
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
              className="w-full min-h-[42px] bg-[#0B0E14] border border-[#242D3F] rounded-lg px-3 text-sm text-[#EDF1F7]"
            />
          </div>

          <div>
            <label htmlFor="un-desc" className="block text-xs text-[#CBD5E1] mb-1">
              التفاصيل وبنود الاقتراح
            </label>
            <textarea
              id="un-desc"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="اشرح تفاصيل القرار ليصوّت عليه البقية بـ نعم أو لا..."
              className="w-full bg-[#0B0E14] border border-[#242D3F] rounded-lg p-3 text-sm text-[#EDF1F7]"
            />
          </div>

          <div className="flex items-center gap-2 pt-1">
            <button
              type="submit"
              className="flex-1 min-h-[42px] rounded-lg bg-[#E5A93C] hover:bg-[#d6992d] text-[#0B0E14] text-sm font-bold transition-colors"
            >
              طرح القرار للتصويت
            </button>
            <button
              type="button"
              onClick={() => setShowProposalModal(false)}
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
