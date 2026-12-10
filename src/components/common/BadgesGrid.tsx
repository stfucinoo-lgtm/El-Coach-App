import {
  Award,
  Compass,
  Feather,
  Flame,
  Landmark,
  ShieldAlert,
  Target,
  Trophy,
} from 'lucide-react';
import type { BadgeId, MemberBadge } from '../../types/club';

const BADGE_ICONS: Record<BadgeId, typeof Trophy> = {
  golden_pen: Feather,
  veto_king: ShieldAlert,
  budget_captain: Landmark,
  league_leader: Trophy,
  oran_explorer: Compass,
  comms_spark: Flame,
  goal_driver: Target,
};

const TIER_STYLES: Record<
  MemberBadge['tier'],
  { border: string; iconBg: string; iconColor: string; accentText: string }
> = {
  gold: {
    border: 'border-amber-500/40 bg-amber-500/10',
    iconBg: 'bg-amber-500/15',
    iconColor: 'text-amber-700 dark:text-amber-400',
    accentText: 'text-amber-700 dark:text-amber-300',
  },
  emerald: {
    border: 'border-emerald-500/40 bg-emerald-500/10',
    iconBg: 'bg-emerald-500/15',
    iconColor: 'text-emerald-700 dark:text-emerald-400',
    accentText: 'text-emerald-700 dark:text-emerald-300',
  },
  sky: {
    border: 'border-sky-500/40 bg-sky-500/10',
    iconBg: 'bg-sky-500/15',
    iconColor: 'text-sky-700 dark:text-sky-400',
    accentText: 'text-sky-700 dark:text-sky-300',
  },
  amber: {
    border: 'border-amber-500/40 bg-amber-500/10',
    iconBg: 'bg-amber-500/15',
    iconColor: 'text-amber-700 dark:text-amber-400',
    accentText: 'text-amber-700 dark:text-amber-300',
  },
  violet: {
    border: 'border-indigo-500/40 bg-indigo-500/10',
    iconBg: 'bg-indigo-500/15',
    iconColor: 'text-indigo-700 dark:text-indigo-400',
    accentText: 'text-indigo-700 dark:text-indigo-300',
  },
};

interface BadgesGridProps {
  badges: MemberBadge[];
  compact?: boolean;
  variant?: 'grid' | 'horizontal';
}

export function BadgesGrid({
  badges,
  compact = false,
  variant = 'grid',
}: BadgesGridProps) {
  const earned = badges.filter((b) => b.earned);
  const sortedBadges = [...badges].sort((a, b) => Number(b.earned) - Number(a.earned));

  if (compact) {
    if (earned.length === 0) {
      return (
        <div className="text-[11px] text-[var(--text-faint)] flex items-center gap-1.5">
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
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-semibold ${tone.border} ${tone.accentText}`}
            >
              <Icon className={`w-3 h-3 shrink-0 ${tone.iconColor}`} />
              <span>{badge.title}</span>
            </span>
          );
        })}
      </div>
    );
  }

  if (variant === 'horizontal') {
    return (
      <div className="flex items-stretch gap-2.5 overflow-x-auto no-scrollbar pb-1">
        {sortedBadges.map((badge) => {
          const Icon = BADGE_ICONS[badge.id];
          const tone = TIER_STYLES[badge.tier];
          return (
            <div
              key={badge.id}
              className={`isolate min-w-[195px] shrink-0 rounded-2xl border p-3 flex items-center gap-2.5 transition-colors ${
                badge.earned
                  ? tone.border
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface-soft)]'
              }`}
            >
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                  badge.earned ? tone.iconBg : 'bg-[var(--bg-chip)]'
                }`}
              >
                <Icon
                  className={`w-4 h-4 ${
                    badge.earned ? tone.iconColor : 'text-[var(--text-faint)]'
                  }`}
                />
              </div>
              <div className="min-w-0 flex-1">
                <div
                  className={`text-xs font-bold whitespace-nowrap ${
                    badge.earned ? 'text-[var(--text-primary)]' : 'text-[var(--text-muted)]'
                  }`}
                >
                  {badge.title}
                </div>
                <div className="text-[10px] font-mono-nums text-[var(--text-faint)] whitespace-nowrap mt-0.5">
                  {badge.metricLabel}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
        <span>الأوسمة المكتسبة تلقائياً</span>
        <span dir="ltr" className="font-mono-nums text-[var(--accent-primary)] font-bold">
          {earned.length} / {badges.length}
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {badges.map((badge) => {
          const Icon = BADGE_ICONS[badge.id];
          const tone = TIER_STYLES[badge.tier];

          return (
            <div
              key={badge.id}
              className={`isolate rounded-2xl border p-3 flex items-start gap-3 ${
                badge.earned
                  ? tone.border
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface-soft)]'
              }`}
            >
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                  badge.earned ? tone.iconBg : 'bg-[var(--bg-chip)]'
                }`}
              >
                <Icon
                  className={`w-4 h-4 ${
                    badge.earned ? tone.iconColor : 'text-[var(--text-faint)]'
                  }`}
                />
              </div>
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="flex items-center justify-between gap-2">
                  <h4
                    className={`text-xs font-bold truncate ${
                      badge.earned ? 'text-[var(--text-primary)]' : 'text-[var(--text-muted)]'
                    }`}
                  >
                    {badge.title}
                  </h4>
                  <span
                    className={`text-[10px] font-semibold shrink-0 ${
                      badge.earned ? tone.accentText : 'text-[var(--text-faint)]'
                    }`}
                  >
                    {badge.earned ? 'مكتسب' : 'مقفل'}
                  </span>
                </div>
                <p className="text-[11px] text-[var(--text-muted)] leading-snug">
                  {badge.subtitle}
                </p>
                <div className="text-[11px] font-mono-nums text-[var(--text-secondary)] pt-0.5">
                  {badge.metricLabel}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
