import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';

interface PageHeaderProps {
  title: string;
  subtitle?: string;
  action?: ReactNode;
}

export function PageHeader({ title, subtitle, action }: PageHeaderProps) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0 space-y-0.5">
        <h1 className="text-xl sm:text-2xl font-bold font-display text-[var(--text-primary)] leading-[1.35]">
          {title}
        </h1>
        {subtitle && (
          <p className="text-xs sm:text-[13px] text-[var(--text-muted)] leading-relaxed">
            {subtitle}
          </p>
        )}
      </div>
      {action && <div className="shrink-0 flex items-center gap-2">{action}</div>}
    </header>
  );
}

interface StatTileProps {
  label: string;
  value: string | number;
  hint?: string;
  tone?: 'default' | 'accent' | 'warning' | 'danger' | 'info' | 'gold';
  icon?: LucideIcon;
}

const STAT_TONE_CLASSES: Record<NonNullable<StatTileProps['tone']>, string> = {
  default: 'text-[var(--text-primary)]',
  accent: 'text-[var(--accent-primary)]',
  warning: 'text-[var(--warning)]',
  danger: 'text-[var(--danger)]',
  info: 'text-[var(--info)]',
  gold: 'text-[var(--gold)]',
};

export function StatTile({
  label,
  value,
  hint,
  tone = 'default',
  icon: Icon,
}: StatTileProps) {
  return (
    <div className="min-w-[146px] flex-1 clean-card rounded-[20px] p-4 space-y-1.5">
      <div className="flex items-center justify-between gap-2 text-xs font-medium text-[var(--text-muted)]">
        <span className="truncate">{label}</span>
        {Icon && <Icon className={`w-4 h-4 shrink-0 ${STAT_TONE_CLASSES[tone]}`} />}
      </div>
      <div
        className={`text-xl sm:text-2xl font-bold font-mono-nums tabular-nums leading-tight ${STAT_TONE_CLASSES[tone]}`}
      >
        {value}
      </div>
      {hint && (
        <p className="text-xs text-[var(--text-faint)] truncate">{hint}</p>
      )}
    </div>
  );
}

interface SegmentedOption<T extends string> {
  id: T;
  label: string;
  icon?: LucideIcon;
  badge?: string | number;
}

interface SegmentedControlProps<T extends string> {
  options: SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  scrollable?: boolean;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  scrollable = false,
}: SegmentedControlProps<T>) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={`liquid-glass rounded-full p-1 flex items-center gap-1 ${
        scrollable ? 'overflow-x-auto no-scrollbar' : 'w-full'
      }`}
    >
      {options.map((opt) => {
        const Icon = opt.icon;
        const active = value === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(opt.id)}
            className={`min-h-[44px] lg:min-h-[38px] px-3.5 py-2 rounded-full text-xs sm:text-[13px] font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-all ${
              scrollable ? '' : 'flex-1'
            } ${
              active
                ? 'btn-cta-solid shadow-sm'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
            }`}
          >
            {Icon && <Icon className="w-4 h-4 shrink-0" strokeWidth={1.8} />}
            <span>{opt.label}</span>
            {opt.badge !== undefined && opt.badge !== 0 && (
              <span
                className={`text-xs font-mono-nums px-1.5 py-0.5 rounded-full leading-none ${
                  active
                    ? 'bg-white/15 dark:bg-black/20'
                    : 'bg-[var(--bg-chip)] text-[var(--text-secondary)]'
                }`}
              >
                {opt.badge}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description?: string;
  action?: ReactNode;
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: EmptyStateProps) {
  return (
    <div className="clean-card border-dashed rounded-[20px] p-8 text-center flex flex-col items-center gap-3">
      <div className="w-11 h-11 rounded-2xl bg-[var(--accent-primary-soft)] border border-[var(--accent-primary-border)] flex items-center justify-center text-[var(--accent-primary)]">
        <Icon className="w-5 h-5" strokeWidth={1.75} />
      </div>
      <div className="space-y-1 max-w-sm">
        <p className="text-sm font-bold text-[var(--text-primary)]">{title}</p>
        {description && (
          <p className="text-xs text-[var(--text-muted)] leading-relaxed">
            {description}
          </p>
        )}
      </div>
      {action && <div className="pt-1">{action}</div>}
    </div>
  );
}

export function SectionSkeleton() {
  return (
    <div aria-busy="true" aria-label="جاري تحميل القسم" className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className="h-24 rounded-[20px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] animate-skeleton"
          />
        ))}
      </div>
      <div className="h-64 rounded-[20px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] animate-skeleton" />
    </div>
  );
}
