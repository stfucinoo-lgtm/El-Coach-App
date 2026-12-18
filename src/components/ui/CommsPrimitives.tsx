import { useEffect, useRef, useState } from 'react';
import type { ComponentType, ReactNode } from 'react';
import { MicOff, Pin, X } from 'lucide-react';

type IconComponent = ComponentType<{ className?: string; strokeWidth?: number }>;

/* -------------------------------------------------------------------------- */
/* 1. RoundIconButton (44px+ accessible circular call/story action control)   */
/* -------------------------------------------------------------------------- */

export interface RoundIconButtonProps {
  icon: IconComponent;
  label: string;
  onClick?: () => void;
  variant?: 'default' | 'active' | 'off' | 'primary' | 'danger' | 'ghost';
  size?: 'sm' | 'md' | 'lg' | 'xl';
  active?: boolean;
  disabled?: boolean;
  showLabel?: boolean;
  type?: 'button' | 'submit';
  className?: string;
}

export function RoundIconButton({
  icon: Icon,
  label,
  onClick,
  variant = 'default',
  size = 'md',
  active,
  disabled = false,
  showLabel = false,
  type = 'button',
  className = '',
}: RoundIconButtonProps) {
  const [tooltipVisible, setTooltipVisible] = useState(false);
  const pressTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (pressTimerRef.current !== null) {
        window.clearTimeout(pressTimerRef.current);
      }
    };
  }, []);

  const dims =
    size === 'sm'
      ? 'w-11 h-11'
      : size === 'lg'
        ? 'w-16 h-16'
        : size === 'xl'
          ? 'w-[72px] h-[72px]'
          : 'w-14 h-14';

  const iconDims =
    size === 'sm'
      ? 'w-5 h-5'
      : size === 'lg' || size === 'xl'
        ? 'w-7 h-7'
        : 'w-6 h-6';

  const toneClass =
    variant === 'danger'
      ? 'bg-[var(--call-end-bg)] hover:bg-[var(--call-end-hover)] text-white border border-transparent'
      : variant === 'primary'
        ? 'bg-[var(--accent-primary)] hover:bg-[var(--accent-primary-hover)] text-[var(--accent-ink)] border border-transparent'
        : variant === 'active'
          ? 'bg-white text-[var(--call-stage)] border border-white hover:opacity-90'
          : variant === 'off'
            ? 'bg-[var(--danger-soft)] text-[var(--danger)] border border-[var(--danger-border)] hover:bg-[var(--danger)] hover:text-white'
            : variant === 'ghost'
              ? 'bg-transparent hover:bg-white/10 text-white border border-transparent'
              : 'bg-[var(--call-control-bg)] hover:bg-[var(--call-control-bg-hover)] text-white border border-[var(--call-control-border)]';

  const clearTimer = () => {
    if (pressTimerRef.current !== null) {
      window.clearTimeout(pressTimerRef.current);
      pressTimerRef.current = null;
    }
  };

  return (
    <div className="relative inline-flex flex-col items-center gap-1.5">
      {tooltipVisible && !showLabel && (
        <span
          role="tooltip"
          className="pointer-events-none absolute -top-9 start-1/2 -translate-x-1/2 rtl:translate-x-1/2 whitespace-nowrap rounded-full bg-[var(--call-tile-bg)] border border-white/15 px-2.5 py-1 text-xs font-medium text-white shadow-lg z-30"
        >
          {label}
        </span>
      )}

      <button
        type={type}
        onClick={onClick}
        disabled={disabled}
        aria-label={label}
        aria-pressed={active}
        title={label}
        onPointerDown={() => {
          clearTimer();
          pressTimerRef.current = window.setTimeout(() => {
            setTooltipVisible(true);
          }, 380);
        }}
        onPointerUp={() => {
          clearTimer();
          window.setTimeout(() => setTooltipVisible(false), 900);
        }}
        onPointerLeave={() => {
          clearTimer();
          setTooltipVisible(false);
        }}
        onPointerCancel={() => {
          clearTimer();
          setTooltipVisible(false);
        }}
        onFocus={() => setTooltipVisible(true)}
        onBlur={() => setTooltipVisible(false)}
        className={`${dims} rounded-full backdrop-blur-md flex items-center justify-center shrink-0 transition-all duration-150 ease-out active:scale-[0.97] disabled:opacity-45 disabled:pointer-events-none ${toneClass} ${className}`}
      >
        <Icon className={iconDims} strokeWidth={1.9} />
      </button>

      {showLabel && (
        <span className="text-xs font-medium text-white/85 whitespace-nowrap leading-none">
          {label}
        </span>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 2. StatusRing (presence/speaking ring wrapper for avatars in call UI)      */
/* -------------------------------------------------------------------------- */

export interface StatusRingProps {
  online?: boolean;
  speaking?: boolean;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
  children: ReactNode;
}

export function StatusRing({
  online = false,
  speaking = false,
  size = 'md',
  className = '',
  children,
}: StatusRingProps) {
  const padClass = size === 'sm' ? 'p-[2px]' : size === 'xl' ? 'p-1' : 'p-[3px]';
  const ringClass = speaking
    ? 'ring-2 ring-[var(--call-speaking)] animate-speaking-ring'
    : online
      ? 'ring-2 ring-[var(--status-online)]'
      : 'ring-1 ring-[var(--border-strong)] opacity-80';

  return (
    <div
      className={`relative inline-flex rounded-full ${padClass} ${ringClass} transition-all duration-200 ease-out ${className}`}
    >
      {children}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 3. StoryRing (emerald->gold unseen ring, muted seen ring, upload progress) */
/* -------------------------------------------------------------------------- */

export interface StoryRingProps {
  state: 'unseen' | 'seen' | 'none';
  uploadingProgress?: number;
  badge?: ReactNode;
  size?: 'md' | 'lg';
  className?: string;
  children: ReactNode;
}

export function StoryRing({
  state,
  uploadingProgress,
  badge,
  size = 'lg',
  className = '',
  children,
}: StoryRingProps) {
  const ringSize = size === 'md' ? 60 : 72;
  const strokeWidth = 2.75;
  const radius = (ringSize - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped =
    typeof uploadingProgress === 'number'
      ? Math.max(0, Math.min(100, uploadingProgress))
      : undefined;
  const dashOffset =
    clamped !== undefined
      ? circumference - (clamped / 100) * circumference
      : circumference;

  const wrapperDims = size === 'md' ? 'w-[60px] h-[60px]' : 'w-[72px] h-[72px]';
  const ringBg =
    state === 'unseen'
      ? { background: 'var(--story-ring-gradient)' }
      : state === 'seen'
        ? { background: 'var(--story-ring-seen)' }
        : { background: 'transparent' };

  return (
    <div
      className={`relative inline-flex items-center justify-center shrink-0 rounded-full ${wrapperDims} ${className}`}
    >
      {clamped !== undefined ? (
        <svg
          aria-hidden="true"
          width={ringSize}
          height={ringSize}
          viewBox={`0 0 ${ringSize} ${ringSize}`}
          className="absolute inset-0 -rotate-90 pointer-events-none"
        >
          <circle
            cx={ringSize / 2}
            cy={ringSize / 2}
            r={radius}
            fill="none"
            stroke="var(--border-strong)"
            strokeWidth={strokeWidth}
          />
          <circle
            cx={ringSize / 2}
            cy={ringSize / 2}
            r={radius}
            fill="none"
            stroke="var(--accent-primary)"
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            className="transition-all duration-200 ease-out"
          />
        </svg>
      ) : (
        <div
          aria-hidden="true"
          className="absolute inset-0 rounded-full p-[2.5px] pointer-events-none"
          style={ringBg}
        >
          <div className="w-full h-full rounded-full bg-[var(--bg-canvas)]" />
        </div>
      )}

      <div className="relative z-10 p-[5px] w-full h-full flex items-center justify-center">
        {children}
      </div>

      {badge && (
        <div className="absolute bottom-0 end-0 z-20">{badge}</div>
      )}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 4. ParticipantTile (rounded 20px video/avatar tile with tap-to-pin)        */
/* -------------------------------------------------------------------------- */

export interface ParticipantTileProps {
  name: string;
  subtitle?: string;
  avatarUrl?: string;
  accentColor?: string;
  muted?: boolean;
  speaking?: boolean;
  cameraOff?: boolean;
  pinned?: boolean;
  compact?: boolean;
  videoContent?: ReactNode;
  statusBadge?: ReactNode;
  onClick?: () => void;
  ariaLabel?: string;
  className?: string;
}

export function ParticipantTile({
  name,
  subtitle,
  avatarUrl,
  accentColor = 'var(--accent-primary)',
  muted = false,
  speaking = false,
  cameraOff = true,
  pinned = false,
  compact = false,
  videoContent,
  statusBadge,
  onClick,
  ariaLabel,
  className = '',
}: ParticipantTileProps) {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [avatarUrl]);

  const initials = name.trim().slice(0, 2);

  const innerContent = (
    <>
      {!cameraOff && videoContent ? (
        <div className="absolute inset-0">{videoContent}</div>
      ) : (
        <div
          className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-3"
          style={{
            background: `radial-gradient(circle at 50% 42%, ${accentColor}26 0%, var(--call-tile-bg) 70%)`,
          }}
        >
          <StatusRing speaking={speaking} online={!speaking && !cameraOff} size={compact ? 'sm' : 'lg'}>
            <div
              className={`${
                compact ? 'w-11 h-11 text-sm' : 'w-20 h-20 sm:w-24 sm:h-24 text-2xl'
              } rounded-full overflow-hidden bg-[var(--call-tile-soft)] flex items-center justify-center font-display font-bold text-white`}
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
          </StatusRing>
          {subtitle && !compact && (
            <span className="text-xs font-medium text-white/75 truncate max-w-full">
              {subtitle}
            </span>
          )}
        </div>
      )}

      {/* Subtle top-corner status/pin indicator */}
      {(statusBadge || pinned) && (
        <div className="absolute top-2.5 inset-x-2.5 flex items-center justify-between gap-2 pointer-events-none z-10">
          <div>{statusBadge}</div>
          {pinned && (
            <span className="w-7 h-7 rounded-full bg-black/55 backdrop-blur-md text-[var(--accent-primary)] flex items-center justify-center">
              <Pin className="w-3.5 h-3.5" strokeWidth={2} />
            </span>
          )}
        </div>
      )}

      {/* Bottom dark gradient scrim + name label + muted mic icon */}
      <div
        className={`absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/35 to-transparent flex items-center justify-between gap-2 z-10 pointer-events-none ${
          compact ? 'px-2.5 py-2' : 'px-3.5 py-3'
        }`}
      >
        <span
          className={`${
            compact ? 'text-xs' : 'text-sm'
          } font-semibold text-white truncate drop-shadow`}
        >
          {name}
        </span>

        {muted && (
          <span
            aria-label="الميكروفون مكتوم"
            className={`${
              compact ? 'w-6 h-6' : 'w-7 h-7'
            } rounded-full bg-[var(--danger)]/90 text-white flex items-center justify-center shrink-0`}
          >
            <MicOff className={compact ? 'w-3 h-3' : 'w-3.5 h-3.5'} strokeWidth={2.2} />
          </span>
        )}
      </div>
    </>
  );

  const baseClass = `relative overflow-hidden rounded-[20px] bg-[var(--call-tile-bg)] transition-all duration-200 ease-out ${
    speaking
      ? 'ring-2 ring-[var(--call-speaking)]'
      : pinned
        ? 'ring-2 ring-[var(--accent-primary)]/80'
        : 'ring-1 ring-white/10'
  } ${className}`;

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label={ariaLabel ?? name}
        aria-pressed={pinned}
        className={`${baseClass} w-full text-start active:scale-[0.985] cursor-pointer`}
      >
        {innerContent}
      </button>
    );
  }

  return <div className={baseClass}>{innerContent}</div>;
}

/* -------------------------------------------------------------------------- */
/* 5. ProgressSegments (RTL-filling segmented story progress bars)            */
/* -------------------------------------------------------------------------- */

export interface ProgressSegmentsProps {
  count: number;
  activeIndex: number;
  progress: number;
  onSelect?: (index: number) => void;
  className?: string;
}

export function ProgressSegments({
  count,
  activeIndex,
  progress,
  onSelect,
  className = '',
}: ProgressSegmentsProps) {
  const safeCount = Math.max(1, count);
  const clamped = Math.max(0, Math.min(1, progress));

  return (
    <div
      role="tablist"
      aria-label="مقاطع اللحظة"
      className={`flex items-center gap-1.5 w-full ${className}`}
    >
      {Array.from({ length: safeCount }).map((_, idx) => {
        const fillPercent =
          idx < activeIndex ? 100 : idx === activeIndex ? clamped * 100 : 0;

        if (onSelect) {
          return (
            <button
              key={idx}
              type="button"
              role="tab"
              aria-selected={idx === activeIndex}
              aria-label={`اللحظة ${idx + 1} من ${safeCount}`}
              onClick={() => onSelect(idx)}
              className="flex-1 py-2 flex items-center cursor-pointer"
            >
              <span className="relative block h-[3px] w-full rounded-full bg-white/25 overflow-hidden">
                <span
                  className="absolute inset-y-0 start-0 rounded-full bg-white transition-[width] duration-100 ease-linear"
                  style={{ width: `${fillPercent}%` }}
                />
              </span>
            </button>
          );
        }

        return (
          <div
            key={idx}
            className="relative flex-1 h-[3px] rounded-full bg-white/25 overflow-hidden"
          >
            <div
              className="absolute inset-y-0 start-0 rounded-full bg-white transition-[width] duration-100 ease-linear"
              style={{ width: `${fillPercent}%` }}
            />
          </div>
        );
      })}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 6. Sheet (accessible full-screen or bottom sheet overlay with safe areas)  */
/* -------------------------------------------------------------------------- */

export interface SheetProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  ariaLabel?: string;
  fullScreen?: boolean;
  darkStage?: boolean;
  footer?: ReactNode;
  children: ReactNode;
}

export function Sheet({
  open,
  onClose,
  title,
  subtitle,
  ariaLabel,
  fullScreen = false,
  darkStage = false,
  footer,
  children,
}: SheetProps) {
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={ariaLabel ?? title}
      className={`fixed inset-0 z-50 flex flex-col justify-end sm:items-center sm:justify-center ${
        fullScreen ? 'bg-[var(--call-stage)]' : 'bg-black/65 backdrop-blur-sm sm:p-4'
      }`}
    >
      {!fullScreen && (
        <div
          aria-hidden="true"
          onClick={onClose}
          className="absolute inset-0"
        />
      )}

      <div
        className={`animate-sheet-up relative z-10 flex flex-col w-full overflow-hidden ${
          fullScreen
            ? 'h-[100dvh] rounded-none'
            : 'max-h-[92dvh] sm:max-w-lg rounded-t-[24px] sm:rounded-[24px] border border-[var(--border-subtle)]'
        } ${
          darkStage || fullScreen
            ? 'bg-[var(--call-stage)] text-white'
            : 'bg-[var(--bg-surface)] text-[var(--text-primary)]'
        }`}
      >
        {(title || !fullScreen) && (
          <header
            className={`shrink-0 flex items-center justify-between gap-3 px-4 sm:px-5 pb-3 border-b ${
              fullScreen ? 'pt-[max(0.75rem,env(safe-area-inset-top))]' : 'pt-4'
            } ${
              darkStage || fullScreen
                ? 'border-white/10'
                : 'border-[var(--border-subtle)]'
            }`}
          >
            <div className="min-w-0">
              {title && (
                <h2 className="text-base sm:text-lg font-bold font-display leading-[1.3] truncate">
                  {title}
                </h2>
              )}
              {subtitle && (
                <p
                  className={`text-xs truncate mt-0.5 ${
                    darkStage || fullScreen
                      ? 'text-white/70'
                      : 'text-[var(--text-muted)]'
                  }`}
                >
                  {subtitle}
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق"
              className={`w-11 h-11 rounded-full flex items-center justify-center shrink-0 transition-all duration-150 ease-out active:scale-[0.97] ${
                darkStage || fullScreen
                  ? 'bg-white/10 hover:bg-white/20 text-white'
                  : 'bg-[var(--bg-chip)] hover:bg-[var(--bg-hover)] text-[var(--text-primary)]'
              }`}
            >
              <X className="w-5 h-5" strokeWidth={1.9} />
            </button>
          </header>
        )}

        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain">
          {children}
        </div>

        {footer && (
          <footer
            className={`shrink-0 px-4 sm:px-5 pt-3 pb-[max(0.875rem,env(safe-area-inset-bottom))] border-t ${
              darkStage || fullScreen
                ? 'border-white/10 bg-[var(--call-stage)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]'
            }`}
          >
            {footer}
          </footer>
        )}
      </div>
    </div>
  );
}
