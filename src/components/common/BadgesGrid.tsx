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
    border: 'border-[#E5A93C]/50 bg-[#E5A93C]/8',
    iconBg: 'bg-[#E5A93C]/15',
    iconColor: 'text-[#E5A93C]',
    accentText: 'text-[#E5A93C]',
  },
  emerald: {
    border: 'border-emerald-500/40 bg-emerald-500/8',
    iconBg: 'bg-emerald-500/15',
    iconColor: 'text-emerald-400',
    accentText: 'text-emerald-300',
  },
  sky: {
    border: 'border-sky-500/40 bg-sky-500/8',
    iconBg: 'bg-sky-500/15',
    iconColor: 'text-sky-400',
    accentText: 'text-sky-300',
  },
  amber: {
    border: 'border-amber-500/40 bg-amber-500/8',
    iconBg: 'bg-amber-500/15',
    iconColor: 'text-amber-400',
    accentText: 'text-amber-300',
  },
  violet: {
    border: 'border-violet-500/40 bg-violet-500/8',
    iconBg: 'bg-violet-500/15',
    iconColor: 'text-violet-400',
    accentText: 'text-violet-300',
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
        <div className="text-[11px] text-[#64748B] flex items-center gap-1.5">
          <Award className="w-3.5 h-3.5 text-[#64748B] shrink-0" />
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
              className={`isolate min-w-[195px] shrink-0 rounded-2xl border p-3 flex items-center gap-2.5 ${
                badge.earned
                  ? tone.border
                  : 'border-white/10 bg-[#0D121D]'
              }`}
            >
              <div
                className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                  badge.earned ? tone.iconBg : 'bg-[#161E2E]'
                }`}
              >
                <Icon
                  className={`w-4 h-4 ${
                    badge.earned ? tone.iconColor : 'text-[#64748B]'
                  }`}
                />
              </div>
              <div className="min-w-0 flex-1">
                <div
                  className={`text-xs font-bold whitespace-nowrap ${
                    badge.earned ? 'text-[#EDF1F7]' : 'text-[#94A3B8]'
                  }`}
                >
                  {badge.title}
                </div>
                <div className="text-[10px] font-mono-nums text-[#64748B] whitespace-nowrap mt-0.5">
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
      <div className="flex items-center justify-between text-xs text-[#94A3B8]">
        <span>الأوسمة المكتسبة تلقائياً</span>
        <span dir="ltr" className="font-mono-nums text-[#E5A93C] font-bold">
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
              className={`isolate rounded-xl border p-3 flex items-start gap-3 ${
                badge.earned
                  ? tone.border
                  : 'border-[#242D3F] bg-[#0B0E14]'
              }`}
            >
              <div
                className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                  badge.earned ? tone.iconBg : 'bg-[#131822]'
                }`}
              >
                <Icon
                  className={`w-4 h-4 ${
                    badge.earned ? tone.iconColor : 'text-[#64748B]'
                  }`}
                />
              </div>
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="flex items-center justify-between gap-2">
                  <h4
                    className={`text-xs font-bold truncate ${
                      badge.earned ? 'text-[#EDF1F7]' : 'text-[#94A3B8]'
                    }`}
                  >
                    {badge.title}
                  </h4>
                  <span
                    className={`text-[10px] font-semibold shrink-0 ${
                      badge.earned ? tone.accentText : 'text-[#64748B]'
                    }`}
                  >
                    {badge.earned ? 'مكتسب' : 'مقفل'}
                  </span>
                </div>
                <p className="text-[11px] text-[#94A3B8] leading-snug">
                  {badge.subtitle}
                </p>
                <div className="text-[11px] font-mono-nums text-[#CBD5E1] pt-0.5">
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
