import { useEffect, useState } from 'react';
import { Feather } from 'lucide-react';
import { PRESENCE_META } from '../../data/seedData';
import type { PresenceCode } from '../../types/club';

interface MemberAvatarProps {
  name: string;
  avatarUrl: string;
  accentColor?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  rounded?: 'xl' | 'full';
  hasGoldenPen?: boolean;
  presence?: PresenceCode;
  online?: boolean;
}

export function MemberAvatar({
  name,
  avatarUrl,
  accentColor = '#047857',
  size = 'md',
  rounded = 'full',
  hasGoldenPen = false,
  presence,
  online,
}: MemberAvatarProps) {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [avatarUrl]);

  const dims =
    size === 'xs'
      ? 'w-6 h-6 text-[11px]'
      : size === 'sm'
        ? 'w-9 h-9 text-xs'
        : size === 'lg'
          ? 'w-14 h-14 text-base'
          : 'w-12 h-12 text-sm';

  const dotDims =
    size === 'xs'
      ? 'w-2 h-2 -bottom-0.5 -right-0.5'
      : size === 'sm'
        ? 'w-2.5 h-2.5 -bottom-0.5 -right-0.5'
        : size === 'lg'
          ? 'w-3.5 h-3.5 bottom-0 right-0'
          : 'w-3 h-3 bottom-0 right-0';

  const radiusClass = rounded === 'full' ? 'rounded-full' : 'rounded-[12px]';

  const initials = name.trim().slice(0, 2);
  const presenceMeta = presence ? PRESENCE_META[presence] : null;
  const showDot = online !== undefined || Boolean(presenceMeta);
  const dotColor =
    online !== undefined
      ? online
        ? '#10B981'
        : '#64748B'
      : presenceMeta?.dotColor ?? '#64748B';
  const dotLabel =
    online !== undefined
      ? online
        ? `متصل الآن${presenceMeta ? ` · ${presenceMeta.label}` : ''}`
        : `غير متصل${presenceMeta ? ` · ${presenceMeta.label}` : ''}`
      : presenceMeta?.label ?? '';

  return (
    <div className="relative shrink-0 inline-flex">
      <div
        className={`${dims} ${radiusClass} overflow-hidden bg-[var(--bg-chip)] border border-[var(--border-subtle)] flex items-center justify-center font-display font-bold text-[var(--text-primary)]`}
        style={{ boxShadow: `inset 0 0 0 1px ${accentColor}38` }}
      >
        {!imgError && avatarUrl ? (
          <img
            src={avatarUrl}
            alt={name}
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="w-full h-full object-cover"
          />
        ) : (
          <span>{initials}</span>
        )}
      </div>

      {showDot && (
        <span
          title={dotLabel}
          aria-label={dotLabel}
          className={`absolute ${dotDims} rounded-full border-2 border-[var(--bg-surface)] shadow-xs`}
          style={{ backgroundColor: dotColor }}
        />
      )}

      {hasGoldenPen && (
        <span
          title="حامل القلم الذهبي هذا الشهر"
          aria-label="حامل القلم الذهبي"
          className="absolute -bottom-1 -left-1 w-5 h-5 rounded-md bg-[var(--gold)] text-white dark:text-slate-950 flex items-center justify-center border border-[var(--bg-surface)] shadow-sm"
        >
          <Feather className="w-3 h-3" strokeWidth={2.4} />
        </span>
      )}
    </div>
  );
}
