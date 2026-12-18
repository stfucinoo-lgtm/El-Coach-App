export type MemberId = 'rashid' | 'sultan' | 'fahad';

export type PresenceCode =
  | 'available'
  | 'busy'
  | 'mission'
  | 'trading'
  | 'enroute';

export type ThreatLevel = 'low' | 'medium' | 'high' | 'critical';

export type NavSection =
  | 'overview'
  | 'map'
  | 'league'
  | 'vault'
  | 'un'
  | 'lexicon'
  | 'comms'
  | 'profile';

export interface Member {
  id: MemberId;
  name: string;
  loreTitle: string;
  deviceLabel: string;
  bio?: string;
  avatarUrl: string;
  coverUrl?: string | null;
  coverUpdatedAt?: number | null;
  accentColor: string;
  presence: PresenceCode;
  customStatus: string;
  personalBalance: number;
  pinnedBadgeId?: BadgeId | '';
  lastActiveAtMs?: number;
  location: {
    lat: number;
    lng: number;
    mapX: number; // 0-100 percentage on tactical sector canvas
    mapY: number; // 0-100 percentage on tactical sector canvas
    districtId: string;
    lorePlaceName: string;
    source: 'manual' | 'gps';
    updatedAt: string;
  };
}

export interface LoreDistrict {
  id: string;
  loreName: string;
  realAreaRef: string;
  threatLevel: ThreatLevel;
  riskSummary: string;
  loreNotes: string;
  sharedRevealed: boolean;
  revealedBy: MemberId[];
  crossedOut?: boolean;
  crossedOutReason?: string;
  coordinates: [number, number][]; // Array of [lat, lng] polygon vertices
  centerLatLng: { lat: number; lng: number };
}

export type MarkerCategory =
  | 'stadium'
  | 'restaurant'
  | 'cafe'
  | 'shop'
  | 'gaming'
  | 'chill'
  | 'home'
  | 'meetup'
  | 'mission'
  | 'drop'
  | 'trade_meet'
  | 'lore_signal';

export interface PlaceRating {
  memberId: MemberId;
  stars: 1 | 2 | 3 | 4 | 5;
  note: string;
  updatedAt: string;
  updatedAtMs?: number;
}

export interface LoreEventMarker {
  id: string;
  title: string;
  category: MarkerCategory;
  ownerId?: MemberId;
  districtId?: string;
  mapX?: number;
  mapY?: number;
  lat: number;
  lng: number;
  description: string;
  rewardPoints: number;
  status: 'active' | 'completed';
  crossedOut?: boolean;
  crossedOutReason?: string;
  ratings?: Partial<Record<MemberId, PlaceRating>>;
  createdBy: MemberId;
  timestamp: string;
}

export type VoteValue = 1 | -1;

export interface Achievement {
  id: string;
  title: string;
  description: string;
  authorId: MemberId;
  category: 'lore' | 'field' | 'finance' | 'discipline';
  createdAt: string;
  votes: Partial<Record<MemberId, VoteValue>>;
}

export interface WalletTransaction {
  id: string;
  memberId: MemberId;
  walletType: 'personal' | 'shared';
  direction: 'in' | 'out';
  amount: number;
  note: string;
  createdAt: string;
}

export interface TradeUpdate {
  id: string;
  authorId: MemberId;
  asset: string;
  side: 'long' | 'short' | 'note';
  pnlChange: number;
  summary: string;
  createdAt: string;
}

export interface ClubGoal {
  id: string;
  title: string;
  description: string;
  category: 'finance' | 'trading' | 'map' | 'league';
  currentValue: number;
  targetValue: number;
  unit: string;
  contributions?: Partial<Record<MemberId, number>>;
}

export interface LexiconWord {
  id: string;
  term: string;
  meaning: string;
  example: string;
  loreContext: string;
  authorId: MemberId;
  monthKey: string; // e.g. '2026-12'
  createdAt: string;
  ratings: Partial<Record<MemberId, number>>; // 0..100 per member
}

export type ChatMessageKind = 'text' | 'voice' | 'poll' | 'place';

export interface ChatPollOption {
  id: string;
  text: string;
  votes: MemberId[];
}

export interface ChatPoll {
  question: string;
  options: ChatPollOption[];
}

export interface ChatReplyMeta {
  messageId: string;
  senderId: MemberId;
  senderName: string;
  excerpt: string;
}

export interface ChatPlaceCard {
  markerId: string;
  title: string;
  category: MarkerCategory;
  districtName?: string;
  lat: number;
  lng: number;
}

export interface ChatMessage {
  id: string;
  senderId: MemberId;
  text: string;
  kind?: ChatMessageKind;
  audioUrl?: string;
  audioDurationSec?: number;
  poll?: ChatPoll;
  replyTo?: ChatReplyMeta;
  mentions?: MemberId[];
  placeCard?: ChatPlaceCard;
  createdAt: string;
  createdAtMs?: number;
  encryptedTag: string;
  reactions: MemberId[];
}

export interface InstantSnap {
  id: string;
  senderId: MemberId;
  caption: string;
  imageUrl: string;
  mediaId?: string;
  districtName: string;
  createdAt: string;
  createdAtMs?: number;
  expiresAtMs?: number;
  reactions: MemberId[];
}

export interface SavedMemory {
  id: string;
  snapId?: string;
  senderId: MemberId;
  savedBy: MemberId;
  caption: string;
  imageUrl: string;
  mediaId?: string;
  districtName: string;
  monthKey: string;
  createdAt: string;
  createdAtMs: number;
}

export interface PrivatePost {
  id: string;
  authorId: MemberId;
  title: string;
  body: string;
  imageUrl?: string;
  imageUrls?: string[];
  mediaIds?: string[];
  createdAt: string;
  createdAtMs?: number;
  acknowledgedBy: MemberId[];
  likes?: MemberId[];
  dislikes?: MemberId[];
}

export interface PostComment {
  id: string;
  postId: string;
  authorId: MemberId;
  text: string;
  imageUrl?: string;
  mediaId?: string;
  createdAt: string;
  createdAtMs?: number;
  likes?: MemberId[];
  dislikes?: MemberId[];
}

export interface ScoringRulesConfig {
  depositUnitAmount: number; // e.g. 100 DA = +1 point
  depositPointsPerUnit: number;
  wordTierHighMin: number; // >= 80
  wordTierHighPoints: number; // +3
  wordTierMidMin: number; // >= 50
  wordTierMidPoints: number; // +2
  wordTierLowPoints: number; // +1
  goldenPenMonthlyBonus: number; // +5
}

export interface MapGeoBounds {
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
}

export type UnVoteChoice = 'yes' | 'no';

export interface UnResolution {
  id: string;
  title: string;
  description: string;
  authorId: MemberId;
  monthKey: string; // e.g. '2026-12'
  createdAt: string;
  votes: Partial<Record<MemberId, UnVoteChoice>>;
  vetoedBy?: MemberId;
}

export type BadgeId =
  | 'golden_pen'
  | 'veto_king'
  | 'budget_captain'
  | 'league_leader'
  | 'oudna_user'
  | 'comms_spark'
  | 'goal_driver'
  | 'solidarity';

export interface MemberBadge {
  id: BadgeId;
  title: string;
  subtitle: string;
  metricLabel: string;
  tier: 'gold' | 'emerald' | 'sky' | 'amber' | 'violet';
  earned: boolean;
}

export interface SplitExpense {
  id: string;
  title: string;
  totalAmount: number;
  paidBy: MemberId;
  participants: MemberId[];
  settledBy: MemberId[];
  note?: string;
  monthKey: string;
  createdAt: string;
  createdAtMs: number;
}

export interface SplitSettlement {
  fromMemberId: MemberId;
  toMemberId: MemberId;
  amount: number;
}

export interface WeeklyChallenge {
  id: string;
  title: string;
  description: string;
  points: number;
  weekKey: string;
  createdBy: MemberId;
  completedBy: MemberId[];
  createdAt: string;
  createdAtMs: number;
}

export interface HallOfFameMonthEntry {
  monthKey: string;
  monthLabel: string;
  leaderId: MemberId | null;
  leaderName: string;
  leaderPoints: number;
  oudnaWinnerId: MemberId | null;
  oudnaWinnerName: string;
  oudnaVotesCount: number;
  bestWordTerm: string;
  bestWordAuthorName: string;
  bestWordScore: number;
  topSolidarityId: MemberId | null;
  topSolidarityName: string;
  topSolidarityTotal: number;
  resolutionsCount: number;
  memoriesCount: number;
}

export interface CatchUpSummary {
  hasUpdates: boolean;
  newMessagesCount: number;
  mentionsCount: number;
  newPostsCount: number;
  pendingUnVotesCount: number;
  oudnaVotePending: boolean;
  unsettledSplitsOwed: number;
  totalActionable: number;
}

export type TypingActivity = 'idle' | 'typing' | 'recording';

export interface MediaChunk {
  id: string; // e.g. `${mediaId}_${chunkIndex}`
  mediaId: string;
  chunkIndex: number;
  totalChunks: number;
  mimeType: string;
  data: string;
  createdAtMs: number;
}

export interface MonthlyWrappedSummary {
  monthKey: string;
  monthLabel: string;
  leaderMemberId: MemberId | null;
  leaderName: string;
  leaderPoints: number;
  bestWordTerm: string;
  bestWordAuthorName: string;
  bestWordScore: number;
  sharedFundBalance: number;
  tradingBalance: number;
  combinedFinancialTotal: number;
  topDistrictName: string;
  topDistrictVisits: number;
  totalMessages: number;
  totalResolutions: number;
}

export interface OudnaVote {
  id: string; // e.g. '2026-12_rashid'
  monthKey: string; // e.g. '2026-12'
  voterId: MemberId;
  nomineeId: MemberId;
  updatedAt: string;
  updatedAtMs?: number;
}

export interface CallPeer {
  id: MemberId;
  authorId: string;
  sessionId: string;
  mode: 'audio' | 'video';
  micMuted: boolean;
  camOn: boolean;
  active: boolean;
  updatedAtMs: number;
  heartbeatAtMs?: number;
}

export interface CallSignal {
  id: string;
  fromSeat: MemberId;
  toSeat: MemberId;
  callSessionId: string;
  kind: 'offer' | 'answer' | 'ice' | 'bye';
  payload: string;
  authorId: string;
  createdAtMs: number;
}

export interface NotificationPrefs {
  enabled: boolean;
  notifyChat: boolean;
  notifyPosts?: boolean;
  notifyUn: boolean;
  notifySnaps: boolean;
  notifyCalls: boolean;
}

