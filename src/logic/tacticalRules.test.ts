import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateAchievementPoints,
  calculateDepositPoints,
  calculateWordRating,
  computeLeaderboard,
  computePolygonCentroid,
  computeZoomMarkerScale,
  determineGoldenPenWinner,
  evaluateUnResolution,
  findNearestDistrictId,
  getMemberMonthlyVetoUsage,
  latLngToMapPercent,
  mapPercentToLatLng,
  transformOpenFreeMapToGtaStyle,
} from './tacticalRules';
import {
  MARKER_CATALOG,
  resolveMarkerVisuals,
  SELECTABLE_MARKER_CATEGORIES,
} from '../data/markerCatalog';
import type { Achievement, LexiconWord, Member, UnResolution, WalletTransaction } from '../types/club';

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

