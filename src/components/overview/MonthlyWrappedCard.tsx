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
      className="rounded-[20px] bg-[var(--accent-primary-soft)] border border-[var(--accent-primary-border)] p-5 space-y-4 shadow-[var(--e-1)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-full bg-[var(--bg-surface)] border border-[var(--accent-primary-border)] flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4 text-[var(--accent-primary)]" />
          </div>
          <div>
            <h2 className="text-base font-bold font-display text-[var(--text-primary)]">
              ملخص {wrapped.monthLabel} (Wrapped)
            </h2>
            <p className="text-xs text-[var(--text-muted)] font-mono-nums">
              {wrapped.totalMessages} رسالة · {wrapped.totalResolutions} قرار أمم
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void handleCopySummary()}
          className="min-h-[44px] lg:min-h-[36px] px-3.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--accent-primary-border)] text-xs font-semibold text-[var(--text-primary)] flex items-center gap-1.5"
        >
          {copied ? (
            <>
              <Check className="w-3.5 h-3.5 text-[var(--success)]" />
              <span className="text-[var(--success)]">تم النسخ</span>
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
              <span>نسخ الملخص</span>
            </>
          )}
        </button>
      </div>

      {/* Unified Metric Grid with Hairline Dividers */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x rtl:sm:divide-x-reverse divide-[var(--border-subtle)] rounded-[14px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] overflow-hidden">
        <button
          type="button"
          onClick={() => onNavigate?.('league')}
          className="text-right hover:bg-[var(--bg-hover)] p-4 space-y-1 transition-colors"
        >
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>متصدر الدوري</span>
            <Trophy className="w-4 h-4 text-[var(--gold)]" />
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
          className="text-right hover:bg-[var(--bg-hover)] p-4 space-y-1 transition-colors"
        >
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>أفضل كلمة</span>
            <Feather className="w-4 h-4 text-[var(--info)]" />
          </div>
          <div className="text-base font-bold font-display text-[var(--text-primary)] truncate">
            {wrapped.bestWordTerm}
          </div>
          <div className="text-xs font-mono-nums text-[var(--info)] truncate">
            {wrapped.bestWordScore > 0
              ? `${wrapped.bestWordScore}/100 · ${wrapped.bestWordAuthorName}`
              : 'أضف وقيّم كلمة'}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate?.('vault')}
          className="text-right hover:bg-[var(--bg-hover)] p-4 space-y-1 transition-colors"
        >
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>الرصيد المشترك</span>
            <Landmark className="w-4 h-4 text-[var(--success)]" />
          </div>
          <div className="text-base font-bold font-mono-nums text-[var(--text-primary)] truncate">
            {wrapped.sharedFundBalance.toLocaleString('en-US')} DA
          </div>
          <div className="text-xs font-mono-nums text-[var(--success)] truncate">
            التداول: ${wrapped.tradingBalance.toLocaleString('en-US')}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate?.('map')}
          className="text-right hover:bg-[var(--bg-hover)] p-4 space-y-1 transition-colors"
        >
          <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>أكثر منطقة نشاطاً</span>
            <Compass className="w-4 h-4 text-[var(--accent-primary)]" />
          </div>
          <div className="text-base font-bold font-display text-[var(--text-primary)] truncate">
            {wrapped.topDistrictName}
          </div>
          <div className="text-xs text-[var(--text-muted)] truncate">
            {wrapped.topDistrictVisits > 0
              ? `${wrapped.topDistrictVisits} إشارات مسجلة`
              : 'لا إشارات بعد'}
          </div>
        </button>
      </div>
    </section>
  );
}
