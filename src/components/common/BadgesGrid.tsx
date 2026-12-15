import {
  Award,
  Check,
  Feather,
  Flame,
  Landmark,
  Lock,
  Pin,
  ShieldAlert,
  Target,
  Trophy,
} from 'lucide-react';
import type { ComponentType } from 'react';
import type { BadgeId, MemberBadge } from '../../types/club';

export function HorseIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M6.5 20c-.3-4.6.8-9.8 3.2-13.8L10.8 3l2.1 2c2.5.4 4.8 2 6.6 4.4.5.7.1 2-1.1 2.2l-3.4-.5c-1.3 1.5-1.1 4.5 2.4 8.9H6.5Z" />
      <path d="M9.7 8.4c-.9 2-1.1 4.4-.4 6.8" />
      <circle cx="14" cy="7.6" r="0.7" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function HeartDollarIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.85}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={className}
    >
      <path d="M12 20.6S4.2 15.6 3.2 9.9C2.5 6.4 5.2 3.8 8.3 3.8c1.7 0 3.1.9 3.7 2.1.6-1.2 2-2.1 3.7-2.1 3.1 0 5.8 2.6 5.1 6.1-1 5.7-8.8 10.7-8.8 10.7Z" />
      <path d="M12 8.1v7.8" />
      <path d="M14 9.7c0-.7-.9-1.2-2-1.2s-2 .5-2 1.2c0 .8.9 1.1 2 1.3 1.1.2 2 .6 2 1.4 0 .8-.9 1.3-2 1.3s-2-.5-2-1.2" />
    </svg>
  );
}

type BadgeIconComponent = ComponentType<{ className?: string }>;

export const BADGE_ICONS: Record<BadgeId, BadgeIconComponent> = {
  golden_pen: Feather,
  veto_king: ShieldAlert,
  budget_captain: Landmark,
  league_leader: Trophy,
  oudna_user: HorseIcon,
  comms_spark: Flame,
  goal_driver: Target,
  solidarity: HeartDollarIcon,
};

const TIER_STYLES: Record<
  MemberBadge['tier'],
  { border: string; iconBg: string; iconColor: string; accentText: string }
> = {
  gold: {
    border: 'border-[var(--gold-border)] bg-[var(--gold-soft)]',
    iconBg: 'bg-[var(--gold-soft)]',
    iconColor: 'text-[var(--gold)]',
    accentText: 'text-[var(--gold)]',
  },
  emerald: {
    border: 'border-[var(--success-border)] bg-[var(--success-soft)]',
    iconBg: 'bg-[var(--success-soft)]',
    iconColor: 'text-[var(--success)]',
    accentText: 'text-[var(--success)]',
  },
  sky: {
    border: 'border-[var(--info-border)] bg-[var(--info-soft)]',
    iconBg: 'bg-[var(--info-soft)]',
    iconColor: 'text-[var(--info)]',
    accentText: 'text-[var(--info)]',
  },
  amber: {
    border: 'border-[var(--warning-border)] bg-[var(--warning-soft)]',
    iconBg: 'bg-[var(--warning-soft)]',
    iconColor: 'text-[var(--warning)]',
    accentText: 'text-[var(--warning)]',
  },
  violet: {
    border: 'border-[var(--accent-primary-border)] bg-[var(--accent-primary-soft)]',
    iconBg: 'bg-[var(--accent-primary-soft)]',
    iconColor: 'text-[var(--accent-primary)]',
    accentText: 'text-[var(--accent-primary)]',
  },
};

export function PinnedBadgeFlair({
  badgeId,
  badges,
  size = 'xs',
}: {
  badgeId?: BadgeId | '';
  badges?: MemberBadge[];
  size?: 'xs' | 'sm';
}) {
  if (!badgeId || !badges?.length) return null;
  const badge = badges.find((b) => b.id === badgeId && b.earned);
  if (!badge) return null;
  const Icon = BADGE_ICONS[badge.id];
  const tone = TIER_STYLES[badge.tier];
  const sizeClass =
    size === 'sm'
      ? 'px-2.5 py-0.5 text-xs gap-1.5'
      : 'px-2 py-0.5 text-[11px] gap-1';

  return (
    <span
      title={`وسام مثبّت: ${badge.title}`}
      className={`inline-flex items-center rounded-full border font-semibold shrink-0 ${sizeClass} ${tone.border} ${tone.accentText}`}
    >
      <Icon className={`${size === 'sm' ? 'w-3.5 h-3.5' : 'w-3 h-3'} shrink-0 ${tone.iconColor}`} />
      <span className="truncate max-w-[120px]">{badge.title}</span>
    </span>
  );
}

interface BadgesGridProps {
  badges: MemberBadge[];
  compact?: boolean;
  variant?: 'grid' | 'profile';
  pinnedBadgeId?: BadgeId | '';
  onPinBadge?: (badgeId: BadgeId | '') => void;
  onShowAll?: () => void;
}

export function BadgesGrid({
  badges,
  compact = false,
  variant = 'grid',
  pinnedBadgeId = '',
  onPinBadge,
  onShowAll,
}: BadgesGridProps) {
  const earned = badges.filter((b) => b.earned);
  const locked = badges.filter((b) => !b.earned);

  if (compact) {
    if (earned.length === 0) {
      return (
        <div className="text-xs text-[var(--text-faint)] flex items-center gap-1.5">
          <Award className="w-3.5 h-3.5 text-[var(--text-faint)] shrink-0" />
          <span>لم تُفتح أوسمة بعد</span>
        </div>
      );
    }
    return (
      <div className="flex flex-wrap items-center gap-1.5">
        {earned.map((badge) => {
          const Icon = BADGE_ICONS[badge.id];
          const tone = TIER_STYLES[badge.tier];
          return (
            <span
              key={badge.id}
              title={badge.subtitle}
              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-xs font-semibold ${tone.border} ${tone.accentText}`}
            >
              <Icon className={`w-3.5 h-3.5 shrink-0 ${tone.iconColor}`} />
              <span>{badge.title}</span>
            </span>
          );
        })}
      </div>
    );
  }

  if (variant === 'profile') {
    return (
      <div className="space-y-4">
        {earned.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {earned.map((badge) => {
              const Icon = BADGE_ICONS[badge.id];
              const tone = TIER_STYLES[badge.tier];
              const isPinned = pinnedBadgeId === badge.id;
              return (
                <div
                  key={badge.id}
                  className={`rounded-2xl border px-3.5 py-3 flex items-center gap-3 transition-colors ${
                    isPinned
                      ? `${tone.border}`
                      : 'bg-[var(--bg-surface-soft)] border-[var(--border-subtle)]'
                  }`}
                >
                  <div
                    className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 border ${tone.border}`}
                  >
                    <Icon className={`w-4.5 h-4.5 ${tone.iconColor}`} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs sm:text-[13px] font-bold text-[var(--text-primary)] truncate">
                        {badge.title}
                      </span>
                      {onPinBadge ? (
                        <button
                          type="button"
                          onClick={() => onPinBadge(isPinned ? '' : badge.id)}
                          aria-pressed={isPinned}
                          aria-label={
                            isPinned
                              ? `إلغاء تثبيت وسام ${badge.title}`
                              : `تثبيت وسام ${badge.title} بجانب الاسم`
                          }
                          title={isPinned ? 'إلغاء التثبيت' : 'تثبيت بجانب الاسم'}
                          className={`min-h-[30px] px-2 rounded-full border text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 transition-colors ${
                            isPinned
                              ? 'bg-[var(--accent-primary)] border-[var(--accent-primary)] text-white'
                              : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          <Pin className="w-3 h-3" />
                          <span>{isPinned ? 'مثبّت' : 'تثبيت'}</span>
                        </button>
                      ) : (
                        <Check className={`w-3.5 h-3.5 shrink-0 ${tone.iconColor}`} />
                      )}
                    </div>
                    <div className="text-xs font-mono-nums text-[var(--text-muted)] truncate mt-0.5">
                      {badge.metricLabel}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="rounded-2xl bg-[var(--bg-surface-soft)] border border-[var(--border-subtle)] px-4 py-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-full bg-[var(--bg-chip)] flex items-center justify-center shrink-0">
                <Award className="w-4 h-4 text-[var(--text-muted)]" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold text-[var(--text-primary)]">
                  لا توجد أوسمة مكتسبة بعد
                </div>
                <p className="text-xs text-[var(--text-muted)] truncate">
                  شارك في المنشورات أو الدردشة أو الأهداف أو تقسيم الفواتير لفتح أول وسام
                </p>
              </div>
            </div>
          </div>
        )}

        {locked.length > 0 && (
          <div className="pt-1 border-t border-[var(--border-subtle)]">
            <div className="flex flex-wrap items-center gap-2 pt-2.5">
              <span className="text-xs font-medium text-[var(--text-faint)] pl-1">
                قيد التحدي:
              </span>
              {locked.map((badge) => {
                const Icon = BADGE_ICONS[badge.id];
                return (
                  <button
                    key={badge.id}
                    type="button"
                    onClick={onShowAll}
                    title={`${badge.subtitle} — ${badge.metricLabel}`}
                    className="inline-flex items-center gap-1.5 min-h-[32px] px-2.5 py-1 rounded-full bg-[var(--bg-surface-soft)] hover:bg-[var(--bg-hover)] text-xs text-[var(--text-muted)] transition-colors"
                  >
                    <Icon className="w-3.5 h-3.5 text-[var(--text-faint)] shrink-0" />
                    <span>{badge.title}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
        <span>التقدّم التلقائي للأوسمة</span>
        <span dir="ltr" className="font-mono-nums text-[var(--accent-primary)] font-bold">
          {earned.length} / {badges.length}
        </span>
      </div>

      {earned.length > 0 && (
        <div className="space-y-2.5">
          <h4 className="text-xs font-bold text-[var(--text-secondary)]">
            الأوسمة المكتسبة ({earned.length})
          </h4>
          <div className="space-y-2.5">
            {earned.map((badge) => {
              const Icon = BADGE_ICONS[badge.id];
              const tone = TIER_STYLES[badge.tier];
              const isPinned = pinnedBadgeId === badge.id;
              return (
                <div
                  key={badge.id}
                  className={`isolate rounded-2xl border p-3.5 flex items-start gap-3 ${tone.border}`}
                >
                  <div className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
                    <Icon className={`w-4.5 h-4.5 ${tone.iconColor}`} />
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <h5 className="text-xs sm:text-sm font-bold text-[var(--text-primary)] leading-snug">
                        {badge.title}
                      </h5>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {onPinBadge && (
                          <button
                            type="button"
                            onClick={() => onPinBadge(isPinned ? '' : badge.id)}
                            aria-pressed={isPinned}
                            aria-label={
                              isPinned
                                ? `إلغاء تثبيت وسام ${badge.title}`
                                : `تثبيت وسام ${badge.title} بجانب الاسم`
                            }
                            className={`min-h-[30px] px-2.5 rounded-full border text-[11px] font-semibold inline-flex items-center gap-1 transition-colors ${
                              isPinned
                                ? 'bg-[var(--accent-primary)] border-[var(--accent-primary)] text-white'
                                : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-[var(--accent-primary)]'
                            }`}
                          >
                            <Pin className="w-3 h-3" />
                            <span>{isPinned ? 'مثبّت بجانب الاسم' : 'تثبيت'}</span>
                          </button>
                        )}
                        <span
                          className={`inline-flex items-center gap-1 text-xs font-semibold shrink-0 ${tone.accentText}`}
                        >
                          <Check className="w-3 h-3" />
                          <span>مكتسب</span>
                        </span>
                      </div>
                    </div>
                    <p className="text-xs text-[var(--text-muted)] leading-snug">
                      {badge.subtitle}
                    </p>
                    <div className="text-xs font-mono-nums font-semibold text-[var(--text-secondary)]">
                      {badge.metricLabel}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {locked.length > 0 && (
        <div className="space-y-2">
          <h4 className="text-xs font-bold text-[var(--text-muted)]">
            أوسمة قيد التحدي ({locked.length})
          </h4>
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-soft)] divide-y divide-[var(--border-subtle)] overflow-hidden">
            {locked.map((badge) => {
              const Icon = BADGE_ICONS[badge.id];
              return (
                <div
                  key={badge.id}
                  className="px-3.5 py-3 flex items-center gap-3"
                >
                  <div className="w-9 h-9 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex items-center justify-center shrink-0">
                    <Icon className="w-4 h-4 text-[var(--text-muted)]" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[var(--text-primary)] truncate">
                        {badge.title}
                      </span>
                      <span className="inline-flex items-center gap-1 text-xs text-[var(--text-faint)] shrink-0">
                        <Lock className="w-3 h-3" />
                        <span>مقفل</span>
                      </span>
                    </div>
                    <p className="text-xs text-[var(--text-muted)] leading-snug mt-0.5">
                      {badge.subtitle}
                    </p>
                    <div className="text-xs font-mono-nums text-[var(--text-faint)] mt-0.5">
                      {badge.metricLabel}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
