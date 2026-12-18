import { useEffect, useState } from 'react';
import { Feather } from 'lucide-react';
import { PRESENCE_META } from '../../data/seedData';
import type { PresenceCode } from '../../types/club';
import { StatusDot } from '../ui/StudioPrimitives';

interface MemberAvatarProps {
  name: string;
  avatarUrl: string;
  accentColor?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'home' | 'xl';
  rounded?: 'xl' | 'full';
  hasGoldenPen?: boolean;
  presence?: PresenceCode;
  online?: boolean;
  showRing?: boolean;
  dotRingClassName?: string;
}

export function MemberAvatar({
  name,
  avatarUrl,
  accentColor = 'var(--accent-primary)',
  size = 'md',
  rounded = 'full',
  hasGoldenPen = false,
  presence,
  online,
  showRing = true,
  dotRingClassName,
}: MemberAvatarProps) {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [avatarUrl]);

  const dims =
    size === 'xs'
      ? 'w-7 h-7 text-xs'
      : size === 'sm'
        ? 'w-9 h-9 text-xs'
        : size === 'lg'
          ? 'w-14 h-14 text-base'
          : size === 'home'
            ? 'w-[92px] h-[92px] max-[375px]:w-[78px] max-[375px]:h-[78px] text-2xl'
            : size === 'xl'
              ? 'w-24 h-24 text-2xl'
              : 'w-12 h-12 text-sm';

  const dotPos =
    size === 'xs'
      ? '-bottom-0.5 -end-0.5'
      : size === 'sm'
        ? '-bottom-0.5 -end-0.5'
        : size === 'home'
          ? 'bottom-0.5 end-0.5'
          : size === 'xl'
            ? 'bottom-1 end-1'
            : 'bottom-0 end-0';

  const dotSize: 'xs' | 'sm' | 'md' | 'lg' =
    size === 'xs'
      ? 'xs'
      : size === 'sm'
        ? 'sm'
        : size === 'lg' || size === 'home' || size === 'xl'
          ? 'lg'
          : 'md';

  const dotLegacyDims =
    size === 'xs'
      ? 'w-2 h-2'
      : size === 'sm'
        ? 'w-2.5 h-2.5'
        : size === 'lg' || size === 'home' || size === 'xl'
          ? 'w-3.5 h-3.5'
          : 'w-3 h-3';

  const radiusClass = rounded === 'full' ? 'rounded-full' : 'rounded-[12px]';

  const initials = name.trim().slice(0, 2);
  const presenceMeta = presence ? PRESENCE_META[presence] : null;
  const dotLabel =
    online !== undefined
      ? online
        ? `متصل الآن${presenceMeta ? ` · ${presenceMeta.label}` : ''}`
        : `غير متصل${presenceMeta ? ` · ${presenceMeta.label}` : ''}`
      : presenceMeta?.label ?? '';

  return (
    <div className="relative shrink-0 inline-flex">
      <div
        className={`${dims} ${radiusClass} overflow-hidden bg-[var(--bg-chip)] flex items-center justify-center font-display font-bold text-[var(--text-primary)]`}
        style={
          showRing
            ? {
                boxShadow: accentColor
                  ? `0 0 0 1.5px ${accentColor}55`
                  : '0 0 0 1px var(--border-subtle)',
              }
            : undefined
        }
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

      {online !== undefined ? (
        <span className={`absolute ${dotPos} flex`}>
          <StatusDot
            variant={online ? 'online' : 'offline'}
            size={dotSize}
            label={dotLabel}
            ring={!dotRingClassName}
            className={dotRingClassName}
          />
        </span>
      ) : presenceMeta ? (
        <span
          role="status"
          title={dotLabel}
          aria-label={dotLabel}
          className={`absolute ${dotPos} ${dotLegacyDims} rounded-full ring-2 ring-[var(--bg-surface)]`}
          style={{
            backgroundColor:
              presence === 'available'
                ? 'var(--status-online)'
                : presenceMeta.dotColor,
          }}
        />
      ) : null}

      {hasGoldenPen && (
        <span
          title="حامل القلم الذهبي هذا الشهر"
          aria-label="حامل القلم الذهبي"
          className="absolute -bottom-1 -start-1 w-5 h-5 rounded-full bg-[var(--gold)] text-[#04130D] flex items-center justify-center ring-2 ring-[var(--bg-surface)]"
        >
          <Feather className="w-3 h-3" strokeWidth={2.2} />
        </span>
      )}
    </div>
  );
}
