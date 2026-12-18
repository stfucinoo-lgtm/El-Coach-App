import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  INITIAL_ACHIEVEMENTS,
  INITIAL_DISTRICTS,
  INITIAL_GOALS,
  INITIAL_MARKERS,
  INITIAL_MEMBERS,
  INITIAL_MESSAGES,
  INITIAL_POSTS,
  INITIAL_SAVED_MEMORIES,
  INITIAL_SNAPS,
  INITIAL_SPLIT_EXPENSES,
  INITIAL_TRADES,
  INITIAL_TRANSACTIONS,
  INITIAL_UN_RESOLUTIONS,
  INITIAL_WEEKLY_CHALLENGES,
  INITIAL_WORDS,
} from '../data/seedData';
import {
  auth,
  getRedirectResult,
  googleProvider,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  type User,
} from '../firebase';
import {
  filterFreshCallPeers,
  isMemberOnlineNow,
  mergeCallPeers,
  mergeCallSignals,
} from '../logic/callSignalingLogic';
import {
  applyDoubleTapLike,
  computeCatchUpSummary,
  computeHallOfFameArchive,
  computeLeaderboard,
  computeMemberBadges,
  computeMonthlyWrapped,
  computePolygonCentroid,
  computeSplitBalances,
  DEFAULT_SCORING_RULES,
  determineGoldenPenWinner,
  determineOudnaWinner,
  getCurrentMonthKey,
  getCurrentWeekKey,
  getMemberMonthlyVetoUsage,
  latLngToMapPercent,
  STORY_TTL_MS,
  toggleReactionVote,
  type MemberLeagueStanding,
  type OudnaMonthlyResult,
} from '../logic/tacticalRules';
import {
  cloudCastOudnaVote,
  cloudContributeToGoal,
  cloudCreateAchievement,
  cloudCreateDistrict,
  cloudCreateGoal,
  cloudCreateMarker,
  cloudCreateMessage,
  cloudCreatePost,
  cloudCreatePostComment,
  cloudCreateResolution,
  cloudCreateSavedMemory,
  cloudCreateSnap,
  cloudCreateSplitExpense,
  cloudCreateTrade,
  cloudCreateTransaction,
  cloudCreateWeeklyChallenge,
  cloudCreateWord,
  cloudDeleteCallSignal,
  cloudDeleteDistrict,
  cloudDeleteMarker,
  cloudDeleteSavedMemory,
  cloudDownloadOriginalMedia,
  cloudRateWord,
  cloudRemoveCallPeer,
  cloudSendCallSignal,
  cloudSetInviteOpen,
  cloudSetWorkspaceFog,
  cloudSetWorkspaceTradingBalance,
  cloudSwitchMemberSeat,
  cloudUpdateDistrict,
  cloudUpdateGoalValue,
  cloudUpdateMarker,
  cloudUpdateMarkerRatings,
  cloudUpdateMessageReactions,
  cloudUpdatePostAck,
  cloudUpdatePostCommentReactions,
  cloudUpdatePostReactions,
  cloudUpdateSeatBalance,
  cloudUpdateSeatLocation,
  cloudUpdateSeatOnlineHeartbeat,
  cloudUpdateSeatPinnedBadge,
  cloudUpdateSeatPresence,
  cloudUpdateSeatProfile,
  cloudUpdateSeatCover,
  cloudUpdateSnapReactions,
  cloudUpdateSplitExpenseSettled,
  cloudUpdateWeeklyChallengeCompleted,
  cloudUploadOriginalMedia,
  cloudUpsertCallPeer,
  cloudVetoResolution,
  cloudVoteAchievement,
  cloudVoteMessagePoll,
  cloudVoteResolution,
  ensureClubMembershipAndSeats,
  sanitizeAudioDataUrl,
  subscribeToCallRoom,
  subscribeToClubWorkspace,
} from '../services/firestoreSync';
import {
  compressCoverToDataUrl,
  mapCoverUploadError,
} from '../utils/coverMedia';
import { SquadWebRtcMesh, startMicLevelMonitor } from '../services/webrtcCall';
import {
  dispatchBackgroundPush,
  getActivePushEndpoint,
  getNotificationPermissionState,
  isAppleMobileDevice,
  isStandalonePwa,
  isWebPushSupported,
  loadNotificationPrefs,
  playNotificationChime,
  requestBrowserNotificationPermission,
  requestServerTestPush,
  saveNotificationPrefs,
  subscribeDeviceToWebPush,
  syncNotificationPrefsToServer,
  triggerSystemNotification,
  unlockNotificationAudio,
  type BrowserPermissionState,
  type ClubToastNotification,
} from '../services/notifications';
import type {
  Achievement,
  BadgeId,
  CallPeer,
  CallSignal,
  CatchUpSummary,
  ChatMessage,
  ChatReplyMeta,
  ClubGoal,
  HallOfFameMonthEntry,
  InstantSnap,
  LexiconWord,
  LoreDistrict,
  LoreEventMarker,
  Member,
  MemberBadge,
  MemberId,
  MonthlyWrappedSummary,
  NavSection,
  NotificationPrefs,
  OudnaVote,
  PlaceRating,
  PostComment,
  PresenceCode,
  PrivatePost,
  SavedMemory,
  ScoringRulesConfig,
  SplitExpense,
  TradeUpdate,
  TypingActivity,
  UnResolution,
  UnVoteChoice,
  VoteValue,
  WalletTransaction,
  WeeklyChallenge,
} from '../types/club';
import {
  loadOriginalMediaLocal,
  saveOriginalMediaLocal,
} from '../utils/originalMediaStore';
import { serializeStateForStorage } from '../utils/storageQuota';

const STORAGE_KEY = 'el_coach_app_clean_v7';
const VALID_SECTIONS: readonly NavSection[] = [
  'overview',
  'map',
  'league',
  'vault',
  'un',
  'lexicon',
  'comms',
  'profile',
];

function getInitialSectionFromUrl(): NavSection {
  if (typeof window === 'undefined') return 'overview';
  try {
    const param = new URLSearchParams(window.location.search).get('section');
    if (param && (VALID_SECTIONS as readonly string[]).includes(param)) {
      return param as NavSection;
    }
  } catch {
    // ignore URL errors
  }
  return 'overview';
}

const CALL_VIDEO_CONSTRAINTS: MediaTrackConstraints = {
  facingMode: 'user',
  width: { ideal: 640 },
  height: { ideal: 480 },
};

function unlockAudioPlaybackSession(): void {
  if (typeof window === 'undefined') return;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) return;
  try {
    const ctx = new AudioCtx();
    if (ctx.state === 'suspended') {
      void ctx.resume().finally(() => {
        void ctx.close().catch(() => undefined);
      });
    } else {
      void ctx.close().catch(() => undefined);
    }
  } catch {
    // Ignore AudioContext unlock errors
  }
}

interface PersistedState {
  activeMemberId: MemberId;
  members: Member[];
  districts: LoreDistrict[];
  personalFogMode: boolean;
  markers: LoreEventMarker[];
  achievements: Achievement[];
  transactions: WalletTransaction[];
  tradingBalance: number;
  trades: TradeUpdate[];
  goals: ClubGoal[];
  words: LexiconWord[];
  resolutions: UnResolution[];
  messages: ChatMessage[];
  snaps: InstantSnap[];
  posts: PrivatePost[];
  postComments: PostComment[];
  oudnaVotes: OudnaVote[];
  savedMemories: SavedMemory[];
  splitExpenses: SplitExpense[];
  weeklyChallenges: WeeklyChallenge[];
  scoringRules: ScoringRulesConfig;
}

const DEFAULT_STATE: PersistedState = {
  activeMemberId: 'rashid',
  members: INITIAL_MEMBERS,
  districts: INITIAL_DISTRICTS,
  personalFogMode: false,
  markers: INITIAL_MARKERS,
  achievements: INITIAL_ACHIEVEMENTS,
  transactions: INITIAL_TRANSACTIONS,
  tradingBalance: 0,
  trades: INITIAL_TRADES,
  goals: INITIAL_GOALS,
  words: INITIAL_WORDS,
  resolutions: INITIAL_UN_RESOLUTIONS,
  messages: INITIAL_MESSAGES,
  snaps: INITIAL_SNAPS,
  posts: INITIAL_POSTS,
  postComments: [],
  oudnaVotes: [],
  savedMemories: INITIAL_SAVED_MEMORIES,
  splitExpenses: INITIAL_SPLIT_EXPENSES,
  weeklyChallenges: INITIAL_WEEKLY_CHALLENGES,
  scoringRules: DEFAULT_SCORING_RULES,
};

const LAST_VISIT_STORAGE_KEY = 'el_coach_last_visit_v1';

function loadLastVisitMap(): Partial<Record<MemberId, number>> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(LAST_VISIT_STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Partial<Record<MemberId, number>>;
  } catch {
    return {};
  }
}

function saveLastVisitForMember(memberId: MemberId, tsMs: number): void {
  if (typeof window === 'undefined') return;
  try {
    const cur = loadLastVisitMap();
    cur[memberId] = tsMs;
    window.localStorage.setItem(LAST_VISIT_STORAGE_KEY, JSON.stringify(cur));
  } catch {
    // ignore storage quota
  }
}

function extractMentionedMemberIds(text: string, members: Member[]): MemberId[] {
  if (!text) return [];
  const matches = new Set<MemberId>();
  const lower = text.toLowerCase();
  for (const m of members) {
    const nameToken = `@${m.name.trim()}`.toLowerCase();
    const idToken = `@${m.id}`.toLowerCase();
    if ((nameToken.length > 1 && lower.includes(nameToken)) || lower.includes(idToken)) {
      matches.add(m.id);
    }
  }
  return Array.from(matches);
}

function loadInitialState(): PersistedState {
  if (typeof window === 'undefined') return DEFAULT_STATE;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_STATE;
    const parsed = JSON.parse(raw) as Partial<PersistedState>;
    return {
      ...DEFAULT_STATE,
      ...parsed,
    };
  } catch {
    return DEFAULT_STATE;
  }
}

interface ServerProfilePatch {
  name: string;
  avatarUrl: string;
  loreTitle?: string;
  deviceLabel?: string;
  bio?: string;
}

interface ServerProfileMap {
  rashid: ServerProfilePatch;
  sultan: ServerProfilePatch;
  fahad: ServerProfilePatch;
}

interface SessionApiResponse {
  hasPasscodeByMember?: Record<MemberId, boolean>;
  authenticated?: boolean;
  memberId?: MemberId | null;
  profiles?: ServerProfileMap;
  ok?: boolean;
  error?: string;
}

const DEFAULT_HAS_PASSCODE: Record<MemberId, boolean> = {
  rashid: false,
  sultan: false,
  fahad: false,
};

const LOCAL_AUTH_STORAGE_KEY = 'el_coach_static_auth_v1';

interface StaticAuthStore {
  hashes: Partial<Record<MemberId, string>>;
  activeMemberId: MemberId | null;
}

function loadStaticAuthStore(): StaticAuthStore {
  try {
    const raw = window.localStorage.getItem(LOCAL_AUTH_STORAGE_KEY);
    if (!raw) return { hashes: {}, activeMemberId: null };
    const parsed = JSON.parse(raw) as Partial<StaticAuthStore>;
    return {
      hashes: parsed.hashes ?? {},
      activeMemberId: parsed.activeMemberId ?? null,
    };
  } catch {
    return { hashes: {}, activeMemberId: null };
  }
}

function saveStaticAuthStore(store: StaticAuthStore): void {
  try {
    window.localStorage.setItem(LOCAL_AUTH_STORAGE_KEY, JSON.stringify(store));
  } catch {
    // ignore storage quota errors
  }
}

async function hashLocalPasscode(memberId: MemberId, passcode: string): Promise<string> {
  const bytes = new TextEncoder().encode(`el_coach:${memberId}:${passcode}`);
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return btoa(String.fromCharCode(...bytes));
}

function staticHasPasscodeMap(store: StaticAuthStore): Record<MemberId, boolean> {
  return {
    rashid: Boolean(store.hashes.rashid),
    sultan: Boolean(store.hashes.sultan),
    fahad: Boolean(store.hashes.fahad),
  };
}

function isJsonApiResponse(res: Response): boolean {
  const ct = res.headers.get('content-type') || '';
  return ct.includes('application/json');
}

function mergeServerProfiles(members: Member[], profiles?: ServerProfileMap): Member[] {
  if (!profiles) return members;
  return members.map((m) => {
    const patch = profiles[m.id];
    if (!patch) return m;
    return {
      ...m,
      name: patch.name || m.name,
      avatarUrl: patch.avatarUrl !== undefined ? patch.avatarUrl : m.avatarUrl,
      loreTitle: patch.loreTitle !== undefined ? patch.loreTitle : m.loreTitle,
      deviceLabel: patch.deviceLabel !== undefined ? patch.deviceLabel : m.deviceLabel,
      bio: patch.bio !== undefined ? patch.bio : m.bio,
    };
  });
}

interface ClubContextValue extends PersistedState {
  authLoading: boolean;
  authenticated: boolean;
  cloudConnected: boolean;
  cloudEmail: string | null;
  cloudInviteOpen: boolean;
  isCloudOwnerOrAdmin: boolean;
  cloudAuthError: string | null;
  clearCloudAuthError: () => void;
  hasPasscodeByMember: Record<MemberId, boolean>;
  loginWithGoogle: (preferredSeatId?: MemberId) => Promise<{ ok: boolean; error?: string }>;
  toggleCloudInviteOpen: (open: boolean) => Promise<void>;
  setupPasscodeAndLogin: (memberId: MemberId, passcode: string) => Promise<{ ok: boolean; error?: string }>;
  loginWithPasscode: (memberId: MemberId, passcode: string) => Promise<{ ok: boolean; error?: string }>;
  changeMemberPassword: (currentPasscode: string, newPasscode: string) => Promise<{ ok: boolean; error?: string }>;
  logoutSession: () => Promise<void>;
  updateMemberProfile: (
    name: string,
    avatarUrl: string,
    details?: {
      loreTitle?: string;
      deviceLabel?: string;
      bio?: string;
    }
  ) => Promise<{ ok: boolean; error?: string }>;
  updateMemberCover: (
    croppedBlob: Blob,
    onProgress: (pct: number) => void
  ) => Promise<{ ok: boolean; error?: string }>;
  removeMemberCover: () => Promise<{ ok: boolean; error?: string }>;
  activeSection: NavSection;
  setActiveSection: (section: NavSection) => void;
  selectedProfileId: MemberId;
  setSelectedProfileId: (memberId: MemberId) => void;
  openMemberProfile: (memberId: MemberId) => void;
  focusedMapMarkerId: string | null;
  openMapMarker: (markerId: string) => void;
  clearFocusedMapMarker: () => void;
  activeMember: Member;
  activeMonthKey: string;
  activeWeekKey: string;
  onlineByMember: Record<MemberId, boolean>;
  typingByMember: Partial<Record<MemberId, TypingActivity>>;
  setTypingActivity: (activity: TypingActivity) => void;
  leaderboard: MemberLeagueStanding[];
  badgesByMember: Record<MemberId, MemberBadge[]>;
  setPinnedBadge: (badgeId: BadgeId | '') => void;
  oudnaMonthlyResult: OudnaMonthlyResult;
  castOudnaVote: (nomineeId: MemberId) => void;
  monthlyWrapped: MonthlyWrappedSummary;
  hallOfFame: HallOfFameMonthEntry[];
  splitSummary: ReturnType<typeof computeSplitBalances>;
  catchUpSummary: CatchUpSummary;
  catchUpDismissed: boolean;
  dismissCatchUp: () => void;
  sharedWalletBalance: number;
  goldenPenInfo: ReturnType<typeof determineGoldenPenWinner>;
  setActiveMemberId: (id: MemberId) => void;
  updateMemberPresence: (memberId: MemberId, presence: PresenceCode, customStatus?: string) => void;
  updateMemberManualLocation: (memberId: MemberId, lat: number, lng: number, districtId: string | undefined, lorePlaceName: string) => void;
  updateMemberGpsLocation: (memberId: MemberId, lat: number, lng: number) => void;
  setPersonalFogMode: (personal: boolean) => void;
  toggleDistrictReveal: (districtId: string) => void;
  addDistrict: (input: {
    loreName: string;
    realAreaRef?: string;
    threatLevel: LoreDistrict['threatLevel'];
    riskSummary?: string;
    coordinates: [number, number][];
  }) => string;
  updateDistrict: (
    districtId: string,
    patch: Partial<Pick<LoreDistrict, 'loreName' | 'realAreaRef' | 'threatLevel' | 'riskSummary' | 'loreNotes' | 'coordinates' | 'centerLatLng'>>
  ) => void;
  deleteDistrict: (districtId: string) => void;
  toggleDistrictCrossedOut: (districtId: string, reason?: string) => void;
  toggleMarkerStatus: (markerId: string) => void;
  updateEventMarker: (
    markerId: string,
    patch: Partial<Pick<LoreEventMarker, 'title' | 'category' | 'ownerId' | 'description' | 'rewardPoints' | 'lat' | 'lng'>>
  ) => void;
  rateMapMarker: (markerId: string, stars: 1 | 2 | 3 | 4 | 5, note: string) => void;
  deleteEventMarker: (markerId: string) => void;
  toggleMarkerCrossedOut: (markerId: string, reason?: string) => void;
  addEventMarker: (input: { title: string; category: LoreEventMarker['category']; ownerId?: MemberId; districtId?: string; description: string; rewardPoints: number; lat: number; lng: number }) => string;
  addAchievement: (input: { title: string; description: string; category: Achievement['category']; selfVote: VoteValue }) => void;
  castVote: (achievementId: string, memberId: MemberId, vote: VoteValue) => void;
  depositToSharedWallet: (memberId: MemberId, amount: number, note: string) => void;
  setSharedWalletBalance: (newBalance: number, note?: string) => void;
  setTradingAccountBalance: (newBalance: number, note?: string) => void;
  setPersonalWalletBalance: (memberId: MemberId, newBalance: number, note?: string) => void;
  addPersonalTransaction: (memberId: MemberId, direction: 'in' | 'out', amount: number, note: string) => void;
  addTradeUpdate: (input: { asset: string; side: TradeUpdate['side']; pnlChange: number; summary: string }) => void;
  addSplitExpense: (input: { title: string; totalAmount: number; paidBy: MemberId; participants: MemberId[]; note?: string }) => void;
  toggleSplitExpenseSettled: (expenseId: string, memberId: MemberId) => void;
  addWeeklyChallenge: (input: { title: string; description: string; points: number }) => void;
  toggleWeeklyChallengeComplete: (challengeId: string) => void;
  updateGoalProgress: (goalId: string, delta: number) => void;
  contributeToGoal: (goalId: string, amount: number, deductFromPersonal?: boolean) => void;
  addGoal: (input: { title: string; description: string; category: ClubGoal['category']; targetValue: number; unit: string }) => void;
  proposeResolution: (input: { title: string; description: string }) => void;
  voteResolution: (resolutionId: string, choice: UnVoteChoice) => void;
  vetoResolution: (resolutionId: string) => void;
  publishWord: (input: { term: string; meaning: string; example: string; loreContext: string }) => void;
  rateWord: (wordId: string, memberId: MemberId, score: number) => void;
  sendMessage: (text: string, options?: { replyTo?: ChatReplyMeta; mentions?: MemberId[] }) => void;
  sendPlaceCardMessage: (marker: LoreEventMarker) => void;
  sendVoiceMessage: (audioUrl: string, durationSec: number, options?: { replyTo?: ChatReplyMeta }) => void;
  sendPollMessage: (question: string, options: string[]) => void;
  voteChatPoll: (messageId: string, optionId: string) => void;
  toggleMessageReaction: (messageId: string) => void;
  sendInstantSnap: (input: { caption: string; imageUrl: string; districtName: string; mediaId?: string; originalDataUrl?: string }) => void;
  toggleSnapReaction: (snapId: string) => void;
  saveSnapToMemories: (snapId: string) => boolean;
  deleteSavedMemory: (memoryId: string) => void;
  addPrivatePost: (input: { title: string; body: string; imageUrl?: string; imageUrls?: string[]; mediaIds?: string[]; originalDataUrls?: string[] }) => void;
  togglePostAcknowledge: (postId: string) => void;
  togglePostLike: (postId: string, options?: { fromDoubleTap?: boolean }) => void;
  togglePostDislike: (postId: string) => void;
  addPostComment: (postId: string, input: { text: string; imageUrl?: string; mediaId?: string; originalDataUrl?: string }) => void;
  toggleCommentLike: (commentId: string) => void;
  toggleCommentDislike: (commentId: string) => void;
  resolveOriginalImage: (mediaId?: string, fallbackUrl?: string) => Promise<string>;
  callPeers: CallPeer[];
  callSignals: CallSignal[];
  inCall: boolean;
  callStartedAtMs: number | null;
  callMode: 'audio' | 'video';
  micMuted: boolean;
  camOff: boolean;
  speakerOn: boolean;
  audioBlocked: boolean;
  audioResumeTick: number;
  localStream: MediaStream | null;
  localStreamVersion: number;
  callError: string | null;
  micLevel: number;
  remoteStreams: Partial<Record<MemberId, MediaStream>>;
  peerConnStates: Partial<Record<MemberId, RTCPeerConnectionState>>;
  startCall: (mode: 'audio' | 'video') => Promise<void>;
  hangUpCall: () => Promise<void>;
  toggleMicMute: () => void;
  toggleCamera: () => Promise<void>;
  toggleSpeaker: () => void;
  reconnectCallPeer: (seatId: MemberId) => Promise<void>;
  markAudioBlocked: () => void;
  resumeBlockedAudio: () => void;
  clearCallError: () => void;
  joinCloudCall: (mode: 'audio' | 'video', micMuted: boolean, camOn: boolean, sessionId: string) => Promise<void>;
  updateCloudCallState: (patch: { mode: 'audio' | 'video'; micMuted: boolean; camOn: boolean; sessionId: string }) => void;
  leaveCloudCall: () => Promise<void>;
  sendWebRtcSignal: (toSeat: MemberId, callSessionId: string, kind: CallSignal['kind'], payload: string) => void;
  consumeWebRtcSignal: (signalId: string) => void;
  notificationPrefs: NotificationPrefs;
  notificationPermission: BrowserPermissionState;
  pushSubscribed: boolean;
  pushSupported: boolean;
  pushNeedsIosInstall: boolean;
  pushStatusError: string | null;
  activeToasts: ClubToastNotification[];
  dismissToast: (id: string) => void;
  enableBrowserNotifications: () => Promise<BrowserPermissionState>;
  updateNotificationPrefs: (patch: Partial<NotificationPrefs>) => void;
  sendTestNotification: (options?: { delaySec?: number }) => Promise<{
    ok: boolean;
    scheduled?: boolean;
    delaySec?: number;
    error?: string;
  }>;
  resetDemoData: () => void;
}

const ClubContext = createContext<ClubContextValue | null>(null);

export function ClubProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<PersistedState>(loadInitialState);
  const stateRef = useRef<PersistedState>(state);
  stateRef.current = state;

  const [activeSection, setActiveSection] = useState<NavSection>(getInitialSectionFromUrl);
  const [selectedProfileId, setSelectedProfileId] = useState<MemberId>(state.activeMemberId);
  const [serverSessionReady, setServerSessionReady] = useState<boolean>(false);
  const [firebaseAuthReady, setFirebaseAuthReady] = useState<boolean>(false);
  const [localAuthenticated, setLocalAuthenticated] = useState<boolean>(false);
  const [hasPasscodeByMember, setHasPasscodeByMember] =
    useState<Record<MemberId, boolean>>(DEFAULT_HAS_PASSCODE);

  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [cloudMembershipReady, setCloudMembershipReady] = useState<boolean>(false);
  const [cloudInviteOpen, setCloudInviteOpen] = useState<boolean>(true);
  const [isCloudOwnerOrAdmin, setIsCloudOwnerOrAdmin] = useState<boolean>(false);
  const [cloudAuthError, setCloudAuthError] = useState<string | null>(null);
  const [cloudAsyncError, setCloudAsyncError] = useState<Error | null>(null);
  const preferredSeatRef = useRef<MemberId>(state.activeMemberId);

  // Live Call Room, Online Presence & Notification state
  const [cloudCallPeers, setCloudCallPeers] = useState<CallPeer[]>([]);
  const [cloudCallSignals, setCloudCallSignals] = useState<CallSignal[]>([]);
  const [serverCallPeers, setServerCallPeers] = useState<CallPeer[]>([]);
  const [serverCallSignals, setServerCallSignals] = useState<CallSignal[]>([]);
  const [serverOnlineBySeat, setServerOnlineBySeat] = useState<Partial<Record<MemberId, number>>>({});
  const [typingByMember, setTypingByMember] = useState<Partial<Record<MemberId, TypingActivity>>>({});
  const [presenceNowMs, setPresenceNowMs] = useState<number>(() => Date.now());
  const [focusedMapMarkerId, setFocusedMapMarkerId] = useState<string | null>(null);
  const [catchUpDismissed, setCatchUpDismissed] = useState<boolean>(false);
  const [lastVisitMap, setLastVisitMap] = useState<Partial<Record<MemberId, number>>>(loadLastVisitMap);

  const [inCall, setInCall] = useState(false);
  const [callStartedAtMs, setCallStartedAtMs] = useState<number | null>(null);
  const inCallRef = useRef(false);
  inCallRef.current = inCall;
  const [callMode, setCallMode] = useState<'audio' | 'video'>('audio');
  const [micMuted, setMicMuted] = useState(false);
  const [camOff, setCamOff] = useState(true);
  const [speakerOn, setSpeakerOn] = useState(true);
  const [audioBlocked, setAudioBlocked] = useState(false);
  const [audioResumeTick, setAudioResumeTick] = useState(0);
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [localStreamVersion, setLocalStreamVersion] = useState(0);
  const [callError, setCallError] = useState<string | null>(null);
  const [micLevel, setMicLevel] = useState(0);
  const [remoteStreams, setRemoteStreams] = useState<Partial<Record<MemberId, MediaStream>>>({});
  const [peerConnStates, setPeerConnStates] = useState<Partial<Record<MemberId, RTCPeerConnectionState>>>({});

  const callSessionIdRef = useRef<string>('');
  const localStreamRef = useRef<MediaStream | null>(null);
  const meshRef = useRef<SquadWebRtcMesh | null>(null);
  const stopMicMonitorRef = useRef<(() => void) | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const consumedSignalIdsRef = useRef<Set<string>>(new Set());
  const cloudOudnaVotesRef = useRef<OudnaVote[]>([]);
  const serverOudnaVotesRef = useRef<OudnaVote[]>([]);
  const lastCloudHeartbeatRef = useRef<number>(0);
  const lastTypingSentRef = useRef<{ activity: TypingActivity; at: number }>({
    activity: 'idle',
    at: 0,
  });

  const [notificationPrefs, setNotificationPrefs] = useState<NotificationPrefs>(loadNotificationPrefs);
  const notificationPrefsRef = useRef<NotificationPrefs>(notificationPrefs);
  notificationPrefsRef.current = notificationPrefs;
  const [notificationPermission, setNotificationPermission] = useState<BrowserPermissionState>(
    getNotificationPermissionState
  );
  const [pushSubscribed, setPushSubscribed] = useState<boolean>(false);
  const [pushStatusError, setPushStatusError] = useState<string | null>(null);
  const pushSupported = isWebPushSupported();
  const pushNeedsIosInstall = isAppleMobileDevice() && !isStandalonePwa();
  const [activeToasts, setActiveToasts] = useState<ClubToastNotification[]>([]);

  const seenMessageIdsRef = useRef<Set<string> | null>(null);
  const seenResolutionIdsRef = useRef<Set<string> | null>(null);
  const seenSnapIdsRef = useRef<Set<string> | null>(null);
  const seenPostIdsRef = useRef<Set<string> | null>(null);
  const seenCommentIdsRef = useRef<Set<string> | null>(null);
  const seenCallSeatsRef = useRef<Set<MemberId> | null>(null);
  const callPeersRef = useRef<CallPeer[]>([]);

  const mergeAndStoreOudnaVotes = useCallback(
    (primary: OudnaVote[], secondary: OudnaVote[]) => {
      const byId = new Map<string, OudnaVote>();
      for (const v of secondary) byId.set(v.id, v);
      for (const v of primary) byId.set(v.id, v);
      setState((prev) => {
        const merged = new Map<string, OudnaVote>();
        for (const existing of prev.oudnaVotes) merged.set(existing.id, existing);
        for (const [id, v] of byId.entries()) merged.set(id, v);
        return { ...prev, oudnaVotes: Array.from(merged.values()) };
      });
    },
    []
  );

  const pushClubNotification = (params: {
    title: string;
    body: string;
    tag: string;
    section: NavSection;
    urgent?: boolean;
  }) => {
    const toast: ClubToastNotification = {
      id: `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      title: params.title,
      body: params.body,
      section: params.section,
      createdAtMs: Date.now(),
    };
    setActiveToasts((prev) => [toast, ...prev].slice(0, 3));
    window.setTimeout(() => {
      setActiveToasts((prev) => prev.filter((t) => t.id !== toast.id));
    }, 6500);
    if (notificationPrefsRef.current.enabled) {
      playNotificationChime(Boolean(params.urgent || params.section === 'comms'));
      void triggerSystemNotification(params);
    }
  };

  const dismissToast = (id: string) => {
    setActiveToasts((prev) => prev.filter((t) => t.id !== id));
  };

  const clearCloudAuthError = () => setCloudAuthError(null);

  if (cloudAsyncError) {
    throw cloudAsyncError;
  }

  const runCloud = (task: Promise<unknown>) => {
    void task.catch((err) => {
      setCloudAsyncError(err instanceof Error ? err : new Error(String(err)));
    });
  };

  // 1. Hydrate local Express passcode session (with static-host fallback)
  useEffect(() => {
    let cancelled = false;
    async function hydrateSession() {
      try {
        const res = await fetch('/api/auth/session', {
          credentials: 'same-origin',
        });
        if (!res.ok || !isJsonApiResponse(res)) {
          throw new Error('NO_BACKEND');
        }
        const data = (await res.json()) as SessionApiResponse;
        if (cancelled) return;
        if (data.hasPasscodeByMember) {
          setHasPasscodeByMember(data.hasPasscodeByMember);
        }
        setLocalAuthenticated(Boolean(data.authenticated));
        setState((prev) => ({
          ...prev,
          activeMemberId: data.memberId ?? prev.activeMemberId,
          members: mergeServerProfiles(prev.members, data.profiles),
        }));
      } catch {
        if (cancelled) return;
        const staticStore = loadStaticAuthStore();
        setHasPasscodeByMember(staticHasPasscodeMap(staticStore));
        if (staticStore.activeMemberId) {
          setLocalAuthenticated(true);
          setState((prev) => ({
            ...prev,
            activeMemberId: staticStore.activeMemberId ?? prev.activeMemberId,
          }));
        }
      } finally {
        if (!cancelled) setServerSessionReady(true);
      }
    }
    void hydrateSession();
    return () => {
      cancelled = true;
    };
  }, []);

  // 2. Handle mobile redirect result + listen to Firebase Google Authentication state
  useEffect(() => {
    const PENDING_SEAT_KEY = 'el_coach_pending_google_seat';
    const savedSeat = (() => {
      try {
        const val = window.localStorage.getItem(PENDING_SEAT_KEY);
        return val === 'rashid' || val === 'sultan' || val === 'fahad' ? val : null;
      } catch {
        return null;
      }
    })();
    if (savedSeat) {
      preferredSeatRef.current = savedSeat;
    }

    void getRedirectResult(auth)
      .then(async (res) => {
        if (res?.user && savedSeat) {
          await ensureClubMembershipAndSeats(
            res.user.uid,
            res.user.email ?? '',
            savedSeat,
            stateRef.current.members,
            stateRef.current
          );
          await cloudSwitchMemberSeat(res.user.uid, savedSeat);
          setState((prev) => ({ ...prev, activeMemberId: savedSeat }));
        }
        try {
          window.localStorage.removeItem(PENDING_SEAT_KEY);
        } catch {
          // ignore
        }
      })
      .catch((err) => {
        setCloudAuthError(formatGoogleAuthError(err));
      });

    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (!user) {
        setCloudMembershipReady(false);
        setIsCloudOwnerOrAdmin(false);
        setFirebaseAuthReady(true);
        return;
      }

      try {
        const info = await ensureClubMembershipAndSeats(
          user.uid,
          user.email ?? '',
          preferredSeatRef.current,
          stateRef.current.members,
          stateRef.current
        );
        setCloudInviteOpen(info.inviteOpen);
        setIsCloudOwnerOrAdmin(info.isOwnerOrAdmin);
        setCloudAuthError(null);
        setState((prev) => ({
          ...prev,
          activeMemberId: info.seatId,
        }));
        setCloudMembershipReady(true);
      } catch (err) {
        console.error('Firebase club membership init error:', err);
        setCloudAuthError(formatGoogleAuthError(err));
        setCloudMembershipReady(false);
      } finally {
        setFirebaseAuthReady(true);
      }
    });
    return unsub;
  }, []);

  // 3. Subscribe to live Cloud Firestore collections ONLY when authenticated + membership ready
  const cloudUid = firebaseUser?.uid ?? null;
  const cloudVerified = Boolean(firebaseUser?.emailVerified);
  useEffect(() => {
    if (!firebaseAuthReady || !cloudUid || !cloudVerified || !cloudMembershipReady) {
      return;
    }

    const unsubscribe = subscribeToClubWorkspace(INITIAL_MEMBERS, {
      onWorkspace: (patch) => {
        setCloudInviteOpen(patch.inviteOpen);
        setState((prev) => ({
          ...prev,
          tradingBalance: patch.tradingBalance,
          personalFogMode: patch.personalFogMode,
        }));
      },
      onSeats: (members) => {
        setState((prev) => ({ ...prev, members }));
      },
      onDistricts: (districts) => {
        setState((prev) => ({ ...prev, districts }));
      },
      onMarkers: (markers) => {
        setState((prev) => ({ ...prev, markers }));
      },
      onAchievements: (achievements) => {
        setState((prev) => ({ ...prev, achievements }));
      },
      onTransactions: (transactions) => {
        setState((prev) => ({ ...prev, transactions }));
      },
      onTrades: (trades) => {
        setState((prev) => ({ ...prev, trades }));
      },
      onGoals: (goals) => {
        setState((prev) => ({ ...prev, goals }));
      },
      onWords: (words) => {
        setState((prev) => ({ ...prev, words }));
      },
      onResolutions: (resolutions) => {
        if (seenResolutionIdsRef.current === null) {
          seenResolutionIdsRef.current = new Set(resolutions.map((r) => r.id));
        } else {
          const prefs = notificationPrefsRef.current;
          const activeId = stateRef.current.activeMemberId;
          for (const r of resolutions) {
            if (!seenResolutionIdsRef.current.has(r.id)) {
              seenResolutionIdsRef.current.add(r.id);
              if (r.authorId !== activeId && (prefs.enabled ? prefs.notifyUn : true)) {
                const authorName =
                  stateRef.current.members.find((m) => m.id === r.authorId)?.name ?? 'عضو';
                pushClubNotification({
                  title: 'قرار أمم متحدة جديد',
                  body: `${authorName} طرح: ${r.title}`,
                  tag: `un_${r.id}`,
                  section: 'un',
                });
              }
            }
          }
        }
        setState((prev) => ({ ...prev, resolutions }));
      },
      onMessages: (messages) => {
        if (seenMessageIdsRef.current === null) {
          seenMessageIdsRef.current = new Set(messages.map((m) => m.id));
        } else {
          const prefs = notificationPrefsRef.current;
          const activeId = stateRef.current.activeMemberId;
          for (const msg of messages) {
            if (!seenMessageIdsRef.current.has(msg.id)) {
              seenMessageIdsRef.current.add(msg.id);
              if (msg.senderId !== activeId && (prefs.enabled ? prefs.notifyChat : true)) {
                const senderName =
                  stateRef.current.members.find((m) => m.id === msg.senderId)?.name ?? 'عضو';
                const isMentioned = msg.mentions?.includes(activeId);
                const preview =
                  msg.kind === 'voice'
                    ? 'أرسل رسالة صوتية جديدة'
                    : msg.kind === 'poll'
                      ? `أطلق استطلاعاً: ${msg.poll?.question ?? msg.text}`
                      : msg.kind === 'place'
                        ? `أرسل موقعاً على الخريطة: ${msg.placeCard?.title ?? msg.text}`
                        : msg.text;
                pushClubNotification({
                  title: isMentioned
                    ? `أشار إليك ${senderName}`
                    : `رسالة جديدة من ${senderName}`,
                  body: preview,
                  tag: `msg_${msg.id}`,
                  section: 'comms',
                  urgent: isMentioned,
                });
              }
            }
          }
        }
        setState((prev) => ({ ...prev, messages }));
      },
      onSnaps: (snaps) => {
        if (seenSnapIdsRef.current === null) {
          seenSnapIdsRef.current = new Set(snaps.map((s) => s.id));
        } else {
          const prefs = notificationPrefsRef.current;
          const activeId = stateRef.current.activeMemberId;
          for (const sn of snaps) {
            if (!seenSnapIdsRef.current.has(sn.id)) {
              seenSnapIdsRef.current.add(sn.id);
              if (sn.senderId !== activeId && (prefs.enabled ? prefs.notifySnaps : true)) {
                const senderName =
                  stateRef.current.members.find((m) => m.id === sn.senderId)?.name ?? 'عضو';
                pushClubNotification({
                  title: 'صورة فورية جديدة (Instant)',
                  body: `${senderName}: ${sn.caption}`,
                  tag: `snap_${sn.id}`,
                  section: 'comms',
                });
              }
            }
          }
        }
        setState((prev) => ({ ...prev, snaps }));
      },
      onPosts: (posts) => {
        if (seenPostIdsRef.current === null) {
          seenPostIdsRef.current = new Set(posts.map((p) => p.id));
        } else {
          const prefs = notificationPrefsRef.current;
          const activeId = stateRef.current.activeMemberId;
          for (const post of posts) {
            if (!seenPostIdsRef.current.has(post.id)) {
              seenPostIdsRef.current.add(post.id);
              if (
                post.authorId !== activeId &&
                (prefs.enabled ? prefs.notifyPosts ?? true : true)
              ) {
                const authorName =
                  stateRef.current.members.find((m) => m.id === post.authorId)?.name ?? 'عضو';
                pushClubNotification({
                  title: `منشور جديد من ${authorName}`,
                  body: post.title,
                  tag: `post_${post.id}`,
                  section: 'overview',
                });
              }
            }
          }
        }
        setState((prev) => ({ ...prev, posts }));
      },
      onPostComments: (postComments) => {
        if (seenCommentIdsRef.current === null) {
          seenCommentIdsRef.current = new Set(postComments.map((c) => c.id));
        } else {
          const prefs = notificationPrefsRef.current;
          const activeId = stateRef.current.activeMemberId;
          for (const comment of postComments) {
            if (!seenCommentIdsRef.current.has(comment.id)) {
              seenCommentIdsRef.current.add(comment.id);
              if (
                comment.authorId !== activeId &&
                (prefs.enabled ? prefs.notifyPosts ?? true : true)
              ) {
                const authorName =
                  stateRef.current.members.find((m) => m.id === comment.authorId)?.name ?? 'عضو';
                pushClubNotification({
                  title: `تعليق جديد من ${authorName}`,
                  body: comment.text || 'أرفق صورة في التعليقات',
                  tag: `comment_${comment.id}`,
                  section: 'overview',
                });
              }
            }
          }
        }
        setState((prev) => ({ ...prev, postComments }));
      },
      onOudnaVotes: (oudnaVotes) => {
        cloudOudnaVotesRef.current = oudnaVotes;
        mergeAndStoreOudnaVotes(oudnaVotes, serverOudnaVotesRef.current);
      },
      onSavedMemories: (savedMemories) => {
        setState((prev) => ({ ...prev, savedMemories }));
      },
      onSplitExpenses: (splitExpenses) => {
        setState((prev) => ({ ...prev, splitExpenses }));
      },
      onWeeklyChallenges: (weeklyChallenges) => {
        setState((prev) => ({ ...prev, weeklyChallenges }));
      },
    });

    const unsubscribeCallRoom = subscribeToCallRoom({
      onPeers: (peers) => {
        setCloudCallPeers(peers);
      },
      onSignals: (signals) => {
        setCloudCallSignals(
          signals.filter((s) => !consumedSignalIdsRef.current.has(s.id))
        );
      },
    });

    return () => {
      unsubscribe();
      unsubscribeCallRoom();
      seenMessageIdsRef.current = null;
      seenResolutionIdsRef.current = null;
      seenSnapIdsRef.current = null;
      seenPostIdsRef.current = null;
      seenCommentIdsRef.current = null;
      seenCallSeatsRef.current = null;
    };
  }, [firebaseAuthReady, cloudUid, cloudVerified, cloudMembershipReady, mergeAndStoreOudnaVotes]);

  // Handle Service Worker notification click message -> navigate directly to section
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    const handler = (event: MessageEvent) => {
      const data = event.data as {
        type?: string;
        section?: NavSection;
        data?: { section?: NavSection };
      } | null;
      const targetSection = data?.section ?? data?.data?.section;
      if (data?.type === 'EL_COACH_NOTIFY_CLICK' && targetSection) {
        setActiveSection(targetSection);
      }
    };
    navigator.serviceWorker.addEventListener('message', handler);
    return () => navigator.serviceWorker.removeEventListener('message', handler);
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      try {
        window.localStorage.setItem(
          STORAGE_KEY,
          serializeStateForStorage(state)
        );
      } catch {
        // Ignore storage quota errors in private mode
      }
    }
  }, [state]);

  const cloudConnected = Boolean(firebaseUser && cloudVerified && cloudMembershipReady);
  const authLoading = !serverSessionReady || !firebaseAuthReady;
  const authenticated = localAuthenticated || cloudConnected;

  const buildRealtimeAuthHeaders = useCallback(
    async (withContentType = false): Promise<Record<string, string>> => {
      const headers: Record<string, string> = {
        'X-Requested-With': 'TheCoachApp',
        'X-Member-Id': stateRef.current.activeMemberId,
      };
      if (withContentType) {
        headers['Content-Type'] = 'application/json';
      }
      if (auth.currentUser) {
        try {
          const idToken = await auth.currentUser.getIdToken();
          if (idToken) {
            headers['Authorization'] = `Bearer ${idToken}`;
          }
        } catch {
          // Cookie session auth remains active
        }
      }
      return headers;
    },
    []
  );

  // 4. Dual-transport Realtime WebSocket + HTTP fallback (Presence, Call Room, Monthly Oudna Votes)
  useEffect(() => {
    if (!authenticated) {
      setServerCallPeers([]);
      setServerCallSignals([]);
      setServerOnlineBySeat({});
      return;
    }

    let cancelled = false;
    let reconnectTimer: number | null = null;
    let backoffMs = 1_200;

    const applyRealtimeSnapshot = (data: {
      onlineBySeat?: Partial<Record<MemberId, number>>;
      typingByMember?: Partial<Record<MemberId, TypingActivity>>;
      callPeers?: CallPeer[];
      callSignals?: CallSignal[];
      oudnaVotes?: OudnaVote[];
    }) => {
      if (cancelled) return;
      setPresenceNowMs(Date.now());
      if (data.onlineBySeat) {
        setServerOnlineBySeat(data.onlineBySeat);
      }
      if (data.typingByMember) {
        setTypingByMember(data.typingByMember);
      }
      if (Array.isArray(data.callPeers)) {
        setServerCallPeers(data.callPeers);
      }
      if (Array.isArray(data.callSignals)) {
        setServerCallSignals(
          data.callSignals.filter((s) => !consumedSignalIdsRef.current.has(s.id))
        );
      }
      if (Array.isArray(data.oudnaVotes)) {
        serverOudnaVotesRef.current = data.oudnaVotes;
        mergeAndStoreOudnaVotes(cloudOudnaVotesRef.current, data.oudnaVotes);
      }
    };

    const fetchRealtimeSnapshot = async () => {
      try {
        const headers = await buildRealtimeAuthHeaders(false);
        const res = await fetch('/api/realtime/state', {
          credentials: 'same-origin',
          headers,
        });
        if (!res.ok || !isJsonApiResponse(res)) return;
        const data = (await res.json()) as {
          onlineBySeat?: Partial<Record<MemberId, number>>;
          callPeers?: CallPeer[];
          callSignals?: CallSignal[];
          oudnaVotes?: OudnaVote[];
        };
        applyRealtimeSnapshot(data);
      } catch {
        // Ignore transient network errors when offline or static hosting
      }
    };

    const sendPresenceHeartbeat = async () => {
      const ws = wsRef.current;
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'presence' }));
      } else {
        try {
          const headers = await buildRealtimeAuthHeaders(true);
          const res = await fetch('/api/realtime/presence', {
            method: 'POST',
            credentials: 'same-origin',
            headers,
            body: JSON.stringify({ memberId: stateRef.current.activeMemberId }),
          });
          if (res.ok && isJsonApiResponse(res)) {
            const data = (await res.json()) as {
              onlineBySeat?: Partial<Record<MemberId, number>>;
              callPeers?: CallPeer[];
              callSignals?: CallSignal[];
              oudnaVotes?: OudnaVote[];
            };
            applyRealtimeSnapshot(data);
          }
        } catch {
          // Non-blocking heartbeat
        }
      }

      const nowMs = Date.now();
      if (
        cloudConnected &&
        cloudUid &&
        nowMs - lastCloudHeartbeatRef.current >= 15_000
      ) {
        lastCloudHeartbeatRef.current = nowMs;
        void cloudUpdateSeatOnlineHeartbeat(
          cloudUid,
          stateRef.current.activeMemberId,
          nowMs
        );
      }
    };

    const connectWebSocket = async () => {
      if (cancelled || typeof window === 'undefined' || typeof WebSocket === 'undefined') {
        return;
      }
      let wsUrl = `${window.location.protocol === 'https:' ? 'wss:' : 'ws:'}//${window.location.host}/ws/realtime`;
      if (!localAuthenticated && cloudConnected) {
        try {
          const headers = await buildRealtimeAuthHeaders(true);
          const res = await fetch('/api/realtime/ws-ticket', {
            method: 'POST',
            credentials: 'same-origin',
            headers,
            body: JSON.stringify({ memberId: stateRef.current.activeMemberId }),
          });
          if (res.ok && isJsonApiResponse(res)) {
            const data = (await res.json()) as { ticket?: string };
            if (data.ticket) {
              wsUrl += `?ticket=${encodeURIComponent(data.ticket)}`;
            }
          }
        } catch {
          // Proceed to cookie-based upgrade if available
        }
      }

      if (cancelled) return;
      try {
        const socket = new WebSocket(wsUrl);
        wsRef.current = socket;

        socket.addEventListener('open', () => {
          backoffMs = 1_200;
          socket.send(JSON.stringify({ type: 'presence' }));
          if (inCallRef.current && callSessionIdRef.current) {
            const stream = localStreamRef.current;
            const hasVideo = Boolean(
              stream?.getVideoTracks().some((t) => t.enabled && t.readyState === 'live')
            );
            const hasMuted = Boolean(
              stream?.getAudioTracks().every((t) => !t.enabled)
            );
            socket.send(
              JSON.stringify({
                type: 'call_join',
                sessionId: callSessionIdRef.current,
                mode: hasVideo ? 'video' : 'audio',
                micMuted: hasMuted,
                camOn: hasVideo,
              })
            );
          }
        });

        socket.addEventListener('message', (event) => {
          try {
            const msg = JSON.parse(String(event.data)) as {
              type?: string;
              onlineBySeat?: Partial<Record<MemberId, number>>;
              typingByMember?: Partial<Record<MemberId, TypingActivity>>;
              callPeers?: CallPeer[];
              callSignals?: CallSignal[];
              signal?: CallSignal;
              oudnaVotes?: OudnaVote[];
            };
            if (msg.type === 'realtime_state') {
              applyRealtimeSnapshot(msg);
            } else if (msg.type === 'typing_state' && msg.typingByMember) {
              setTypingByMember(msg.typingByMember);
            } else if (msg.type === 'call_signal' && msg.signal) {
              const sig = msg.signal;
              if (!consumedSignalIdsRef.current.has(sig.id)) {
                setServerCallSignals((prev) =>
                  mergeCallSignals([sig], prev).filter(
                    (item) => !consumedSignalIdsRef.current.has(item.id)
                  )
                );
              }
            } else if (msg.type === 'oudna_votes' && Array.isArray(msg.oudnaVotes)) {
              serverOudnaVotesRef.current = msg.oudnaVotes;
              mergeAndStoreOudnaVotes(cloudOudnaVotesRef.current, msg.oudnaVotes);
            }
          } catch {
            // Ignore malformed WS messages
          }
        });

        socket.addEventListener('close', () => {
          if (wsRef.current === socket) {
            wsRef.current = null;
          }
          if (!cancelled) {
            reconnectTimer = window.setTimeout(() => {
              void connectWebSocket();
            }, backoffMs);
            backoffMs = Math.min(8_000, backoffMs * 2);
          }
        });
      } catch {
        // Fallback polling stays active
      }
    };

    void fetchRealtimeSnapshot();
    void sendPresenceHeartbeat();
    void connectWebSocket();

    const heartbeatTimer = window.setInterval(() => {
      setPresenceNowMs(Date.now());
      void sendPresenceHeartbeat();
    }, 20_000);

    const pollTimer = window.setInterval(() => {
      const ws = wsRef.current;
      if (!ws || ws.readyState !== WebSocket.OPEN) {
        void fetchRealtimeSnapshot();
      }
    }, 3_000);

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        setPresenceNowMs(Date.now());
        void sendPresenceHeartbeat();
        void fetchRealtimeSnapshot();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      cancelled = true;
      window.clearInterval(heartbeatTimer);
      window.clearInterval(pollTimer);
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
      document.removeEventListener('visibilitychange', handleVisibility);
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [
    authenticated,
    localAuthenticated,
    cloudConnected,
    cloudUid,
    state.activeMemberId,
    buildRealtimeAuthHeaders,
    mergeAndStoreOudnaVotes,
  ]);

  const callPeers = useMemo(
    () =>
      filterFreshCallPeers(
        mergeCallPeers(cloudCallPeers, serverCallPeers, presenceNowMs),
        presenceNowMs
      ),
    [cloudCallPeers, serverCallPeers, presenceNowMs]
  );

  useEffect(() => {
    callPeersRef.current = callPeers;
  }, [callPeers]);

  const callSignals = useMemo(
    () =>
      mergeCallSignals(cloudCallSignals, serverCallSignals).filter(
        (s) => !consumedSignalIdsRef.current.has(s.id)
      ),
    [cloudCallSignals, serverCallSignals]
  );

  const onlineByMember = useMemo<Record<MemberId, boolean>>(() => {
    const out: Record<MemberId, boolean> = {
      rashid: false,
      sultan: false,
      fahad: false,
    };
    for (const m of state.members) {
      out[m.id] = isMemberOnlineNow(
        m,
        callPeers,
        state.activeMemberId,
        presenceNowMs,
        serverOnlineBySeat
      );
    }
    return out;
  }, [state.members, callPeers, state.activeMemberId, presenceNowMs, serverOnlineBySeat]);

  // Trigger incoming call alerts for ALL authenticated users (both Passcode & Google)
  useEffect(() => {
    if (!authenticated) {
      seenCallSeatsRef.current = null;
      return;
    }
    const activeRemoteSeats = callPeers
      .filter((p) => p.active && p.id !== stateRef.current.activeMemberId)
      .map((p) => p.id);
    if (seenCallSeatsRef.current === null) {
      seenCallSeatsRef.current = new Set(activeRemoteSeats);
      return;
    }
    const prefs = notificationPrefsRef.current;
    for (const seat of activeRemoteSeats) {
      if (!seenCallSeatsRef.current.has(seat)) {
        seenCallSeatsRef.current.add(seat);
        if (prefs.enabled ? prefs.notifyCalls : true) {
          const peerInfo = callPeers.find((p) => p.id === seat);
          const callerName =
            stateRef.current.members.find((m) => m.id === seat)?.name ?? 'عضو';
          pushClubNotification({
            title: 'مكالمة نشطة للثلاثي',
            body: `${callerName} انضم إلى غرفة الاتصال الصوتي/المرئي الآن`,
            tag: peerInfo?.sessionId ? `call_${seat}_${peerInfo.sessionId}` : `call_${seat}`,
            section: 'comms',
            urgent: true,
          });
        }
      }
    }
    for (const prevSeat of Array.from(seenCallSeatsRef.current)) {
      if (!activeRemoteSeats.includes(prevSeat)) {
        seenCallSeatsRef.current.delete(prevSeat);
      }
    }
  }, [authenticated, callPeers]);

  // Auto-sync Web Push subscription to backend whenever authenticated + permission already granted
  useEffect(() => {
    if (!authenticated) {
      setPushSubscribed(false);
      return;
    }
    let cancelled = false;
    async function syncExistingPushSubscription() {
      const perm = getNotificationPermissionState();
      setNotificationPermission(perm);
      const existingEndpoint = await getActivePushEndpoint();
      if (cancelled) return;
      if (perm === 'granted' && (existingEndpoint || notificationPrefsRef.current.enabled)) {
        const res = await subscribeDeviceToWebPush({
          memberId: stateRef.current.activeMemberId,
          prefs: { ...notificationPrefsRef.current, enabled: true },
        });
        if (!cancelled) {
          setPushSubscribed(res.subscribed);
          setPushStatusError(res.ok ? null : res.error ?? null);
          if (res.ok && !notificationPrefsRef.current.enabled) {
            const nextPrefs = { ...notificationPrefsRef.current, enabled: true };
            setNotificationPrefs(nextPrefs);
            saveNotificationPrefs(nextPrefs);
          }
        }
      } else {
        setPushSubscribed(Boolean(existingEndpoint));
      }
    }
    void syncExistingPushSubscription();
    return () => {
      cancelled = true;
    };
  }, [authenticated, cloudConnected, state.activeMemberId]);

  const activeMember = useMemo(
    () => state.members.find((m) => m.id === state.activeMemberId) ?? state.members[0],
    [state.members, state.activeMemberId]
  );

  const activeMonthKey = useMemo(() => getCurrentMonthKey(), []);
  const activeWeekKey = useMemo(() => getCurrentWeekKey(), []);

  const sharedWalletBalance = useMemo(() => {
    return state.transactions
      .filter((t) => t.walletType === 'shared')
      .reduce((sum, t) => (t.direction === 'in' ? sum + t.amount : sum - t.amount), 0);
  }, [state.transactions]);

  const goldenPenInfo = useMemo(
    () =>
      determineGoldenPenWinner(
        state.words,
        activeMonthKey,
        state.members.map((m) => m.id)
      ),
    [state.words, state.members, activeMonthKey]
  );

  const oudnaMonthlyResult = useMemo(
    () =>
      determineOudnaWinner(
        state.oudnaVotes,
        activeMonthKey,
        state.members.map((m) => m.id)
      ),
    [state.oudnaVotes, state.members, activeMonthKey]
  );

  const splitSummary = useMemo(
    () => computeSplitBalances(state.splitExpenses, state.members),
    [state.splitExpenses, state.members]
  );

  const leaderboard = useMemo(
    () =>
      computeLeaderboard({
        members: state.members,
        achievements: state.achievements,
        transactions: state.transactions,
        words: state.words,
        splitExpenses: state.splitExpenses,
        weeklyChallenges: state.weeklyChallenges,
        activeMonthKey,
        config: state.scoringRules,
      }),
    [
      state.members,
      state.achievements,
      state.transactions,
      state.words,
      state.splitExpenses,
      state.weeklyChallenges,
      state.scoringRules,
      activeMonthKey,
    ]
  );

  const badgesByMember = useMemo<Record<MemberId, MemberBadge[]>>(() => {
    const computeFor = (memberId: MemberId) =>
      computeMemberBadges({
        memberId,
        members: state.members,
        leaderboard,
        achievements: state.achievements,
        transactions: state.transactions,
        words: state.words,
        resolutions: state.resolutions,
        districts: state.districts,
        markers: state.markers,
        goals: state.goals,
        messages: state.messages,
        snaps: state.snaps,
        posts: state.posts,
        oudnaVotes: state.oudnaVotes,
        splitExpenses: state.splitExpenses,
        activeMonthKey,
      });
    return {
      rashid: computeFor('rashid'),
      sultan: computeFor('sultan'),
      fahad: computeFor('fahad'),
    };
  }, [
    state.members,
    leaderboard,
    state.achievements,
    state.transactions,
    state.words,
    state.resolutions,
    state.districts,
    state.markers,
    state.goals,
    state.messages,
    state.snaps,
    state.posts,
    state.oudnaVotes,
    state.splitExpenses,
    activeMonthKey,
  ]);

  const monthlyWrapped = useMemo<MonthlyWrappedSummary>(
    () =>
      computeMonthlyWrapped({
        members: state.members,
        leaderboard,
        words: state.words,
        transactions: state.transactions,
        tradingBalance: state.tradingBalance,
        districts: state.districts,
        markers: state.markers,
        snaps: state.snaps,
        messages: state.messages,
        resolutions: state.resolutions,
        activeMonthKey,
      }),
    [
      state.members,
      leaderboard,
      state.words,
      state.transactions,
      state.tradingBalance,
      state.districts,
      state.markers,
      state.snaps,
      state.messages,
      state.resolutions,
      activeMonthKey,
    ]
  );

  const hallOfFame = useMemo<HallOfFameMonthEntry[]>(
    () =>
      computeHallOfFameArchive({
        members: state.members,
        leaderboard,
        words: state.words,
        resolutions: state.resolutions,
        oudnaVotes: state.oudnaVotes,
        savedMemories: state.savedMemories,
        splitExpenses: state.splitExpenses,
        activeMonthKey,
      }),
    [
      state.members,
      leaderboard,
      state.words,
      state.resolutions,
      state.oudnaVotes,
      state.savedMemories,
      state.splitExpenses,
      activeMonthKey,
    ]
  );

  const catchUpSummary = useMemo<CatchUpSummary>(
    () =>
      computeCatchUpSummary({
        memberId: state.activeMemberId,
        lastVisitAtMs: lastVisitMap[state.activeMemberId] ?? 0,
        messages: state.messages,
        posts: state.posts,
        resolutions: state.resolutions,
        oudnaVotes: state.oudnaVotes,
        splitExpenses: state.splitExpenses,
        members: state.members,
        activeMonthKey,
      }),
    [
      state.activeMemberId,
      lastVisitMap,
      state.messages,
      state.posts,
      state.resolutions,
      state.oudnaVotes,
      state.splitExpenses,
      state.members,
      activeMonthKey,
    ]
  );

  const dismissCatchUp = useCallback(() => {
    const nowMs = Date.now();
    const id = stateRef.current.activeMemberId;
    saveLastVisitForMember(id, nowMs);
    setLastVisitMap((prev) => ({ ...prev, [id]: nowMs }));
    setCatchUpDismissed(true);
  }, []);

  function formatGoogleAuthError(err: unknown): string {
    const code = (err as { code?: string } | null)?.code ?? '';
    const msg = err instanceof Error ? err.message : String(err ?? '');
    const host = typeof window !== 'undefined' ? window.location.hostname : '';

    if (code === 'auth/unauthorized-domain' || msg.includes('unauthorized-domain')) {
      return `نطاق الموقع (${host}) غير مضاف في Firebase Authorized Domains. افتح Firebase Console ← Authentication ← Settings ← Authorized domains وأضفه.`;
    }
    if (code === 'auth/popup-closed-by-user') {
      return 'تم إغلاق نافذة تسجيل الدخول بحساب Google قبل إتمام العملية.';
    }
    if (code === 'auth/cancelled-popup-request') {
      return 'تم إلغاء الطلب السابق، أعد الضغط للمتابعة.';
    }
    if (code === 'auth/network-request-failed') {
      return 'تعذر الاتصال بخوادم Google، تحقق من اتصال الإنترنت أو مانع النوافذ المنبثقة.';
    }
    if (code === 'auth/operation-not-allowed') {
      return 'تسجيل الدخول بحساب Google غير مفعّل في Firebase Authentication.';
    }
    if (msg.includes('PERMISSION_DENIED') || msg.includes('Missing or insufficient permissions')) {
      return 'الدعوات مغلقة حالياً من طرف مشرف النادي أو الحساب غير مصرح له.';
    }
    return `تعذر تسجيل الدخول عبر Google (${code || 'error'})، تأكد من إضافة النطاق (${host}) في Firebase أو حاول مجدداً.`;
  }

  const loginWithGoogle = async (
    preferredSeatId?: MemberId
  ): Promise<{ ok: boolean; error?: string }> => {
    const seatToUse = preferredSeatId ?? preferredSeatRef.current;
    preferredSeatRef.current = seatToUse;
    setCloudAuthError(null);
    try {
      window.localStorage.setItem('el_coach_pending_google_seat', seatToUse);
    } catch {
      // ignore storage failure
    }

    try {
      const cred = await signInWithPopup(auth, googleProvider);
      if (cred.user) {
        const info = await ensureClubMembershipAndSeats(
          cred.user.uid,
          cred.user.email ?? '',
          seatToUse,
          stateRef.current.members,
          stateRef.current
        );
        if (preferredSeatId && info.seatId !== preferredSeatId) {
          await cloudSwitchMemberSeat(cred.user.uid, preferredSeatId);
        }
        setCloudInviteOpen(info.inviteOpen);
        setIsCloudOwnerOrAdmin(info.isOwnerOrAdmin);
        setCloudMembershipReady(true);
        setState((prev) => ({ ...prev, activeMemberId: preferredSeatId ?? info.seatId }));
      }
      return { ok: true };
    } catch (err) {
      const code = (err as { code?: string } | null)?.code ?? '';
      if (
        code === 'auth/popup-blocked' ||
        code === 'auth/operation-not-supported-in-this-environment'
      ) {
        try {
          await signInWithRedirect(auth, googleProvider);
          return { ok: true };
        } catch (redirectErr) {
          const formatted = formatGoogleAuthError(redirectErr);
          setCloudAuthError(formatted);
          return { ok: false, error: formatted };
        }
      }
      const formatted = formatGoogleAuthError(err);
      setCloudAuthError(formatted);
      return { ok: false, error: formatted };
    }
  };

  const toggleCloudInviteOpen = async (open: boolean): Promise<void> => {
    setCloudInviteOpen(open);
    if (cloudConnected) {
      runCloud(cloudSetInviteOpen(open));
    }
  };

  const setActiveMemberId = (id: MemberId) => {
    preferredSeatRef.current = id;
    setState((prev) => ({ ...prev, activeMemberId: id }));
    if (cloudConnected && cloudUid) {
      runCloud(cloudSwitchMemberSeat(cloudUid, id));
    }
  };

  const updateMemberPresence = (
    memberId: MemberId,
    presence: PresenceCode,
    customStatus?: string
  ) => {
    const prevMember = stateRef.current.members.find((m) => m.id === memberId);
    const nextCustomStatus =
      customStatus !== undefined ? customStatus : prevMember?.customStatus ?? '';

    setState((prev) => ({
      ...prev,
      members: prev.members.map((m) =>
        m.id === memberId ? { ...m, presence, customStatus: nextCustomStatus } : m
      ),
    }));

    if (cloudConnected && cloudUid) {
      runCloud(cloudUpdateSeatPresence(cloudUid, memberId, presence, nextCustomStatus));
    }
  };

  const updateMemberManualLocation = (
    memberId: MemberId,
    lat: number,
    lng: number,
    districtId: string | undefined,
    lorePlaceName: string
  ) => {
    const cleanLat = Math.round(lat * 100000) / 100000;
    const cleanLng = Math.round(lng * 100000) / 100000;
    const { mapX, mapY } = latLngToMapPercent(cleanLat, cleanLng);
    const cleanDistrictId = districtId ?? '';
    const updatedAtLabel = 'الآن (يدوي)';

    setState((prev) => ({
      ...prev,
      members: prev.members.map((m) =>
        m.id === memberId
          ? {
              ...m,
              location: {
                lat: cleanLat,
                lng: cleanLng,
                mapX,
                mapY,
                districtId: cleanDistrictId,
                lorePlaceName,
                source: 'manual',
                updatedAt: updatedAtLabel,
              },
            }
          : m
      ),
    }));

    if (cloudConnected && cloudUid) {
      runCloud(
        cloudUpdateSeatLocation(cloudUid, memberId, {
          lat: cleanLat,
          lng: cleanLng,
          mapX,
          mapY,
          districtId: cleanDistrictId,
          lorePlaceName,
          source: 'manual',
          updatedAtLabel,
        })
      );
    }
  };

  const updateMemberGpsLocation = (memberId: MemberId, lat: number, lng: number) => {
    const cleanLat = Math.round(lat * 10000) / 10000;
    const cleanLng = Math.round(lng * 10000) / 10000;
    const { mapX, mapY } = latLngToMapPercent(cleanLat, cleanLng);
    const curDistricts = stateRef.current.districts;
    const inOranArea =
      cleanLat >= 35.45 && cleanLat <= 35.95 && cleanLng >= -0.95 && cleanLng <= -0.2;
    const matchingDistrict = curDistricts.find(
      (d) =>
        Math.abs(d.centerLatLng.lat - lat) < 0.025 &&
        Math.abs(d.centerLatLng.lng - lng) < 0.03
    );

    const districtId = matchingDistrict?.id ?? '';
    const lorePlaceName = matchingDistrict
      ? `${matchingDistrict.loreName} · GPS مباشر`
      : inOranArea
        ? `وهران · ${cleanLat.toFixed(3)}, ${cleanLng.toFixed(3)}`
        : `موقع GPS مباشر · ${cleanLat.toFixed(3)}, ${cleanLng.toFixed(3)}`;
    const updatedAtLabel = 'الآن (GPS)';

    setState((prev) => ({
      ...prev,
      members: prev.members.map((m) =>
        m.id === memberId
          ? {
              ...m,
              location: {
                lat: cleanLat,
                lng: cleanLng,
                mapX,
                mapY,
                districtId,
                lorePlaceName,
                source: 'gps',
                updatedAt: updatedAtLabel,
              },
            }
          : m
      ),
    }));

    if (cloudConnected && cloudUid) {
      runCloud(
        cloudUpdateSeatLocation(cloudUid, memberId, {
          lat: cleanLat,
          lng: cleanLng,
          mapX,
          mapY,
          districtId,
          lorePlaceName,
          source: 'gps',
          updatedAtLabel,
        })
      );
    }
  };

  const setPersonalFogMode = (personal: boolean) => {
    setState((prev) => ({ ...prev, personalFogMode: personal }));
    if (cloudConnected) {
      runCloud(cloudSetWorkspaceFog(personal));
    }
  };

  const toggleDistrictReveal = (districtId: string) => {
    const cur = stateRef.current;
    const target = cur.districts.find((d) => d.id === districtId);
    if (!target) return;

    let nextShared = target.sharedRevealed;
    let nextRevealedBy = target.revealedBy;

    if (cur.personalFogMode) {
      const already = target.revealedBy.includes(cur.activeMemberId);
      nextRevealedBy = already
        ? target.revealedBy.filter((id) => id !== cur.activeMemberId)
        : [...target.revealedBy, cur.activeMemberId];
    } else {
      nextShared = !target.sharedRevealed;
      nextRevealedBy = nextShared
        ? Array.from(new Set([...target.revealedBy, cur.activeMemberId]))
        : target.revealedBy;
    }

    setState((prev) => {
      const updatedDistricts = prev.districts.map((d) =>
        d.id === districtId ? { ...d, sharedRevealed: nextShared, revealedBy: nextRevealedBy } : d
      );
      const revealedCount = updatedDistricts.filter((d) => d.sharedRevealed).length;
      const updatedGoals = prev.goals.map((g) =>
        g.id === 'g_3' ? { ...g, currentValue: revealedCount } : g
      );
      return { ...prev, districts: updatedDistricts, goals: updatedGoals };
    });

    if (cloudConnected) {
      runCloud(
        cloudUpdateDistrict(districtId, {
          sharedRevealed: nextShared,
          revealedBy: nextRevealedBy,
        })
      );
    }
  };

  const addDistrict = (input: {
    loreName: string;
    realAreaRef?: string;
    threatLevel: LoreDistrict['threatLevel'];
    riskSummary?: string;
    coordinates: [number, number][];
  }): string => {
    const newId = `zone_${Date.now()}`;
    const centerLatLng = computePolygonCentroid(input.coordinates);
    const nextDistrict: LoreDistrict = {
      id: newId,
      loreName: input.loreName,
      realAreaRef: input.realAreaRef || 'منطقة مخصصة في ولاية وهران',
      threatLevel: input.threatLevel,
      riskSummary: input.riskSummary || 'منطقة مرسومة يدوياً وقابلة للتعديل.',
      loreNotes: '',
      sharedRevealed: true,
      revealedBy: [stateRef.current.activeMemberId],
      crossedOut: false,
      coordinates: input.coordinates,
      centerLatLng,
    };

    setState((prev) => {
      const updatedDistricts = [...prev.districts, nextDistrict];
      const revealedCount = updatedDistricts.filter((d) => d.sharedRevealed).length;
      const updatedGoals = prev.goals.map((g) =>
        g.id === 'g_3'
          ? { ...g, currentValue: revealedCount, targetValue: Math.max(1, updatedDistricts.length) }
          : g
      );
      return { ...prev, districts: updatedDistricts, goals: updatedGoals };
    });

    if (cloudConnected && cloudUid) {
      runCloud(cloudCreateDistrict(cloudUid, nextDistrict));
    }
    return newId;
  };

  const updateDistrict = (
    districtId: string,
    patch: Partial<
      Pick<
        LoreDistrict,
        'loreName' | 'realAreaRef' | 'threatLevel' | 'riskSummary' | 'loreNotes' | 'coordinates' | 'centerLatLng'
      >
    >
  ) => {
    const existing = stateRef.current.districts.find((d) => d.id === districtId);
    const nextCoords = patch.coordinates ?? existing?.coordinates;
    const nextCenter =
      patch.centerLatLng ??
      (patch.coordinates && nextCoords ? computePolygonCentroid(nextCoords) : existing?.centerLatLng);

    setState((prev) => ({
      ...prev,
      districts: prev.districts.map((d) => {
        if (d.id !== districtId) return d;
        return {
          ...d,
          ...patch,
          coordinates: nextCoords ?? d.coordinates,
          centerLatLng: nextCenter ?? d.centerLatLng,
        };
      }),
    }));

    if (cloudConnected) {
      runCloud(
        cloudUpdateDistrict(districtId, {
          ...patch,
          coordinates: nextCoords,
          centerLatLng: nextCenter,
        })
      );
    }
  };

  const deleteDistrict = (districtId: string) => {
    setState((prev) => {
      const updatedDistricts = prev.districts.filter((d) => d.id !== districtId);
      const revealedCount = updatedDistricts.filter((d) => d.sharedRevealed).length;
      const updatedGoals = prev.goals.map((g) =>
        g.id === 'g_3'
          ? { ...g, currentValue: revealedCount, targetValue: Math.max(1, updatedDistricts.length) }
          : g
      );
      return { ...prev, districts: updatedDistricts, goals: updatedGoals };
    });
    if (cloudConnected) {
      runCloud(cloudDeleteDistrict(districtId));
    }
  };

  const toggleDistrictCrossedOut = (districtId: string, reason?: string) => {
    const target = stateRef.current.districts.find((d) => d.id === districtId);
    if (!target) return;
    const nextCrossed = !target.crossedOut;
    const nextReason = nextCrossed ? reason || 'مكان مشطوب / مغلق' : '';

    setState((prev) => ({
      ...prev,
      districts: prev.districts.map((d) =>
        d.id === districtId
          ? { ...d, crossedOut: nextCrossed, crossedOutReason: nextReason || undefined }
          : d
      ),
    }));

    if (cloudConnected) {
      runCloud(
        cloudUpdateDistrict(districtId, {
          crossedOut: nextCrossed,
          crossedOutReason: nextReason,
        })
      );
    }
  };

  const toggleMarkerStatus = (markerId: string) => {
    const target = stateRef.current.markers.find((m) => m.id === markerId);
    if (!target) return;
    const nextStatus = target.status === 'active' ? 'completed' : 'active';

    setState((prev) => ({
      ...prev,
      markers: prev.markers.map((mk) =>
        mk.id === markerId ? { ...mk, status: nextStatus } : mk
      ),
    }));

    if (cloudConnected) {
      runCloud(cloudUpdateMarker(markerId, { status: nextStatus }));
    }
  };

  const updateEventMarker = (
    markerId: string,
    patch: Partial<
      Pick<LoreEventMarker, 'title' | 'category' | 'ownerId' | 'description' | 'rewardPoints' | 'lat' | 'lng'>
    >
  ) => {
    const coordsPatch =
      patch.lat !== undefined && patch.lng !== undefined
        ? latLngToMapPercent(patch.lat, patch.lng)
        : undefined;

    setState((prev) => ({
      ...prev,
      markers: prev.markers.map((mk) =>
        mk.id === markerId ? { ...mk, ...patch, ...(coordsPatch ?? {}) } : mk
      ),
    }));

    if (cloudConnected) {
      runCloud(
        cloudUpdateMarker(markerId, {
          ...patch,
          ownerId: patch.ownerId ?? undefined,
          ...(coordsPatch ?? {}),
        })
      );
    }
  };

  const deleteEventMarker = (markerId: string) => {
    setState((prev) => ({
      ...prev,
      markers: prev.markers.filter((mk) => mk.id !== markerId),
    }));
    if (cloudConnected) {
      runCloud(cloudDeleteMarker(markerId));
    }
  };

  const toggleMarkerCrossedOut = (markerId: string, reason?: string) => {
    const target = stateRef.current.markers.find((m) => m.id === markerId);
    if (!target) return;
    const nextCrossed = !target.crossedOut;
    const nextReason = nextCrossed ? reason || 'فعالية ملغاة' : '';

    setState((prev) => ({
      ...prev,
      markers: prev.markers.map((mk) =>
        mk.id === markerId
          ? { ...mk, crossedOut: nextCrossed, crossedOutReason: nextReason || undefined }
          : mk
      ),
    }));

    if (cloudConnected) {
      runCloud(
        cloudUpdateMarker(markerId, {
          crossedOut: nextCrossed,
          crossedOutReason: nextReason,
        })
      );
    }
  };

  const rateMapMarker = (markerId: string, stars: 1 | 2 | 3 | 4 | 5, note: string) => {
    const cur = stateRef.current;
    const target = cur.markers.find((mk) => mk.id === markerId);
    if (!target) return;
    const activeId = cur.activeMemberId;
    const rating: PlaceRating = {
      memberId: activeId,
      stars,
      note: note.trim().slice(0, 200),
      updatedAt: 'الآن',
      updatedAtMs: Date.now(),
    };
    const nextRatings: Partial<Record<MemberId, PlaceRating>> = {
      ...(target.ratings ?? {}),
      [activeId]: rating,
    };

    setState((prev) => ({
      ...prev,
      markers: prev.markers.map((mk) =>
        mk.id === markerId ? { ...mk, ratings: nextRatings } : mk
      ),
    }));

    if (cloudConnected) {
      runCloud(cloudUpdateMarkerRatings(markerId, nextRatings));
    }
  };

  const addEventMarker = (input: {
    title: string;
    category: LoreEventMarker['category'];
    ownerId?: MemberId;
    districtId?: string;
    description: string;
    rewardPoints: number;
    lat: number;
    lng: number;
  }): string => {
    const newId = `ev_${Date.now()}`;
    const { mapX, mapY } = latLngToMapPercent(input.lat, input.lng);
    const activeId = stateRef.current.activeMemberId;
    const newMarker: LoreEventMarker = {
      id: newId,
      title: input.title,
      category: input.category,
      ownerId: input.category === 'home' ? input.ownerId ?? activeId : undefined,
      districtId: input.districtId,
      mapX,
      mapY,
      lat: Math.round(input.lat * 100000) / 100000,
      lng: Math.round(input.lng * 100000) / 100000,
      description: input.description,
      rewardPoints: input.rewardPoints,
      status: 'active',
      createdBy: activeId,
      timestamp: 'الآن',
    };

    setState((prev) => ({ ...prev, markers: [newMarker, ...prev.markers] }));
    if (cloudConnected && cloudUid) {
      runCloud(cloudCreateMarker(cloudUid, newMarker));
    }
    return newId;
  };

  const addAchievement = (input: {
    title: string;
    description: string;
    category: Achievement['category'];
    selfVote: VoteValue;
  }) => {
    const activeId = stateRef.current.activeMemberId;
    const next: Achievement = {
      id: `ach_${Date.now()}`,
      title: input.title,
      description: input.description,
      authorId: activeId,
      category: input.category,
      createdAt: 'الآن',
      votes: { [activeId]: input.selfVote },
    };
    setState((prev) => ({ ...prev, achievements: [next, ...prev.achievements] }));
    if (cloudConnected && cloudUid) {
      runCloud(cloudCreateAchievement(cloudUid, next));
    }
  };

  const castVote = (achievementId: string, memberId: MemberId, vote: VoteValue) => {
    const target = stateRef.current.achievements.find((a) => a.id === achievementId);
    if (!target) return;
    const nextVotes = { ...target.votes, [memberId]: vote };

    setState((prev) => ({
      ...prev,
      achievements: prev.achievements.map((a) =>
        a.id === achievementId ? { ...a, votes: nextVotes } : a
      ),
    }));
    if (cloudConnected) {
      runCloud(cloudVoteAchievement(achievementId, nextVotes));
    }
  };

  const depositToSharedWallet = (memberId: MemberId, amount: number, note: string) => {
    if (amount <= 0) return;
    const cur = stateRef.current;
    const tx: WalletTransaction = {
      id: `tx_${Date.now()}`,
      memberId,
      walletType: 'shared',
      direction: 'in',
      amount,
      note: note || 'إيداع في صندوق النقد الدولي',
      createdAt: 'الآن',
    };
    const member = cur.members.find((m) => m.id === memberId);
    const nextBalance = Math.max(0, (member?.personalBalance ?? 0) - amount);

    setState((prev) => {
      const updatedMembers = prev.members.map((m) =>
        m.id === memberId ? { ...m, personalBalance: nextBalance } : m
      );
      const nextSharedTotal =
        prev.transactions
          .filter((t) => t.walletType === 'shared')
          .reduce((s, t) => (t.direction === 'in' ? s + t.amount : s - t.amount), 0) + amount;
      const updatedGoals = prev.goals.map((g) =>
        g.id === 'g_1' ? { ...g, currentValue: nextSharedTotal } : g
      );
      return {
        ...prev,
        members: updatedMembers,
        transactions: [tx, ...prev.transactions],
        goals: updatedGoals,
      };
    });

    if (cloudConnected && cloudUid) {
      runCloud(cloudCreateTransaction(cloudUid, tx));
      runCloud(cloudUpdateSeatBalance(cloudUid, memberId, nextBalance));
    }
  };

  const setSharedWalletBalance = (newBalance: number, note?: string) => {
    const target = Math.max(0, Math.round(newBalance));
    const cur = stateRef.current;
    const currentShared = cur.transactions
      .filter((t) => t.walletType === 'shared')
      .reduce((s, t) => (t.direction === 'in' ? s + t.amount : s - t.amount), 0);
    const delta = target - currentShared;
    if (delta === 0) return;

    const tx: WalletTransaction = {
      id: `tx_${Date.now()}`,
      memberId: cur.activeMemberId,
      walletType: 'shared',
      direction: delta > 0 ? 'in' : 'out',
      amount: Math.abs(delta),
      note: note?.trim() || 'تعديل رصيد صندوق النقد الدولي',
      createdAt: 'الآن',
    };

    setState((prev) => ({
      ...prev,
      transactions: [tx, ...prev.transactions],
      goals: prev.goals.map((g) => (g.id === 'g_1' ? { ...g, currentValue: target } : g)),
    }));

    if (cloudConnected && cloudUid) {
      runCloud(cloudCreateTransaction(cloudUid, tx));
    }
  };

  const setTradingAccountBalance = (newBalance: number, note?: string) => {
    const target = Math.max(0, Math.round(newBalance * 100) / 100);
    const cur = stateRef.current;
    const delta = Math.round((target - cur.tradingBalance) * 100) / 100;
    if (delta === 0) return;

    const trade: TradeUpdate = {
      id: `tr_adj_${Date.now()}`,
      authorId: cur.activeMemberId,
      asset: 'رصيد الحساب',
      side: 'note',
      pnlChange: delta,
      summary: note?.trim() || 'تعديل رصيد حساب التداول المشترك',
      createdAt: 'الآن',
    };

    setState((prev) => ({
      ...prev,
      tradingBalance: target,
      trades: [trade, ...prev.trades],
      goals: prev.goals.map((g) => (g.id === 'g_2' ? { ...g, currentValue: target } : g)),
    }));

    if (cloudConnected && cloudUid) {
      runCloud(cloudCreateTrade(cloudUid, trade));
      runCloud(cloudSetWorkspaceTradingBalance(target));
    }
  };

  const setPersonalWalletBalance = (
    memberId: MemberId,
    newBalance: number,
    note?: string
  ) => {
    const target = Math.max(0, Math.round(newBalance));
    const cur = stateRef.current;
    if (memberId !== cur.activeMemberId) return;
    const currentMember = cur.members.find((m) => m.id === memberId);
    if (!currentMember) return;
    const delta = target - currentMember.personalBalance;
    if (delta === 0) return;

    const tx: WalletTransaction = {
      id: `tx_${Date.now()}`,
      memberId,
      walletType: 'personal',
      direction: delta > 0 ? 'in' : 'out',
      amount: Math.abs(delta),
      note: note?.trim() || 'تعديل الرصيد الشخصي',
      createdAt: 'الآن',
    };

    setState((prev) => ({
      ...prev,
      members: prev.members.map((m) =>
        m.id === memberId ? { ...m, personalBalance: target } : m
      ),
      transactions: [tx, ...prev.transactions],
    }));

    if (cloudConnected && cloudUid) {
      runCloud(cloudUpdateSeatBalance(cloudUid, memberId, target));
      runCloud(cloudCreateTransaction(cloudUid, tx));
    }
  };

  const addPersonalTransaction = (
    memberId: MemberId,
    direction: 'in' | 'out',
    amount: number,
    note: string
  ) => {
    if (amount <= 0) return;
    const cur = stateRef.current;
    if (memberId !== cur.activeMemberId) return;
    const currentMember = cur.members.find((m) => m.id === memberId);
    const nextBalance =
      direction === 'in'
        ? (currentMember?.personalBalance ?? 0) + amount
        : Math.max(0, (currentMember?.personalBalance ?? 0) - amount);

    const tx: WalletTransaction = {
      id: `tx_${Date.now()}`,
      memberId,
      walletType: 'personal',
      direction,
      amount,
      note: note || (direction === 'in' ? 'إيداع شخصي' : 'مصروف شخصي'),
      createdAt: 'الآن',
    };

    setState((prev) => ({
      ...prev,
      members: prev.members.map((m) =>
        m.id === memberId ? { ...m, personalBalance: nextBalance } : m
      ),
      transactions: [tx, ...prev.transactions],
    }));

    if (cloudConnected && cloudUid) {
      runCloud(cloudUpdateSeatBalance(cloudUid, memberId, nextBalance));
      runCloud(cloudCreateTransaction(cloudUid, tx));
    }
  };

  const proposeResolution = (input: { title: string; description: string }) => {
    const cleanTitle = input.title.trim();
    if (!cleanTitle) return;
    const activeId = stateRef.current.activeMemberId;
    const next: UnResolution = {
      id: `un_${Date.now()}`,
      title: cleanTitle,
      description: input.description.trim() || 'قرار مطروح للتصويت في مجلس الأمم المتحدة.',
      authorId: activeId,
      monthKey: activeMonthKey,
      createdAt: 'الآن',
      votes: { [activeId]: 'yes' },
    };

    setState((prev) => ({ ...prev, resolutions: [next, ...prev.resolutions] }));
    if (cloudConnected && cloudUid) {
      runCloud(cloudCreateResolution(cloudUid, next));
    }
    const authorName =
      stateRef.current.members.find((m) => m.id === activeId)?.name ?? 'عضو';
    void dispatchBackgroundPush({
      memberId: activeId,
      category: 'un',
      title: 'قرار أمم متحدة جديد',
      body: `${authorName} طرح: ${cleanTitle}`,
      tag: `un_${next.id}`,
      section: 'un',
    });
  };

  const voteResolution = (resolutionId: string, choice: UnVoteChoice) => {
    const cur = stateRef.current;
    const target = cur.resolutions.find((r) => r.id === resolutionId);
    if (!target || target.vetoedBy) return;
    const nextVotes = { ...target.votes, [cur.activeMemberId]: choice };

    setState((prev) => ({
      ...prev,
      resolutions: prev.resolutions.map((r) =>
        r.id === resolutionId ? { ...r, votes: nextVotes } : r
      ),
    }));
    if (cloudConnected) {
      runCloud(cloudVoteResolution(resolutionId, nextVotes));
    }
  };

  const vetoResolution = (resolutionId: string) => {
    const cur = stateRef.current;
    const target = cur.resolutions.find((r) => r.id === resolutionId);
    if (!target || target.vetoedBy) return;
    const vetoUsage = getMemberMonthlyVetoUsage(
      cur.resolutions,
      cur.activeMemberId,
      target.monthKey
    );
    if (vetoUsage.used) return;

    const vetoMemberId = cur.activeMemberId;
    setState((prev) => ({
      ...prev,
      resolutions: prev.resolutions.map((r) =>
        r.id === resolutionId ? { ...r, vetoedBy: vetoMemberId } : r
      ),
    }));
    if (cloudConnected) {
      runCloud(cloudVetoResolution(resolutionId, vetoMemberId));
    }
  };

  const addSplitExpense = (input: {
    title: string;
    totalAmount: number;
    paidBy: MemberId;
    participants: MemberId[];
    note?: string;
  }) => {
    const cleanTitle = input.title.trim().slice(0, 120);
    const cleanAmount = Math.max(1, Math.round(input.totalAmount));
    if (!cleanTitle || cleanAmount <= 0) return;

    const cleanParticipants = Array.from(
      new Set(input.participants.length > 0 ? input.participants : [input.paidBy])
    ).slice(0, 3);
    if (!cleanParticipants.includes(input.paidBy)) {
      cleanParticipants.unshift(input.paidBy);
    }

    const nowMs = Date.now();
    const expense: SplitExpense = {
      id: `sp_${nowMs}`,
      title: cleanTitle,
      totalAmount: cleanAmount,
      paidBy: input.paidBy,
      participants: cleanParticipants.slice(0, 3),
      settledBy: [input.paidBy],
      note: input.note?.trim().slice(0, 200) || undefined,
      monthKey: activeMonthKey,
      createdAt: 'الآن',
      createdAtMs: nowMs,
    };

    setState((prev) => ({
      ...prev,
      splitExpenses: [expense, ...prev.splitExpenses],
    }));

    if (cloudConnected && cloudUid) {
      runCloud(cloudCreateSplitExpense(cloudUid, expense, stateRef.current.activeMemberId));
    }
  };

  const toggleSplitExpenseSettled = (expenseId: string, memberId: MemberId) => {
    const target = stateRef.current.splitExpenses.find((e) => e.id === expenseId);
    if (!target || memberId === target.paidBy) return;
    const exists = target.settledBy.includes(memberId);
    const nextSettled = exists
      ? target.settledBy.filter((id) => id !== memberId)
      : [...target.settledBy, memberId];

    setState((prev) => ({
      ...prev,
      splitExpenses: prev.splitExpenses.map((e) =>
        e.id === expenseId ? { ...e, settledBy: nextSettled } : e
      ),
    }));
    if (cloudConnected) {
      runCloud(cloudUpdateSplitExpenseSettled(expenseId, nextSettled));
    }
  };

  const addWeeklyChallenge = (input: {
    title: string;
    description: string;
    points: number;
  }) => {
    const cleanTitle = input.title.trim().slice(0, 120);
    if (!cleanTitle) return;
    const nowMs = Date.now();
    const challenge: WeeklyChallenge = {
      id: `wc_${nowMs}`,
      title: cleanTitle,
      description: input.description.trim().slice(0, 300),
      points: Math.max(1, Math.min(50, Math.round(input.points))),
      weekKey: activeWeekKey,
      createdBy: stateRef.current.activeMemberId,
      completedBy: [],
      createdAt: 'هذا الأسبوع',
      createdAtMs: nowMs,
    };

    setState((prev) => ({
      ...prev,
      weeklyChallenges: [challenge, ...prev.weeklyChallenges],
    }));
    if (cloudConnected && cloudUid) {
      runCloud(cloudCreateWeeklyChallenge(cloudUid, challenge));
    }
  };

  const toggleWeeklyChallengeComplete = (challengeId: string) => {
    const cur = stateRef.current;
    const target = cur.weeklyChallenges.find((c) => c.id === challengeId);
    if (!target) return;
    const activeId = cur.activeMemberId;
    const exists = target.completedBy.includes(activeId);
    const nextCompleted = exists
      ? target.completedBy.filter((id) => id !== activeId)
      : [...target.completedBy, activeId];

    setState((prev) => ({
      ...prev,
      weeklyChallenges: prev.weeklyChallenges.map((c) =>
        c.id === challengeId ? { ...c, completedBy: nextCompleted } : c
      ),
    }));
    if (cloudConnected) {
      runCloud(cloudUpdateWeeklyChallengeCompleted(challengeId, nextCompleted));
    }
  };

  const addTradeUpdate = (input: {
    asset: string;
    side: TradeUpdate['side'];
    pnlChange: number;
    summary: string;
  }) => {
    const cur = stateRef.current;
    const trade: TradeUpdate = {
      id: `tr_${Date.now()}`,
      authorId: cur.activeMemberId,
      asset: input.asset,
      side: input.side,
      pnlChange: input.pnlChange,
      summary: input.summary,
      createdAt: 'الآن',
    };
    const nextBalance = Math.max(0, cur.tradingBalance + input.pnlChange);

    setState((prev) => ({
      ...prev,
      tradingBalance: nextBalance,
      trades: [trade, ...prev.trades],
      goals: prev.goals.map((g) => (g.id === 'g_2' ? { ...g, currentValue: nextBalance } : g)),
    }));
    if (cloudConnected && cloudUid) {
      runCloud(cloudCreateTrade(cloudUid, trade));
      runCloud(cloudSetWorkspaceTradingBalance(nextBalance));
    }
  };

  const updateGoalProgress = (goalId: string, delta: number) => {
    const target = stateRef.current.goals.find((g) => g.id === goalId);
    if (!target) return;
    const nextVal = Math.max(0, Math.min(target.targetValue, target.currentValue + delta));

    setState((prev) => ({
      ...prev,
      goals: prev.goals.map((g) => (g.id === goalId ? { ...g, currentValue: nextVal } : g)),
    }));
    if (cloudConnected) {
      runCloud(cloudUpdateGoalValue(goalId, nextVal));
    }
  };

  const contributeToGoal = (
    goalId: string,
    amount: number,
    deductFromPersonal = false
  ) => {
    const cleanAmt = Math.round(amount);
    if (!cleanAmt || cleanAmt <= 0) return;
    const cur = stateRef.current;
    const target = cur.goals.find((g) => g.id === goalId);
    if (!target) return;

    const contributorId = cur.activeMemberId;
    const prevContribs = target.contributions ?? {};
    const nextContribs: Partial<Record<MemberId, number>> = {
      ...prevContribs,
      [contributorId]: (prevContribs[contributorId] ?? 0) + cleanAmt,
    };
    const nextValue = Math.max(0, target.currentValue + cleanAmt);
    const activeMemberObj = cur.members.find((m) => m.id === contributorId);
    const nextPersonalBalance = deductFromPersonal
      ? Math.max(0, (activeMemberObj?.personalBalance ?? 0) - cleanAmt)
      : activeMemberObj?.personalBalance ?? 0;

    const personalTx: WalletTransaction | null = deductFromPersonal
      ? {
          id: `tx_goal_${Date.now()}`,
          memberId: contributorId,
          walletType: 'personal',
          direction: 'out',
          amount: cleanAmt,
          note: `مساهمة في هدف: ${target.title}`,
          createdAt: 'الآن',
        }
      : null;

    setState((prev) => ({
      ...prev,
      members: deductFromPersonal
        ? prev.members.map((m) =>
            m.id === contributorId ? { ...m, personalBalance: nextPersonalBalance } : m
          )
        : prev.members,
      transactions: personalTx ? [personalTx, ...prev.transactions] : prev.transactions,
      goals: prev.goals.map((g) =>
        g.id === goalId
          ? { ...g, currentValue: nextValue, contributions: nextContribs }
          : g
      ),
    }));

    if (cloudConnected && cloudUid) {
      runCloud(cloudContributeToGoal(goalId, nextValue, nextContribs));
      if (deductFromPersonal && personalTx) {
        runCloud(cloudUpdateSeatBalance(cloudUid, contributorId, nextPersonalBalance));
        runCloud(cloudCreateTransaction(cloudUid, personalTx));
      }
    }
  };

  const addGoal = (input: {
    title: string;
    description: string;
    category: ClubGoal['category'];
    targetValue: number;
    unit: string;
  }) => {
    const goal: ClubGoal = {
      id: `g_${Date.now()}`,
      title: input.title,
      description: input.description,
      category: input.category,
      currentValue: 0,
      targetValue: Math.max(1, input.targetValue),
      unit: input.unit,
      contributions: {},
    };
    setState((prev) => ({ ...prev, goals: [goal, ...prev.goals] }));
    if (cloudConnected && cloudUid) {
      runCloud(cloudCreateGoal(cloudUid, goal));
    }
  };

  const publishWord = (input: {
    term: string;
    meaning: string;
    example: string;
    loreContext: string;
  }) => {
    const word: LexiconWord = {
      id: `w_${Date.now()}`,
      term: input.term,
      meaning: input.meaning,
      example: input.example,
      loreContext: input.loreContext,
      authorId: stateRef.current.activeMemberId,
      monthKey: activeMonthKey,
      createdAt: 'الآن',
      ratings: {},
    };
    setState((prev) => {
      const nextWords = [word, ...prev.words];
      const monthCount = nextWords.filter((w) => w.monthKey === activeMonthKey).length;
      return {
        ...prev,
        words: nextWords,
        goals: prev.goals.map((g) => (g.id === 'g_4' ? { ...g, currentValue: monthCount } : g)),
      };
    });
    if (cloudConnected && cloudUid) {
      runCloud(cloudCreateWord(cloudUid, word));
    }
  };

  const rateWord = (wordId: string, memberId: MemberId, score: number) => {
    const clamped = Math.max(0, Math.min(100, Math.round(score)));
    const target = stateRef.current.words.find((w) => w.id === wordId);
    if (!target) return;
    const nextRatings = { ...target.ratings, [memberId]: clamped };

    setState((prev) => ({
      ...prev,
      words: prev.words.map((w) => (w.id === wordId ? { ...w, ratings: nextRatings } : w)),
    }));
    if (cloudConnected) {
      runCloud(cloudRateWord(wordId, nextRatings));
    }
  };

  const setTypingActivity = useCallback((activity: TypingActivity) => {
    const now = Date.now();
    const prev = lastTypingSentRef.current;
    if (activity === prev.activity && now - prev.at < 2_200) {
      return;
    }
    lastTypingSentRef.current = { activity, at: now };
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'typing', activity }));
    }
  }, []);

  const sendMessage = (
    text: string,
    options?: { replyTo?: ChatReplyMeta; mentions?: MemberId[] }
  ) => {
    const clean = text.trim();
    if (!clean) return;
    const cur = stateRef.current;
    const senderId = cur.activeMemberId;
    const nowMs = Date.now();
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');

    const detectedMentions = extractMentionedMemberIds(clean, cur.members);
    const mergedMentions = Array.from(
      new Set([...(options?.mentions ?? []), ...detectedMentions])
    ).filter((id) => id !== senderId);

    const msg: ChatMessage = {
      id: `m_${nowMs}`,
      senderId,
      text: clean,
      kind: 'text',
      ...(options?.replyTo ? { replyTo: options.replyTo } : {}),
      ...(mergedMentions.length > 0 ? { mentions: mergedMentions } : {}),
      createdAt: `${hh}:${mm}`,
      createdAtMs: nowMs,
      encryptedTag: 'E2EE · جلسة موثقة',
      reactions: [],
    };
    setState((prev) => ({ ...prev, messages: [...prev.messages, msg] }));
    setTypingActivity('idle');
    if (cloudConnected && cloudUid) {
      runCloud(cloudCreateMessage(cloudUid, msg));
    }
    const senderName =
      cur.members.find((m) => m.id === senderId)?.name ?? 'عضو';
    if (mergedMentions.length > 0) {
      void dispatchBackgroundPush({
        memberId: senderId,
        category: 'chat',
        title: `أشار إليك ${senderName} (@منشن)`,
        body: clean,
        tag: `mention_${msg.id}`,
        section: 'comms',
        urgent: true,
        targetMemberIds: mergedMentions,
      });
    } else {
      void dispatchBackgroundPush({
        memberId: senderId,
        category: 'chat',
        title: `رسالة جديدة من ${senderName}`,
        body: clean,
        tag: `msg_${msg.id}`,
        section: 'comms',
      });
    }
  };

  const sendPlaceCardMessage = (marker: LoreEventMarker) => {
    const cur = stateRef.current;
    const senderId = cur.activeMemberId;
    const nowMs = Date.now();
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const districtName = marker.districtId
      ? cur.districts.find((d) => d.id === marker.districtId)?.loreName
      : undefined;

    const msg: ChatMessage = {
      id: `mpl_${nowMs}`,
      senderId,
      text: `شارك موقعاً من الخريطة: ${marker.title}`,
      kind: 'place',
      placeCard: {
        markerId: marker.id,
        title: marker.title,
        category: marker.category,
        ...(districtName ? { districtName } : {}),
        lat: marker.lat,
        lng: marker.lng,
      },
      createdAt: `${hh}:${mm}`,
      createdAtMs: nowMs,
      encryptedTag: 'E2EE · بطاقة مكان',
      reactions: [],
    };
    setState((prev) => ({ ...prev, messages: [...prev.messages, msg] }));
    if (cloudConnected && cloudUid) {
      runCloud(cloudCreateMessage(cloudUid, msg));
    }
    const senderName = cur.members.find((m) => m.id === senderId)?.name ?? 'عضو';
    void dispatchBackgroundPush({
      memberId: senderId,
      category: 'chat',
      title: `موقع مشترك من ${senderName}`,
      body: marker.title,
      tag: `msg_${msg.id}`,
      section: 'comms',
    });
  };

  const sendVoiceMessage = (
    audioUrl: string,
    durationSec: number,
    options?: { replyTo?: ChatReplyMeta }
  ) => {
    const cleanAudio = sanitizeAudioDataUrl(audioUrl);
    if (!cleanAudio) return;
    const senderId = stateRef.current.activeMemberId;
    const nowMs = Date.now();
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const cleanDuration = Math.max(1, Math.min(180, Math.round(durationSec)));
    const msg: ChatMessage = {
      id: `mv_${nowMs}`,
      senderId,
      text: `رسالة صوتية (${cleanDuration} ث)`,
      kind: 'voice',
      audioUrl: cleanAudio,
      audioDurationSec: cleanDuration,
      ...(options?.replyTo ? { replyTo: options.replyTo } : {}),
      createdAt: `${hh}:${mm}`,
      createdAtMs: nowMs,
      encryptedTag: 'E2EE · مقطع صوتي',
      reactions: [],
    };
    setState((prev) => ({ ...prev, messages: [...prev.messages, msg] }));
    setTypingActivity('idle');
    if (cloudConnected && cloudUid) {
      runCloud(cloudCreateMessage(cloudUid, msg));
    }
    const senderName =
      stateRef.current.members.find((m) => m.id === senderId)?.name ?? 'عضو';
    void dispatchBackgroundPush({
      memberId: senderId,
      category: 'chat',
      title: `رسالة صوتية من ${senderName}`,
      body: `أرسل رسالة صوتية (${cleanDuration} ثانية)`,
      tag: `msg_${msg.id}`,
      section: 'comms',
    });
  };

  const sendPollMessage = (question: string, options: string[]) => {
    const cleanQuestion = question.trim().slice(0, 180);
    const cleanOptions = options
      .map((o) => o.trim().slice(0, 75))
      .filter((o) => o.length > 0)
      .slice(0, 4);
    if (!cleanQuestion || cleanOptions.length < 2) return;

    const senderId = stateRef.current.activeMemberId;
    const nowMs = Date.now();
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const msg: ChatMessage = {
      id: `mp_${nowMs}`,
      senderId,
      text: cleanQuestion,
      kind: 'poll',
      poll: {
        question: cleanQuestion,
        options: cleanOptions.map((optText, idx) => ({
          id: `opt_${idx + 1}`,
          text: optText,
          votes: [],
        })),
      },
      createdAt: `${hh}:${mm}`,
      createdAtMs: nowMs,
      encryptedTag: 'E2EE · استطلاع سريع',
      reactions: [],
    };
    setState((prev) => ({ ...prev, messages: [...prev.messages, msg] }));
    if (cloudConnected && cloudUid) {
      runCloud(cloudCreateMessage(cloudUid, msg));
    }
    const senderName =
      stateRef.current.members.find((m) => m.id === senderId)?.name ?? 'عضو';
    void dispatchBackgroundPush({
      memberId: senderId,
      category: 'chat',
      title: `استطلاع جديد من ${senderName}`,
      body: cleanQuestion,
      tag: `msg_${msg.id}`,
      section: 'comms',
    });
  };

  const voteChatPoll = (messageId: string, optionId: string) => {
    const cur = stateRef.current;
    const target = cur.messages.find((m) => m.id === messageId);
    if (!target || !target.poll) return;
    const voterId = cur.activeMemberId;

    const nextPoll = {
      question: target.poll.question,
      options: target.poll.options.map((opt) => {
        const filtered = opt.votes.filter((v) => v !== voterId);
        if (opt.id === optionId) {
          const alreadySelected = opt.votes.includes(voterId);
          return {
            ...opt,
            votes: alreadySelected ? filtered : [...filtered, voterId],
          };
        }
        return { ...opt, votes: filtered };
      }),
    };

    setState((prev) => ({
      ...prev,
      messages: prev.messages.map((m) =>
        m.id === messageId ? { ...m, poll: nextPoll } : m
      ),
    }));
    if (cloudConnected) {
      runCloud(cloudVoteMessagePoll(messageId, nextPoll));
    }
  };

  const toggleMessageReaction = (messageId: string) => {
    const cur = stateRef.current;
    const target = cur.messages.find((m) => m.id === messageId);
    if (!target) return;
    const exists = target.reactions.includes(cur.activeMemberId);
    const nextReactions = exists
      ? target.reactions.filter((id) => id !== cur.activeMemberId)
      : [...target.reactions, cur.activeMemberId];

    setState((prev) => ({
      ...prev,
      messages: prev.messages.map((m) =>
        m.id === messageId ? { ...m, reactions: nextReactions } : m
      ),
    }));
    if (cloudConnected) {
      runCloud(cloudUpdateMessageReactions(messageId, nextReactions));
    }
  };

  const sendInstantSnap = (input: {
    caption: string;
    imageUrl: string;
    districtName: string;
    mediaId?: string;
    originalDataUrl?: string;
  }) => {
    const nowMs = Date.now();
    const senderId = stateRef.current.activeMemberId;
    const snap: InstantSnap = {
      id: `sn_${nowMs}`,
      senderId,
      caption: input.caption,
      imageUrl: input.imageUrl,
      ...(input.mediaId ? { mediaId: input.mediaId } : {}),
      districtName: input.districtName,
      createdAt: 'الآن',
      createdAtMs: nowMs,
      expiresAtMs: nowMs + STORY_TTL_MS,
      reactions: [],
    };
    setState((prev) => ({ ...prev, snaps: [snap, ...prev.snaps] }));
    if (input.mediaId && input.originalDataUrl) {
      void saveOriginalMediaLocal(input.mediaId, input.originalDataUrl);
      if (cloudConnected && cloudUid) {
        void cloudUploadOriginalMedia(cloudUid, input.mediaId, input.originalDataUrl).catch(
          () => undefined
        );
      }
    }
    if (cloudConnected && cloudUid) {
      runCloud(cloudCreateSnap(cloudUid, snap));
    }
    const senderName =
      stateRef.current.members.find((m) => m.id === senderId)?.name ?? 'عضو';
    void dispatchBackgroundPush({
      memberId: senderId,
      category: 'snaps',
      title: 'صورة فورية جديدة (Instant)',
      body: `${senderName}: ${input.caption}`,
      tag: `snap_${snap.id}`,
      section: 'comms',
    });
  };

  const toggleSnapReaction = (snapId: string) => {
    const cur = stateRef.current;
    const target = cur.snaps.find((s) => s.id === snapId);
    if (!target) return;
    const exists = target.reactions.includes(cur.activeMemberId);
    const nextReactions = exists
      ? target.reactions.filter((id) => id !== cur.activeMemberId)
      : [...target.reactions, cur.activeMemberId];

    setState((prev) => ({
      ...prev,
      snaps: prev.snaps.map((s) => (s.id === snapId ? { ...s, reactions: nextReactions } : s)),
    }));
    if (cloudConnected) {
      runCloud(cloudUpdateSnapReactions(snapId, nextReactions));
    }
  };

  const saveSnapToMemories = (snapId: string): boolean => {
    const cur = stateRef.current;
    const snap = cur.snaps.find((s) => s.id === snapId);
    if (!snap) return false;
    if (cur.savedMemories.some((m) => m.snapId === snap.id)) {
      return false;
    }
    const nowMs = Date.now();
    const memory: SavedMemory = {
      id: `mem_${nowMs}_${Math.random().toString(36).slice(2, 6)}`,
      snapId: snap.id,
      senderId: snap.senderId,
      savedBy: cur.activeMemberId,
      caption: snap.caption || 'لحظة مميزة',
      imageUrl: snap.imageUrl,
      ...(snap.mediaId ? { mediaId: snap.mediaId } : {}),
      districtName: snap.districtName || 'ولاية وهران',
      monthKey: activeMonthKey,
      createdAt: snap.createdAt || 'الآن',
      createdAtMs: snap.createdAtMs || nowMs,
    };
    setState((prev) => ({
      ...prev,
      savedMemories: [memory, ...prev.savedMemories],
    }));
    if (cloudConnected && cloudUid) {
      runCloud(cloudCreateSavedMemory(cloudUid, memory));
    }
    return true;
  };

  const deleteSavedMemory = (memoryId: string) => {
    setState((prev) => ({
      ...prev,
      savedMemories: prev.savedMemories.filter((m) => m.id !== memoryId),
    }));
    if (cloudConnected) {
      runCloud(cloudDeleteSavedMemory(memoryId));
    }
  };

  const addPrivatePost = (input: {
    title: string;
    body: string;
    imageUrl?: string;
    imageUrls?: string[];
    mediaIds?: string[];
    originalDataUrls?: string[];
  }) => {
    const activeId = stateRef.current.activeMemberId;
    const nowMs = Date.now();
    const album =
      input.imageUrls && input.imageUrls.length > 0
        ? input.imageUrls.slice(0, 4)
        : input.imageUrl
          ? [input.imageUrl]
          : [];
    const mediaIds = (input.mediaIds ?? []).slice(0, 4);
    const post: PrivatePost = {
      id: `p_${nowMs}`,
      authorId: activeId,
      title: input.title,
      body: input.body,
      imageUrl: album[0],
      ...(album.length > 0 ? { imageUrls: album } : {}),
      ...(mediaIds.length > 0 ? { mediaIds } : {}),
      createdAt: 'الآن',
      createdAtMs: nowMs,
      acknowledgedBy: [activeId],
      likes: [],
      dislikes: [],
    };
    setState((prev) => ({ ...prev, posts: [post, ...prev.posts] }));
    if (input.originalDataUrls && input.originalDataUrls.length > 0) {
      mediaIds.forEach((mId, idx) => {
        const orig = input.originalDataUrls?.[idx];
        if (mId && orig) {
          void saveOriginalMediaLocal(mId, orig);
          if (cloudConnected && cloudUid) {
            void cloudUploadOriginalMedia(cloudUid, mId, orig).catch(() => undefined);
          }
        }
      });
    }
    if (cloudConnected && cloudUid) {
      runCloud(cloudCreatePost(cloudUid, post));
    }
    const authorName =
      stateRef.current.members.find((m) => m.id === activeId)?.name ?? 'عضو';
    void dispatchBackgroundPush({
      memberId: activeId,
      category: 'posts',
      title: `منشور جديد من ${authorName}`,
      body: input.title,
      tag: `post_${post.id}`,
      section: 'overview',
    });
  };

  const togglePostAcknowledge = (postId: string) => {
    const cur = stateRef.current;
    const target = cur.posts.find((p) => p.id === postId);
    if (!target) return;
    const exists = target.acknowledgedBy.includes(cur.activeMemberId);
    const nextAck = exists
      ? target.acknowledgedBy.filter((id) => id !== cur.activeMemberId)
      : [...target.acknowledgedBy, cur.activeMemberId];

    setState((prev) => ({
      ...prev,
      posts: prev.posts.map((p) =>
        p.id === postId ? { ...p, acknowledgedBy: nextAck } : p
      ),
    }));
    if (cloudConnected) {
      runCloud(cloudUpdatePostAck(postId, nextAck));
    }
  };

  const togglePostLike = (postId: string, options?: { fromDoubleTap?: boolean }) => {
    const cur = stateRef.current;
    const target = cur.posts.find((p) => p.id === postId);
    if (!target) return;
    const { likes: nextLikes, dislikes: nextDislikes } = options?.fromDoubleTap
      ? applyDoubleTapLike(target.likes, target.dislikes, cur.activeMemberId)
      : toggleReactionVote(target.likes, target.dislikes, cur.activeMemberId, 'like');

    setState((prev) => ({
      ...prev,
      posts: prev.posts.map((p) =>
        p.id === postId ? { ...p, likes: nextLikes, dislikes: nextDislikes } : p
      ),
    }));
    if (cloudConnected) {
      runCloud(cloudUpdatePostReactions(postId, nextLikes, nextDislikes));
    }
  };

  const togglePostDislike = (postId: string) => {
    const cur = stateRef.current;
    const target = cur.posts.find((p) => p.id === postId);
    if (!target) return;
    const { likes: nextLikes, dislikes: nextDislikes } = toggleReactionVote(
      target.likes,
      target.dislikes,
      cur.activeMemberId,
      'dislike'
    );

    setState((prev) => ({
      ...prev,
      posts: prev.posts.map((p) =>
        p.id === postId ? { ...p, likes: nextLikes, dislikes: nextDislikes } : p
      ),
    }));
    if (cloudConnected) {
      runCloud(cloudUpdatePostReactions(postId, nextLikes, nextDislikes));
    }
  };

  const addPostComment = (
    postId: string,
    input: { text: string; imageUrl?: string; mediaId?: string; originalDataUrl?: string }
  ) => {
    const cur = stateRef.current;
    const cleanText = input.text.trim().slice(0, 800);
    const cleanImage = input.imageUrl?.trim() || undefined;
    if (!cleanText && !cleanImage) return;

    const nowMs = Date.now();
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');

    const comment: PostComment = {
      id: `pc_${nowMs}_${Math.random().toString(36).slice(2, 6)}`,
      postId,
      authorId: cur.activeMemberId,
      text: cleanText,
      imageUrl: cleanImage,
      ...(input.mediaId ? { mediaId: input.mediaId } : {}),
      createdAt: `${hh}:${mm}`,
      createdAtMs: nowMs,
      likes: [],
      dislikes: [],
    };

    setState((prev) => ({
      ...prev,
      postComments: [...prev.postComments, comment],
    }));

    if (input.mediaId && input.originalDataUrl) {
      void saveOriginalMediaLocal(input.mediaId, input.originalDataUrl);
      if (cloudConnected && cloudUid) {
        void cloudUploadOriginalMedia(cloudUid, input.mediaId, input.originalDataUrl).catch(
          () => undefined
        );
      }
    }

    if (cloudConnected && cloudUid) {
      runCloud(cloudCreatePostComment(cloudUid, comment));
    }
    const authorName =
      stateRef.current.members.find((m) => m.id === cur.activeMemberId)?.name ?? 'عضو';
    void dispatchBackgroundPush({
      memberId: cur.activeMemberId,
      category: 'posts',
      title: `تعليق جديد من ${authorName}`,
      body: cleanText || 'أرفق صورة في التعليقات',
      tag: `comment_${comment.id}`,
      section: 'overview',
    });
  };

  const resolveOriginalImage = useCallback(
    async (mediaId?: string, fallbackUrl?: string): Promise<string> => {
      const fb = fallbackUrl ?? '';
      if (!mediaId) return fb;
      const local = await loadOriginalMediaLocal(mediaId);
      if (local) return local;
      if (cloudConnected) {
        const cloudFull = await cloudDownloadOriginalMedia(mediaId);
        if (cloudFull) {
          await saveOriginalMediaLocal(mediaId, cloudFull);
          return cloudFull;
        }
      }
      return fb;
    },
    [cloudConnected]
  );

  const toggleCommentLike = (commentId: string) => {
    const cur = stateRef.current;
    const target = cur.postComments.find((c) => c.id === commentId);
    if (!target) return;
    const { likes: nextLikes, dislikes: nextDislikes } = toggleReactionVote(
      target.likes,
      target.dislikes,
      cur.activeMemberId,
      'like'
    );

    setState((prev) => ({
      ...prev,
      postComments: prev.postComments.map((c) =>
        c.id === commentId ? { ...c, likes: nextLikes, dislikes: nextDislikes } : c
      ),
    }));
    if (cloudConnected) {
      runCloud(cloudUpdatePostCommentReactions(commentId, nextLikes, nextDislikes));
    }
  };

  const toggleCommentDislike = (commentId: string) => {
    const cur = stateRef.current;
    const target = cur.postComments.find((c) => c.id === commentId);
    if (!target) return;
    const { likes: nextLikes, dislikes: nextDislikes } = toggleReactionVote(
      target.likes,
      target.dislikes,
      cur.activeMemberId,
      'dislike'
    );

    setState((prev) => ({
      ...prev,
      postComments: prev.postComments.map((c) =>
        c.id === commentId ? { ...c, likes: nextLikes, dislikes: nextDislikes } : c
      ),
    }));
    if (cloudConnected) {
      runCloud(cloudUpdatePostCommentReactions(commentId, nextLikes, nextDislikes));
    }
  };

  const setupPasscodeAndLogin = async (
    memberId: MemberId,
    passcode: string
  ): Promise<{ ok: boolean; error?: string }> => {
    try {
      const res = await fetch('/api/auth/setup', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'TheCoachApp',
        },
        body: JSON.stringify({ memberId, passcode }),
      });
      if (!isJsonApiResponse(res)) {
        throw new Error('NO_BACKEND');
      }
      const data = (await res.json()) as SessionApiResponse;
      if (!res.ok || !data.authenticated) {
        return { ok: false, error: data.error ?? 'تعذر تفعيل كلمة السر.' };
      }
      if (data.hasPasscodeByMember) {
        setHasPasscodeByMember(data.hasPasscodeByMember);
      }
      setLocalAuthenticated(true);
      setState((prev) => ({
        ...prev,
        activeMemberId: data.memberId ?? memberId,
        members: mergeServerProfiles(prev.members, data.profiles),
      }));
      return { ok: true };
    } catch {
      const staticStore = loadStaticAuthStore();
      if (staticStore.hashes[memberId]) {
        return { ok: false, error: 'تم تعيين كلمة السر لهذا الحساب مسبقاً.' };
      }
      staticStore.hashes[memberId] = await hashLocalPasscode(memberId, passcode.trim());
      staticStore.activeMemberId = memberId;
      saveStaticAuthStore(staticStore);
      setHasPasscodeByMember(staticHasPasscodeMap(staticStore));
      setLocalAuthenticated(true);
      setState((prev) => ({ ...prev, activeMemberId: memberId }));
      return { ok: true };
    }
  };

  const loginWithPasscode = async (
    memberId: MemberId,
    passcode: string
  ): Promise<{ ok: boolean; error?: string }> => {
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'TheCoachApp',
        },
        body: JSON.stringify({ memberId, passcode }),
      });
      if (!isJsonApiResponse(res)) {
        throw new Error('NO_BACKEND');
      }
      const data = (await res.json()) as SessionApiResponse;
      if (!res.ok || !data.authenticated) {
        return { ok: false, error: data.error ?? 'كلمة السر غير صحيحة.' };
      }
      if (data.hasPasscodeByMember) {
        setHasPasscodeByMember(data.hasPasscodeByMember);
      }
      setLocalAuthenticated(true);
      setState((prev) => ({
        ...prev,
        activeMemberId: data.memberId ?? memberId,
        members: mergeServerProfiles(prev.members, data.profiles),
      }));
      return { ok: true };
    } catch {
      const staticStore = loadStaticAuthStore();
      const storedHash = staticStore.hashes[memberId];
      if (!storedHash) {
        return { ok: false, error: 'يرجى إنشاء كلمة سر لحسابك عند الدخول الأول.' };
      }
      const candidateHash = await hashLocalPasscode(memberId, passcode.trim());
      if (candidateHash !== storedHash) {
        return { ok: false, error: 'كلمة السر غير صحيحة.' };
      }
      staticStore.activeMemberId = memberId;
      saveStaticAuthStore(staticStore);
      setLocalAuthenticated(true);
      setState((prev) => ({ ...prev, activeMemberId: memberId }));
      return { ok: true };
    }
  };

  const changeMemberPassword = async (
    currentPasscode: string,
    newPasscode: string
  ): Promise<{ ok: boolean; error?: string }> => {
    try {
      const res = await fetch('/api/auth/password', {
        method: 'PATCH',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'TheCoachApp',
        },
        body: JSON.stringify({ currentPasscode, newPasscode }),
      });
      if (!isJsonApiResponse(res)) {
        throw new Error('NO_BACKEND');
      }
      const data = (await res.json()) as SessionApiResponse;
      if (!res.ok || !data.ok) {
        return { ok: false, error: data.error ?? 'تعذر تحديث كلمة السر.' };
      }
      if (data.hasPasscodeByMember) {
        setHasPasscodeByMember(data.hasPasscodeByMember);
      }
      return { ok: true };
    } catch {
      const staticStore = loadStaticAuthStore();
      const memberId = stateRef.current.activeMemberId;
      const storedHash = staticStore.hashes[memberId];
      if (storedHash) {
        const currentHash = await hashLocalPasscode(memberId, currentPasscode.trim());
        if (currentHash !== storedHash) {
          return { ok: false, error: 'كلمة السر الحالية غير صحيحة.' };
        }
      }
      staticStore.hashes[memberId] = await hashLocalPasscode(memberId, newPasscode.trim());
      saveStaticAuthStore(staticStore);
      setHasPasscodeByMember(staticHasPasscodeMap(staticStore));
      return { ok: true };
    }
  };


  const updateMemberProfile = async (
    name: string,
    avatarUrl: string,
    details?: {
      loreTitle?: string;
      deviceLabel?: string;
      bio?: string;
    }
  ): Promise<{ ok: boolean; error?: string }> => {
    const cleanName = name.trim();
    if (cleanName.length < 2) {
      return { ok: false, error: 'يجب أن يتكون الاسم من حرفين على الأقل.' };
    }
    const targetSeatId = stateRef.current.activeMemberId;
    const prevSeat = stateRef.current.members.find((m) => m.id === targetSeatId);
    const nextLoreTitle =
      details?.loreTitle !== undefined ? details.loreTitle.trim().slice(0, 60) : prevSeat?.loreTitle ?? '';
    const nextDeviceLabel =
      details?.deviceLabel !== undefined ? details.deviceLabel.trim().slice(0, 60) : prevSeat?.deviceLabel ?? '';
    const nextBio =
      details?.bio !== undefined ? details.bio.trim().slice(0, 240) : prevSeat?.bio ?? '';

    setState((prev) => ({
      ...prev,
      members: prev.members.map((m) =>
        m.id === targetSeatId
          ? {
              ...m,
              name: cleanName,
              avatarUrl,
              loreTitle: nextLoreTitle,
              deviceLabel: nextDeviceLabel,
              bio: nextBio,
            }
          : m
      ),
    }));

    if (cloudConnected && cloudUid) {
      runCloud(
        cloudUpdateSeatProfile(cloudUid, targetSeatId, {
          name: cleanName,
          avatarUrl,
          loreTitle: nextLoreTitle,
          deviceLabel: nextDeviceLabel,
          bio: nextBio,
        })
      );
    }

    if (localAuthenticated) {
      try {
        const res = await fetch('/api/profile', {
          method: 'PATCH',
          credentials: 'same-origin',
          headers: {
            'Content-Type': 'application/json',
            'X-Requested-With': 'TheCoachApp',
          },
          body: JSON.stringify({
            targetMemberId: targetSeatId,
            name: cleanName,
            avatarUrl,
            loreTitle: nextLoreTitle,
            deviceLabel: nextDeviceLabel,
            bio: nextBio,
          }),
        });
        if (isJsonApiResponse(res)) {
          const data = (await res.json()) as SessionApiResponse;
          if (!res.ok) {
            return { ok: false, error: data.error ?? 'تعذر حفظ الملف الشخصي.' };
          }
          if (data.profiles) {
            setState((prev) => ({
              ...prev,
              members: mergeServerProfiles(prev.members, data.profiles),
            }));
          }
        }
      } catch {
        // Safe when running cloud-only without local server session
      }
    }

    return { ok: true };
  };

  const updateMemberCover = async (
    croppedBlob: Blob,
    onProgress: (pct: number) => void
  ): Promise<{ ok: boolean; error?: string }> => {
    const uid = auth.currentUser?.uid ?? cloudUid;
    if ((!cloudConnected || !uid) && !localAuthenticated) {
      return {
        ok: false,
        error: 'يرجى تسجيل الدخول أولاً لحفظ صورة الغلاف.',
      };
    }
    const targetSeatId = stateRef.current.activeMemberId;
    try {
      const { coverUrl, coverUpdatedAt } = await compressCoverToDataUrl(
        croppedBlob,
        onProgress
      );
      onProgress(94);
      if (cloudConnected && uid) {
        await cloudUpdateSeatCover(uid, targetSeatId, coverUrl, coverUpdatedAt);
      }
      onProgress(100);
      setState((prev) => ({
        ...prev,
        members: prev.members.map((m) =>
          m.id === targetSeatId ? { ...m, coverUrl, coverUpdatedAt } : m
        ),
      }));
      return { ok: true };
    } catch (err) {
      return { ok: false, error: mapCoverUploadError(err) };
    }
  };

  const removeMemberCover = async (): Promise<{ ok: boolean; error?: string }> => {
    const uid = auth.currentUser?.uid ?? cloudUid;
    if ((!cloudConnected || !uid) && !localAuthenticated) {
      return {
        ok: false,
        error: 'يرجى تسجيل الدخول أولاً لإزالة صورة الغلاف.',
      };
    }
    const targetSeatId = stateRef.current.activeMemberId;
    try {
      if (cloudConnected && uid) {
        await cloudUpdateSeatCover(uid, targetSeatId, null, null);
      }
      setState((prev) => ({
        ...prev,
        members: prev.members.map((m) =>
          m.id === targetSeatId
            ? { ...m, coverUrl: null, coverUpdatedAt: null }
            : m
        ),
      }));
      return { ok: true };
    } catch (err) {
      return { ok: false, error: mapCoverUploadError(err) };
    }
  };

  const setPinnedBadge = (badgeId: BadgeId | '') => {
    const activeId = stateRef.current.activeMemberId;
    if (badgeId !== '') {
      const earned = badgesByMember[activeId]?.some((b) => b.id === badgeId && b.earned);
      if (!earned) return;
    }
    setState((prev) => ({
      ...prev,
      members: prev.members.map((m) =>
        m.id === activeId ? { ...m, pinnedBadgeId: badgeId } : m
      ),
    }));
    if (cloudConnected && cloudUid) {
      runCloud(cloudUpdateSeatPinnedBadge(cloudUid, activeId, badgeId));
    }
  };

  const resetDemoData = () => {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
    setState((prev) => ({
      ...DEFAULT_STATE,
      activeMemberId: prev.activeMemberId,
      members: DEFAULT_STATE.members.map((dm) => {
        const current = prev.members.find((cm) => cm.id === dm.id);
        return current
          ? {
              ...dm,
              name: current.name,
              avatarUrl: current.avatarUrl,
              loreTitle: current.loreTitle,
              deviceLabel: current.deviceLabel,
              bio: current.bio,
              pinnedBadgeId: current.pinnedBadgeId,
            }
          : dm;
      }),
    }));
  };

  const castOudnaVote = (nomineeId: MemberId) => {
    const voterId = stateRef.current.activeMemberId;
    const monthKey = getCurrentMonthKey();
    const vote: OudnaVote = {
      id: `${monthKey}_${voterId}`,
      monthKey,
      voterId,
      nomineeId,
      updatedAt: 'الآن',
    };

    setState((prev) => ({
      ...prev,
      oudnaVotes: [vote, ...prev.oudnaVotes.filter((v) => v.id !== vote.id)],
    }));

    if (cloudConnected && cloudUid) {
      runCloud(cloudCastOudnaVote(cloudUid, vote));
    }

    void (async () => {
      try {
        const headers = await buildRealtimeAuthHeaders(true);
        const res = await fetch('/api/oudna-votes', {
          method: 'POST',
          credentials: 'same-origin',
          headers,
          body: JSON.stringify({ nomineeId, monthKey }),
        });
        if (res.ok && isJsonApiResponse(res)) {
          const data = (await res.json()) as { oudnaVotes?: OudnaVote[] };
          if (Array.isArray(data.oudnaVotes)) {
            serverOudnaVotesRef.current = data.oudnaVotes;
            mergeAndStoreOudnaVotes(cloudOudnaVotesRef.current, data.oudnaVotes);
          }
        }
      } catch {
        // Local + Firestore optimistic update already saved
      }
    })();
  };

  const joinCloudCall = useCallback(
    async (
      mode: 'audio' | 'video',
      muted: boolean,
      camOn: boolean,
      sessionId: string
    ): Promise<void> => {
      const activeId = stateRef.current.activeMemberId;
      const callerName =
        stateRef.current.members.find((m) => m.id === activeId)?.name ?? 'عضو';
      void dispatchBackgroundPush({
        memberId: activeId,
        category: 'calls',
        title: mode === 'video' ? `مكالمة فيديو من ${callerName}` : `مكالمة صوتية من ${callerName}`,
        body: `${callerName} بدأ اتصالاً في غرفة الثلاثي الآن`,
        tag: `call_${activeId}_${sessionId}`,
        section: 'comms',
        urgent: true,
      });

      const ws = wsRef.current;
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(
          JSON.stringify({
            type: 'call_join',
            sessionId,
            mode,
            micMuted: muted,
            camOn,
          })
        );
      }
      try {
        const headers = await buildRealtimeAuthHeaders(true);
        const res = await fetch('/api/calls/join', {
          method: 'POST',
          credentials: 'same-origin',
          headers,
          body: JSON.stringify({
            memberId: activeId,
            sessionId,
            mode,
            micMuted: muted,
            camOn,
          }),
        });
        if (res.ok && isJsonApiResponse(res)) {
          const data = (await res.json()) as { callPeers?: CallPeer[] };
          if (Array.isArray(data.callPeers)) {
            setServerCallPeers(data.callPeers);
          }
        }
      } catch {
        // Non-blocking fallback
      }

      if (cloudConnected && cloudUid) {
        await cloudUpsertCallPeer(cloudUid, activeId, {
          sessionId,
          mode,
          micMuted: muted,
          camOn,
          active: true,
          heartbeatAtMs: Date.now(),
        });
      }
    },
    [buildRealtimeAuthHeaders, cloudConnected, cloudUid]
  );

  const updateCloudCallState = useCallback(
    (patch: {
      mode: 'audio' | 'video';
      micMuted: boolean;
      camOn: boolean;
      sessionId: string;
    }) => {
      const activeId = stateRef.current.activeMemberId;
      const ws = wsRef.current;
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(
          JSON.stringify({
            type: 'call_heartbeat',
            sessionId: patch.sessionId,
            mode: patch.mode,
            micMuted: patch.micMuted,
            camOn: patch.camOn,
          })
        );
      } else {
        void (async () => {
          try {
            const headers = await buildRealtimeAuthHeaders(true);
            await fetch('/api/calls/heartbeat', {
              method: 'POST',
              credentials: 'same-origin',
              headers,
              body: JSON.stringify({
                memberId: activeId,
                sessionId: patch.sessionId,
                mode: patch.mode,
                micMuted: patch.micMuted,
                camOn: patch.camOn,
              }),
            });
          } catch {
            // Non-blocking
          }
        })();
      }
      if (cloudConnected && cloudUid) {
        runCloud(
          cloudUpsertCallPeer(cloudUid, activeId, {
            sessionId: patch.sessionId,
            mode: patch.mode,
            micMuted: patch.micMuted,
            camOn: patch.camOn,
            active: true,
            heartbeatAtMs: Date.now(),
          })
        );
      }
    },
    [buildRealtimeAuthHeaders, cloudConnected, cloudUid]
  );

  const leaveCloudCall = useCallback(async (): Promise<void> => {
    const activeId = stateRef.current.activeMemberId;
    setServerCallPeers((prev) => prev.filter((p) => p.id !== activeId));
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'call_leave' }));
    }
    try {
      const headers = await buildRealtimeAuthHeaders(true);
      await fetch('/api/calls/leave', {
        method: 'POST',
        credentials: 'same-origin',
        headers,
        body: JSON.stringify({ memberId: activeId }),
      });
    } catch {
      // Non-blocking
    }
    if (cloudConnected) {
      await cloudRemoveCallPeer(activeId);
    }
  }, [buildRealtimeAuthHeaders, cloudConnected]);

  const sendWebRtcSignal = useCallback(
    (
      toSeat: MemberId,
      callSessionId: string,
      kind: CallSignal['kind'],
      payload: string
    ) => {
      const fromSeat = stateRef.current.activeMemberId;
      const sigId = `sig_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const ws = wsRef.current;
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(
          JSON.stringify({
            type: 'call_signal',
            id: sigId,
            toSeat,
            callSessionId,
            kind,
            payload,
          })
        );
      } else {
        void (async () => {
          try {
            const headers = await buildRealtimeAuthHeaders(true);
            await fetch('/api/calls/signal', {
              method: 'POST',
              credentials: 'same-origin',
              headers,
              body: JSON.stringify({
                id: sigId,
                memberId: fromSeat,
                toSeat,
                callSessionId,
                kind,
                payload,
              }),
            });
          } catch {
            // Non-blocking
          }
        })();
      }
      if (cloudConnected && cloudUid) {
        runCloud(
          cloudSendCallSignal(cloudUid, {
            id: sigId,
            fromSeat,
            toSeat,
            callSessionId,
            kind,
            payload,
          })
        );
      }
    },
    [buildRealtimeAuthHeaders, cloudConnected, cloudUid]
  );

  const consumeWebRtcSignal = useCallback(
    (signalId: string) => {
      consumedSignalIdsRef.current.add(signalId);
      setServerCallSignals((prev) => prev.filter((s) => s.id !== signalId));
      setCloudCallSignals((prev) => prev.filter((s) => s.id !== signalId));
      const ws = wsRef.current;
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({ type: 'call_consume', signalId }));
      } else {
        void (async () => {
          try {
            const headers = await buildRealtimeAuthHeaders(false);
            await fetch(`/api/calls/signal/${encodeURIComponent(signalId)}`, {
              method: 'DELETE',
              credentials: 'same-origin',
              headers,
            });
          } catch {
            // Ignore cleanup failure
          }
        })();
      }
      if (cloudConnected) {
        void cloudDeleteCallSignal(signalId);
      }
    },
    [buildRealtimeAuthHeaders, cloudConnected]
  );

  const stopCallResources = useCallback(
    (notifyRemote = true) => {
      if (stopMicMonitorRef.current) {
        stopMicMonitorRef.current();
        stopMicMonitorRef.current = null;
      }
      if (meshRef.current) {
        const activeOtherSeats = notifyRemote
          ? callPeers
              .filter((p) => p.active && p.id !== stateRef.current.activeMemberId)
              .map((p) => p.id)
          : [];
        meshRef.current.destroy(activeOtherSeats);
        meshRef.current = null;
      }
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((t) => t.stop());
        localStreamRef.current = null;
      }
      setLocalStream(null);
      setMicLevel(0);
      setAudioBlocked(false);
      setRemoteStreams({});
      setPeerConnStates({});
    },
    [callPeers]
  );

  const startCall = async (mode: 'audio' | 'video'): Promise<void> => {
    setCallError(null);
    setAudioBlocked(false);
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setCallError('المتصفح الحالي لا يدعم مكالمات WebRTC الصوتية.');
      return;
    }

    unlockAudioPlaybackSession();

    let stream: MediaStream;
    let actualMode = mode;
    const crispAudio: MediaTrackConstraints = {
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
    };

    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: crispAudio,
        video: mode === 'video' ? CALL_VIDEO_CONSTRAINTS : false,
      });
    } catch {
      if (mode === 'video') {
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            audio: true,
            video: true,
          });
        } catch {
          try {
            stream = await navigator.mediaDevices.getUserMedia({
              audio: crispAudio,
            });
            actualMode = 'audio';
            setCallError('تعذر تشغيل الكاميرا، تم فتح المكالمة بالصوت فقط.');
          } catch {
            try {
              stream = await navigator.mediaDevices.getUserMedia({ audio: true });
              actualMode = 'audio';
              setCallError('تعذر تشغيل الكاميرا، تم فتح المكالمة بالصوت فقط.');
            } catch {
              setCallError('تعذر الوصول للميكروفون — تحقق من أذونات الجهاز.');
              return;
            }
          }
        }
      } else {
        try {
          stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        } catch {
          setCallError('تعذر الوصول للميكروفون — تحقق من أذونات الجهاز.');
          return;
        }
      }
    }

    if (meshRef.current) {
      stopCallResources(false);
    }

    const sessionId = `sess_${Date.now()}`;
    callSessionIdRef.current = sessionId;
    localStreamRef.current = stream;
    setLocalStream(stream);

    const hasVideo = stream.getVideoTracks().length > 0;
    setCallMode(actualMode);
    setMicMuted(false);
    setCamOff(!hasVideo);
    setLocalStreamVersion((v) => v + 1);
    setCallStartedAtMs(Date.now());
    setInCall(true);

    let lastLevelAt = 0;
    let lastLevelVal = -1;
    stopMicMonitorRef.current = startMicLevelMonitor(stream, (lvl) => {
      const now = Date.now();
      if (now - lastLevelAt > 110 && Math.abs(lvl - lastLevelVal) >= 4) {
        lastLevelAt = now;
        lastLevelVal = lvl;
        setMicLevel(lvl);
      }
    });

    let iceServers: RTCIceServer[] | undefined;
    try {
      const headers = await buildRealtimeAuthHeaders(false);
      const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timer = ctrl ? window.setTimeout(() => ctrl.abort(), 1500) : null;
      try {
        const res = await fetch('/api/calls/ice-servers', {
          credentials: 'same-origin',
          headers,
          signal: ctrl?.signal,
        });
        if (res.ok && isJsonApiResponse(res)) {
          const data = (await res.json()) as { iceServers?: RTCIceServer[] };
          if (Array.isArray(data.iceServers) && data.iceServers.length > 0) {
            iceServers = data.iceServers;
          }
        }
      } finally {
        if (timer !== null) window.clearTimeout(timer);
      }
    } catch {
      // Fallback to built-in STUN servers
    }

    const mesh = new SquadWebRtcMesh(
      stateRef.current.activeMemberId,
      sessionId,
      {
        onRemoteStream: (seatId, remoteStream) => {
          setRemoteStreams((prev) => {
            const next = { ...prev };
            if (remoteStream) {
              next[seatId] = remoteStream;
            } else {
              delete next[seatId];
            }
            return next;
          });
        },
        onPeerConnectionState: (seatId, connState) => {
          setPeerConnStates((prev) => ({ ...prev, [seatId]: connState }));
        },
        onSendSignal: (toSeat, kind, payload) => {
          sendWebRtcSignal(toSeat, sessionId, kind, payload);
        },
        onConsumeSignal: (signalId) => {
          consumeWebRtcSignal(signalId);
        },
      },
      iceServers
    );
    mesh.setLocalStream(stream);
    meshRef.current = mesh;

    await joinCloudCall(actualMode, false, hasVideo, sessionId);
    await mesh.syncPeers(callPeersRef.current);
  };

  const toggleMicMute = () => {
    const nextMuted = !micMuted;
    if (localStreamRef.current) {
      localStreamRef.current.getAudioTracks().forEach((t) => {
        t.enabled = !nextMuted;
      });
    }
    setMicMuted(nextMuted);
    if (callSessionIdRef.current) {
      updateCloudCallState({
        mode: callMode,
        micMuted: nextMuted,
        camOn: !camOff,
        sessionId: callSessionIdRef.current,
      });
    }
  };

  const toggleCamera = async (): Promise<void> => {
    const nextCamOff = !camOff;
    const stream = localStreamRef.current;

    if (!nextCamOff && stream && stream.getVideoTracks().length === 0) {
      let videoStream: MediaStream;
      try {
        videoStream = await navigator.mediaDevices.getUserMedia({
          video: CALL_VIDEO_CONSTRAINTS,
        });
      } catch {
        try {
          videoStream = await navigator.mediaDevices.getUserMedia({ video: true });
        } catch {
          setCallError('تعذر تشغيل الكاميرا على هذا الجهاز — تحقق من إذن الكاميرا.');
          return;
        }
      }

      const vTrack = videoStream.getVideoTracks()[0];
      if (vTrack) {
        stream.addTrack(vTrack);
        meshRef.current?.setLocalStream(stream);
        setCallMode('video');
        setLocalStreamVersion((v) => v + 1);
      }
    } else if (stream) {
      stream.getVideoTracks().forEach((t) => {
        t.enabled = !nextCamOff;
      });
      setLocalStreamVersion((v) => v + 1);
    }

    setCamOff(nextCamOff);
    if (callSessionIdRef.current) {
      updateCloudCallState({
        mode: nextCamOff ? 'audio' : 'video',
        micMuted,
        camOn: !nextCamOff,
        sessionId: callSessionIdRef.current,
      });
    }
  };

  const toggleSpeaker = () => {
    unlockAudioPlaybackSession();
    setSpeakerOn((v) => !v);
  };

  const hangUpCall = useCallback(async (): Promise<void> => {
    stopCallResources(true);
    setInCall(false);
    setCallStartedAtMs(null);
    setCallError(null);
    callSessionIdRef.current = '';
    await leaveCloudCall();
  }, [stopCallResources, leaveCloudCall]);

  const logoutSession = async (): Promise<void> => {
    if (inCallRef.current) {
      await hangUpCall();
    }
    try {
      await fetch('/api/auth/logout', {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'X-Requested-With': 'TheCoachApp',
        },
      });
    } catch {
      // Ignore network errors
    }
    const staticStore = loadStaticAuthStore();
    staticStore.activeMemberId = null;
    saveStaticAuthStore(staticStore);

    if (auth.currentUser) {
      try {
        await signOut(auth);
      } catch {
        // Ignore signout error
      }
    }
    setLocalAuthenticated(false);
    setCloudMembershipReady(false);
  };

  const reconnectCallPeer = async (seatId: MemberId): Promise<void> => {
    if (!meshRef.current || !inCall) return;
    await meshRef.current.reconnectPeer(seatId);
  };

  const markAudioBlocked = () => setAudioBlocked(true);

  const resumeBlockedAudio = () => {
    unlockAudioPlaybackSession();
    setAudioBlocked(false);
    setAudioResumeTick((t) => t + 1);
  };

  const clearCallError = () => setCallError(null);

  // Sync peers & incoming signaling continuously regardless of active navigation tab
  useEffect(() => {
    if (!inCall || !meshRef.current) return;
    void meshRef.current.syncPeers(callPeers);
  }, [inCall, callPeers]);

  useEffect(() => {
    if (!inCall || !meshRef.current || callSignals.length === 0) return;
    void meshRef.current.handleSignals(callSignals);
  }, [inCall, callSignals]);

  // Active call heartbeat (12s) + graceful leave on page close
  useEffect(() => {
    if (!inCall) return;
    const heartbeatId = window.setInterval(() => {
      if (!callSessionIdRef.current) return;
      updateCloudCallState({
        mode: callMode,
        micMuted,
        camOn: !camOff,
        sessionId: callSessionIdRef.current,
      });
    }, 12_000);

    const handlePageHide = () => {
      const seatId = stateRef.current.activeMemberId;
      if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
        try {
          navigator.sendBeacon(
            '/api/calls/leave',
            new Blob([JSON.stringify({ memberId: seatId })], {
              type: 'application/json',
            })
          );
        } catch {
          // Ignore beacon error
        }
      }
      if (meshRef.current) {
        const others = callPeersRef.current
          .filter((p) => p.active && p.id !== seatId)
          .map((p) => p.id);
        meshRef.current.destroy(others);
      }
      if (cloudConnected) {
        void cloudRemoveCallPeer(seatId);
      }
    };

    window.addEventListener('pagehide', handlePageHide);
    return () => {
      window.clearInterval(heartbeatId);
      window.removeEventListener('pagehide', handlePageHide);
    };
  }, [inCall, callMode, micMuted, camOff, cloudConnected, updateCloudCallState]);

  const enableBrowserNotifications = async (): Promise<BrowserPermissionState> => {
    unlockNotificationAudio();
    setPushStatusError(null);
    if (isAppleMobileDevice() && !isStandalonePwa()) {
      setPushStatusError(
        'على أجهزة iPhone: أضف التطبيق إلى الشاشة الرئيسية أولاً عبر زر المشاركة (Share) ← Add to Home Screen ثم افتحه لتفعيل إشعارات الخلفية.'
      );
    }

    const perm = await requestBrowserNotificationPermission();
    setNotificationPermission(perm);
    const next: NotificationPrefs = {
      ...notificationPrefsRef.current,
      enabled: perm === 'granted',
    };
    setNotificationPrefs(next);
    saveNotificationPrefs(next);

    if (perm === 'granted') {
      const syncRes = await subscribeDeviceToWebPush({
        memberId: stateRef.current.activeMemberId,
        prefs: next,
      });
      setPushSubscribed(syncRes.subscribed);
      setPushStatusError(syncRes.ok ? null : syncRes.error ?? null);

      pushClubNotification({
        title: syncRes.subscribed
          ? 'تم تفعيل إشعارات الهاتف (خارج التطبيق)'
          : 'تم تفعيل التنبيهات المحلية',
        body: syncRes.subscribed
          ? 'سيصلك إشعار على الهاتف عند وصول رسائل أو منشورات أو مكالمات حتى لو كان التطبيق مغلقاً.'
          : 'ستصلك التنبيهات أثناء فتح التطبيق.',
        tag: `enable_${Date.now()}`,
        section: 'overview',
      });
    }
    return perm;
  };

  const updateNotificationPrefs = (patch: Partial<NotificationPrefs>) => {
    const next: NotificationPrefs = {
      ...notificationPrefsRef.current,
      ...patch,
    };
    setNotificationPrefs(next);
    saveNotificationPrefs(next);
    void syncNotificationPrefsToServer({
      memberId: stateRef.current.activeMemberId,
      prefs: next,
    });
  };

  const sendTestNotification = async (options?: {
    delaySec?: number;
  }): Promise<{ ok: boolean; scheduled?: boolean; delaySec?: number; error?: string }> => {
    unlockNotificationAudio();
    const delaySec = options?.delaySec ?? 0;
    const perm = getNotificationPermissionState();
    setNotificationPermission(perm);

    if (perm === 'default') {
      const nextPerm = await enableBrowserNotifications();
      if (nextPerm !== 'granted') {
        return { ok: false, error: 'يرجى السماح بالإشعارات أولاً.' };
      }
    } else if (perm === 'denied') {
      return {
        ok: false,
        error: 'الإشعارات مرفوضة من إعدادات المتصفح أو الهاتف، فعّلها من إعدادات الموقع.',
      };
    }

    if (!pushSubscribed) {
      const subRes = await subscribeDeviceToWebPush({
        memberId: stateRef.current.activeMemberId,
        prefs: { ...notificationPrefsRef.current, enabled: true },
      });
      setPushSubscribed(subRes.subscribed);
      if (!subRes.ok) {
        setPushStatusError(subRes.error ?? null);
        if (delaySec > 0) {
          return { ok: false, error: subRes.error };
        }
      }
    }

    const activeName =
      stateRef.current.members.find((m) => m.id === stateRef.current.activeMemberId)?.name ??
      'عضو';
    const serverRes = await requestServerTestPush({
      memberId: stateRef.current.activeMemberId,
      memberName: activeName,
      delaySec,
    });

    if (serverRes.ok) {
      setPushStatusError(null);
      return serverRes;
    }

    if (delaySec === 0) {
      pushClubNotification({
        title: 'اختبار تنبيهات El Coach App',
        body: `التنبيهات جاهزة لحساب ${activeName}.`,
        tag: `test_${Date.now()}`,
        section: 'comms',
      });
      return { ok: true, scheduled: false };
    }

    return { ok: false, error: serverRes.error };
  };

  const openMemberProfile = (memberId: MemberId) => {
    setSelectedProfileId(memberId);
    setActiveSection('profile');
  };

  const openMapMarker = (markerId: string) => {
    setFocusedMapMarkerId(markerId);
    setActiveSection('map');
  };

  const clearFocusedMapMarker = () => setFocusedMapMarkerId(null);

  return (
    <ClubContext.Provider
      value={{
        ...state,
        authLoading,
        authenticated,
        cloudConnected,
        cloudEmail: firebaseUser?.email ?? null,
        cloudInviteOpen,
        isCloudOwnerOrAdmin,
        cloudAuthError,
        clearCloudAuthError,
        hasPasscodeByMember,
        loginWithGoogle,
        toggleCloudInviteOpen,
        setupPasscodeAndLogin,
        loginWithPasscode,
        changeMemberPassword,
        logoutSession,
        updateMemberProfile,
        updateMemberCover,
        removeMemberCover,
        activeSection,
        setActiveSection,
        selectedProfileId,
        setSelectedProfileId,
        openMemberProfile,
        focusedMapMarkerId,
        openMapMarker,
        clearFocusedMapMarker,
        activeMember,
        activeMonthKey,
        activeWeekKey,
        onlineByMember,
        typingByMember,
        setTypingActivity,
        leaderboard,
        badgesByMember,
        setPinnedBadge,
        oudnaMonthlyResult,
        castOudnaVote,
        monthlyWrapped,
        hallOfFame,
        splitSummary,
        catchUpSummary,
        catchUpDismissed,
        dismissCatchUp,
        sharedWalletBalance,
        goldenPenInfo,
        setActiveMemberId,
        updateMemberPresence,
        updateMemberManualLocation,
        updateMemberGpsLocation,
        setPersonalFogMode,
        toggleDistrictReveal,
        addDistrict,
        updateDistrict,
        deleteDistrict,
        toggleDistrictCrossedOut,
        toggleMarkerStatus,
        updateEventMarker,
        rateMapMarker,
        deleteEventMarker,
        toggleMarkerCrossedOut,
        addEventMarker,
        addAchievement,
        castVote,
        depositToSharedWallet,
        setSharedWalletBalance,
        setTradingAccountBalance,
        setPersonalWalletBalance,
        addPersonalTransaction,
        addTradeUpdate,
        addSplitExpense,
        toggleSplitExpenseSettled,
        addWeeklyChallenge,
        toggleWeeklyChallengeComplete,
        updateGoalProgress,
        contributeToGoal,
        addGoal,
        proposeResolution,
        voteResolution,
        vetoResolution,
        publishWord,
        rateWord,
        sendMessage,
        sendPlaceCardMessage,
        sendVoiceMessage,
        sendPollMessage,
        voteChatPoll,
        toggleMessageReaction,
        sendInstantSnap,
        toggleSnapReaction,
        saveSnapToMemories,
        deleteSavedMemory,
        addPrivatePost,
        togglePostAcknowledge,
        togglePostLike,
        togglePostDislike,
        addPostComment,
        toggleCommentLike,
        toggleCommentDislike,
        resolveOriginalImage,
        callPeers,
        callSignals,
        inCall,
        callStartedAtMs,
        callMode,
        micMuted,
        camOff,
        speakerOn,
        audioBlocked,
        audioResumeTick,
        localStream,
        localStreamVersion,
        callError,
        micLevel,
        remoteStreams,
        peerConnStates,
        startCall,
        hangUpCall,
        toggleMicMute,
        toggleCamera,
        toggleSpeaker,
        reconnectCallPeer,
        markAudioBlocked,
        resumeBlockedAudio,
        clearCallError,
        joinCloudCall,
        updateCloudCallState,
        leaveCloudCall,
        sendWebRtcSignal,
        consumeWebRtcSignal,
        notificationPrefs,
        notificationPermission,
        pushSubscribed,
        pushSupported,
        pushNeedsIosInstall,
        pushStatusError,
        activeToasts,
        dismissToast,
        enableBrowserNotifications,
        updateNotificationPrefs,
        sendTestNotification,
        resetDemoData,
      }}
    >
      {children}
    </ClubContext.Provider>
  );
}

export function useClub() {
  const ctx = useContext(ClubContext);
  if (!ctx) throw new Error('useClub must be used inside ClubProvider');
  return ctx;
}
