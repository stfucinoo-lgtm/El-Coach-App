import { Check, Sparkles, Users } from 'lucide-react';
import { formatArabicMonthLabel } from '../../logic/tacticalRules';
import { useClub } from '../../store/ClubContext';
import { HorseIcon } from './BadgesGrid';
import { MemberAvatar } from './MemberAvatar';

export function OudnaMonthlyVoteCard() {
  const {
    members,
    activeMember,
    activeMonthKey,
    oudnaVotes,
    oudnaMonthlyResult,
    castOudnaVote,
    onlineByMember,
  } = useClub();

  const monthLabel = formatArabicMonthLabel(activeMonthKey);
  const myCurrentVote = oudnaVotes.find(
    (v) => v.monthKey === activeMonthKey && v.voterId === activeMember.id
  );
  const currentWinner = oudnaMonthlyResult.winnerId
    ? members.find((m) => m.id === oudnaMonthlyResult.winnerId)
    : undefined;
  const tiedNames = oudnaMonthlyResult.tiedMembers
    .map((id) => members.find((m) => m.id === id)?.name.split(' ')[0])
    .filter(Boolean)
    .join(' و');

  return (
    <section
      aria-label="التصويت الشهري لوسام مستخدم العودنة"
      className="clean-card rounded-[20px] p-4 sm:p-5 space-y-4 border-[var(--warning-border)]"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-10 h-10 rounded-full bg-[var(--warning-soft)] border border-[var(--warning-border)] flex items-center justify-center shrink-0">
            <HorseIcon className="w-5 h-5 text-[var(--warning)]" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm sm:text-base font-bold font-display text-[var(--text-primary)]">
                التصويت الشهري: مستخدم العودنة
              </h3>
              <span className="text-xs font-semibold text-[var(--warning)]">
                · {monthLabel}
              </span>
            </div>
            <p className="text-xs text-[var(--text-muted)] mt-0.5 leading-relaxed">
              صوّت لأكثر عضو قام بالعودنة هذا الشهر — الفائز يحمل وسام الحصان في ملفه طوال الشهر.
            </p>
          </div>
        </div>

        <div className="text-xs font-semibold shrink-0 flex items-center gap-1.5 text-[var(--text-secondary)]">
          <Users className="w-3.5 h-3.5 text-[var(--warning)]" />
          <span className="font-mono-nums">
            {oudnaMonthlyResult.totalVotes} / {members.length} أصوات
          </span>
        </div>
      </div>

      {/* Live Winner / Tie Summary Strip */}
      <div className="rounded-2xl bg-[var(--bg-surface-soft)] border border-[var(--border-subtle)] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
        {currentWinner ? (
          <div className="flex items-center gap-2 text-[var(--text-primary)] font-semibold">
            <Sparkles className="w-4 h-4 text-[var(--warning)] shrink-0" />
            <span>
              حامل وسام {monthLabel} حالياً:{' '}
              <strong className="text-[var(--warning)]">{currentWinner.name}</strong> (
              {oudnaMonthlyResult.winnerVotes}{' '}
              {oudnaMonthlyResult.winnerVotes === 1 ? 'صوت' : 'أصوات'})
            </span>
          </div>
        ) : oudnaMonthlyResult.isTie ? (
          <div className="flex items-center gap-2 text-[var(--warning)] font-semibold">
            <Sparkles className="w-4 h-4 shrink-0" />
            <span>
              تعادل حالياً بين {tiedNames} ({oudnaMonthlyResult.winnerVotes} صوت لكل منهما) — صوت واحد يحسم الوسام
            </span>
          </div>
        ) : (
          <div className="text-[var(--text-muted)]">
            لم يُسجل أي تصويت لشهر {monthLabel} بعد — اختر أكثر من قام بالعودنة أدناه.
          </div>
        )}

        {myCurrentVote && (
          <span className="text-[var(--success)] font-semibold">
            تصويتك:{' '}
            {members.find((m) => m.id === myCurrentVote.nomineeId)?.name.split(' ')[0]}
          </span>
        )}
      </div>

      {/* 3-Member Monthly Vote Rows */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        {members.map((m) => {
          const votesForMember = oudnaVotes.filter(
            (v) => v.monthKey === activeMonthKey && v.nomineeId === m.id
          );
          const count = votesForMember.length;
          const pct =
            oudnaMonthlyResult.totalVotes > 0
              ? Math.round((count / oudnaMonthlyResult.totalVotes) * 100)
              : 0;
          const votedByMe = myCurrentVote?.nomineeId === m.id;
          const isWinner = oudnaMonthlyResult.winnerId === m.id && count > 0;
          const voterNames = votesForMember
            .map((v) => members.find((voter) => voter.id === v.voterId)?.name.split(' ')[0])
            .filter(Boolean);

          return (
            <button
              key={m.id}
              type="button"
              onClick={() => castOudnaVote(m.id)}
              aria-pressed={votedByMe}
              className={`rounded-2xl border p-3 text-right transition-all flex flex-col justify-between gap-2.5 ${
                votedByMe
                  ? 'border-[var(--warning)] bg-[var(--warning-soft)]'
                  : isWinner
                    ? 'border-[var(--accent-primary-border)] bg-[var(--bg-surface-soft)] hover:border-[var(--warning-border)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface-soft)] hover:border-[var(--border-strong)]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <MemberAvatar
                    name={m.name}
                    avatarUrl={m.avatarUrl}
                    accentColor={m.accentColor}
                    size="sm"
                    rounded="full"
                    online={onlineByMember[m.id]}
                  />
                  <div className="min-w-0">
                    <div className="text-xs sm:text-sm font-bold text-[var(--text-primary)] truncate">
                      {m.name.split(' ')[0]}
                    </div>
                    <div className="text-xs text-[var(--text-muted)] truncate">
                      {isWinner ? 'متصدر الشهر' : 'مرشح للوسام'}
                    </div>
                  </div>
                </div>

                {votedByMe ? (
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-[var(--warning)] shrink-0">
                    <Check className="w-3.5 h-3.5" />
                    <span>صوتك</span>
                  </span>
                ) : (
                  <span className="text-xs font-semibold text-[var(--accent-primary)] shrink-0">
                    صوّت
                  </span>
                )}
              </div>

              <div className="space-y-1">
                <div className="h-1.5 rounded-full bg-[var(--bg-chip)] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[var(--warning)] transition-all duration-300"
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <div className="flex items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
                  <span className="truncate">
                    {voterNames.length > 0 ? voterNames.join('، ') : 'لا أصوات بعد'}
                  </span>
                  <span className="font-mono-nums font-bold text-[var(--text-primary)] shrink-0">
                    {count}
                  </span>
                </div>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}
