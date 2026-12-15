import { Award, BookmarkCheck, Feather, Gavel, Trophy } from 'lucide-react';
import { useClub } from '../../store/ClubContext';
import { ActionModal } from './ActionModal';
import { HeartDollarIcon, HorseIcon } from './BadgesGrid';

interface HallOfFameModalProps {
  open: boolean;
  onClose: () => void;
}

export function HallOfFameModal({ open, onClose }: HallOfFameModalProps) {
  const { hallOfFame } = useClub();

  return (
    <ActionModal
      open={open}
      onClose={onClose}
      title="سجل الشرف التاريخي (أرشيف الشهور)"
      subtitle="أبطال الدوري، وسام العودنة، أفضل كلمة في المعجم، وأكثر المتضامنين شهراً بشهر"
    >
      <div className="space-y-3.5 max-h-[64vh] overflow-y-auto pr-0.5">
        {hallOfFame.length === 0 ? (
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-soft)] p-6 text-center space-y-2">
            <Award className="w-8 h-8 mx-auto text-[var(--text-faint)]" />
            <div className="text-sm font-bold text-[var(--text-primary)]">
              لا توجد بيانات تاريخية بعد
            </div>
            <p className="text-xs text-[var(--text-muted)]">
              ستُسجَّل خلاصة كل شهر هنا تلقائياً مع استمرار تفاعلات الثلاثي.
            </p>
          </div>
        ) : (
          hallOfFame.map((entry, idx) => (
            <article
              key={entry.monthKey}
              className={`rounded-2xl border p-4 space-y-3 ${
                idx === 0
                  ? 'border-[var(--accent-primary-border)] bg-[var(--accent-primary-soft)]/35'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface-soft)]'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-2.5">
                <div className="flex items-center gap-2">
                  <span className="px-3 py-1 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-bold text-[var(--accent-primary)]">
                    {entry.monthLabel}
                  </span>
                  {idx === 0 && (
                    <span className="text-[11px] font-semibold text-[var(--success)]">
                      الشهر الحالي
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-3 text-[11px] text-[var(--text-muted)] font-mono-nums">
                  <span className="inline-flex items-center gap-1">
                    <Gavel className="w-3.5 h-3.5" />
                    {entry.resolutionsCount} قرار
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <BookmarkCheck className="w-3.5 h-3.5" />
                    {entry.memoriesCount} ذكرى
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-3 flex items-start gap-2.5">
                  <Trophy className="w-4 h-4 text-[var(--gold)] shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <div className="text-[11px] text-[var(--text-muted)]">
                      متصدر الدوري
                    </div>
                    <div className="text-xs sm:text-sm font-bold text-[var(--text-primary)] truncate">
                      {entry.leaderName}
                    </div>
                    <div className="text-[11px] font-mono-nums text-[var(--accent-primary)]">
                      {entry.leaderPoints > 0 ? `${entry.leaderPoints} نقطة` : 'بانتظار النقاط'}
                    </div>
                  </div>
                </div>

                <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-3 flex items-start gap-2.5">
                  <HorseIcon className="w-4 h-4 text-[var(--warning)] shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <div className="text-[11px] text-[var(--text-muted)]">
                      بطل وسام العودنة
                    </div>
                    <div className="text-xs sm:text-sm font-bold text-[var(--text-primary)] truncate">
                      {entry.oudnaWinnerName}
                    </div>
                    <div className="text-[11px] font-mono-nums text-[var(--warning)]">
                      {entry.oudnaVotesCount > 0
                        ? `${entry.oudnaVotesCount} ${entry.oudnaVotesCount === 1 ? 'صوت' : 'أصوات'}`
                        : 'لم يُحسم التصويت'}
                    </div>
                  </div>
                </div>

                <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-3 flex items-start gap-2.5">
                  <Feather className="w-4 h-4 text-[var(--info)] shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <div className="text-[11px] text-[var(--text-muted)]">
                      أفضل كلمة في المعجم
                    </div>
                    <div className="text-xs sm:text-sm font-bold text-[var(--text-primary)] truncate">
                      {entry.bestWordTerm}
                    </div>
                    <div className="text-[11px] font-mono-nums text-[var(--info)] truncate">
                      {entry.bestWordScore > 0
                        ? `${entry.bestWordScore}/100 · ${entry.bestWordAuthorName}`
                        : 'لا توجد تقييمات'}
                    </div>
                  </div>
                </div>

                <div className="rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-3 flex items-start gap-2.5">
                  <HeartDollarIcon className="w-4 h-4 text-[var(--success)] shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <div className="text-[11px] text-[var(--text-muted)]">
                      المتضامن الأول (الفواتير)
                    </div>
                    <div className="text-xs sm:text-sm font-bold text-[var(--text-primary)] truncate">
                      {entry.topSolidarityName}
                    </div>
                    <div className="text-[11px] font-mono-nums text-[var(--success)]">
                      {entry.topSolidarityTotal > 0
                        ? `${entry.topSolidarityTotal.toLocaleString('en-US')} DA`
                        : 'لا توجد فواتير مسجلة'}
                    </div>
                  </div>
                </div>
              </div>
            </article>
          ))
        )}
      </div>
    </ActionModal>
  );
}
