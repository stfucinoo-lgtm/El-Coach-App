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
      className="rounded-3xl bg-[#121724]/82 backdrop-blur-xl border border-white/10 p-5 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-full bg-[#E5A93C]/15 border border-[#E5A93C]/35 flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4 text-[#E5A93C]" />
          </div>
          <div>
            <h2 className="text-base font-bold font-display text-[#EDF1F7]">
              ملخص {wrapped.monthLabel} (Wrapped)
            </h2>
            <p className="text-xs text-[#94A3B8]">
              حصاد الثلاثي التلقائي · {wrapped.totalMessages} رسالة · {wrapped.totalResolutions} قرار أمم
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void handleCopySummary()}
          className="min-h-[38px] px-3.5 rounded-full bg-white/[0.05] hover:bg-white/[0.09] border border-white/12 text-xs font-medium text-[#CBD5E1] flex items-center gap-1.5 transition-colors"
        >
          {copied ? (
            <>
              <Check className="w-3.5 h-3.5 text-emerald-400" />
              <span className="text-emerald-300">تم نسخ الملخص</span>
            </>
          ) : (
            <>
              <Copy className="w-3.5 h-3.5 text-[#E5A93C]" />
              <span>نسخ الملخص</span>
            </>
          )}
        </button>
      </div>

      {/* Unified Open Metric Strip with Hairline Dividers (No Nested Box Clutter) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x rtl:sm:divide-x-reverse divide-white/10 rounded-2xl bg-white/[0.03] border border-white/8 overflow-hidden">
        <button
          type="button"
          onClick={() => onNavigate?.('league')}
          className="text-right hover:bg-white/[0.04] p-4 space-y-1 transition-colors"
        >
          <div className="flex items-center justify-between text-xs text-[#94A3B8]">
            <span>متصدر الدوري</span>
            <Trophy className="w-4 h-4 text-[#E5A93C]" />
          </div>
          <div className="text-base font-bold font-display text-[#EDF1F7] truncate">
            {wrapped.leaderName}
          </div>
          <div className="text-xs font-mono-nums text-[#E5A93C]">
            {wrapped.leaderPoints} نقطة
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate?.('lexicon')}
          className="text-right hover:bg-white/[0.04] p-4 space-y-1 transition-colors"
        >
          <div className="flex items-center justify-between text-xs text-[#94A3B8]">
            <span>أفضل كلمة</span>
            <Feather className="w-4 h-4 text-sky-400" />
          </div>
          <div className="text-base font-bold font-display text-[#EDF1F7] truncate">
            {wrapped.bestWordTerm}
          </div>
          <div className="text-xs font-mono-nums text-sky-300 truncate">
            {wrapped.bestWordScore > 0
              ? `${wrapped.bestWordScore}/100 · ${wrapped.bestWordAuthorName}`
              : 'أضف وقيّم كلمة'}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate?.('vault')}
          className="text-right hover:bg-white/[0.04] p-4 space-y-1 transition-colors"
        >
          <div className="flex items-center justify-between text-xs text-[#94A3B8]">
            <span>الرصيد المشترك</span>
            <Landmark className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-base font-bold font-mono-nums text-[#EDF1F7] truncate">
            {wrapped.sharedFundBalance.toLocaleString('en-US')} DA
          </div>
          <div className="text-xs font-mono-nums text-emerald-300 truncate">
            التداول: ${wrapped.tradingBalance.toLocaleString('en-US')}
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate?.('map')}
          className="text-right hover:bg-white/[0.04] p-4 space-y-1 transition-colors"
        >
          <div className="flex items-center justify-between text-xs text-[#94A3B8]">
            <span>أكثر منطقة زرتموها</span>
            <Compass className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-base font-bold font-display text-[#EDF1F7] truncate">
            {wrapped.topDistrictName}
          </div>
          <div className="text-xs text-[#94A3B8] truncate">
            {wrapped.topDistrictVisits > 0
              ? `نشاط مسجل (${wrapped.topDistrictVisits} إشارات)`
              : 'سجلوا مواقعكم في وهران'}
          </div>
        </button>
      </div>
    </section>
  );
}
