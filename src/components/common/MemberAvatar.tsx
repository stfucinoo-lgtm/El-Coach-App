import { useEffect, useState } from 'react';
import { Feather } from 'lucide-react';

interface MemberAvatarProps {
  name: string;
  avatarUrl: string;
  accentColor?: string;
  size?: 'sm' | 'md' | 'lg';
  rounded?: 'xl' | 'full';
  hasGoldenPen?: boolean;
}

export function MemberAvatar({
  name,
  avatarUrl,
  accentColor = '#E5A93C',
  size = 'md',
  rounded = 'xl',
  hasGoldenPen = false,
}: MemberAvatarProps) {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [avatarUrl]);

  const dims =
    size === 'sm'
      ? 'w-8 h-8 text-xs'
      : size === 'lg'
        ? 'w-14 h-14 text-base'
        : 'w-11 h-11 text-sm';

  const radiusClass = rounded === 'full' ? 'rounded-full' : 'rounded-xl';

  const initials = name.trim().slice(0, 2);

  return (
    <div className="relative shrink-0">
      <div
        className={`${dims} ${radiusClass} overflow-hidden bg-[#1A2130] border border-[#2B3548] flex items-center justify-center font-display font-bold text-[#EDF1F7]`}
        style={{ boxShadow: `inset 0 0 0 1px ${accentColor}33` }}
      >
        {!imgError && avatarUrl ? (
          <img
            src={avatarUrl}
            alt={name}
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="w-full h-full object-cover"
          />
        ) : (
          <span>{initials}</span>
        )}
      </div>

      {hasGoldenPen && (
        <span
          title="حامل القلم الذهبي هذا الشهر"
          aria-label="حامل القلم الذهبي"
          className="absolute -bottom-1 -left-1 w-5 h-5 rounded-md bg-[#E5A93C] text-[#0B0E14] flex items-center justify-center border border-[#0B0E14]"
        >
          <Feather className="w-3 h-3" strokeWidth={2.4} />
        </span>
      )}
    </div>
  );
}
