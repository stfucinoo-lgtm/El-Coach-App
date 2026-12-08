import type { MarkerCategory, Member, MemberId } from '../types/club';

export interface MarkerCategoryDef {
  id: MarkerCategory;
  label: string;
  pluralLabel: string;
  color: string;
  svgPath: string;
  selectable: boolean;
}

export const MARKER_CATALOG: Record<MarkerCategory, MarkerCategoryDef> = {
  stadium: {
    id: 'stadium',
    label: 'ملعب',
    pluralLabel: 'الملاعب',
    color: '#22C55E',
    svgPath:
      '<rect x="3" y="5" width="18" height="14" rx="2" stroke="currentColor" stroke-width="1.9" fill="none"/><line x1="12" y1="5" x2="12" y2="19" stroke="currentColor" stroke-width="1.6"/><circle cx="12" cy="12" r="2.6" stroke="currentColor" stroke-width="1.6" fill="none"/><path d="M3 9.5h2.5v5H3M21 9.5h-2.5v5H21" stroke="currentColor" stroke-width="1.6" fill="none"/>',
    selectable: true,
  },
  restaurant: {
    id: 'restaurant',
    label: 'مطعم',
    pluralLabel: 'المطاعم',
    color: '#FB923C',
    svgPath:
      '<path d="M6 3v7a2.5 2.5 0 0 0 2.5 2.5V21M8.5 3v5M11 3v7a2.5 2.5 0 0 1-2.5 2.5" stroke="currentColor" stroke-width="1.9" fill="none" stroke-linecap="round"/><path d="M16.5 3v18M16.5 3c2.2 0 3 2.5 3 6.5h-3" stroke="currentColor" stroke-width="1.9" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
    selectable: true,
  },
  cafe: {
    id: 'cafe',
    label: 'مقهى',
    pluralLabel: 'المقاهي',
    color: '#E5A93C',
    svgPath:
      '<path d="M4 10h12v5a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4v-5z" stroke="currentColor" stroke-width="1.9" fill="none" stroke-linejoin="round"/><path d="M16 11h2a2 2 0 0 1 0 4h-2" stroke="currentColor" stroke-width="1.9" fill="none"/><path d="M8 6.5c0-1 1-1.5 1-2.5M12 6.5c0-1 1-1.5 1-2.5" stroke="currentColor" stroke-width="1.7" fill="none" stroke-linecap="round"/>',
    selectable: true,
  },
  shop: {
    id: 'shop',
    label: 'محل',
    pluralLabel: 'المحلات',
    color: '#38BDF8',
    svgPath:
      '<path d="M3 9l2-5h14l2 5M4 9v10a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1V9M9 20v-6h6v6" stroke="currentColor" stroke-width="1.9" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
    selectable: true,
  },
  gaming: {
    id: 'gaming',
    label: 'ألعاب',
    pluralLabel: 'الألعاب',
    color: '#A78BFA',
    svgPath:
      '<path d="M6.5 8h11a4 4 0 0 1 3.9 4.9l-.8 3.6a2.3 2.3 0 0 1-3.9 1.1L14.5 15h-5l-2.2 2.6a2.3 2.3 0 0 1-3.9-1.1l-.8-3.6A4 4 0 0 1 6.5 8z" stroke="currentColor" stroke-width="1.9" fill="none" stroke-linejoin="round"/><path d="M8 10.5v3M6.5 12h3" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><circle cx="15.5" cy="11.2" r="0.9" fill="currentColor"/><circle cx="17.3" cy="12.8" r="0.9" fill="currentColor"/>',
    selectable: true,
  },
  chill: {
    id: 'chill',
    label: 'منطقة راحة',
    pluralLabel: 'مناطق الراحة',
    color: '#2DD4BF',
    svgPath:
      '<path d="M5 11V8a3 3 0 0 1 3-3h8a3 3 0 0 1 3 3v3" stroke="currentColor" stroke-width="1.9" fill="none" stroke-linecap="round"/><path d="M3 13a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v3a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-3z" stroke="currentColor" stroke-width="1.9" fill="none"/><path d="M6 17v2M18 17v2" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>',
    selectable: true,
  },
  home: {
    id: 'home',
    label: 'منزل خاص',
    pluralLabel: 'المنازل',
    color: '#F43F5E',
    svgPath:
      '<path d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5.5v-5.5h-5V21H4a1 1 0 0 1-1-1v-9.5z" stroke="currentColor" stroke-width="1.9" fill="none" stroke-linejoin="round"/>',
    selectable: true,
  },
  meetup: {
    id: 'meetup',
    label: 'تجمع',
    pluralLabel: 'نقاط التجمع',
    color: '#818CF8',
    svgPath:
      '<path d="M12 21s-6-5.3-6-10a6 6 0 1 1 12 0c0 4.7-6 10-6 10z" stroke="currentColor" stroke-width="1.9" fill="none"/><circle cx="12" cy="11" r="2.2" fill="currentColor"/>',
    selectable: true,
  },
  mission: {
    id: 'mission',
    label: 'فعالية',
    pluralLabel: 'الفعاليات',
    color: '#FACC15',
    svgPath:
      '<path d="M5 21V4m0 0h12l-2.2 4L17 12H5" stroke="currentColor" stroke-width="1.9" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
    selectable: true,
  },
  trade_meet: {
    id: 'trade_meet',
    label: 'تداول',
    pluralLabel: 'التداول',
    color: '#F59E0B',
    svgPath:
      '<path d="M3 17l6-6 4 4 8-8M17 7h4v4" stroke="currentColor" stroke-width="1.9" fill="none" stroke-linecap="round" stroke-linejoin="round"/>',
    selectable: true,
  },
  lore_signal: {
    id: 'lore_signal',
    label: 'أخرى',
    pluralLabel: 'أماكن أخرى',
    color: '#F472B6',
    svgPath:
      '<polygon points="12 3 14.8 9 21 9.8 16.4 14.2 17.6 20.5 12 17.4 6.4 20.5 7.6 14.2 3 9.8 9.2 9" stroke="currentColor" stroke-width="1.9" fill="none" stroke-linejoin="round"/>',
    selectable: true,
  },
  drop: {
    id: 'drop',
    label: 'استكشاف',
    pluralLabel: 'الاستكشاف',
    color: '#34D399',
    svgPath:
      '<circle cx="12" cy="12" r="8" stroke="currentColor" stroke-width="1.9" fill="none"/><circle cx="12" cy="12" r="2.2" fill="currentColor"/>',
    selectable: false,
  },
};

export const SELECTABLE_MARKER_CATEGORIES: MarkerCategoryDef[] = Object.values(
  MARKER_CATALOG
).filter((item) => item.selectable);

export function resolveMarkerVisuals(
  category: MarkerCategory,
  ownerId?: MemberId,
  members: Pick<Member, 'id' | 'name' | 'accentColor'>[] = []
): {
  label: string;
  color: string;
  svgPath: string;
  ownerShortName?: string;
} {
  const base = MARKER_CATALOG[category] ?? MARKER_CATALOG.lore_signal;
  if (category === 'home' && ownerId) {
    const owner = members.find((m) => m.id === ownerId);
    if (owner) {
      const shortName = owner.name.split(' ')[0];
      return {
        label: `منزل ${shortName}`,
        color: owner.accentColor || base.color,
        svgPath: base.svgPath,
        ownerShortName: shortName,
      };
    }
  }
  return {
    label: base.label,
    color: base.color,
    svgPath: base.svgPath,
  };
}
