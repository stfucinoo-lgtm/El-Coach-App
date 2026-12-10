import { SELECTABLE_MARKER_CATEGORIES } from '../../data/markerCatalog';
import type { MarkerCategory, Member, MemberId } from '../../types/club';

export function MarkerGlyph({
  category,
  color,
  className = 'w-4 h-4',
}: {
  category: MarkerCategory;
  color: string;
  className?: string;
}) {
  const common = {
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.9,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    className,
    style: { color },
  };

  switch (category) {
    case 'stadium':
      return (
        <svg {...common}>
          <rect x="3" y="5" width="18" height="14" rx="2" />
          <line x1="12" y1="5" x2="12" y2="19" strokeWidth={1.6} />
          <circle cx="12" cy="12" r="2.6" strokeWidth={1.6} />
          <path d="M3 9.5h2.5v5H3M21 9.5h-2.5v5H21" strokeWidth={1.6} />
        </svg>
      );
    case 'restaurant':
      return (
        <svg {...common}>
          <path d="M6 3v7a2.5 2.5 0 0 0 2.5 2.5V21M8.5 3v5M11 3v7a2.5 2.5 0 0 1-2.5 2.5" />
          <path d="M16.5 3v18M16.5 3c2.2 0 3 2.5 3 6.5h-3" />
        </svg>
      );
    case 'cafe':
      return (
        <svg {...common}>
          <path d="M4 10h12v5a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4v-5z" />
          <path d="M16 11h2a2 2 0 0 1 0 4h-2" />
          <path
            d="M8 6.5c0-1 1-1.5 1-2.5M12 6.5c0-1 1-1.5 1-2.5"
            strokeWidth={1.7}
          />
        </svg>
      );
    case 'shop':
      return (
        <svg {...common}>
          <path d="M3 9l2-5h14l2 5M4 9v10a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1V9M9 20v-6h6v6" />
        </svg>
      );
    case 'gaming':
      return (
        <svg {...common}>
          <path d="M6.5 8h11a4 4 0 0 1 3.9 4.9l-.8 3.6a2.3 2.3 0 0 1-3.9 1.1L14.5 15h-5l-2.2 2.6a2.3 2.3 0 0 1-3.9-1.1l-.8-3.6A4 4 0 0 1 6.5 8z" />
          <path d="M8 10.5v3M6.5 12h3" strokeWidth={1.8} />
          <circle cx="15.5" cy="11.2" r="0.9" fill="currentColor" stroke="none" />
          <circle cx="17.3" cy="12.8" r="0.9" fill="currentColor" stroke="none" />
        </svg>
      );
    case 'chill':
      return (
        <svg {...common}>
          <path d="M5 11V8a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v3" />
          <path d="M3 13a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v3a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-3z" />
          <path d="M6 17v2M18 17v2" />
        </svg>
      );
    case 'home':
      return (
        <svg {...common}>
          <path d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5.5v-5.5h-5V21H4a1 1 0 0 1-1-1v-9.5z" />
        </svg>
      );
    case 'meetup':
      return (
        <svg {...common}>
          <path d="M12 21s-6-5.3-6-10a6 6 0 1 1 12 0c0 4.7-6 10-6 10z" />
          <circle cx="12" cy="11" r="2.2" fill="currentColor" stroke="none" />
        </svg>
      );
    case 'mission':
      return (
        <svg {...common}>
          <path d="M5 21V4m0 0h12l-2.2 4L17 12H5" />
        </svg>
      );
    case 'trade_meet':
      return (
        <svg {...common}>
          <path d="M3 17l6-6 4 4 8-8M17 7h4v4" />
        </svg>
      );
    case 'drop':
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="8" />
          <circle cx="12" cy="12" r="2.2" fill="currentColor" stroke="none" />
        </svg>
      );
    case 'lore_signal':
    default:
      return (
        <svg {...common}>
          <polygon points="12 3 14.8 9 21 9.8 16.4 14.2 17.6 20.5 12 17.4 6.4 20.5 7.6 14.2 3 9.8 9.2 9" />
        </svg>
      );
  }
}

interface MarkerCategoryPickerProps {
  value: MarkerCategory;
  onChange: (category: MarkerCategory) => void;
  ownerId: MemberId;
  onOwnerChange: (memberId: MemberId) => void;
  members: Member[];
  compact?: boolean;
}

export function MarkerCategoryPicker({
  value,
  onChange,
  ownerId,
  onOwnerChange,
  members,
  compact = false,
}: MarkerCategoryPickerProps) {
  return (
    <div className="space-y-2">
      <div
        role="radiogroup"
        aria-label="نوع الأيقونة أو المؤشر"
        className={`grid ${
          compact
            ? 'grid-cols-3 sm:grid-cols-6 gap-1.5'
            : 'grid-cols-3 sm:grid-cols-4 gap-1.5'
        }`}
      >
        {SELECTABLE_MARKER_CATEGORIES.map((cat) => {
          const isSelected = value === cat.id;
          const activeOwnerColor =
            cat.id === 'home'
              ? members.find((m) => m.id === ownerId)?.accentColor ?? cat.color
              : cat.color;

          return (
            <button
              key={cat.id}
              type="button"
              role="radio"
              aria-checked={isSelected}
              onClick={() => onChange(cat.id)}
              className={`min-h-[48px] px-1.5 py-1.5 rounded-xl border flex flex-col items-center justify-center gap-1 transition-colors ${
                isSelected
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                  : 'bg-[var(--bg-surface-soft)] border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)]'
              }`}
              style={
                isSelected
                  ? {
                      borderColor: activeOwnerColor,
                      boxShadow: `inset 0 0 0 1px ${activeOwnerColor}45`,
                    }
                  : undefined
              }
            >
              <MarkerGlyph
                category={cat.id}
                color={activeOwnerColor}
                className="w-4 h-4 shrink-0"
              />
              <span className="text-xs font-semibold leading-tight text-center whitespace-nowrap">
                {cat.label}
              </span>
            </button>
          );
        })}
      </div>

      {value === 'home' && (
        <div className="bg-[var(--bg-surface-soft)] border border-[var(--border-subtle)] rounded-xl p-2.5 space-y-2">
          <span className="block text-xs font-semibold text-[var(--text-secondary)]">
            صاحب المنزل:
          </span>
          <div className="grid grid-cols-3 gap-1.5">
            {members.map((member) => {
              const selected = ownerId === member.id;
              const shortName = member.name.split(' ')[0];
              return (
                <button
                  key={member.id}
                  type="button"
                  onClick={() => onOwnerChange(member.id)}
                  className={`min-h-[44px] px-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                    selected
                      ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-xs'
                      : 'bg-[var(--bg-surface-soft)] border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                  style={
                    selected ? { borderColor: member.accentColor } : undefined
                  }
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: member.accentColor }}
                  />
                  <span>{shortName}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
