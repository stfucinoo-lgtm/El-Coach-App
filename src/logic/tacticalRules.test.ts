import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyDoubleTapLike,
  calculateAchievementPoints,
  calculateDepositPoints,
  calculateWordRating,
  computeCatchUpSummary,
  computeFinancialGoalBreakdown,
  computeHallOfFameArchive,
  computeLeaderboard,
  computeMemberBadges,
  computeMonthlyWrapped,
  computePlaceRatingStats,
  computePolygonCentroid,
  computeSplitBalances,
  computeWeeklyChallengePoints,
  computeZoomMarkerScale,
  determineGoldenPenWinner,
  determineOudnaWinner,
  evaluateUnResolution,
  filterActiveStories,
  findNearestDistrictId,
  formatRemainingStoryHours,
  getCurrentMonthKey,
  getCurrentWeekKey,
  getMemberMonthlyVetoUsage,
  isStoryActive,
  latLngToMapPercent,
  mapPercentToLatLng,
  STORY_TTL_MS,
  toggleReactionVote,
  transformOpenFreeMapToGtaStyle,
} from './tacticalRules';
import {
  MARKER_CATALOG,
  resolveMarkerVisuals,
  SELECTABLE_MARKER_CATEGORIES,
} from '../data/markerCatalog';
import type {
  Achievement,
  ChatMessage,
  ClubGoal,
  InstantSnap,
  LexiconWord,
  Member,
  OudnaVote,
  PrivatePost,
  SavedMemory,
  SplitExpense,
  UnResolution,
  WalletTransaction,
  WeeklyChallenge,
} from '../types/club';

test('calculateAchievementPoints sums 3-member +1/-1 votes accurately', () => {
  const approved: Achievement = {
    id: 'a1',
    title: 'إنجاز ميداني',
    description: 'وصف',
    authorId: 'rashid',
    category: 'field',
    createdAt: '2026-12-01',
    votes: { rashid: 1, sultan: 1, fahad: -1 },
  };
  const res1 = calculateAchievementPoints(approved);
  assert.equal(res1.netVotes, 1);
  assert.equal(res1.pointsAwarded, 1);
  assert.equal(res1.status, 'approved');

  const rejected: Achievement = {
    ...approved,
    id: 'a2',
    votes: { rashid: 1, sultan: -1, fahad: -1 },
  };
  const res2 = calculateAchievementPoints(rejected);
  assert.equal(res2.netVotes, -1);
  assert.equal(res2.status, 'rejected');
});

test('calculateWordRating computes average out of 100 and assigns league tier points', () => {
  const high = calculateWordRating({ rashid: 90, sultan: 85, fahad: 80 });
  assert.equal(high.average, 85);
  assert.equal(high.leaguePoints, 3);
  assert.equal(high.tierLabel, 'ممتاز');

  const mid = calculateWordRating({ rashid: 60, sultan: 70, fahad: 50 });
  assert.equal(mid.average, 60);
  assert.equal(mid.leaguePoints, 2);
  assert.equal(mid.tierLabel, 'جيد');

  const low = calculateWordRating({ rashid: 30, sultan: 40 });
  assert.equal(low.average, 35);
  assert.equal(low.leaguePoints, 1);
  assert.equal(low.tierLabel, 'مقبول');
});

test('determineGoldenPenWinner picks member with most words in the active month', () => {
  const words: LexiconWord[] = [
    {
      id: 'w1',
      term: 'تكتيكة',
      meaning: 'خطة سريعة',
      example: 'مثال',
      loreContext: 'قطاع',
      authorId: 'sultan',
      monthKey: '2026-12',
      createdAt: '2026-12-01',
      ratings: { rashid: 85 },
    },
    {
      id: 'w2',
      term: 'وميض',
      meaning: 'إشارة',
      example: 'مثال',
      loreContext: 'قطاع',
      authorId: 'sultan',
      monthKey: '2026-12',
      createdAt: '2026-12-02',
      ratings: { fahad: 70 },
    },
    {
      id: 'w3',
      term: 'رصد',
      meaning: 'مراقبة',
      example: 'مثال',
      loreContext: 'قطاع',
      authorId: 'rashid',
      monthKey: '2026-12',
      createdAt: '2026-12-03',
      ratings: { sultan: 90 },
    },
    {
      id: 'w4',
      term: 'قديمة',
      meaning: 'شهر سابق',
      example: 'مثال',
      loreContext: 'قطاع',
      authorId: 'rashid',
      monthKey: '2026-11',
      createdAt: '2026-11-15',
      ratings: { sultan: 90 },
    },
  ];

  const winner = determineGoldenPenWinner(words, '2026-12');
  assert.equal(winner.winnerId, 'sultan');
  assert.equal(winner.wordCount, 2);
});

test('calculateDepositPoints converts shared wallet deposits into league points', () => {
  assert.equal(calculateDepositPoints(250), 2);
  assert.equal(calculateDepositPoints(99), 0);
  assert.equal(calculateDepositPoints(500), 5);
});

test('computeLeaderboard aggregates all sources and ranks members correctly', () => {
  const members: Member[] = [
    {
      id: 'rashid',
      name: 'ياسين',
      loreTitle: 'الشبح',
      deviceLabel: 'iPhone',
      avatarUrl: '',
      accentColor: '#E5A93C',
      presence: 'available',
      customStatus: '',
      personalBalance: 1000,
      location: {
        lat: 24.7,
        lng: 46.7,
        mapX: 50,
        mapY: 50,
        districtId: 'd1',
        lorePlaceName: 'المركز',
        source: 'manual',
        updatedAt: 'الآن',
      },
    },
    {
      id: 'sultan',
      name: 'ياسر',
      loreTitle: 'الراصد',
      deviceLabel: 'Redmi',
      avatarUrl: '',
      accentColor: '#38BDF8',
      presence: 'trading',
      customStatus: '',
      personalBalance: 800,
      location: {
        lat: 24.7,
        lng: 46.7,
        mapX: 40,
        mapY: 40,
        districtId: 'd1',
        lorePlaceName: 'الساحل',
        source: 'manual',
        updatedAt: 'الآن',
      },
    },
    {
      id: 'fahad',
      name: 'سيفو',
      loreTitle: 'المهندس',
      deviceLabel: 'Redmi',
      avatarUrl: '',
      accentColor: '#22C55E',
      presence: 'mission',
      customStatus: '',
      personalBalance: 900,
      location: {
        lat: 24.7,
        lng: 46.7,
        mapX: 60,
        mapY: 60,
        districtId: 'd1',
        lorePlaceName: 'البرج',
        source: 'manual',
        updatedAt: 'الآن',
      },
    },
  ];

  const achievements: Achievement[] = [
    {
      id: 'a1',
      title: 'مهمة',
      description: 'وصف',
      authorId: 'rashid',
      category: 'field',
      createdAt: '2026-12-01',
      votes: { rashid: 1, sultan: 1, fahad: 1 }, // +3
    },
  ];

  const transactions: WalletTransaction[] = [
    {
      id: 't1',
      memberId: 'sultan',
      walletType: 'shared',
      direction: 'in',
      amount: 300, // +3
      note: 'إيداع',
      createdAt: '2026-12-01',
    },
  ];

  const words: LexiconWord[] = [
    {
      id: 'w1',
      term: 'نبضة',
      meaning: 'مؤشر',
      example: 'مثال',
      loreContext: 'قطاع',
      authorId: 'fahad',
      monthKey: '2026-12',
      createdAt: '2026-12-01',
      ratings: { rashid: 90, sultan: 85, fahad: 80 }, // +3 word + 5 golden pen = 8
    },
  ];

  const board = computeLeaderboard({
    members,
    achievements,
    transactions,
    words,
    activeMonthKey: '2026-12',
  });

  assert.equal(board[0].memberId, 'fahad');
  assert.equal(board[0].totalPoints, 8);
  assert.equal(board[0].hasGoldenPen, true);
  assert.equal(board[1].totalPoints, 3);
});

test('latLngToMapPercent and mapPercentToLatLng round-trip within bounds', () => {
  const { mapX, mapY } = latLngToMapPercent(35.6400, -0.6150);
  assert.equal(mapX, 50);
  assert.equal(mapY, 50);

  const { lat, lng } = mapPercentToLatLng(50, 50);
  assert.equal(lat, 35.64);
  assert.equal(lng, -0.615);
});

test('computeZoomMarkerScale increases marker size when zooming in and shrinks when zooming out', () => {
  const zoomedOut = computeZoomMarkerScale(10);
  const mid = computeZoomMarkerScale(14);
  const zoomedIn = computeZoomMarkerScale(18);

  assert.ok(zoomedOut.scale < mid.scale);
  assert.ok(mid.scale < zoomedIn.scale);
  assert.ok(zoomedOut.iconPx < mid.iconPx && mid.iconPx < zoomedIn.iconPx);
  assert.equal(zoomedOut.showLabel, false);
  assert.equal(mid.showLabel, true);
  assert.equal(zoomedIn.showLabel, true);
});

test('computePolygonCentroid and findNearestDistrictId handle custom polygons and empty lists', () => {
  const center = computePolygonCentroid([
    [35.68, -0.66],
    [35.68, -0.64],
    [35.66, -0.64],
    [35.66, -0.66],
  ]);
  assert.equal(center.lat, 35.67);
  assert.equal(center.lng, -0.65);

  assert.equal(findNearestDistrictId(35.67, -0.65, []), undefined);
  const nearest = findNearestDistrictId(35.7, -0.63, [
    { id: 'far', centerLatLng: { lat: 35.85, lng: -0.31 } },
    { id: 'near', centerLatLng: { lat: 35.698, lng: -0.633 } },
  ]);
  assert.equal(nearest, 'near');
});

test('transformOpenFreeMapToGtaStyle strips place labels by default and applies GTA colors', () => {
  const sample = {
    version: 8,
    layers: [
      { id: 'background', type: 'background', paint: { 'background-color': '#000' } },
      { id: 'highway_minor', type: 'line', paint: { 'line-color': '#111' } },
      { id: 'landcover_wood', type: 'fill', paint: { 'fill-pattern': 'wood-pattern' } },
      { id: 'highway_name_other', type: 'symbol', paint: {} },
      { id: 'place_city', type: 'symbol', paint: {} },
    ],
  };

  const clean = transformOpenFreeMapToGtaStyle(sample) as {
    layers: { id: string; paint: Record<string, unknown> }[];
  };
  assert.equal(clean.layers.length, 3);
  assert.equal(clean.layers[0].paint['background-color'], '#141820');
  assert.equal(clean.layers[1].paint['line-color'], '#5C6B82');
  assert.equal(clean.layers[2].paint['fill-pattern'], undefined);
  assert.equal(clean.layers[2].paint['fill-color'], '#16221E');

  const withStreets = transformOpenFreeMapToGtaStyle(sample, {
    showStreetNames: true,
  }) as { layers: { id: string }[] };
  assert.equal(withStreets.layers.length, 4);
  assert.ok(withStreets.layers.some((l) => l.id === 'highway_name_other'));
  assert.ok(!withStreets.layers.some((l) => l.id === 'place_city'));
});

test('markerCatalog includes all requested icon types and resolves personal member homes cleanly', () => {
  const expectedIds = [
    'stadium',
    'restaurant',
    'cafe',
    'shop',
    'gaming',
    'chill',
    'home',
    'meetup',
    'mission',
    'lore_signal',
  ] as const;

  const selectableIds = SELECTABLE_MARKER_CATEGORIES.map((c) => c.id);
  for (const id of expectedIds) {
    assert.ok(selectableIds.includes(id), `Missing selectable category: ${id}`);
    assert.ok(MARKER_CATALOG[id].svgPath.length > 10);
  }

  const members: Pick<Member, 'id' | 'name' | 'accentColor'>[] = [
    { id: 'rashid', name: 'ياسين', accentColor: '#E5A93C' },
    { id: 'sultan', name: 'ياسر', accentColor: '#38BDF8' },
    { id: 'fahad', name: 'سيفو', accentColor: '#22C55E' },
  ];

  const yasserHome = resolveMarkerVisuals('home', 'sultan', members);
  assert.equal(yasserHome.label, 'منزل ياسر');
  assert.equal(yasserHome.color, '#38BDF8');

  const stadium = resolveMarkerVisuals('stadium', undefined, members);
  assert.equal(stadium.label, 'ملعب');
  assert.equal(stadium.color, '#22C55E');
});

test('evaluateUnResolution and getMemberMonthlyVetoUsage enforce yes/no majority and 1 veto per month', () => {
  const resolutions: UnResolution[] = [
    {
      id: 'u1',
      title: 'قرار 1',
      description: 'وصف',
      authorId: 'rashid',
      monthKey: '2026-12',
      createdAt: 'الآن',
      votes: { rashid: 'yes', sultan: 'yes' },
    },
    {
      id: 'u2',
      title: 'قرار 2',
      description: 'وصف',
      authorId: 'sultan',
      monthKey: '2026-12',
      createdAt: 'الآن',
      votes: { rashid: 'yes', sultan: 'yes' },
      vetoedBy: 'fahad',
    },
    {
      id: 'u3',
      title: 'قرار 3',
      description: 'وصف',
      authorId: 'fahad',
      monthKey: '2026-11',
      createdAt: 'الماضي',
      votes: { fahad: 'no', rashid: 'no' },
    },
  ];

  assert.equal(evaluateUnResolution(resolutions[0]).status, 'passed');
  assert.equal(evaluateUnResolution(resolutions[1]).status, 'vetoed');
  assert.equal(evaluateUnResolution(resolutions[2]).status, 'rejected');

  const fahadDec = getMemberMonthlyVetoUsage(resolutions, 'fahad', '2026-12');
  assert.equal(fahadDec.used, true);
  assert.equal(fahadDec.remaining, 0);

  const rashidDec = getMemberMonthlyVetoUsage(resolutions, 'rashid', '2026-12');
  assert.equal(rashidDec.used, false);
  assert.equal(rashidDec.remaining, 1);

  // Veto resets in a different month
  const fahadJan = getMemberMonthlyVetoUsage(resolutions, 'fahad', '2027-01');
  assert.equal(fahadJan.used, false);
  assert.equal(fahadJan.remaining, 1);
});

test('computeMemberBadges awards Golden Pen, Veto King, Budget Captain, League Leader, and Goal Driver automatically', () => {
  const members: Member[] = [
    {
      id: 'rashid',
      name: 'ياسين',
      loreTitle: 'الشبح',
      deviceLabel: 'iPhone',
      avatarUrl: '',
      accentColor: '#E5A93C',
      presence: 'available',
      customStatus: '',
      personalBalance: 1000,
      location: {
        lat: 35.69,
        lng: -0.63,
        mapX: 50,
        mapY: 50,
        districtId: 'd1',
        lorePlaceName: 'الحي الملكي',
        source: 'manual',
        updatedAt: 'الآن',
      },
    },
    {
      id: 'sultan',
      name: 'ياسر',
      loreTitle: 'الراصد',
      deviceLabel: 'Redmi',
      avatarUrl: '',
      accentColor: '#38BDF8',
      presence: 'trading',
      customStatus: '',
      personalBalance: 800,
      location: {
        lat: 35.7,
        lng: -0.62,
        mapX: 40,
        mapY: 40,
        districtId: 'd1',
        lorePlaceName: 'الحي الملكي',
        source: 'manual',
        updatedAt: 'الآن',
      },
    },
    {
      id: 'fahad',
      name: 'سيفو',
      loreTitle: 'المهندس',
      deviceLabel: 'Redmi',
      avatarUrl: '',
      accentColor: '#22C55E',
      presence: 'mission',
      customStatus: '',
      personalBalance: 900,
      location: {
        lat: 35.68,
        lng: -0.64,
        mapX: 60,
        mapY: 60,
        districtId: 'd2',
        lorePlaceName: 'الكورنيش',
        source: 'manual',
        updatedAt: 'الآن',
      },
    },
  ];

  const words: LexiconWord[] = [
    {
      id: 'w1',
      term: 'النبضة',
      meaning: 'بداية الحركة',
      example: 'أطلق النبضة',
      loreContext: 'وهران',
      authorId: 'rashid',
      monthKey: '2026-12',
      createdAt: 'الآن',
      ratings: { sultan: 95, fahad: 90 },
    },
  ];
  const transactions: WalletTransaction[] = [
    {
      id: 't1',
      memberId: 'sultan',
      walletType: 'shared',
      direction: 'in',
      amount: 1500,
      note: 'إيداع شهري',
      createdAt: 'الآن',
    },
  ];
  const resolutions: UnResolution[] = [
    {
      id: 'u1',
      title: 'قرار اختبار',
      description: 'وصف',
      authorId: 'rashid',
      monthKey: '2026-12',
      createdAt: 'الآن',
      votes: { rashid: 'yes' },
      vetoedBy: 'fahad',
    },
  ];
  const goals: ClubGoal[] = [
    {
      id: 'g1',
      title: 'رحلة قادمة',
      description: 'تجهيز رحلة',
      category: 'finance',
      currentValue: 2000,
      targetValue: 5000,
      unit: 'DA',
      contributions: { rashid: 1200, sultan: 800 },
    },
  ];

  const leaderboard = computeLeaderboard({
    members,
    achievements: [],
    transactions,
    words,
    activeMonthKey: '2026-12',
  });

  const rashidBadges = computeMemberBadges({
    memberId: 'rashid',
    members,
    leaderboard,
    achievements: [],
    transactions,
    words,
    resolutions,
    districts: [],
    markers: [],
    goals,
    messages: [],
    snaps: [],
    posts: [],
    activeMonthKey: '2026-12',
  });

  const sultanBadges = computeMemberBadges({
    memberId: 'sultan',
    members,
    leaderboard,
    achievements: [],
    transactions,
    words,
    resolutions,
    districts: [],
    markers: [],
    goals,
    messages: [],
    snaps: [],
    posts: [],
    activeMonthKey: '2026-12',
  });

  const fahadBadges = computeMemberBadges({
    memberId: 'fahad',
    members,
    leaderboard,
    achievements: [],
    transactions,
    words,
    resolutions,
    districts: [],
    markers: [],
    goals,
    messages: [],
    snaps: [],
    posts: [],
    activeMonthKey: '2026-12',
  });

  assert.equal(rashidBadges.find((b) => b.id === 'golden_pen')?.earned, true);
  assert.equal(rashidBadges.find((b) => b.id === 'goal_driver')?.earned, true);
  assert.equal(sultanBadges.find((b) => b.id === 'budget_captain')?.earned, true);
  assert.equal(sultanBadges.find((b) => b.id === 'league_leader')?.earned, true);
  assert.equal(fahadBadges.find((b) => b.id === 'veto_king')?.earned, true);
  assert.equal(
    rashidBadges.some((b) => (b.id as string) === 'oran_explorer' || b.title === 'مستكشف وهران'),
    false
  );
  assert.equal(rashidBadges.find((b) => b.id === 'oudna_user')?.title, 'مستخدم العودنة');
  assert.equal(rashidBadges.find((b) => b.id === 'oudna_user')?.earned, false);

  const activeRashidBadges = computeMemberBadges({
    memberId: 'rashid',
    members,
    leaderboard,
    achievements: [],
    transactions,
    words,
    resolutions,
    districts: [],
    markers: [],
    goals,
    messages: [],
    snaps: [],
    posts: [],
    oudnaVotes: [
      {
        id: '2026-12_sultan',
        monthKey: '2026-12',
        voterId: 'sultan',
        nomineeId: 'rashid',
        updatedAt: 'الآن',
      },
      {
        id: '2026-12_fahad',
        monthKey: '2026-12',
        voterId: 'fahad',
        nomineeId: 'rashid',
        updatedAt: 'الآن',
      },
    ],
    activeMonthKey: '2026-12',
  });
  assert.equal(activeRashidBadges.find((b) => b.id === 'oudna_user')?.earned, true);

  const wrapped = computeMonthlyWrapped({
    members,
    leaderboard,
    words,
    transactions,
    tradingBalance: 500,
    districts: [
      {
        id: 'd1',
        loreName: 'الحي الملكي',
        realAreaRef: 'وسط المدينة',
        threatLevel: 'low',
        riskSummary: 'آمن',
        loreNotes: '',
        sharedRevealed: true,
        revealedBy: ['rashid'],
        coordinates: [
          [35.69, -0.63],
          [35.7, -0.62],
          [35.68, -0.64],
        ],
        centerLatLng: { lat: 35.69, lng: -0.63 },
      },
    ],
    markers: [],
    snaps: [],
    messages: [],
    resolutions,
    activeMonthKey: '2026-12',
  });

  assert.equal(wrapped.monthLabel, 'ديسمبر 2026');
  assert.equal(wrapped.leaderName, 'ياسر');
  assert.equal(wrapped.bestWordTerm, 'النبضة');
  assert.equal(wrapped.sharedFundBalance, 1500);
  assert.equal(wrapped.topDistrictName, 'الحي الملكي');
});

test('computeFinancialGoalBreakdown computes per-member amounts and percentages cleanly', () => {
  const members: Member[] = [
    {
      id: 'rashid',
      name: 'ياسين',
      loreTitle: '',
      deviceLabel: '',
      avatarUrl: '',
      accentColor: '#E5A93C',
      presence: 'available',
      customStatus: '',
      personalBalance: 0,
      location: {
        lat: 0,
        lng: 0,
        mapX: 0,
        mapY: 0,
        districtId: '',
        lorePlaceName: '',
        source: 'manual',
        updatedAt: '',
      },
    },
    {
      id: 'sultan',
      name: 'ياسر',
      loreTitle: '',
      deviceLabel: '',
      avatarUrl: '',
      accentColor: '#38BDF8',
      presence: 'available',
      customStatus: '',
      personalBalance: 0,
      location: {
        lat: 0,
        lng: 0,
        mapX: 0,
        mapY: 0,
        districtId: '',
        lorePlaceName: '',
        source: 'manual',
        updatedAt: '',
      },
    },
    {
      id: 'fahad',
      name: 'سيفو',
      loreTitle: '',
      deviceLabel: '',
      avatarUrl: '',
      accentColor: '#22C55E',
      presence: 'available',
      customStatus: '',
      personalBalance: 0,
      location: {
        lat: 0,
        lng: 0,
        mapX: 0,
        mapY: 0,
        districtId: '',
        lorePlaceName: '',
        source: 'manual',
        updatedAt: '',
      },
    },
  ];

  const goal: ClubGoal = {
    id: 'g_trip',
    title: 'رحلة تلمسان',
    description: 'صندوق الرحلة',
    category: 'finance',
    currentValue: 6000,
    targetValue: 10000,
    unit: 'DA',
    contributions: { rashid: 3000, sultan: 1500, fahad: 1500 },
  };

  const breakdown = computeFinancialGoalBreakdown(goal, members);
  assert.equal(breakdown.completionPercent, 60);
  assert.equal(breakdown.remainingValue, 4000);
  assert.equal(breakdown.byMember[0].percentOfContributed, 50);
  assert.equal(breakdown.byMember[1].percentOfContributed, 25);
  assert.equal(breakdown.byMember[2].percentOfContributed, 25);
});

test('filterActiveStories keeps stories under 24h and removes expired stories cleanly', () => {
  const baseNow = 1_800_000_000_000;
  const freshSnap: InstantSnap = {
    id: 'sn_fresh',
    senderId: 'rashid',
    caption: 'قهوة الصباح',
    imageUrl: '',
    districtName: 'الحي الملكي',
    createdAt: 'منذ ساعتين',
    createdAtMs: baseNow - 2 * 60 * 60 * 1000,
    expiresAtMs: baseNow + 22 * 60 * 60 * 1000,
    reactions: [],
  };
  const expiredSnap: InstantSnap = {
    id: 'sn_old',
    senderId: 'sultan',
    caption: 'لقطة قديمة',
    imageUrl: '',
    districtName: 'الساحل',
    createdAt: 'منذ يومين',
    createdAtMs: baseNow - STORY_TTL_MS - 60_000,
    expiresAtMs: baseNow - 60_000,
    reactions: [],
  };

  assert.equal(isStoryActive(freshSnap, baseNow), true);
  assert.equal(isStoryActive(expiredSnap, baseNow), false);
  const active = filterActiveStories([freshSnap, expiredSnap], baseNow);
  assert.equal(active.length, 1);
  assert.equal(active[0].id, 'sn_fresh');
  assert.equal(formatRemainingStoryHours(freshSnap, baseNow), 'متبقي 22 س');
  assert.equal(formatRemainingStoryHours(expiredSnap, baseNow), 'منتهية');
});

test('toggleReactionVote keeps Like and Dislike mutually exclusive per member', () => {
  // 1. Add Like
  const step1 = toggleReactionVote(['sultan'], ['fahad'], 'rashid', 'like');
  assert.deepEqual(step1.likes, ['sultan', 'rashid']);
  assert.deepEqual(step1.dislikes, ['fahad']);

  // 2. Switch from Like -> Dislike removes Like for rashid while preserving other members
  const step2 = toggleReactionVote(step1.likes, step1.dislikes, 'rashid', 'dislike');
  assert.deepEqual(step2.likes, ['sultan']);
  assert.deepEqual(step2.dislikes, ['fahad', 'rashid']);

  // 3. Double-tap Like switches Dislike -> Like and never unlikes
  const step3 = applyDoubleTapLike(step2.likes, step2.dislikes, 'rashid');
  assert.deepEqual(step3.likes, ['sultan', 'rashid']);
  assert.deepEqual(step3.dislikes, ['fahad']);

  // 4. Repeated double-tap keeps Like intact
  const step4 = applyDoubleTapLike(step3.likes, step3.dislikes, 'rashid');
  assert.deepEqual(step4.likes, ['sultan', 'rashid']);
  assert.deepEqual(step4.dislikes, ['fahad']);

  // 5. Clicking Like again removes Like cleanly
  const step5 = toggleReactionVote(step4.likes, step4.dislikes, 'rashid', 'like');
  assert.deepEqual(step5.likes, ['sultan']);
  assert.deepEqual(step5.dislikes, ['fahad']);
});

test('determineOudnaWinner resolves monthly winner, ties, and rolls over across months', () => {
  assert.equal(getCurrentMonthKey(new Date('2026-12-14T12:00:00Z')), '2026-12');

  const votes: OudnaVote[] = [
    { id: '2026-12_rashid', monthKey: '2026-12', voterId: 'rashid', nomineeId: 'sultan', updatedAt: 'الآن' },
    { id: '2026-12_fahad', monthKey: '2026-12', voterId: 'fahad', nomineeId: 'rashid', updatedAt: 'الآن' },
  ];
  const tieResult = determineOudnaWinner(votes, '2026-12');
  assert.equal(tieResult.isTie, true);
  assert.equal(tieResult.winnerId, null);
  assert.deepEqual(tieResult.tiedMembers, ['rashid', 'sultan']);

  const brokenTie = determineOudnaWinner(
    [
      ...votes,
      { id: '2026-12_sultan', monthKey: '2026-12', voterId: 'sultan', nomineeId: 'sultan', updatedAt: 'الآن' },
    ],
    '2026-12'
  );
  assert.equal(brokenTie.isTie, false);
  assert.equal(brokenTie.winnerId, 'sultan');
  assert.equal(brokenTie.winnerVotes, 2);

  // Next month rolls over cleanly with zero votes until cast in the new month
  const nextMonth = determineOudnaWinner(
    [
      ...votes,
      { id: '2026-12_sultan', monthKey: '2026-12', voterId: 'sultan', nomineeId: 'sultan', updatedAt: 'الآن' },
    ],
    '2027-01'
  );
  assert.equal(nextMonth.winnerId, null);
  assert.equal(nextMonth.totalVotes, 0);
});

test('computeSplitBalances calculates net owes, minimal settlements, solidarity points, and solidarity badge', () => {
  const members: Member[] = [
    {
      id: 'rashid',
      name: 'ياسين',
      loreTitle: '',
      deviceLabel: '',
      avatarUrl: '',
      accentColor: '#059669',
      presence: 'available',
      customStatus: '',
      personalBalance: 0,
      location: { lat: 0, lng: 0, mapX: 0, mapY: 0, districtId: '', lorePlaceName: '', source: 'manual', updatedAt: '' },
    },
    {
      id: 'sultan',
      name: 'ياسر',
      loreTitle: '',
      deviceLabel: '',
      avatarUrl: '',
      accentColor: '#38BDF8',
      presence: 'available',
      customStatus: '',
      personalBalance: 0,
      location: { lat: 0, lng: 0, mapX: 0, mapY: 0, districtId: '', lorePlaceName: '', source: 'manual', updatedAt: '' },
    },
    {
      id: 'fahad',
      name: 'سيفو',
      loreTitle: '',
      deviceLabel: '',
      avatarUrl: '',
      accentColor: '#22C55E',
      presence: 'available',
      customStatus: '',
      personalBalance: 0,
      location: { lat: 0, lng: 0, mapX: 0, mapY: 0, districtId: '', lorePlaceName: '', source: 'manual', updatedAt: '' },
    },
  ];

  const expenses: SplitExpense[] = [
    {
      id: 'sp1',
      title: 'عشاء الكورنيش',
      totalAmount: 3000,
      paidBy: 'rashid',
      participants: ['rashid', 'sultan', 'fahad'],
      settledBy: ['fahad'],
      monthKey: '2026-12',
      createdAt: 'الآن',
      createdAtMs: 1000,
    },
  ];

  const res = computeSplitBalances(expenses, members);
  assert.equal(res.totalSpent, 3000);
  assert.equal(res.unsettledBillsCount, 1);
  assert.deepEqual(res.settlements, [
    { fromMemberId: 'sultan', toMemberId: 'rashid', amount: 1000 },
  ]);
  assert.equal(res.byMember.find((b) => b.memberId === 'rashid')?.solidarityPoints, 2);
  assert.equal(res.byMember.find((b) => b.memberId === 'fahad')?.solidarityPoints, 1);
  assert.equal(res.byMember.find((b) => b.memberId === 'sultan')?.solidarityPoints, 0);

  const challenges: WeeklyChallenge[] = [
    {
      id: 'wc1',
      title: 'زيارة حي جديد',
      description: 'استكشاف حي وهراني جديد',
      points: 4,
      weekKey: getCurrentWeekKey(new Date('2026-12-15T12:00:00Z')),
      createdBy: 'rashid',
      completedBy: ['sultan'],
      createdAt: 'الآن',
      createdAtMs: 1000,
    },
  ];
  assert.equal(computeWeeklyChallengePoints(challenges, 'sultan'), 4);

  const board = computeLeaderboard({
    members,
    achievements: [],
    transactions: [],
    words: [],
    splitExpenses: expenses,
    weeklyChallenges: challenges,
    activeMonthKey: '2026-12',
  });
  assert.equal(board.find((r) => r.memberId === 'sultan')?.challengePoints, 4);
  assert.equal(board.find((r) => r.memberId === 'rashid')?.solidarityPoints, 2);

  const rashidBadges = computeMemberBadges({
    memberId: 'rashid',
    members,
    leaderboard: board,
    achievements: [],
    transactions: [],
    words: [],
    resolutions: [],
    districts: [],
    markers: [],
    goals: [],
    messages: [],
    snaps: [],
    posts: [],
    splitExpenses: expenses,
    activeMonthKey: '2026-12',
  });
  const sultanBadges = computeMemberBadges({
    memberId: 'sultan',
    members,
    leaderboard: board,
    achievements: [],
    transactions: [],
    words: [],
    resolutions: [],
    districts: [],
    markers: [],
    goals: [],
    messages: [],
    snaps: [],
    posts: [],
    splitExpenses: expenses,
    activeMonthKey: '2026-12',
  });
  assert.equal(rashidBadges.length, 8);
  assert.equal(rashidBadges.find((b) => b.id === 'solidarity')?.earned, true);
  assert.equal(sultanBadges.find((b) => b.id === 'solidarity')?.earned, false);
});

test('computePlaceRatingStats, computeHallOfFameArchive, and computeCatchUpSummary summarize activity accurately', () => {
  const members: Member[] = [
    {
      id: 'rashid',
      name: 'ياسين',
      loreTitle: '',
      deviceLabel: '',
      avatarUrl: '',
      accentColor: '#059669',
      presence: 'available',
      customStatus: '',
      personalBalance: 0,
      location: { lat: 0, lng: 0, mapX: 0, mapY: 0, districtId: '', lorePlaceName: '', source: 'manual', updatedAt: '' },
    },
    {
      id: 'sultan',
      name: 'ياسر',
      loreTitle: '',
      deviceLabel: '',
      avatarUrl: '',
      accentColor: '#38BDF8',
      presence: 'available',
      customStatus: '',
      personalBalance: 0,
      location: { lat: 0, lng: 0, mapX: 0, mapY: 0, districtId: '', lorePlaceName: '', source: 'manual', updatedAt: '' },
    },
    {
      id: 'fahad',
      name: 'سيفو',
      loreTitle: '',
      deviceLabel: '',
      avatarUrl: '',
      accentColor: '#22C55E',
      presence: 'available',
      customStatus: '',
      personalBalance: 0,
      location: { lat: 0, lng: 0, mapX: 0, mapY: 0, districtId: '', lorePlaceName: '', source: 'manual', updatedAt: '' },
    },
  ];

  const ratingStats = computePlaceRatingStats({
    rashid: { memberId: 'rashid', stars: 5, note: 'ممتاز', updatedAt: 'الآن', updatedAtMs: 2 },
    sultan: { memberId: 'sultan', stars: 4, note: 'مقبول', updatedAt: 'الآن', updatedAtMs: 1 },
  });
  assert.equal(ratingStats.average, 4.5);
  assert.equal(ratingStats.count, 2);

  const memories: SavedMemory[] = [
    {
      id: 'mem1',
      senderId: 'rashid',
      savedBy: 'sultan',
      caption: 'ذكرى وهران',
      imageUrl: '',
      districtName: 'الحي الملكي',
      monthKey: '2026-11',
      createdAt: '2026-11-20',
      createdAtMs: 1000,
    },
  ];

  const archive = computeHallOfFameArchive({
    members,
    leaderboard: [
      {
        memberId: 'rashid',
        achievementPoints: 5,
        walletDepositPoints: 0,
        wordPoints: 0,
        goldenPenBonus: 0,
        challengePoints: 0,
        solidarityPoints: 0,
        totalPoints: 5,
        hasGoldenPen: false,
      },
    ],
    words: [
      {
        id: 'w_nov',
        term: 'صمود',
        meaning: 'ثبات',
        example: 'مثال',
        loreContext: 'وهران',
        authorId: 'fahad',
        monthKey: '2026-11',
        createdAt: '2026-11-10',
        ratings: { rashid: 90, sultan: 90 },
      },
    ],
    resolutions: [],
    oudnaVotes: [],
    savedMemories: memories,
    splitExpenses: [],
    activeMonthKey: '2026-12',
  });
  assert.equal(archive.length, 2);
  assert.equal(archive[0].monthKey, '2026-12');
  assert.equal(archive[1].monthKey, '2026-11');
  assert.equal(archive[1].bestWordTerm, 'صمود');
  assert.equal(archive[1].memoriesCount, 1);

  const messages: ChatMessage[] = [
    {
      id: 'm1',
      senderId: 'sultan',
      text: '@ياسين وصلت؟',
      mentions: ['rashid'],
      createdAt: 'الآن',
      createdAtMs: 5000,
      encryptedTag: 'ENC',
      reactions: [],
    },
  ];
  const posts: PrivatePost[] = [
    {
      id: 'p1',
      authorId: 'fahad',
      title: 'منشور',
      body: 'نص',
      createdAt: 'الآن',
      createdAtMs: 5500,
      acknowledgedBy: [],
    },
  ];
  const catchUp = computeCatchUpSummary({
    memberId: 'rashid',
    lastVisitAtMs: 2000,
    messages,
    posts,
    resolutions: [],
    oudnaVotes: [],
    splitExpenses: [],
    members,
    activeMonthKey: '2026-12',
  });
  assert.equal(catchUp.newMessagesCount, 1);
  assert.equal(catchUp.mentionsCount, 1);
  assert.equal(catchUp.newPostsCount, 1);
  assert.equal(catchUp.oudnaVotePending, true);
  assert.equal(catchUp.hasUpdates, true);
});


