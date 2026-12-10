import { useId } from 'react';
import type { Member } from '../../types/club';
import { MemberAvatar } from './MemberAvatar';

interface SparklineCurveProps {
  values: number[];
  color: string;
  height?: number;
  className?: string;
  caption?: string;
}

export function SparklineCurve({
  values,
  color,
  height = 42,
  className = '',
  caption,
}: SparklineCurveProps) {
  const gradId = useId();
  const safeValues =
    values.length >= 2
      ? values
      : values.length === 1
        ? [values[0], values[0]]
        : [0, 0];

  const min = Math.min(...safeValues);
  const max = Math.max(...safeValues);
  const span = max - min || 1;
  const width = 140;
  const padY = 5;
  const usableH = height - padY * 2;

  const points = safeValues.map((val, idx) => {
    const x =
      safeValues.length === 1 ? width : (idx / (safeValues.length - 1)) * width;
    const normY = max === min ? 0.5 : (val - min) / span;
    const y = padY + (1 - normY) * usableH;
    return { x, y };
  });

  const linePath = points
    .map((pt, i) => {
      if (i === 0) return `M ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`;
      const prev = points[i - 1];
      const cx = ((prev.x + pt.x) / 2).toFixed(1);
      return `C ${cx} ${prev.y.toFixed(1)}, ${cx} ${pt.y.toFixed(1)}, ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`;
    })
    .join(' ');

  const areaPath = `${linePath} L ${width} ${height} L 0 ${height} Z`;
  const lastPt = points[points.length - 1];
  const lastTopPct = (lastPt.y / height) * 100;

  return (
    <div className="space-y-1.5">
      <div
        dir="ltr"
        aria-hidden="true"
        className={`relative select-none ${className}`}
        style={{ height }}
      >
        <svg
          viewBox={`0 0 ${width} ${height}`}
          preserveAspectRatio="none"
          className="w-full h-full overflow-visible block"
        >
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity="0.24" />
              <stop offset="100%" stopColor={color} stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d={areaPath} fill={`url(#${gradId})`} />
          <path
            d={linePath}
            fill="none"
            stroke={color}
            strokeWidth="2.2"
            vectorEffect="non-scaling-stroke"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        <span
          className="absolute w-2 h-2 rounded-full -translate-x-1/2 -translate-y-1/2 shadow-sm"
          style={{
            left: '100%',
            top: `${lastTopPct}%`,
            backgroundColor: color,
            boxShadow: `0 0 8px ${color}88`,
          }}
        />
      </div>
      {caption && (
        <div className="flex items-center justify-between text-xs text-[var(--text-faint)] font-mono-nums">
          <span>{caption}</span>
          <span>
            {min.toLocaleString('en-US')} – {max.toLocaleString('en-US')}
          </span>
        </div>
      )}
    </div>
  );
}

interface SquadBarEntry {
  member: Member;
  value: number;
  unitLabel: string;
}

interface SquadComparisonBarsProps {
  entries: SquadBarEntry[];
}

export function SquadComparisonBars({ entries }: SquadComparisonBarsProps) {
  const maxVal = Math.max(1, ...entries.map((e) => e.value));

  return (
    <div className="grid grid-cols-3 gap-3 items-end pt-1">
      {entries.map(({ member, value, unitLabel }) => {
        const pct = value > 0 ? Math.max(18, Math.round((value / maxVal) * 100)) : 14;
        return (
          <div key={member.id} className="group flex flex-col items-center gap-2">
            <span className="text-xs font-bold font-mono-nums tabular-nums text-[var(--text-primary)]">
              {value.toLocaleString('en-US')} {unitLabel}
            </span>
            <div className="w-full max-w-[44px] h-20 rounded-full bg-[var(--bg-chip)] border border-[var(--border-subtle)] p-1 flex flex-col justify-end overflow-hidden transition-transform duration-200 group-hover:scale-[1.04]">
              <div
                className="w-full rounded-full transition-all duration-300"
                style={{
                  height: `${pct}%`,
                  backgroundColor: value > 0 ? member.accentColor : 'var(--border-strong)',
                }}
              />
            </div>
            <div className="flex items-center gap-1.5 min-w-0">
              <MemberAvatar
                name={member.name}
                avatarUrl={member.avatarUrl}
                accentColor={member.accentColor}
                size="sm"
                rounded="full"
              />
              <span className="text-xs font-semibold text-[var(--text-secondary)] truncate">
                {member.name.split(' ')[0]}
              </span>
            </div>
          </div>
        );
      })}
    </div>
  );
}

interface ActivityDotMatrixProps {
  activeCount: number;
  totalDots?: number;
  color?: string;
}

export function ActivityDotMatrix({
  activeCount,
  totalDots = 24,
  color = 'var(--accent-primary)',
}: ActivityDotMatrixProps) {
  const clampedActive = Math.max(0, Math.min(totalDots, activeCount));
  return (
    <div aria-hidden="true" className="grid grid-cols-8 gap-1.5">
      {Array.from({ length: totalDots }).map((_, idx) => {
        const lit = idx < clampedActive;
        const secondary = !lit && idx < clampedActive + 4 && activeCount > 0;
        return (
          <span
            key={idx}
            className="w-2 h-2 rounded-full transition-colors"
            style={{
              backgroundColor: lit
                ? color
                : secondary
                  ? 'var(--accent-primary-border)'
                  : 'var(--border-subtle)',
            }}
          />
        );
      })}
    </div>
  );
}
