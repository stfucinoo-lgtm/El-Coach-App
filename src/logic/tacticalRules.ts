import type {
  Achievement,
  LexiconWord,
  MapGeoBounds,
  Member,
  MemberId,
  ScoringRulesConfig,
  UnResolution,
  WalletTransaction,
} from '../types/club';

export const DEFAULT_SCORING_RULES: ScoringRulesConfig = {
  depositUnitAmount: 100,
  depositPointsPerUnit: 1,
  wordTierHighMin: 80,
  wordTierHighPoints: 3,
  wordTierMidMin: 50,
  wordTierMidPoints: 2,
  wordTierLowPoints: 1,
  goldenPenMonthlyBonus: 5,
};

export const SECTOR_GEO_BOUNDS: MapGeoBounds = {
  minLat: 35.4200,
  maxLat: 35.8600,
  minLng: -1.0800,
  maxLng: -0.1500,
};

export function calculateAchievementPoints(achievement: Achievement): {
  netVotes: number;
  totalVotesCount: number;
  pointsAwarded: number;
  status: 'approved' | 'rejected' | 'pending';
} {
  const voteEntries = Object.values(achievement.votes).filter(
    (v): v is 1 | -1 => v === 1 || v === -1
  );
  const netVotes = voteEntries.reduce((sum, v) => sum + v, 0);
  const totalVotesCount = voteEntries.length;

  let status: 'approved' | 'rejected' | 'pending' = 'pending';
  if (totalVotesCount >= 2 && netVotes > 0) {
    status = 'approved';
  } else if (totalVotesCount >= 2 && netVotes < 0) {
    status = 'rejected';
  }

  return {
    netVotes,
    totalVotesCount,
    pointsAwarded: netVotes,
    status,
  };
}

export function calculateWordRating(
  ratings: Partial<Record<MemberId, number>>,
  config: ScoringRulesConfig = DEFAULT_SCORING_RULES
): {
  average: number;
  ratingsCount: number;
  leaguePoints: number;
  tierLabel: 'ممتاز' | 'جيد' | 'مقبول' | 'بانتظار التقييم';
} {
  const values = Object.values(ratings).filter(
    (val): val is number => typeof val === 'number' && !Number.isNaN(val)
  );

  if (values.length === 0) {
    return {
      average: 0,
      ratingsCount: 0,
      leaguePoints: 0,
      tierLabel: 'بانتظار التقييم',
    };
  }

  const clamped = values.map((v) => Math.max(0, Math.min(100, v)));
  const sum = clamped.reduce((acc, v) => acc + v, 0);
  const average = Math.round((sum / clamped.length) * 10) / 10;

  if (average >= config.wordTierHighMin) {
    return {
      average,
      ratingsCount: clamped.length,
      leaguePoints: config.wordTierHighPoints,
      tierLabel: 'ممتاز',
    };
  }

  if (average >= config.wordTierMidMin) {
    return {
      average,
      ratingsCount: clamped.length,
      leaguePoints: config.wordTierMidPoints,
      tierLabel: 'جيد',
    };
  }

  return {
    average,
    ratingsCount: clamped.length,
    leaguePoints: config.wordTierLowPoints,
    tierLabel: 'مقبول',
  };
}

export function determineGoldenPenWinner(
  words: LexiconWord[],
  monthKey: string,
  memberOrder: MemberId[] = ['rashid', 'sultan', 'fahad']
): {
  winnerId: MemberId | null;
  wordCount: number;
  countsByMember: Record<MemberId, number>;
} {
  const countsByMember: Record<MemberId, number> = {
    rashid: 0,
    sultan: 0,
    fahad: 0,
  };

  for (const word of words) {
    if (word.monthKey === monthKey) {
      countsByMember[word.authorId] = (countsByMember[word.authorId] || 0) + 1;
    }
  }

  let winnerId: MemberId | null = null;
  let maxCount = 0;

  for (const id of memberOrder) {
    const count = countsByMember[id] || 0;
    if (count > maxCount) {
      maxCount = count;
      winnerId = id;
    }
  }

  if (maxCount === 0) {
    return { winnerId: null, wordCount: 0, countsByMember };
  }

  return {
    winnerId,
    wordCount: maxCount,
    countsByMember,
  };
}

export function calculateDepositPoints(
  amount: number,
  config: ScoringRulesConfig = DEFAULT_SCORING_RULES
): number {
  if (amount <= 0 || config.depositUnitAmount <= 0) {
    return 0;
  }
  return Math.floor(amount / config.depositUnitAmount) * config.depositPointsPerUnit;
}

export interface MemberLeagueStanding {
  memberId: MemberId;
  achievementPoints: number;
  walletDepositPoints: number;
  wordPoints: number;
  goldenPenBonus: number;
  totalPoints: number;
  hasGoldenPen: boolean;
}

export function computeLeaderboard(params: {
  members: Member[];
  achievements: Achievement[];
  transactions: WalletTransaction[];
  words: LexiconWord[];
  activeMonthKey: string;
  config?: ScoringRulesConfig;
}): MemberLeagueStanding[] {
  const config = params.config ?? DEFAULT_SCORING_RULES;
  const memberIds = params.members.map((m) => m.id);
  const goldenPen = determineGoldenPenWinner(
    params.words,
    params.activeMonthKey,
    memberIds
  );

  const standings: MemberLeagueStanding[] = params.members.map((member) => {
    const achievementPoints = params.achievements
      .filter((a) => a.authorId === member.id)
      .reduce((sum, a) => sum + calculateAchievementPoints(a).pointsAwarded, 0);

    const walletDepositPoints = params.transactions
      .filter(
        (t) =>
          t.memberId === member.id &&
          t.walletType === 'shared' &&
          t.direction === 'in'
      )
      .reduce((sum, t) => sum + calculateDepositPoints(t.amount, config), 0);

    const wordPoints = params.words
      .filter((w) => w.authorId === member.id)
      .reduce(
        (sum, w) => sum + calculateWordRating(w.ratings, config).leaguePoints,
        0
      );

    const hasGoldenPen = goldenPen.winnerId === member.id;
    const goldenPenBonus = hasGoldenPen ? config.goldenPenMonthlyBonus : 0;

    return {
      memberId: member.id,
      achievementPoints,
      walletDepositPoints,
      wordPoints,
      goldenPenBonus,
      totalPoints:
        achievementPoints + walletDepositPoints + wordPoints + goldenPenBonus,
      hasGoldenPen,
    };
  });

  return standings.sort((a, b) => b.totalPoints - a.totalPoints);
}

export function latLngToMapPercent(
  lat: number,
  lng: number,
  bounds: MapGeoBounds = SECTOR_GEO_BOUNDS
): { mapX: number; mapY: number } {
  const clampedLat = Math.max(bounds.minLat, Math.min(bounds.maxLat, lat));
  const clampedLng = Math.max(bounds.minLng, Math.min(bounds.maxLng, lng));

  const lngSpan = bounds.maxLng - bounds.minLng || 1;
  const latSpan = bounds.maxLat - bounds.minLat || 1;

  const mapX = ((clampedLng - bounds.minLng) / lngSpan) * 100;
  const mapY = ((bounds.maxLat - clampedLat) / latSpan) * 100;

  return {
    mapX: Math.round(mapX * 100) / 100,
    mapY: Math.round(mapY * 100) / 100,
  };
}

export function mapPercentToLatLng(
  mapX: number,
  mapY: number,
  bounds: MapGeoBounds = SECTOR_GEO_BOUNDS
): { lat: number; lng: number } {
  const clampedX = Math.max(0, Math.min(100, mapX));
  const clampedY = Math.max(0, Math.min(100, mapY));

  const lng = bounds.minLng + (clampedX / 100) * (bounds.maxLng - bounds.minLng);
  const lat = bounds.maxLat - (clampedY / 100) * (bounds.maxLat - bounds.minLat);

  return {
    lat: Math.round(lat * 10000) / 10000,
    lng: Math.round(lng * 10000) / 10000,
  };
}

export function computeZoomMarkerScale(zoom: number): {
  scale: number;
  iconPx: number;
  showLabel: boolean;
} {
  const clampedZoom = Math.max(9.5, Math.min(20, zoom));
  const rawScale = 1 + (clampedZoom - 14) * 0.11;
  const scale = Math.round(Math.max(0.55, Math.min(1.65, rawScale)) * 100) / 100;
  const iconPx = Math.round(34 * scale);
  return {
    scale,
    iconPx,
    showLabel: clampedZoom >= 13,
  };
}

export function transformOpenFreeMapToGtaStyle(
  rawStyle: Record<string, unknown>,
  options: { showStreetNames?: boolean } = {}
): Record<string, unknown> {
  const showStreetNames = Boolean(options.showStreetNames);
  const rawLayers = Array.isArray(rawStyle.layers)
    ? (rawStyle.layers as Record<string, unknown>[])
    : [];

  const gtaLayers = rawLayers
    .filter((layer) => {
      if (layer.type !== 'symbol') return true;
      if (
        showStreetNames &&
        (layer.id === 'highway_name_other' || layer.id === 'highway_name_motorway')
      ) {
        return true;
      }
      return false;
    })
    .map((layer) => {
      const next = { ...layer };
      const paint =
        layer.paint && typeof layer.paint === 'object'
          ? { ...(layer.paint as Record<string, unknown>) }
          : {};

      switch (layer.id) {
        case 'background':
          paint['background-color'] = '#141820';
          break;
        case 'water':
          paint['fill-color'] = '#0A0E14';
          break;
        case 'landuse_residential':
          delete next.maxzoom;
          paint['fill-color'] = '#19202B';
          paint['fill-opacity'] = 0.55;
          break;
        case 'landcover_wood':
        case 'landuse_park':
          delete paint['fill-pattern'];
          paint['fill-color'] = '#16221E';
          paint['fill-opacity'] = 0.5;
          break;
        case 'building':
          paint['fill-color'] = '#232B3A';
          paint['fill-outline-color'] = '#313C50';
          break;
        case 'highway_path':
          paint['line-color'] = '#445066';
          paint['line-opacity'] = 0.85;
          break;
        case 'highway_minor':
          paint['line-color'] = '#5C6B82';
          paint['line-opacity'] = 0.95;
          break;
        case 'highway_major_casing':
          paint['line-color'] = '#2B3445';
          break;
        case 'highway_major_inner':
        case 'highway_major_subtle':
          paint['line-color'] = '#8796AC';
          break;
        case 'highway_motorway_casing':
          paint['line-color'] = '#202736';
          break;
        case 'highway_motorway_inner':
        case 'highway_motorway_subtle':
          paint['line-color'] = '#AAB8CD';
          break;
        case 'highway_name_other':
        case 'highway_name_motorway':
          paint['text-color'] = '#94A3B8';
          paint['text-halo-color'] = '#0B0E14';
          paint['text-halo-width'] = 1.4;
          break;
      }

      next.paint = paint;
      return next;
    });

  return {
    ...rawStyle,
    layers: gtaLayers,
  };
}

export function computePolygonCentroid(coords: [number, number][]): {
  lat: number;
  lng: number;
} {
  if (coords.length === 0) {
    return { lat: 35.6975, lng: -0.6335 };
  }
  const totals = coords.reduce(
    (acc, [lat, lng]) => ({ lat: acc.lat + lat, lng: acc.lng + lng }),
    { lat: 0, lng: 0 }
  );
  return {
    lat: Math.round((totals.lat / coords.length) * 100000) / 100000,
    lng: Math.round((totals.lng / coords.length) * 100000) / 100000,
  };
}

export function findNearestDistrictId(
  lat: number,
  lng: number,
  districts: { id: string; centerLatLng: { lat: number; lng: number } }[]
): string | undefined {
  if (districts.length === 0) return undefined;
  let nearestId = districts[0].id;
  let minDist = Infinity;
  for (const d of districts) {
    const dist = Math.hypot(d.centerLatLng.lat - lat, d.centerLatLng.lng - lng);
    if (dist < minDist) {
      minDist = dist;
      nearestId = d.id;
    }
  }
  return nearestId;
}

export function getMemberMonthlyVetoUsage(
  resolutions: UnResolution[],
  memberId: MemberId,
  monthKey: string
): {
  used: boolean;
  remaining: number;
  vetoedResolutionId?: string;
} {
  const found = resolutions.find(
    (r) => r.monthKey === monthKey && r.vetoedBy === memberId
  );
  return {
    used: Boolean(found),
    remaining: found ? 0 : 1,
    vetoedResolutionId: found?.id,
  };
}

export function evaluateUnResolution(resolution: UnResolution): {
  yesCount: number;
  noCount: number;
  totalVotes: number;
  status: 'vetoed' | 'passed' | 'rejected' | 'open';
} {
  const entries = Object.values(resolution.votes);
  const yesCount = entries.filter((v) => v === 'yes').length;
  const noCount = entries.filter((v) => v === 'no').length;
  const totalVotes = yesCount + noCount;

  if (resolution.vetoedBy) {
    return { yesCount, noCount, totalVotes, status: 'vetoed' };
  }
  if (yesCount >= 2) {
    return { yesCount, noCount, totalVotes, status: 'passed' };
  }
  if (noCount >= 2) {
    return { yesCount, noCount, totalVotes, status: 'rejected' };
  }
  return { yesCount, noCount, totalVotes, status: 'open' };
}

