import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';

interface PageHeaderProps {
  title: string;
  subtitle?: string;
  action?: ReactNode;
}

export function PageHeader({ title, subtitle, action }: PageHeaderProps) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0 space-y-1">
        <h1 className="text-[28px] sm:text-[36px] lg:text-[40px] font-bold font-display text-[var(--text-primary)] leading-[1.3]">
          {title}
        </h1>
        {subtitle && (
          <p className="text-sm text-[var(--text-muted)] leading-[1.6]">
            {subtitle}
          </p>
        )}
      </div>
      {action && <div className="shrink-0 flex items-center gap-2">{action}</div>}
    </header>
  );
}

/* ─── Shared Design System Primitives ─── */

export type CardRadius = 'md' | 'lg';

interface CardProps {
  children: ReactNode;
  className?: string;
  padding?: 'none' | 'sm' | 'md' | 'lg';
  radius?: CardRadius;
  interactive?: boolean;
  borderless?: boolean;
}

export function Card({
  children,
  className = '',
  padding = 'md',
  radius = 'md',
  interactive = false,
  borderless = false,
}: CardProps) {
  const padClass =
    padding === 'none'
      ? ''
      : padding === 'sm'
        ? 'p-3'
        : padding === 'lg'
          ? 'p-6'
          : 'p-4';
  const radiusClass = radius === 'lg' ? 'rounded-[24px]' : 'rounded-[16px]';
  const surfaceClass = borderless
    ? 'bg-[var(--bg-surface)] shadow-[var(--card-shadow)]'
    : interactive
      ? 'clean-card-interactive'
      : 'clean-card';

  return (
    <div className={`${surfaceClass} ${radiusClass} ${padClass} ${className}`}>
      {children}
    </div>
  );
}

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg' | 'icon';

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
}

const BUTTON_VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary: 'btn-cta-emerald font-semibold',
  secondary: 'btn-surface-pill font-medium',
  ghost: 'btn-ghost-clean font-medium',
  danger:
    'bg-[var(--danger-soft)] text-[var(--danger)] border border-[var(--danger-border)] hover:opacity-90 font-semibold',
};

const BUTTON_SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'min-h-[44px] lg:min-h-[36px] px-3.5 text-sm rounded-[12px] gap-1.5',
  md: 'min-h-[44px] px-4 text-sm rounded-[12px] gap-2',
  lg: 'min-h-[48px] px-6 text-base rounded-full gap-2',
  icon: 'w-11 h-11 min-w-[44px] min-h-[44px] rounded-full p-0',
};

export function Button({
  variant = 'secondary',
  size = 'md',
  fullWidth = false,
  className = '',
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center whitespace-nowrap shrink-0 transition-all duration-150 ease-out active:scale-[0.97] disabled:opacity-50 disabled:pointer-events-none ${BUTTON_VARIANT_CLASSES[variant]} ${BUTTON_SIZE_CLASSES[size]} ${
        fullWidth ? 'w-full' : ''
      } ${className}`}
      {...props}
    />
  );
}

export type ChipTone = 'muted' | 'primary' | 'gold' | 'danger' | 'info';

interface ChipProps {
  children: ReactNode;
  tone?: ChipTone;
  active?: boolean;
  onClick?: () => void;
  className?: string;
  title?: string;
}

const CHIP_TONE_CLASSES: Record<ChipTone, string> = {
  muted: 'bg-[var(--bg-chip)] text-[var(--text-secondary)]',
  primary: 'bg-[var(--accent-primary-soft)] text-[var(--accent-primary)]',
  gold: 'bg-[var(--gold-soft)] text-[var(--gold)]',
  danger: 'bg-[var(--danger-soft)] text-[var(--danger)]',
  info: 'bg-[var(--info-soft)] text-[var(--info)]',
};

export function Chip({
  children,
  tone = 'muted',
  active = false,
  onClick,
  className = '',
  title,
}: ChipProps) {
  const toneClass = active
    ? 'bg-[var(--accent-primary-soft)] text-[var(--accent-primary)] font-semibold'
    : CHIP_TONE_CLASSES[tone];

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        title={title}
        className={`inline-flex items-center gap-1.5 min-h-[44px] lg:min-h-[34px] px-3.5 rounded-full text-xs font-medium whitespace-nowrap shrink-0 transition-all duration-150 ease-out active:scale-[0.97] hover:opacity-90 ${toneClass} ${className}`}
      >
        {children}
      </button>
    );
  }

  return (
    <span
      title={title}
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium whitespace-nowrap shrink-0 ${toneClass} ${className}`}
    >
      {children}
    </span>
  );
}

export type StatusDotVariant = 'online' | 'offline' | 'unread';

interface StatusDotProps {
  variant: StatusDotVariant;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  label?: string;
  ring?: boolean;
  className?: string;
}

const STATUS_DOT_COLORS: Record<StatusDotVariant, string> = {
  online: 'var(--status-online)',
  offline: 'var(--status-offline)',
  unread: 'var(--status-unread)',
};

const STATUS_DOT_DEFAULT_LABELS: Record<StatusDotVariant, string> = {
  online: 'متصل',
  offline: 'غير متصل',
  unread: 'تنبيه جديد',
};

const STATUS_DOT_SIZES: Record<NonNullable<StatusDotProps['size']>, string> = {
  xs: 'w-2 h-2',
  sm: 'w-2.5 h-2.5',
  md: 'w-3 h-3',
  lg: 'w-3.5 h-3.5',
};

export function StatusDot({
  variant,
  size = 'sm',
  label,
  ring = true,
  className = '',
}: StatusDotProps) {
  const accessibleLabel = label ?? STATUS_DOT_DEFAULT_LABELS[variant];
  return (
    <span
      role="status"
      aria-label={accessibleLabel}
      title={accessibleLabel}
      style={{ backgroundColor: STATUS_DOT_COLORS[variant] }}
      className={`inline-block shrink-0 rounded-full ${STATUS_DOT_SIZES[size]} ${
        ring ? 'ring-2 ring-[var(--bg-surface)]' : ''
      } ${className}`}
    />
  );
}

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  startSlot?: ReactNode;
  endSlot?: ReactNode;
  pill?: boolean;
}

export function Input({
  startSlot,
  endSlot,
  pill = false,
  className = '',
  ...props
}: InputProps) {
  const radiusClass = pill ? 'rounded-full' : 'rounded-[12px]';
  if (startSlot || endSlot) {
    return (
      <div
        className={`flex items-center gap-2 min-h-[44px] bg-[var(--bg-input)] border border-[var(--border-subtle)] focus-within:border-[var(--accent-primary)] focus-within:ring-2 focus-within:ring-[var(--accent-primary-soft)] transition-all duration-150 px-3 ${radiusClass}`}
      >
        {startSlot && <div className="shrink-0 flex items-center">{startSlot}</div>}
        <input
          className={`flex-1 min-w-0 min-h-[44px] bg-transparent text-base lg:text-sm text-[var(--text-primary)] placeholder:text-[var(--text-faint)] outline-none ${className}`}
          {...props}
        />
        {endSlot && <div className="shrink-0 flex items-center">{endSlot}</div>}
      </div>
    );
  }

  return (
    <input
      className={`w-full min-h-[44px] px-4 bg-[var(--bg-input)] border border-[var(--border-subtle)] text-base lg:text-sm text-[var(--text-primary)] placeholder:text-[var(--text-faint)] focus:border-[var(--accent-primary)] focus:outline-none transition-colors duration-150 ${radiusClass} ${className}`}
      {...props}
    />
  );
}

interface StatBlockProps {
  label: string;
  value: string | number;
  hint?: string;
  tone?: 'default' | 'accent' | 'warning' | 'danger' | 'info' | 'gold';
  align?: 'center' | 'start';
}

const STAT_TONE_CLASSES: Record<NonNullable<StatBlockProps['tone']>, string> = {
  default: 'text-[var(--text-primary)]',
  accent: 'text-[var(--accent-primary)]',
  warning: 'text-[var(--warning)]',
  danger: 'text-[var(--danger)]',
  info: 'text-[var(--info)]',
  gold: 'text-[var(--gold)]',
};

export function StatBlock({
  label,
  value,
  hint,
  tone = 'default',
  align = 'center',
}: StatBlockProps) {
  return (
    <div
      className={`min-w-0 flex flex-col gap-1 ${
        align === 'center' ? 'items-center text-center' : 'items-start text-start'
      }`}
    >
      <div
        className={`text-[28px] font-bold font-mono-nums tabular-nums leading-[1.2] ${STAT_TONE_CLASSES[tone]}`}
      >
        {value}
      </div>
      <div className="text-xs font-medium text-[var(--text-muted)] truncate max-w-full">
        {label}
      </div>
      {hint && (
        <div className="text-xs text-[var(--text-faint)] truncate max-w-full">
          {hint}
        </div>
      )}
    </div>
  );
}

/* ─── Existing Workspace Primitives (props unchanged) ─── */

interface StatTileProps {
  label: string;
  value: string | number;
  hint?: string;
  tone?: 'default' | 'accent' | 'warning' | 'danger' | 'info' | 'gold';
  icon?: LucideIcon;
}

export function StatTile({
  label,
  value,
  hint,
  tone = 'default',
  icon: Icon,
}: StatTileProps) {
  return (
    <div className="min-w-[146px] flex-1 clean-card rounded-[16px] p-4 space-y-2">
      <div className="flex items-center justify-between gap-2 text-xs font-medium text-[var(--text-muted)]">
        <span className="truncate">{label}</span>
        {Icon && (
          <Icon
            className={`w-4 h-4 shrink-0 ${STAT_TONE_CLASSES[tone]}`}
            strokeWidth={1.85}
          />
        )}
      </div>
      <div
        className={`text-[24px] sm:text-[28px] font-bold font-mono-nums tabular-nums leading-[1.2] ${STAT_TONE_CLASSES[tone]}`}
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
      className={`liquid-glass rounded-full p-1 flex items-center gap-2 ${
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
            className={`min-h-[44px] lg:min-h-[38px] px-4 py-2 rounded-full text-sm font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-all duration-150 ease-out active:scale-[0.97] ${
              scrollable ? '' : 'flex-1'
            } ${
              active
                ? 'btn-cta-solid'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
            }`}
          >
            {Icon && <Icon className="w-4 h-4 shrink-0" strokeWidth={1.85} />}
            <span>{opt.label}</span>
            {opt.badge !== undefined && opt.badge !== 0 && (
              <span
                className={`text-xs font-mono-nums tabular-nums px-1.5 py-0.5 rounded-full leading-none ${
                  active
                    ? 'bg-white/15 dark:bg-black/20'
                    : 'bg-[var(--status-unread)] text-white'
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
    <div className="clean-card border-dashed rounded-[16px] p-8 text-center flex flex-col items-center gap-3">
      <div className="w-11 h-11 rounded-[12px] bg-[var(--accent-primary-soft)] flex items-center justify-center text-[var(--accent-primary)]">
        <Icon className="w-5 h-5" strokeWidth={1.85} />
      </div>
      <div className="space-y-1 max-w-sm">
        <p className="text-base font-bold text-[var(--text-primary)]">{title}</p>
        {description && (
          <p className="text-sm text-[var(--text-muted)] leading-[1.6]">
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
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className="h-24 rounded-[16px] bg-[var(--bg-surface)] animate-skeleton"
          />
        ))}
      </div>
      <div className="h-64 rounded-[16px] bg-[var(--bg-surface)] animate-skeleton" />
    </div>
  );
}
