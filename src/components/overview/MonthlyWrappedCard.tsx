import { useState } from 'react';
import {
  Check,
  Compass,
  Copy,
  Feather,
  Landmark,
  Sparkles,
  Trophy,
} from 'lucide-react';
import type { MonthlyWrappedSummary } from '../../types/club';

interface MonthlyWrappedCardProps {
  wrapped: MonthlyWrappedSummary;
  onNavigate?: (section: 'league' | 'lexicon' | 'vault' | 'map') => void;
}

export function MonthlyWrappedCard({ wrapped, onNavigate }: MonthlyWrappedCardProps) {
  const [copied, setCopied] = useState(false);

  const handleCopySummary = async () => {
    const lines = [
      `ملخص ${wrapped.monthLabel} — El Coach`,
      `• متصدر الدوري: ${wrapped.leaderName} (${wrapped.leaderPoints} نقطة)`,
      `• أفضل كلمة: «${wrapped.bestWordTerm}» (${wrapped.bestWordScore}/100 — ${wrapped.bestWordAuthorName})`,
      `• الرصيد المشترك: ${wrapped.sharedFundBalance.toLocaleString('en-US')} DA · حساب التداول: $${wrapped.tradingBalance.toLocaleString('en-US')}`,
      `• أكثر منطقة نشاطاً: ${wrapped.topDistrictName}`,
    ].join('\n');

    try {
      await navigator.clipboard.writeText(lines);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      // Clipboard fallback ignored
    }
  };

  return (
    <section
      aria-label="الملخص الشهري التلقائي"
      className="clean-card rounded-3xl p-5 space-y-4 h-full flex flex-col justify-between"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-full bg-[var(--accent-primary-soft)] border border-[var(--accent-primary-border)] flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4 text-[var(--accent-primary)]" />
          </div>
          <div>
            <h2 className="text-base font-bold font-display text-[var(--text-primary)]">
              ملخص {wrapped.monthLabel} (Wrapped)
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              حصاد الثلاثي التلقائي · {wrapped.totalMessages} رسالة · {wrapped.totalResolutions} قرار أمم
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void handleCopySummary()}
          className="min-h-[38px] px-3.5 rounded-full btn-surface-pill text-xs font-semibold flex items-center gap-1.5"
        >
          {copied ? (
            <>
              <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span className="text-emerald-700 dark:text-emerald-300">تم نسخ الملخص</span>
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
              <span>نسخ الملخص</span>
            </>
          )}
        </button>
      </div>

      {/* Unified Open Metric Strip with Hairline Dividers */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x rtl:sm:divide-x-reverse divide-[var(--border-subtle)] rounded-2xl bg-[var(--bg-surface-soft)] border border-[var(--border-subtle)] overflow-hidden">
        <button
          type="button"
          onClick={() => onNavigate?.('league')}
          className="text-right hover:bg-[var(--bg-hover)] p-4 space-y-1"
        >
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>متصدر الدوري</span>
            <Trophy className="w-4 h-4 text-amber-600 dark:text-amber-400" />
          </div>
          <div className="text-base font-bold font-display text-[var(--text-primary)] truncate">
            {wrapped.leaderName}
          </div>
          <div className="text-xs font-mono-nums font-semibold text-[var(--accent-primary)]">
            {wrapped.leaderPoints} نقطة
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate?.('lexicon')}
          className="text-right hover:bg-[var(--bg-hover)] p-4 space-y-1"
        >
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>أفضل كلمة</span>
            <Feather className="w-4 h-4 text-sky-600 dark:text-sky-400" />
          </div>
          <div className="text-base font-bold font-display text-[var(--text-primary)] truncate">
            {wrapped.bestWordTerm}
          </div>
          <div className="text-xs font-mono-nums text-sky-700 dark:text-sky-300 truncate">
            {wrapped.bestWordScore > 0
              ? `${wrapped.bestWordScore}/100 · ${wrapped.bestWordAuthorName}`
              : 'أضف وقيّم كلمة'}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate?.('vault')}
          className="text-right hover:bg-[var(--bg-hover)] p-4 space-y-1"
        >
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>الرصيد المشترك</span>
            <Landmark className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="text-base font-bold font-mono-nums text-[var(--text-primary)] truncate">
            {wrapped.sharedFundBalance.toLocaleString('en-US')} DA
          </div>
          <div className="text-xs font-mono-nums text-emerald-700 dark:text-emerald-300 truncate">
            التداول: ${wrapped.tradingBalance.toLocaleString('en-US')}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate?.('map')}
          className="text-right hover:bg-[var(--bg-hover)] p-4 space-y-1"
        >
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>أكثر منطقة زرتموها</span>
            <Compass className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
          </div>
          <div className="text-base font-bold font-display text-[var(--text-primary)] truncate">
            {wrapped.topDistrictName}
          </div>
          <div className="text-xs text-[var(--text-muted)] truncate">
            {wrapped.topDistrictVisits > 0
              ? `نشاط مسجل (${wrapped.topDistrictVisits} إشارات)`
              : 'سجلوا مواقعكم في وهران'}
          </div>
        </button>
      </div>
    </section>
  );
}
