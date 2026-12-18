import { useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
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

type WrappedSection = 'league' | 'lexicon' | 'vault' | 'map';

interface WrappedSlide {
  id: WrappedSection;
  label: string;
  metric: string;
  metricUnit: string;
  headline: string;
  subline: string;
  actionLabel: string;
  tone: 'gold' | 'emerald';
  icon: typeof Trophy;
}

export function MonthlyWrappedCard({ wrapped, onNavigate }: MonthlyWrappedCardProps) {
  const [copied, setCopied] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const touchStartXRef = useRef<number | null>(null);

  const slides: WrappedSlide[] = [
    {
      id: 'league',
      label: 'متصدر الدوري',
      metric: String(wrapped.leaderPoints),
      metricUnit: 'نقطة',
      headline: wrapped.leaderName,
      subline: 'أعلى رصيد نقاط هذا الشهر',
      actionLabel: 'فتح الدوري',
      tone: 'gold',
      icon: Trophy,
    },
    {
      id: 'lexicon',
      label: 'أفضل كلمة',
      metric: wrapped.bestWordScore > 0 ? String(wrapped.bestWordScore) : '—',
      metricUnit: wrapped.bestWordScore > 0 ? 'من 100' : 'بانتظار التقييم',
      headline: wrapped.bestWordTerm,
      subline:
        wrapped.bestWordScore > 0
          ? `بقلم ${wrapped.bestWordAuthorName}`
          : 'أضف وقيّم كلمة في المعجم',
      actionLabel: 'فتح المعجم',
      tone: 'emerald',
      icon: Feather,
    },
    {
      id: 'vault',
      label: 'الرصيد المشترك',
      metric: wrapped.sharedFundBalance.toLocaleString('en-US'),
      metricUnit: 'د.ج',
      headline: 'صندوق الثلاثي',
      subline: `حساب التداول: $${wrapped.tradingBalance.toLocaleString('en-US')}`,
      actionLabel: 'فتح الخزنة',
      tone: 'emerald',
      icon: Landmark,
    },
    {
      id: 'map',
      label: 'أكثر منطقة نشاطاً',
      metric: String(wrapped.topDistrictVisits),
      metricUnit: wrapped.topDistrictVisits === 1 ? 'إشارة' : 'إشارات',
      headline: wrapped.topDistrictName,
      subline:
        wrapped.topDistrictVisits > 0
          ? 'الأكثر تفاعلاً على خريطة وهران'
          : 'لا توجد إشارات مسجلة بعد',
      actionLabel: 'فتح الخريطة',
      tone: 'gold',
      icon: Compass,
    },
  ];

  const current = slides[activeIndex] ?? slides[0];
  const SlideIcon = current.icon;
  const isGold = current.tone === 'gold';

  const goToSlide = (nextIdx: number) => {
    const total = slides.length;
    setActiveIndex(((nextIdx % total) + total) % total);
  };

  const handleCopySummary = async () => {
    const lines = [
      `ملخص ${wrapped.monthLabel}`,
      `• متصدر الدوري: ${wrapped.leaderName} (${wrapped.leaderPoints} نقطة)`,
      `• أفضل كلمة: «${wrapped.bestWordTerm}» (${wrapped.bestWordScore}/100 — ${wrapped.bestWordAuthorName})`,
      `• الرصيد المشترك: ${wrapped.sharedFundBalance.toLocaleString('en-US')} د.ج · حساب التداول: $${wrapped.tradingBalance.toLocaleString('en-US')}`,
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
      aria-label="الملخص الشهري"
      onTouchStart={(e) => {
        touchStartXRef.current = e.touches[0].clientX;
      }}
      onTouchEnd={(e) => {
        const startX = touchStartXRef.current;
        touchStartXRef.current = null;
        if (startX === null || e.changedTouches.length === 0) return;
        const dx = e.changedTouches[0].clientX - startX;
        if (Math.abs(dx) < 42) return;
        // In RTL, swipe right goes to next slide, swipe left goes to previous slide
        if (dx > 0) {
          goToSlide(activeIndex + 1);
        } else {
          goToSlide(activeIndex - 1);
        }
      }}
      className="relative rounded-[24px] overflow-hidden border border-[var(--border-subtle)] shadow-[var(--e-1)] transition-all duration-250 ease-out"
      style={{
        background: isGold
          ? 'radial-gradient(ellipse 90% 80% at 50% -15%, var(--gold-soft) 0%, transparent 72%), var(--bg-surface)'
          : 'radial-gradient(ellipse 90% 80% at 50% -15%, var(--accent-primary-soft) 0%, transparent 72%), var(--bg-surface)',
      }}
    >
      <div className="p-5 sm:p-6 space-y-5">
        {/* Story Progress Bars */}
        <div
          role="tablist"
          aria-label="شرائح الملخص الشهري"
          className="grid grid-cols-4 gap-1.5"
        >
          {slides.map((slide, idx) => {
            const active = idx === activeIndex;
            const passed = idx < activeIndex;
            return (
              <button
                key={slide.id}
                type="button"
                role="tab"
                aria-selected={active}
                aria-label={slide.label}
                onClick={() => setActiveIndex(idx)}
                className="py-2 flex items-center cursor-pointer group"
              >
                <span
                  className={`h-1 w-full rounded-full transition-all duration-200 ease-out ${
                    active
                      ? isGold
                        ? 'bg-[var(--gold)]'
                        : 'bg-[var(--accent-primary)]'
                      : passed
                        ? 'bg-[var(--text-muted)]/60'
                        : 'bg-[var(--border-strong)] group-hover:bg-[var(--text-muted)]'
                  }`}
                />
              </button>
            );
          })}
        </div>

        {/* Header: Arabic-only Title + Copy Action */}
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span
              className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
                isGold ? 'bg-[var(--gold-soft)]' : 'bg-[var(--accent-primary-soft)]'
              }`}
            >
              <Sparkles
                className={`w-4 h-4 ${
                  isGold ? 'text-[var(--gold)]' : 'text-[var(--accent-primary)]'
                }`}
                strokeWidth={1.85}
              />
            </span>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-bold font-display text-[var(--text-primary)] leading-[1.3] truncate">
                ملخص {wrapped.monthLabel}
              </h2>
              <p className="text-xs text-[var(--text-muted)] font-mono-nums tabular-nums truncate">
                {wrapped.totalMessages} رسالة · {wrapped.totalResolutions} قرار
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => void handleCopySummary()}
            aria-label="نسخ الملخص الشهري"
            className="min-h-[44px] px-3.5 rounded-full bg-[var(--bg-surface-soft)] hover:bg-[var(--bg-hover)] text-xs font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5 shrink-0 transition-all duration-150 ease-out active:scale-[0.97]"
          >
            {copied ? (
              <>
                <Check className="w-4 h-4 text-[var(--success)]" strokeWidth={2} />
                <span className="text-[var(--success)]">تم النسخ</span>
              </>
            ) : (
              <>
                <Copy className="w-4 h-4 text-[var(--accent-primary)]" strokeWidth={1.85} />
                <span>نسخ الملخص</span>
              </>
            )}
          </button>
        </div>

        {/* Active Story Slide: One Huge Tabular Numeral Hero */}
        <div
          key={current.id}
          className="animate-section-in py-4 sm:py-6 flex flex-col items-center text-center space-y-3"
        >
          <div
            className={`inline-flex items-center gap-1.5 text-xs font-bold ${
              isGold ? 'text-[var(--gold)]' : 'text-[var(--accent-primary)]'
            }`}
          >
            <SlideIcon className="w-4 h-4 shrink-0" strokeWidth={1.9} />
            <span>{current.label}</span>
          </div>

          <div className="space-y-1">
            <div
              className={`text-[44px] sm:text-[56px] font-bold font-display tabular-nums leading-[1.05] ${
                isGold ? 'text-[var(--gold)]' : 'text-[var(--accent-primary)]'
              }`}
            >
              {current.metric}
            </div>
            <div className="text-xs font-semibold text-[var(--text-muted)]">
              {current.metricUnit}
            </div>
          </div>

          <div className="space-y-1 max-w-md pt-1">
            <div className="text-xl sm:text-2xl font-bold font-display text-[var(--text-primary)] leading-[1.3]">
              {current.headline}
            </div>
            <p className="text-sm text-[var(--text-secondary)]">
              {current.subline}
            </p>
          </div>
        </div>

        {/* Bottom Controls: Prev / Dots + Jump Action / Next */}
        <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--border-subtle)]">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => goToSlide(activeIndex - 1)}
              aria-label="الشريحة السابقة"
              className="w-11 h-11 rounded-full bg-[var(--bg-surface-soft)] hover:bg-[var(--bg-hover)] text-[var(--text-primary)] flex items-center justify-center transition-all duration-150 ease-out active:scale-[0.97]"
            >
              <ChevronRight className="w-5 h-5" strokeWidth={1.85} />
            </button>
            <button
              type="button"
              onClick={() => goToSlide(activeIndex + 1)}
              aria-label="الشريحة التالية"
              className="w-11 h-11 rounded-full bg-[var(--bg-surface-soft)] hover:bg-[var(--bg-hover)] text-[var(--text-primary)] flex items-center justify-center transition-all duration-150 ease-out active:scale-[0.97]"
            >
              <ChevronLeft className="w-5 h-5" strokeWidth={1.85} />
            </button>
          </div>

          {/* Progress Dots Indicator */}
          <div className="flex items-center gap-1.5" aria-hidden="true">
            {slides.map((s, idx) => (
              <span
                key={s.id}
                className={`h-1.5 rounded-full transition-all duration-200 ease-out ${
                  idx === activeIndex
                    ? isGold
                      ? 'w-5 bg-[var(--gold)]'
                      : 'w-5 bg-[var(--accent-primary)]'
                    : 'w-1.5 bg-[var(--border-strong)]'
                }`}
              />
            ))}
          </div>

          {onNavigate && (
            <button
              type="button"
              onClick={() => onNavigate(current.id)}
              className={`min-h-[44px] px-4 rounded-full text-xs font-bold inline-flex items-center gap-1 transition-all duration-150 ease-out active:scale-[0.97] ${
                isGold
                  ? 'bg-[var(--gold-soft)] text-[var(--gold)] hover:opacity-90'
                  : 'bg-[var(--accent-primary-soft)] text-[var(--accent-primary)] hover:opacity-90'
              }`}
            >
              <span>{current.actionLabel}</span>
              <ChevronLeft className="w-3.5 h-3.5" strokeWidth={2} />
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
