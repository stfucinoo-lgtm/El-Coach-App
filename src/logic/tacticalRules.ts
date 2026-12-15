import type {
  Achievement,
  CatchUpSummary,
  ChatMessage,
  ClubGoal,
  HallOfFameMonthEntry,
  InstantSnap,
  LexiconWord,
  LoreDistrict,
  LoreEventMarker,
  MapGeoBounds,
  Member,
  MemberBadge,
  MemberId,
  MonthlyWrappedSummary,
  OudnaVote,
  PlaceRating,
  PrivatePost,
  SavedMemory,
  ScoringRulesConfig,
  SplitExpense,
  SplitSettlement,
  UnResolution,
  WalletTransaction,
  WeeklyChallenge,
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
  challengePoints: number;
  solidarityPoints: number;
  totalPoints: number;
  hasGoldenPen: boolean;
}

export function getCurrentWeekKey(now = new Date()): string {
  const date = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
  const dayNum = date.getUTCDay() || 7;
  date.setUTCDate(date.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(date.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil((((date.getTime() - yearStart.getTime()) / 86400000) + 1) / 7);
  return `${date.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export function computeWeeklyChallengePoints(
  challenges: WeeklyChallenge[],
  memberId: MemberId
): number {
  return challenges.reduce((sum, ch) => {
    if (ch.completedBy.includes(memberId)) {
      return sum + Math.max(0, Number(ch.points) || 0);
    }
    return sum;
  }, 0);
}

export interface MemberSplitSummary {
  memberId: MemberId;
  netBalance: number;
  totalPaid: number;
  totalShare: number;
  paidBillsCount: number;
  settledBillsCount: number;
  solidarityPoints: number;
}

export function computeSplitBalances(
  expenses: SplitExpense[],
  members: Pick<Member, 'id'>[]
): {
  byMember: MemberSplitSummary[];
  settlements: SplitSettlement[];
  unsettledBillsCount: number;
  totalSpent: number;
} {
  const seatIds = members.map((m) => m.id);
  const net = new Map<MemberId, number>();
  const totalPaid = new Map<MemberId, number>();
  const totalShare = new Map<MemberId, number>();
  const paidBillsCount = new Map<MemberId, number>();
  const settledBillsCount = new Map<MemberId, number>();
  const solidarityPoints = new Map<MemberId, number>();

  for (const id of seatIds) {
    net.set(id, 0);
    totalPaid.set(id, 0);
    totalShare.set(id, 0);
    paidBillsCount.set(id, 0);
    settledBillsCount.set(id, 0);
    solidarityPoints.set(id, 0);
  }

  let unsettledBillsCount = 0;
  let totalSpent = 0;

  for (const exp of expenses) {
    const amount = Math.max(0, Math.round(Number(exp.totalAmount) || 0));
    if (amount <= 0) continue;
    totalSpent += amount;

    const validParticipants = Array.from(
      new Set(
        (exp.participants.length > 0 ? exp.participants : [exp.paidBy]).filter((id) =>
          seatIds.includes(id)
        )
      )
    );
    if (validParticipants.length === 0) continue;

    const payer = seatIds.includes(exp.paidBy) ? exp.paidBy : validParticipants[0];
    const perHead = Math.round(amount / validParticipants.length);
    const settledSet = new Set(exp.settledBy ?? []);

    totalPaid.set(payer, (totalPaid.get(payer) ?? 0) + amount);
    if (validParticipants.length >= 2) {
      paidBillsCount.set(payer, (paidBillsCount.get(payer) ?? 0) + 1);
      solidarityPoints.set(payer, (solidarityPoints.get(payer) ?? 0) + 2);
    }

    let billHasOpenDebt = false;
    for (const participant of validParticipants) {
      totalShare.set(participant, (totalShare.get(participant) ?? 0) + perHead);
      if (participant === payer) continue;

      if (settledSet.has(participant)) {
        settledBillsCount.set(participant, (settledBillsCount.get(participant) ?? 0) + 1);
        solidarityPoints.set(participant, (solidarityPoints.get(participant) ?? 0) + 1);
      } else {
        billHasOpenDebt = true;
        net.set(participant, (net.get(participant) ?? 0) - perHead);
        net.set(payer, (net.get(payer) ?? 0) + perHead);
      }
    }

    if (billHasOpenDebt) {
      unsettledBillsCount += 1;
    }
  }

  const creditors: { id: MemberId; amt: number }[] = [];
  const debtors: { id: MemberId; amt: number }[] = [];

  for (const id of seatIds) {
    const val = Math.round(net.get(id) ?? 0);
    if (val > 0) creditors.push({ id, amt: val });
    else if (val < 0) debtors.push({ id, amt: Math.abs(val) });
  }

  creditors.sort((a, b) => b.amt - a.amt);
  debtors.sort((a, b) => b.amt - a.amt);

  const settlements: SplitSettlement[] = [];
  let ci = 0;
  let di = 0;
  while (ci < creditors.length && di < debtors.length) {
    const creditor = creditors[ci];
    const debtor = debtors[di];
    const transfer = Math.min(creditor.amt, debtor.amt);
    if (transfer > 0) {
      settlements.push({
        fromMemberId: debtor.id,
        toMemberId: creditor.id,
        amount: transfer,
      });
    }
    creditor.amt -= transfer;
    debtor.amt -= transfer;
    if (creditor.amt <= 0) ci += 1;
    if (debtor.amt <= 0) di += 1;
  }

  return {
    byMember: seatIds.map((id) => ({
      memberId: id,
      netBalance: Math.round(net.get(id) ?? 0),
      totalPaid: totalPaid.get(id) ?? 0,
      totalShare: totalShare.get(id) ?? 0,
      paidBillsCount: paidBillsCount.get(id) ?? 0,
      settledBillsCount: settledBillsCount.get(id) ?? 0,
      solidarityPoints: solidarityPoints.get(id) ?? 0,
    })),
    settlements,
    unsettledBillsCount,
    totalSpent,
  };
}

export function computeLeaderboard(params: {
  members: Member[];
  achievements: Achievement[];
  transactions: WalletTransaction[];
  words: LexiconWord[];
  splitExpenses?: SplitExpense[];
  weeklyChallenges?: WeeklyChallenge[];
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
  const splits = computeSplitBalances(params.splitExpenses ?? [], params.members);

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
    const challengePoints = computeWeeklyChallengePoints(
      params.weeklyChallenges ?? [],
      member.id
    );
    const solidarityPoints =
      splits.byMember.find((s) => s.memberId === member.id)?.solidarityPoints ?? 0;

    return {
      memberId: member.id,
      achievementPoints,
      walletDepositPoints,
      wordPoints,
      goldenPenBonus,
      challengePoints,
      solidarityPoints,
      totalPoints:
        achievementPoints +
        walletDepositPoints +
        wordPoints +
        goldenPenBonus +
        challengePoints +
        solidarityPoints,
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

const ARABIC_MONTHS: Record<string, string> = {
  '01': 'يناير',
  '02': 'فبراير',
  '03': 'مارس',
  '04': 'أبريل',
  '05': 'مايو',
  '06': 'يونيو',
  '07': 'يوليو',
  '08': 'أغسطس',
  '09': 'سبتمبر',
  '10': 'أكتوبر',
  '11': 'نوفمبر',
  '12': 'ديسمبر',
};

export function formatArabicMonthLabel(monthKey: string): string {
  const [year, month] = monthKey.split('-');
  if (!year || !month) return monthKey;
  return `${ARABIC_MONTHS[month] ?? month} ${year}`;
}

export function getCurrentMonthKey(now = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  return `${year}-${month}`;
}

export interface OudnaMonthlyResult {
  monthKey: string;
  winnerId: MemberId | null;
  winnerVotes: number;
  totalVotes: number;
  isTie: boolean;
  tiedMembers: MemberId[];
  countsByMember: Partial<Record<MemberId, number>>;
}

export function determineOudnaWinner(
  votes: OudnaVote[],
  monthKey: string,
  seatIds: MemberId[] = ['rashid', 'sultan', 'fahad']
): OudnaMonthlyResult {
  const counts: Partial<Record<MemberId, number>> = {};
  for (const id of seatIds) {
    counts[id] = 0;
  }

  const latestByVoter = new Map<MemberId, OudnaVote>();
  for (const vote of votes) {
    if (
      vote.monthKey !== monthKey ||
      !seatIds.includes(vote.voterId) ||
      !seatIds.includes(vote.nomineeId)
    ) {
      continue;
    }
    const existing = latestByVoter.get(vote.voterId);
    if (!existing || (vote.updatedAtMs ?? 0) >= (existing.updatedAtMs ?? 0)) {
      latestByVoter.set(vote.voterId, vote);
    }
  }

  let totalVotes = 0;
  for (const vote of latestByVoter.values()) {
    counts[vote.nomineeId] = (counts[vote.nomineeId] ?? 0) + 1;
    totalVotes += 1;
  }

  const maxVotes = Math.max(0, ...seatIds.map((id) => counts[id] ?? 0));
  const leaders = maxVotes > 0 ? seatIds.filter((id) => (counts[id] ?? 0) === maxVotes) : [];
  const isTie = maxVotes > 0 && leaders.length > 1;
  const winnerId = maxVotes > 0 && leaders.length === 1 ? leaders[0] : null;

  return {
    monthKey,
    winnerId,
    winnerVotes: maxVotes,
    totalVotes,
    isTie,
    tiedMembers: isTie ? leaders : [],
    countsByMember: counts,
  };
}

export function computeMemberBadges(params: {
  memberId: MemberId;
  members: Member[];
  leaderboard: MemberLeagueStanding[];
  achievements: Achievement[];
  transactions: WalletTransaction[];
  words: LexiconWord[];
  resolutions: UnResolution[];
  districts: LoreDistrict[];
  markers: LoreEventMarker[];
  goals: ClubGoal[];
  messages: ChatMessage[];
  snaps: InstantSnap[];
  posts: PrivatePost[];
  oudnaVotes?: OudnaVote[];
  splitExpenses?: SplitExpense[];
  activeMonthKey: string;
}): MemberBadge[] {
  const { memberId, members, leaderboard } = params;
  const seatIds: MemberId[] = members.map((m) => m.id);

  // 1. Golden Pen
  const goldenPen = determineGoldenPenWinner(params.words, params.activeMonthKey, seatIds);
  const myWordsCount = params.words.filter(
    (w) => w.authorId === memberId && w.monthKey === params.activeMonthKey
  ).length;
  const hasGoldenPen = goldenPen.winnerId === memberId && myWordsCount > 0;

  // 2. Veto King
  const myVetoes = params.resolutions.filter((r) => r.vetoedBy === memberId).length;
  const vetoCounts = seatIds.map((id) => ({
    id,
    count: params.resolutions.filter((r) => r.vetoedBy === id).length,
  }));
  const maxVetoes = Math.max(0, ...vetoCounts.map((v) => v.count));
  const isVetoKing = myVetoes > 0 && myVetoes === maxVetoes;

  // 3. Budget Captain (shared wallet deposits + goal contributions)
  const calcFinanceContribution = (id: MemberId) => {
    const sharedDeposits = params.transactions
      .filter((t) => t.memberId === id && t.walletType === 'shared' && t.direction === 'in')
      .reduce((s, t) => s + t.amount, 0);
    const goalContrib = params.goals.reduce(
      (s, g) => s + (g.contributions?.[id] ?? 0),
      0
    );
    return sharedDeposits + goalContrib;
  };
  const myFinance = calcFinanceContribution(memberId);
  const maxFinance = Math.max(0, ...seatIds.map(calcFinanceContribution));
  const isBudgetCaptain = myFinance > 0 && myFinance === maxFinance;

  // 4. League Leader
  const myStanding = leaderboard.find((s) => s.memberId === memberId);
  const topScore = leaderboard[0]?.totalPoints ?? 0;
  const isLeagueLeader =
    Boolean(myStanding) && topScore > 0 && (myStanding?.totalPoints ?? 0) === topScore;

  // 5. Oudna User (مستخدم العودنة — Monthly Vote Winner)
  const oudnaResult = determineOudnaWinner(
    params.oudnaVotes ?? [],
    params.activeMonthKey,
    seatIds
  );
  const myOudnaVotes = oudnaResult.countsByMember[memberId] ?? 0;
  const isOudnaUser = oudnaResult.winnerId === memberId && oudnaResult.winnerVotes > 0;

  // 6. Comms Spark
  const calcCommsCount = (id: MemberId) =>
    params.messages.filter((m) => m.senderId === id).length +
    params.snaps.filter((s) => s.senderId === id).length +
    params.posts.filter((p) => p.authorId === id).length;
  const myComms = calcCommsCount(memberId);
  const maxComms = Math.max(0, ...seatIds.map(calcCommsCount));
  const isCommsSpark = myComms > 0 && myComms === maxComms;

  // 7. Financial Goal Driver
  const myGoalTotal = params.goals.reduce(
    (s, g) => s + (g.contributions?.[memberId] ?? 0),
    0
  );

  // 8. Solidarity (المتضامن — Shared outing expense splitter)
  const splitSummary = computeSplitBalances(params.splitExpenses ?? [], members);
  const mySplit = splitSummary.byMember.find((s) => s.memberId === memberId);
  const paidShared = mySplit?.paidBillsCount ?? 0;
  const settledShared = mySplit?.settledBillsCount ?? 0;
  const hasSolidarity = paidShared + settledShared >= 1;

  return [
    {
      id: 'golden_pen',
      title: 'صاحب القلم الذهبي',
      subtitle: 'الأكثر إثراءً للمعجم في الشهر الحالي',
      metricLabel: myWordsCount > 0 ? `${myWordsCount} كلمات هذا الشهر` : 'أضف كلمات للمعجم',
      tier: 'gold',
      earned: hasGoldenPen,
    },
    {
      id: 'veto_king',
      title: 'ملك الفيتو',
      subtitle: 'صاحب أكبر عدد من قرارات النقض في الأمم المتحدة',
      metricLabel: myVetoes > 0 ? `${myVetoes} فيتو مفعّل` : 'لم يُستخدم الفيتو بعد',
      tier: 'violet',
      earned: isVetoKing,
    },
    {
      id: 'budget_captain',
      title: 'قائد الميزانية',
      subtitle: 'الأعلى مساهمة في صندوق النقد والأهداف المالية',
      metricLabel:
        myFinance > 0 ? `${myFinance.toLocaleString('en-US')} DA` : 'بانتظار أول مساهمة',
      tier: 'emerald',
      earned: isBudgetCaptain,
    },
    {
      id: 'league_leader',
      title: 'متصدر الدوري',
      subtitle: 'المركز الأول في ترتيب نقاط الثلاثي',
      metricLabel: `${myStanding?.totalPoints ?? 0} نقطة حالياً`,
      tier: 'amber',
      earned: isLeagueLeader,
    },
    {
      id: 'oudna_user',
      title: 'مستخدم العودنة',
      subtitle: 'أكثر من قام بالعودنة بتصويت الثلاثي الشهري',
      metricLabel: isOudnaUser
        ? `فائز هذا الشهر (${oudnaResult.winnerVotes} ${oudnaResult.winnerVotes === 1 ? 'صوت' : 'أصوات'})`
        : myOudnaVotes > 0
          ? `${myOudnaVotes} ${myOudnaVotes === 1 ? 'صوت' : 'أصوات'} هذا الشهر`
          : oudnaResult.isTie
            ? 'تعادل — بانتظار الحسم'
            : 'بانتظار التصويت الشهري',
      tier: 'amber',
      earned: isOudnaUser,
    },
    {
      id: 'comms_spark',
      title: 'شعلة التواصل',
      subtitle: 'الأكثر نشاطاً في الدردشة واللحظات الفورية',
      metricLabel: myComms > 0 ? `${myComms} مشاركة تفاعلية` : 'ابدأ التفاعل في الغرفة',
      tier: 'sky',
      earned: isCommsSpark,
    },
    {
      id: 'goal_driver',
      title: 'داعم الأهداف',
      subtitle: 'ساهم فعلياً في تمويل أحد الأهداف المالية المشتركة',
      metricLabel:
        myGoalTotal > 0 ? `${myGoalTotal.toLocaleString('en-US')} DA` : 'ساهم في هدف مالي',
      tier: 'emerald',
      earned: myGoalTotal > 0,
    },
    {
      id: 'solidarity',
      title: 'المتضامن',
      subtitle: 'يدفع أو يسوي فواتير الخرجات المشتركة بسلاسة (+نقاط دوري)',
      metricLabel: hasSolidarity
        ? `${paidShared} فواتير مدفوعة · ${settledShared} تسوية`
        : 'شارك أو سوِّ فاتورة خرجة',
      tier: 'emerald',
      earned: hasSolidarity,
    },
  ];
}

export function computeMonthlyWrapped(params: {
  members: Member[];
  leaderboard: MemberLeagueStanding[];
  words: LexiconWord[];
  transactions: WalletTransaction[];
  tradingBalance: number;
  districts: LoreDistrict[];
  markers: LoreEventMarker[];
  snaps: InstantSnap[];
  messages: ChatMessage[];
  resolutions: UnResolution[];
  activeMonthKey: string;
}): MonthlyWrappedSummary {
  const { members, leaderboard, words, activeMonthKey } = params;
  const topStanding = leaderboard[0];
  const hasLeader = Boolean(topStanding && topStanding.totalPoints > 0);
  const leaderMember = hasLeader
    ? members.find((m) => m.id === topStanding?.memberId)
    : undefined;

  // Best word by average rating (prefer activeMonthKey, fallback to all words)
  const monthWords = words.filter((w) => w.monthKey === activeMonthKey);
  const wordPool = monthWords.length > 0 ? monthWords : words;
  let bestWord: LexiconWord | null = null;
  let bestWordScore = -1;
  let bestWordRatingsCount = -1;
  for (const w of wordPool) {
    const rating = calculateWordRating(w.ratings);
    if (
      rating.average > bestWordScore ||
      (rating.average === bestWordScore && rating.ratingsCount > bestWordRatingsCount)
    ) {
      bestWord = w;
      bestWordScore = rating.average;
      bestWordRatingsCount = rating.ratingsCount;
    }
  }
  const bestWordAuthorName = bestWord
    ? members.find((m) => m.id === bestWord.authorId)?.name ?? 'عضو'
    : '—';

  // Combined financial reserve
  const sharedFundBalance = params.transactions
    .filter((t) => t.walletType === 'shared')
    .reduce((sum, t) => (t.direction === 'in' ? sum + t.amount : sum - t.amount), 0);

  // Most visited district across markers, snaps, and member current locations
  const visitCounts = new Map<string, number>();
  const bump = (name: string | undefined, weight = 1) => {
    const clean = (name ?? '').trim();
    if (!clean || clean === 'لم يُحدَّد الموقع بعد') return;
    visitCounts.set(clean, (visitCounts.get(clean) ?? 0) + weight);
  };

  const districtNameById = new Map<string, string>();
  for (const d of params.districts) {
    districtNameById.set(d.id, d.loreName);
    if (d.sharedRevealed) {
      bump(d.loreName, 1);
    }
  }
  for (const mk of params.markers) {
    if (mk.districtId && districtNameById.has(mk.districtId)) {
      bump(districtNameById.get(mk.districtId), 2);
    }
  }
  for (const snap of params.snaps) {
    bump(snap.districtName, 2);
  }
  for (const m of members) {
    if (m.location.districtId && districtNameById.has(m.location.districtId)) {
      bump(districtNameById.get(m.location.districtId), 3);
    } else if (m.location.lorePlaceName) {
      bump(m.location.lorePlaceName.split('·')[0], 2);
    }
  }

  let topDistrictName = params.districts[0]?.loreName ?? 'ولاية وهران';
  let topDistrictVisits = 0;
  for (const [name, count] of visitCounts.entries()) {
    if (count > topDistrictVisits) {
      topDistrictName = name;
      topDistrictVisits = count;
    }
  }

  return {
    monthKey: activeMonthKey,
    monthLabel: formatArabicMonthLabel(activeMonthKey),
    leaderMemberId: leaderMember?.id ?? null,
    leaderName: leaderMember?.name ?? 'بانتظار النقاط',
    leaderPoints: hasLeader ? topStanding.totalPoints : 0,
    bestWordTerm: bestWord?.term ?? 'لا توجد كلمة بعد',
    bestWordAuthorName,
    bestWordScore: Math.max(0, bestWordScore),
    sharedFundBalance,
    tradingBalance: params.tradingBalance,
    combinedFinancialTotal: sharedFundBalance + params.tradingBalance,
    topDistrictName,
    topDistrictVisits,
    totalMessages: params.messages.length,
    totalResolutions: params.resolutions.filter((r) => r.monthKey === activeMonthKey).length,
  };
}

export interface GoalMemberContribution {
  memberId: MemberId;
  name: string;
  accentColor: string;
  amount: number;
  percentOfTarget: number;
  percentOfContributed: number;
}

export function computeFinancialGoalBreakdown(
  goal: ClubGoal,
  members: Member[]
): {
  targetValue: number;
  currentValue: number;
  completionPercent: number;
  remainingValue: number;
  totalAttributed: number;
  byMember: GoalMemberContribution[];
} {
  const safeTarget = Math.max(1, goal.targetValue);
  const rawContribs = goal.contributions ?? {};
  const memberAmounts = members.map((m) => ({
    member: m,
    amount: Math.max(0, Number(rawContribs[m.id] ?? 0)),
  }));
  const totalAttributed = memberAmounts.reduce((s, item) => s + item.amount, 0);
  const currentValue = Math.max(goal.currentValue, totalAttributed);
  const completionPercent = Math.min(100, Math.round((currentValue / safeTarget) * 100));
  const remainingValue = Math.max(0, safeTarget - currentValue);

  const denom = Math.max(1, totalAttributed);
  const byMember: GoalMemberContribution[] = memberAmounts.map(({ member, amount }) => ({
    memberId: member.id,
    name: member.name,
    accentColor: member.accentColor,
    amount,
    percentOfTarget: Math.min(100, Math.round((amount / safeTarget) * 100)),
    percentOfContributed: totalAttributed > 0 ? Math.round((amount / denom) * 100) : 0,
  }));

  return {
    targetValue: safeTarget,
    currentValue,
    completionPercent,
    remainingValue,
    totalAttributed,
    byMember,
  };
}

export const STORY_TTL_MS = 24 * 60 * 60 * 1000;

export function isStoryActive(snap: InstantSnap, nowMs: number = Date.now()): boolean {
  const expiresAt =
    typeof snap.expiresAtMs === 'number' && snap.expiresAtMs > 0
      ? snap.expiresAtMs
      : typeof snap.createdAtMs === 'number' && snap.createdAtMs > 0
        ? snap.createdAtMs + STORY_TTL_MS
        : 0;
  // Legacy items without numeric timestamps remain visible unless explicitly expired
  if (expiresAt === 0) return true;
  return expiresAt > nowMs;
}

export function filterActiveStories(
  snaps: InstantSnap[],
  nowMs: number = Date.now()
): InstantSnap[] {
  return snaps.filter((s) => isStoryActive(s, nowMs));
}

export function formatRemainingStoryHours(
  snap: InstantSnap,
  nowMs: number = Date.now()
): string {
  const expiresAt =
    typeof snap.expiresAtMs === 'number' && snap.expiresAtMs > 0
      ? snap.expiresAtMs
      : typeof snap.createdAtMs === 'number' && snap.createdAtMs > 0
        ? snap.createdAtMs + STORY_TTL_MS
        : 0;
  if (expiresAt === 0) return 'نشطة (24 س)';
  const remainingMs = Math.max(0, expiresAt - nowMs);
  if (remainingMs === 0) return 'منتهية';
  const totalMinutes = Math.ceil(remainingMs / 60_000);
  if (totalMinutes < 60) {
    return `متبقي ${totalMinutes} د`;
  }
  const hours = Math.floor(totalMinutes / 60);
  return `متبقي ${hours} س`;
}

export function toggleReactionVote(
  likes: MemberId[] | undefined,
  dislikes: MemberId[] | undefined,
  memberId: MemberId,
  reaction: 'like' | 'dislike'
): { likes: MemberId[]; dislikes: MemberId[] } {
  const cleanLikes = Array.from(new Set(likes ?? []));
  const cleanDislikes = Array.from(new Set(dislikes ?? []));

  if (reaction === 'like') {
    const alreadyLiked = cleanLikes.includes(memberId);
    return {
      likes: alreadyLiked
        ? cleanLikes.filter((id) => id !== memberId)
        : [...cleanLikes, memberId],
      dislikes: cleanDislikes.filter((id) => id !== memberId),
    };
  }

  const alreadyDisliked = cleanDislikes.includes(memberId);
  return {
    likes: cleanLikes.filter((id) => id !== memberId),
    dislikes: alreadyDisliked
      ? cleanDislikes.filter((id) => id !== memberId)
      : [...cleanDislikes, memberId],
  };
}

export function applyDoubleTapLike(
  likes: MemberId[] | undefined,
  dislikes: MemberId[] | undefined,
  memberId: MemberId
): { likes: MemberId[]; dislikes: MemberId[] } {
  const cleanLikes = Array.from(new Set(likes ?? []));
  const cleanDislikes = Array.from(new Set(dislikes ?? []));
  return {
    likes: cleanLikes.includes(memberId) ? cleanLikes : [...cleanLikes, memberId],
    dislikes: cleanDislikes.filter((id) => id !== memberId),
  };
}

export function computePlaceRatingStats(
  ratings?: Partial<Record<MemberId, PlaceRating>>
): {
  average: number;
  count: number;
  entries: PlaceRating[];
} {
  if (!ratings) return { average: 0, count: 0, entries: [] };
  const entries = Object.values(ratings)
    .filter((item): item is PlaceRating => Boolean(item && item.stars >= 1 && item.stars <= 5))
    .sort((a, b) => (b.updatedAtMs ?? 0) - (a.updatedAtMs ?? 0));
  if (entries.length === 0) return { average: 0, count: 0, entries: [] };
  const sum = entries.reduce((acc, r) => acc + r.stars, 0);
  return {
    average: Math.round((sum / entries.length) * 10) / 10,
    count: entries.length,
    entries,
  };
}

export function computeHallOfFameArchive(params: {
  members: Member[];
  leaderboard: MemberLeagueStanding[];
  words: LexiconWord[];
  resolutions: UnResolution[];
  oudnaVotes: OudnaVote[];
  savedMemories: SavedMemory[];
  splitExpenses: SplitExpense[];
  activeMonthKey: string;
}): HallOfFameMonthEntry[] {
  const seatIds = params.members.map((m) => m.id);
  const monthKeys = new Set<string>();
  const isMonthKey = (k: string | undefined): k is string =>
    Boolean(k && /^\d{4}-\d{2}$/.test(k));

  if (isMonthKey(params.activeMonthKey)) monthKeys.add(params.activeMonthKey);
  for (const w of params.words) if (isMonthKey(w.monthKey)) monthKeys.add(w.monthKey);
  for (const r of params.resolutions) if (isMonthKey(r.monthKey)) monthKeys.add(r.monthKey);
  for (const v of params.oudnaVotes) if (isMonthKey(v.monthKey)) monthKeys.add(v.monthKey);
  for (const m of params.savedMemories) if (isMonthKey(m.monthKey)) monthKeys.add(m.monthKey);
  for (const e of params.splitExpenses) if (isMonthKey(e.monthKey)) monthKeys.add(e.monthKey);

  const sortedMonths = Array.from(monthKeys).sort((a, b) => b.localeCompare(a));

  return sortedMonths.map((monthKey) => {
    const monthWords = params.words.filter((w) => w.monthKey === monthKey);
    const monthExpenses = params.splitExpenses.filter((e) => e.monthKey === monthKey);
    const monthMemories = params.savedMemories.filter((m) => m.monthKey === monthKey);
    const monthResolutions = params.resolutions.filter((r) => r.monthKey === monthKey);

    let leaderId: MemberId | null = null;
    let leaderPoints = 0;

    if (monthKey === params.activeMonthKey) {
      const top = params.leaderboard[0];
      if (top && top.totalPoints > 0) {
        leaderId = top.memberId;
        leaderPoints = top.totalPoints;
      }
    } else {
      const gp = determineGoldenPenWinner(monthWords, monthKey, seatIds);
      const monthSplits = computeSplitBalances(monthExpenses, params.members);
      for (const id of seatIds) {
        const wPts = monthWords
          .filter((w) => w.authorId === id)
          .reduce((s, w) => s + calculateWordRating(w.ratings).leaguePoints, 0);
        const gpBonus = gp.winnerId === id ? DEFAULT_SCORING_RULES.goldenPenMonthlyBonus : 0;
        const sPts = monthSplits.byMember.find((x) => x.memberId === id)?.solidarityPoints ?? 0;
        const total = wPts + gpBonus + sPts;
        if (total > leaderPoints) {
          leaderPoints = total;
          leaderId = id;
        }
      }
    }

    const leaderMember = leaderId
      ? params.members.find((m) => m.id === leaderId)
      : undefined;

    const oudna = determineOudnaWinner(params.oudnaVotes, monthKey, seatIds);
    const oudnaWinner = oudna.winnerId
      ? params.members.find((m) => m.id === oudna.winnerId)
      : undefined;

    let bestWord: LexiconWord | null = null;
    let bestWordScore = -1;
    for (const w of monthWords) {
      const rating = calculateWordRating(w.ratings);
      if (rating.average > bestWordScore) {
        bestWordScore = rating.average;
        bestWord = w;
      }
    }

    const paidByMember = new Map<MemberId, number>();
    for (const exp of monthExpenses) {
      paidByMember.set(exp.paidBy, (paidByMember.get(exp.paidBy) ?? 0) + exp.totalAmount);
    }
    let topSolidarityId: MemberId | null = null;
    let topSolidarityTotal = 0;
    for (const [id, amt] of paidByMember.entries()) {
      if (amt > topSolidarityTotal) {
        topSolidarityTotal = amt;
        topSolidarityId = id;
      }
    }

    return {
      monthKey,
      monthLabel: formatArabicMonthLabel(monthKey),
      leaderId,
      leaderName: leaderMember?.name ?? 'بانتظار النقاط',
      leaderPoints,
      oudnaWinnerId: oudna.winnerId,
      oudnaWinnerName: oudnaWinner?.name ?? 'لم يُحسم',
      oudnaVotesCount: oudna.winnerVotes,
      bestWordTerm: bestWord?.term ?? 'لا توجد كلمة',
      bestWordAuthorName: bestWord
        ? params.members.find((m) => m.id === bestWord.authorId)?.name ?? 'عضو'
        : '—',
      bestWordScore: Math.max(0, bestWordScore),
      topSolidarityId,
      topSolidarityName: topSolidarityId
        ? params.members.find((m) => m.id === topSolidarityId)?.name ?? 'عضو'
        : '—',
      topSolidarityTotal,
      resolutionsCount: monthResolutions.length,
      memoriesCount: monthMemories.length,
    };
  });
}

export function computeCatchUpSummary(params: {
  memberId: MemberId;
  lastVisitAtMs: number;
  messages: ChatMessage[];
  posts: PrivatePost[];
  resolutions: UnResolution[];
  oudnaVotes: OudnaVote[];
  splitExpenses: SplitExpense[];
  members: Member[];
  activeMonthKey: string;
}): CatchUpSummary {
  const { memberId, lastVisitAtMs } = params;
  const cutoff = Math.max(0, lastVisitAtMs || 0);

  const newMessages = params.messages.filter(
    (m) => m.senderId !== memberId && (m.createdAtMs ?? 0) > cutoff
  );
  const mentionsCount = newMessages.filter((m) =>
    (m.mentions ?? []).includes(memberId)
  ).length;
  const newPostsCount = params.posts.filter(
    (p) => p.authorId !== memberId && (p.createdAtMs ?? 0) > cutoff
  ).length;

  const pendingUnVotesCount = params.resolutions.filter((r) => {
    if (r.monthKey !== params.activeMonthKey || r.vetoedBy) return false;
    return !r.votes[memberId];
  }).length;

  const oudnaVotePending = !params.oudnaVotes.some(
    (v) => v.monthKey === params.activeMonthKey && v.voterId === memberId
  );

  const splitStats = computeSplitBalances(params.splitExpenses, params.members);
  const unsettledSplitsOwed = splitStats.settlements
    .filter((s) => s.fromMemberId === memberId)
    .reduce((sum, s) => sum + s.amount, 0);

  const totalActionable =
    newMessages.length +
    newPostsCount +
    pendingUnVotesCount +
    (oudnaVotePending ? 1 : 0) +
    (unsettledSplitsOwed > 0 ? 1 : 0);

  return {
    hasUpdates: totalActionable > 0,
    newMessagesCount: newMessages.length,
    mentionsCount,
    newPostsCount,
    pendingUnVotesCount,
    oudnaVotePending,
    unsettledSplitsOwed,
    totalActionable,
  };
}

