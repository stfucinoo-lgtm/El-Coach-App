import {
  Award,
  Check,
  Compass,
  Feather,
  Flame,
  Landmark,
  Lock,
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
    border: 'border-[var(--info-border)] bg-[var(--info-soft)]',
    iconBg: 'bg-[var(--info-soft)]',
    iconColor: 'text-[var(--info)]',
    accentText: 'text-[var(--info)]',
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

  if (variant === 'horizontal') {
    return (
      <div className="flex items-stretch gap-2.5 overflow-x-auto no-scrollbar pb-1">
        {sortedBadges.map((badge) => {
          const Icon = BADGE_ICONS[badge.id];
          const tone = TIER_STYLES[badge.tier];
          return (
            <div
              key={badge.id}
              className={`isolate min-w-[210px] shrink-0 rounded-[16px] border p-3 flex items-center gap-3 transition-colors ${
                badge.earned
                  ? tone.border
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface-soft)]'
              }`}
            >
              <div
                className={`w-9 h-9 rounded-[12px] flex items-center justify-center shrink-0 ${
                  badge.earned ? tone.iconBg : 'bg-[var(--bg-chip)]'
                }`}
              >
                {badge.earned ? (
                  <Icon className={`w-4 h-4 ${tone.iconColor}`} />
                ) : (
                  <Lock className="w-4 h-4 text-[var(--text-faint)]" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div
                  className={`text-xs font-bold whitespace-nowrap truncate ${
                    badge.earned ? 'text-[var(--text-primary)]' : 'text-[var(--text-muted)]'
                  }`}
                >
                  {badge.title}
                </div>
                <div className="text-xs font-mono-nums text-[var(--text-faint)] whitespace-nowrap mt-0.5">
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

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
        {badges.map((badge) => {
          const Icon = BADGE_ICONS[badge.id];
          const tone = TIER_STYLES[badge.tier];

          return (
            <div
              key={badge.id}
              className={`isolate rounded-[16px] border p-3 flex items-start gap-3 ${
                badge.earned
                  ? tone.border
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface-soft)]'
              }`}
            >
              <div
                className={`w-9 h-9 rounded-[12px] flex items-center justify-center shrink-0 ${
                  badge.earned ? tone.iconBg : 'bg-[var(--bg-chip)]'
                }`}
              >
                <Icon
                  className={`w-4 h-4 ${
                    badge.earned ? tone.iconColor : 'text-[var(--text-faint)]'
                  }`}
                />
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <h4
                    className={`text-xs font-bold truncate ${
                      badge.earned ? 'text-[var(--text-primary)]' : 'text-[var(--text-muted)]'
                    }`}
                  >
                    {badge.title}
                  </h4>
                  <span
                    className={`inline-flex items-center gap-1 text-xs font-semibold shrink-0 ${
                      badge.earned ? tone.accentText : 'text-[var(--text-faint)]'
                    }`}
                  >
                    {badge.earned ? (
                      <>
                        <Check className="w-3 h-3" />
                        <span>مكتسب</span>
                      </>
                    ) : (
                      <>
                        <Lock className="w-3 h-3" />
                        <span>مقفل</span>
                      </>
                    )}
                  </span>
                </div>
                <p className="text-xs text-[var(--text-muted)] leading-snug">
                  {badge.subtitle}
                </p>
                <div className="text-xs font-mono-nums text-[var(--text-secondary)]">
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
