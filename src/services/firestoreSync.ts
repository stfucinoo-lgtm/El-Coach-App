import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  SIGNAL_STALE_MS,
  sortCallSignalsChronologically,
} from '../logic/callSignalingLogic';
import {
  chunkStringPayload,
  extractDataUrlMimeType,
  MAX_ORIGINAL_CHUNKS,
  MEDIA_CHUNK_MAX_CHARS,
  reassembleStringChunks,
} from '../utils/originalMediaStore';
import type {
  Achievement,
  BadgeId,
  CallPeer,
  CallSignal,
  ChatMessage,
  ChatMessageKind,
  ChatPlaceCard,
  ChatPoll,
  ChatReplyMeta,
  ClubGoal,
  InstantSnap,
  LexiconWord,
  LoreDistrict,
  LoreEventMarker,
  MarkerCategory,
  Member,
  MemberId,
  OudnaVote,
  PlaceRating,
  PostComment,
  PresenceCode,
  PrivatePost,
  SavedMemory,
  SplitExpense,
  TradeUpdate,
  UnResolution,
  UnVoteChoice,
  VoteValue,
  WalletTransaction,
  WeeklyChallenge,
} from '../types/club';

export const CLUB_ID = 'el-coach-main';
const VALID_SEATS: MemberId[] = ['rashid', 'sultan', 'fahad'];
const FALLBACK_AVATAR = '/src/assets/images/el_coach_sunglasses_1796474667002.jpg';
const FALLBACK_SNAP = '/src/assets/images/instant_rooftop_night_1796428451052.jpg';

function clampText(val: string | undefined, max: number, fallback = ''): string {
  const s = (val ?? fallback).trim();
  return s.length > max ? s.slice(0, max) : s;
}

const SAFE_BOUNDED_DATA_URL_RE =
  /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/;

const SAFE_BOUNDED_AUDIO_RE =
  /^data:audio\/(webm|ogg|mp4|mpeg|wav|aac)(;codecs=[a-zA-Z0-9_.-]+)?;base64,[A-Za-z0-9+/=]+$/;

function sanitizeImageUrl(url: string | undefined, fallback: string): string {
  const raw = (url ?? '').trim();
  if (!raw) {
    return fallback;
  }
  if (raw.startsWith('data:')) {
    if (raw.length <= 880_000 && SAFE_BOUNDED_DATA_URL_RE.test(raw)) {
      return raw;
    }
    return fallback;
  }
  return raw.slice(0, 1024);
}

export function sanitizeAudioDataUrl(url: string | undefined): string {
  const raw = (url ?? '').trim();
  if (!raw) return '';
  // Normalize browsers that emit spaces/quotes around codecs
  const cleaned = raw.replace(/\s+/g, '').replace(/"/g, '');
  if (cleaned.length <= 650_000 && SAFE_BOUNDED_AUDIO_RE.test(cleaned)) {
    return cleaned;
  }
  return '';
}

function sanitizeContributions(
  raw: Partial<Record<MemberId, number>> | undefined
): Partial<Record<MemberId, number>> {
  const out: Partial<Record<MemberId, number>> = {};
  if (!raw) return out;
  for (const seat of VALID_SEATS) {
    const val = raw[seat];
    if (typeof val === 'number' && !Number.isNaN(val) && val > 0) {
      out[seat] = Math.round(val);
    }
  }
  return out;
}

function sanitizePollForFirestore(poll: ChatPoll): ChatPoll {
  const options = poll.options.slice(0, 4).map((opt, idx) => ({
    id: clampText(opt.id, 32, `opt_${idx + 1}`),
    text: clampText(opt.text, 80, `خيار ${idx + 1}`),
    votes: Array.isArray(opt.votes)
      ? Array.from(new Set(opt.votes.filter((v): v is MemberId => VALID_SEATS.includes(v)))).slice(0, 3)
      : [],
  }));
  while (options.length < 2) {
    options.push({
      id: `opt_${options.length + 1}`,
      text: `خيار ${options.length + 1}`,
      votes: [],
    });
  }
  return {
    question: clampText(poll.question, 200, 'تصويت سريع'),
    options,
  };
}

function tsMillis(val: unknown): number {
  if (val && typeof val === 'object' && 'toMillis' in val && typeof (val as Timestamp).toMillis === 'function') {
    return (val as Timestamp).toMillis();
  }
  return 0;
}

function sanitizeMediaId(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9_-]/g, '');
  if (!cleaned || cleaned.length > 96) return undefined;
  return cleaned;
}

function sanitizeImageArray(raw: unknown, max = 4): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const clean = sanitizeImageUrl(item, '');
    if (clean) out.push(clean);
    if (out.length >= max) break;
  }
  return out;
}

function sanitizeMediaIdArray(raw: unknown, max = 4): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  for (const item of raw) {
    const clean = sanitizeMediaId(item);
    if (clean) out.push(clean);
    if (out.length >= max) break;
  }
  return out;
}

function sanitizePlaceRatings(raw: unknown): Partial<Record<MemberId, PlaceRating>> | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const input = raw as Record<string, unknown>;
  const out: Partial<Record<MemberId, PlaceRating>> = {};
  for (const seat of VALID_SEATS) {
    const entry = input[seat];
    if (!entry || typeof entry !== 'object') continue;
    const e = entry as Record<string, unknown>;
    const numStars = Number(e.stars);
    if (!Number.isFinite(numStars) || numStars < 1 || numStars > 5) continue;
    const stars = Math.round(numStars) as 1 | 2 | 3 | 4 | 5;
    out[seat] = {
      memberId: seat,
      stars,
      note: clampText(typeof e.note === 'string' ? e.note : '', 200),
      updatedAt: clampText(typeof e.updatedAt === 'string' ? e.updatedAt : 'الآن', 40, 'الآن'),
      updatedAtMs:
        typeof e.updatedAtMs === 'number' && Number.isFinite(e.updatedAtMs)
          ? Math.max(0, Math.round(e.updatedAtMs))
          : 0,
    };
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function sanitizeReplyTo(raw: unknown): ChatReplyMeta | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const messageId = clampText(typeof r.messageId === 'string' ? r.messageId : '', 80);
  const senderId = r.senderId as MemberId;
  if (!messageId || !VALID_SEATS.includes(senderId)) return undefined;
  return {
    messageId,
    senderId,
    senderName: clampText(typeof r.senderName === 'string' ? r.senderName : '', 60, senderId),
    excerpt: clampText(typeof r.excerpt === 'string' ? r.excerpt : '', 160, 'رسالة'),
  };
}

function sanitizeMentions(raw: unknown): MemberId[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const set = new Set<MemberId>();
  for (const item of raw) {
    if (typeof item === 'string' && VALID_SEATS.includes(item as MemberId)) {
      set.add(item as MemberId);
    }
  }
  return set.size > 0 ? Array.from(set) : undefined;
}

function sanitizePlaceCard(raw: unknown): ChatPlaceCard | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const p = raw as Record<string, unknown>;
  const markerId = clampText(typeof p.markerId === 'string' ? p.markerId : '', 80);
  const title = clampText(typeof p.title === 'string' ? p.title : '', 100);
  if (!markerId || !title) return undefined;
  return {
    markerId,
    title,
    category: (typeof p.category === 'string' ? p.category : 'meetup') as MarkerCategory,
    districtName: typeof p.districtName === 'string' ? clampText(p.districtName, 80) : undefined,
    lat: typeof p.lat === 'number' && Number.isFinite(p.lat) ? p.lat : 35.697,
    lng: typeof p.lng === 'number' && Number.isFinite(p.lng) ? p.lng : -0.633,
  };
}

export interface LocalClubSeedData {
  tradingBalance: number;
  personalFogMode: boolean;
  districts: LoreDistrict[];
  markers: LoreEventMarker[];
  achievements: Achievement[];
  transactions: WalletTransaction[];
  trades: TradeUpdate[];
  goals: ClubGoal[];
  words: LexiconWord[];
  resolutions: UnResolution[];
  messages: ChatMessage[];
  snaps: InstantSnap[];
  posts: PrivatePost[];
  postComments?: PostComment[];
  savedMemories?: SavedMemory[];
  splitExpenses?: SplitExpense[];
  weeklyChallenges?: WeeklyChallenge[];
}

export interface EnsureMembershipResult {
  seatId: MemberId;
  inviteOpen: boolean;
  isOwnerOrAdmin: boolean;
  createdNewClub: boolean;
}

let inFlightEnsureKey: string | null = null;
let inFlightEnsurePromise: Promise<EnsureMembershipResult> | null = null;

async function seedLocalWorkspaceToCloud(uid: string, seed: LocalClubSeedData): Promise<void> {
  const tasks: Promise<void>[] = [];
  seed.districts.slice(0, 25).forEach((d) => tasks.push(cloudCreateDistrict(uid, d)));
  seed.markers.slice(0, 25).forEach((m) => tasks.push(cloudCreateMarker(uid, m)));
  seed.achievements.slice(0, 25).forEach((a) => tasks.push(cloudCreateAchievement(uid, a)));
  seed.transactions.slice(0, 25).forEach((t) => tasks.push(cloudCreateTransaction(uid, t)));
  seed.trades.slice(0, 25).forEach((tr) => tasks.push(cloudCreateTrade(uid, tr)));
  seed.goals.slice(0, 25).forEach((g) => tasks.push(cloudCreateGoal(uid, g)));
  seed.words.slice(0, 25).forEach((w) => tasks.push(cloudCreateWord(uid, w)));
  seed.resolutions.slice(0, 25).forEach((r) => tasks.push(cloudCreateResolution(uid, r)));
  seed.messages.slice(0, 25).forEach((msg) => tasks.push(cloudCreateMessage(uid, msg)));
  seed.snaps.slice(0, 25).forEach((sn) => tasks.push(cloudCreateSnap(uid, sn)));
  seed.posts.slice(0, 25).forEach((p) => tasks.push(cloudCreatePost(uid, p)));
  (seed.postComments ?? []).slice(0, 25).forEach((c) => tasks.push(cloudCreatePostComment(uid, c)));
  (seed.savedMemories ?? []).slice(0, 25).forEach((mem) => tasks.push(cloudCreateSavedMemory(uid, mem)));
  (seed.splitExpenses ?? []).slice(0, 25).forEach((exp) => tasks.push(cloudCreateSplitExpense(uid, exp)));
  (seed.weeklyChallenges ?? []).slice(0, 25).forEach((ch) => tasks.push(cloudCreateWeeklyChallenge(uid, ch)));
  if (tasks.length > 0) {
    await Promise.all(tasks);
  }
}

export async function ensureClubMembershipAndSeats(
  uid: string,
  email: string,
  preferredSeatId: MemberId,
  defaultMembers: Member[],
  localSeed?: LocalClubSeedData
): Promise<EnsureMembershipResult> {
  const key = `${uid}:${preferredSeatId}`;
  if (inFlightEnsurePromise && inFlightEnsureKey === key) {
    return inFlightEnsurePromise;
  }

  const run = (async (): Promise<EnsureMembershipResult> => {
    const membershipPath = `clubs/${CLUB_ID}/memberships/${uid}`;
    const clubPath = `clubs/${CLUB_ID}`;

    let assignedSeat: MemberId = preferredSeatId;
    let existingRole: 'admin' | 'member' = 'member';
    let createdNewClub = false;

    try {
      const memberSnap = await getDoc(doc(db, 'clubs', CLUB_ID, 'memberships', uid));
      if (memberSnap.exists()) {
        const data = memberSnap.data();
        if (VALID_SEATS.includes(data.memberSeatId)) {
          assignedSeat = data.memberSeatId;
        }
        if (data.role === 'admin') {
          existingRole = 'admin';
        }
      } else {
        const targetRole: 'admin' | 'member' =
          email === 'stfucinoo@gmail.com' ? 'admin' : 'member';
        try {
          await setDoc(doc(db, 'clubs', CLUB_ID, 'memberships', uid), {
            clubId: CLUB_ID,
            uid,
            email: clampText(email, 254, 'member@elcoach.app'),
            memberSeatId: preferredSeatId,
            role: targetRole,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch {
          // Club root document may not exist yet — create root workspace first, then membership
          createdNewClub = true;
          await setDoc(doc(db, 'clubs', CLUB_ID), {
            id: CLUB_ID,
            name: 'El Coach App',
            ownerId: uid,
            tradingBalance: Math.max(0, Number(localSeed?.tradingBalance ?? 0)),
            personalFogMode: Boolean(localSeed?.personalFogMode ?? false),
            inviteOpen: true,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          await setDoc(doc(db, 'clubs', CLUB_ID, 'memberships', uid), {
            clubId: CLUB_ID,
            uid,
            email: clampText(email, 254, 'member@elcoach.app'),
            memberSeatId: preferredSeatId,
            role: targetRole,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        existingRole = targetRole;
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, membershipPath);
    }

    let inviteOpen = true;
    let isOwnerOrAdmin = existingRole === 'admin' || email === 'stfucinoo@gmail.com';
    try {
      const clubSnap = await getDoc(doc(db, 'clubs', CLUB_ID));
      if (clubSnap.exists()) {
        const cdata = clubSnap.data();
        inviteOpen = Boolean(cdata.inviteOpen ?? true);
        if (cdata.ownerId === uid) isOwnerOrAdmin = true;
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, clubPath);
    }

    // Ensure the 3 squad seat documents exist in Firestore
    const seatsPath = `clubs/${CLUB_ID}/squadSeats`;
    try {
      const seatsQuery = query(
        collection(db, 'clubs', CLUB_ID, 'squadSeats'),
        where('clubId', '==', CLUB_ID),
        limit(10)
      );
      const existingSeatsSnap = await getDocs(seatsQuery);
      const existingIds = new Set(existingSeatsSnap.docs.map((d) => d.id));

      for (const member of defaultMembers) {
        if (!existingIds.has(member.id)) {
          await setDoc(doc(db, 'clubs', CLUB_ID, 'squadSeats', member.id), {
            clubId: CLUB_ID,
            id: member.id,
            name: clampText(member.name, 60, member.id),
            loreTitle: clampText(member.loreTitle, 80, 'عضو'),
            deviceLabel: clampText(member.deviceLabel, 80, 'حساب عضو'),
            bio: clampText(member.bio, 240),
            avatarUrl: sanitizeImageUrl(member.avatarUrl, ''),
            accentColor: clampText(member.accentColor, 20, '#E5A93C'),
            presence: member.presence,
            customStatus: clampText(member.customStatus, 160),
            personalBalance: Math.max(0, member.personalBalance),
            pinnedBadgeId: member.pinnedBadgeId ?? '',
            lat: member.location.lat,
            lng: member.location.lng,
            mapX: member.location.mapX,
            mapY: member.location.mapY,
            districtId: clampText(member.location.districtId, 128),
            lorePlaceName: clampText(member.location.lorePlaceName, 160),
            locationSource: member.location.source,
            locationUpdatedAt: clampText(member.location.updatedAt, 60),
            authorId: uid,
            updatedBy: uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, seatsPath);
    }

    if (createdNewClub && localSeed) {
      await seedLocalWorkspaceToCloud(uid, localSeed);
    }

    return { seatId: assignedSeat, inviteOpen, isOwnerOrAdmin, createdNewClub };
  })();

  inFlightEnsureKey = key;
  inFlightEnsurePromise = run.finally(() => {
    if (inFlightEnsurePromise === run) {
      inFlightEnsurePromise = null;
      inFlightEnsureKey = null;
    }
  });
  return inFlightEnsurePromise;
}

export interface CloudSyncCallbacks {
  onWorkspace: (patch: { tradingBalance: number; personalFogMode: boolean; inviteOpen: boolean }) => void;
  onSeats: (members: Member[]) => void;
  onDistricts: (districts: LoreDistrict[]) => void;
  onMarkers: (markers: LoreEventMarker[]) => void;
  onAchievements: (achievements: Achievement[]) => void;
  onTransactions: (transactions: WalletTransaction[]) => void;
  onTrades: (trades: TradeUpdate[]) => void;
  onGoals: (goals: ClubGoal[]) => void;
  onWords: (words: LexiconWord[]) => void;
  onResolutions: (resolutions: UnResolution[]) => void;
  onMessages: (messages: ChatMessage[]) => void;
  onSnaps: (snaps: InstantSnap[]) => void;
  onPosts: (posts: PrivatePost[]) => void;
  onPostComments: (comments: PostComment[]) => void;
  onOudnaVotes?: (votes: OudnaVote[]) => void;
  onSavedMemories?: (memories: SavedMemory[]) => void;
  onSplitExpenses?: (expenses: SplitExpense[]) => void;
  onWeeklyChallenges?: (challenges: WeeklyChallenge[]) => void;
}

export function subscribeToClubWorkspace(
  defaultMembers: Member[],
  callbacks: CloudSyncCallbacks
): Unsubscribe {
  const unsubscribers: Unsubscribe[] = [];

  // 1. Workspace doc
  const clubPath = `clubs/${CLUB_ID}`;
  unsubscribers.push(
    onSnapshot(
      doc(db, 'clubs', CLUB_ID),
      (snap) => {
        if (!snap.exists()) return;
        const d = snap.data();
        callbacks.onWorkspace({
          tradingBalance: Number(d.tradingBalance ?? 0),
          personalFogMode: Boolean(d.personalFogMode),
          inviteOpen: Boolean(d.inviteOpen ?? true),
        });
      },
      (error) => handleFirestoreError(error, OperationType.GET, clubPath)
    )
  );

  // 2. Squad seats
  const seatsPath = `clubs/${CLUB_ID}/squadSeats`;
  unsubscribers.push(
    onSnapshot(
      query(collection(db, 'clubs', CLUB_ID, 'squadSeats'), where('clubId', '==', CLUB_ID), limit(10)),
      (snap) => {
        const byId = new Map<string, Record<string, unknown>>();
        snap.docs.forEach((docSnap) => byId.set(docSnap.id, docSnap.data()));
        const merged = defaultMembers.map((base) => {
          const d = byId.get(base.id);
          if (!d) return base;
          return {
            ...base,
            name: String(d.name ?? base.name),
            loreTitle: String(d.loreTitle ?? base.loreTitle),
            deviceLabel: String(d.deviceLabel ?? base.deviceLabel),
            bio: typeof d.bio === 'string' ? d.bio : (base.bio ?? ''),
            avatarUrl: d.avatarUrl !== undefined ? String(d.avatarUrl) : base.avatarUrl,
            coverUrl:
              typeof d.coverUrl === 'string'
                ? d.coverUrl
                : d.coverUrl === null
                  ? null
                  : (base.coverUrl ?? null),
            coverUpdatedAt:
              typeof d.coverUpdatedAt === 'number' && Number.isFinite(d.coverUpdatedAt)
                ? d.coverUpdatedAt
                : d.coverUpdatedAt === null
                  ? null
                  : (base.coverUpdatedAt ?? null),
            accentColor: String(d.accentColor ?? base.accentColor),
            presence: (d.presence as PresenceCode) ?? base.presence,
            customStatus: String(d.customStatus ?? ''),
            personalBalance: Number(d.personalBalance ?? 0),
            pinnedBadgeId:
              typeof d.pinnedBadgeId === 'string'
                ? (d.pinnedBadgeId as BadgeId | '')
                : (base.pinnedBadgeId ?? ''),
            lastActiveAtMs:
              typeof d.lastActiveAtMs === 'number' && Number.isFinite(d.lastActiveAtMs)
                ? d.lastActiveAtMs
                : tsMillis(d.updatedAt),
            location: {
              lat: Number(d.lat ?? base.location.lat),
              lng: Number(d.lng ?? base.location.lng),
              mapX: Number(d.mapX ?? base.location.mapX),
              mapY: Number(d.mapY ?? base.location.mapY),
              districtId: String(d.districtId ?? ''),
              lorePlaceName: String(d.lorePlaceName ?? base.location.lorePlaceName),
              source: (d.locationSource as 'manual' | 'gps') ?? 'manual',
              updatedAt: String(d.locationUpdatedAt ?? base.location.updatedAt),
            },
          };
        });
        callbacks.onSeats(merged);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, seatsPath)
    )
  );

  // 3. Districts
  const districtsPath = `clubs/${CLUB_ID}/districts`;
  unsubscribers.push(
    onSnapshot(
      query(collection(db, 'clubs', CLUB_ID, 'districts'), where('clubId', '==', CLUB_ID), limit(100)),
      (snap) => {
        const list: LoreDistrict[] = snap.docs.map((docSnap) => {
          const d = docSnap.data();
          const coords = Array.isArray(d.coordinates)
            ? d.coordinates.map((pt: { lat: number; lng: number }) => [Number(pt.lat), Number(pt.lng)] as [number, number])
            : [];
          return {
            id: String(d.id ?? docSnap.id),
            loreName: String(d.loreName ?? ''),
            realAreaRef: String(d.realAreaRef ?? ''),
            threatLevel: d.threatLevel ?? 'low',
            riskSummary: String(d.riskSummary ?? ''),
            loreNotes: String(d.loreNotes ?? ''),
            sharedRevealed: Boolean(d.sharedRevealed),
            revealedBy: Array.isArray(d.revealedBy) ? d.revealedBy : [],
            crossedOut: Boolean(d.crossedOut),
            crossedOutReason: d.crossedOutReason ? String(d.crossedOutReason) : undefined,
            coordinates: coords,
            centerLatLng: { lat: Number(d.centerLat ?? 35.697), lng: Number(d.centerLng ?? -0.633) },
          };
        });
        callbacks.onDistricts(list);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, districtsPath)
    )
  );

  // 4. Markers
  const markersPath = `clubs/${CLUB_ID}/markers`;
  unsubscribers.push(
    onSnapshot(
      query(collection(db, 'clubs', CLUB_ID, 'markers'), where('clubId', '==', CLUB_ID), limit(200)),
      (snap) => {
        const list = snap.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            id: String(d.id ?? docSnap.id),
            title: String(d.title ?? ''),
            category: d.category,
            ownerId: d.ownerId ? (d.ownerId as MemberId) : undefined,
            districtId: d.districtId ? String(d.districtId) : undefined,
            lat: Number(d.lat),
            lng: Number(d.lng),
            mapX: Number(d.mapX),
            mapY: Number(d.mapY),
            description: String(d.description ?? ''),
            rewardPoints: Number(d.rewardPoints ?? 0),
            status: d.status ?? 'active',
            crossedOut: Boolean(d.crossedOut),
            crossedOutReason: d.crossedOutReason ? String(d.crossedOutReason) : undefined,
            ratings: sanitizePlaceRatings(d.ratings),
            createdBy: d.createdBy,
            timestamp: String(d.timestampLabel ?? 'الآن'),
            _ts: tsMillis(d.createdAt),
          };
        });
        list.sort((a, b) => b._ts - a._ts);
        callbacks.onMarkers(list.map(({ _ts: _ignored, ...rest }) => rest));
      },
      (error) => handleFirestoreError(error, OperationType.LIST, markersPath)
    )
  );

  // 5. Achievements
  const achievementsPath = `clubs/${CLUB_ID}/achievements`;
  unsubscribers.push(
    onSnapshot(
      query(collection(db, 'clubs', CLUB_ID, 'achievements'), where('clubId', '==', CLUB_ID), limit(100)),
      (snap) => {
        const list = snap.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            id: String(d.id ?? docSnap.id),
            title: String(d.title ?? ''),
            description: String(d.description ?? ''),
            authorId: d.authorSeatId as MemberId,
            category: d.category,
            createdAt: String(d.createdLabel ?? 'الآن'),
            votes: (d.votes ?? {}) as Partial<Record<MemberId, VoteValue>>,
            _ts: tsMillis(d.createdAt),
          };
        });
        list.sort((a, b) => b._ts - a._ts);
        callbacks.onAchievements(list.map(({ _ts: _ignored, ...rest }) => rest));
      },
      (error) => handleFirestoreError(error, OperationType.LIST, achievementsPath)
    )
  );

  // 6. Transactions
  const txPath = `clubs/${CLUB_ID}/transactions`;
  unsubscribers.push(
    onSnapshot(
      query(collection(db, 'clubs', CLUB_ID, 'transactions'), where('clubId', '==', CLUB_ID), limit(200)),
      (snap) => {
        const list = snap.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            id: String(d.id ?? docSnap.id),
            memberId: d.memberId as MemberId,
            walletType: d.walletType,
            direction: d.direction,
            amount: Number(d.amount ?? 0),
            note: String(d.note ?? ''),
            createdAt: String(d.createdLabel ?? 'الآن'),
            _ts: tsMillis(d.createdAt),
          };
        });
        list.sort((a, b) => b._ts - a._ts);
        callbacks.onTransactions(list.map(({ _ts: _ignored, ...rest }) => rest));
      },
      (error) => handleFirestoreError(error, OperationType.LIST, txPath)
    )
  );

  // 7. Trades
  const tradesPath = `clubs/${CLUB_ID}/trades`;
  unsubscribers.push(
    onSnapshot(
      query(collection(db, 'clubs', CLUB_ID, 'trades'), where('clubId', '==', CLUB_ID), limit(100)),
      (snap) => {
        const list = snap.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            id: String(d.id ?? docSnap.id),
            authorId: d.authorSeatId as MemberId,
            asset: String(d.asset ?? ''),
            side: d.side,
            pnlChange: Number(d.pnlChange ?? 0),
            summary: String(d.summary ?? ''),
            createdAt: String(d.createdLabel ?? 'الآن'),
            _ts: tsMillis(d.createdAt),
          };
        });
        list.sort((a, b) => b._ts - a._ts);
        callbacks.onTrades(list.map(({ _ts: _ignored, ...rest }) => rest));
      },
      (error) => handleFirestoreError(error, OperationType.LIST, tradesPath)
    )
  );

  // 8. Goals
  const goalsPath = `clubs/${CLUB_ID}/goals`;
  unsubscribers.push(
    onSnapshot(
      query(collection(db, 'clubs', CLUB_ID, 'goals'), where('clubId', '==', CLUB_ID), limit(50)),
      (snap) => {
        const list = snap.docs.map((docSnap) => {
          const d = docSnap.data();
          const rawContrib =
            d.contributions && typeof d.contributions === 'object'
              ? sanitizeContributions(d.contributions as Partial<Record<MemberId, number>>)
              : undefined;
          return {
            id: String(d.id ?? docSnap.id),
            title: String(d.title ?? ''),
            description: String(d.description ?? ''),
            category: d.category,
            currentValue: Number(d.currentValue ?? 0),
            targetValue: Number(d.targetValue ?? 1),
            unit: String(d.unit ?? ''),
            ...(rawContrib && Object.keys(rawContrib).length > 0
              ? { contributions: rawContrib }
              : {}),
            _ts: tsMillis(d.createdAt),
          };
        });
        list.sort((a, b) => b._ts - a._ts);
        callbacks.onGoals(list.map(({ _ts: _ignored, ...rest }) => rest));
      },
      (error) => handleFirestoreError(error, OperationType.LIST, goalsPath)
    )
  );

  // 9. Lexicon Words
  const wordsPath = `clubs/${CLUB_ID}/words`;
  unsubscribers.push(
    onSnapshot(
      query(collection(db, 'clubs', CLUB_ID, 'words'), where('clubId', '==', CLUB_ID), limit(150)),
      (snap) => {
        const list = snap.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            id: String(d.id ?? docSnap.id),
            term: String(d.term ?? ''),
            meaning: String(d.meaning ?? ''),
            example: String(d.example ?? ''),
            loreContext: String(d.loreContext ?? ''),
            authorId: d.authorSeatId as MemberId,
            monthKey: String(d.monthKey ?? ''),
            createdAt: String(d.createdLabel ?? 'الآن'),
            ratings: (d.ratings ?? {}) as Partial<Record<MemberId, number>>,
            _ts: tsMillis(d.createdAt),
          };
        });
        list.sort((a, b) => b._ts - a._ts);
        callbacks.onWords(list.map(({ _ts: _ignored, ...rest }) => rest));
      },
      (error) => handleFirestoreError(error, OperationType.LIST, wordsPath)
    )
  );

  // 10. UN Resolutions
  const resolutionsPath = `clubs/${CLUB_ID}/resolutions`;
  unsubscribers.push(
    onSnapshot(
      query(collection(db, 'clubs', CLUB_ID, 'resolutions'), where('clubId', '==', CLUB_ID), limit(100)),
      (snap) => {
        const list = snap.docs.map((docSnap) => {
          const d = docSnap.data();
          return {
            id: String(d.id ?? docSnap.id),
            title: String(d.title ?? ''),
            description: String(d.description ?? ''),
            authorId: d.authorSeatId as MemberId,
            monthKey: String(d.monthKey ?? ''),
            createdAt: String(d.createdLabel ?? 'الآن'),
            votes: (d.votes ?? {}) as Partial<Record<MemberId, UnVoteChoice>>,
            vetoedBy: d.vetoedBy ? (d.vetoedBy as MemberId) : undefined,
            _ts: tsMillis(d.createdAt),
          };
        });
        list.sort((a, b) => b._ts - a._ts);
        callbacks.onResolutions(list.map(({ _ts: _ignored, ...rest }) => rest));
      },
      (error) => handleFirestoreError(error, OperationType.LIST, resolutionsPath)
    )
  );

  // 11. Chat Messages (chronological ascending)
  const messagesPath = `clubs/${CLUB_ID}/messages`;
  unsubscribers.push(
    onSnapshot(
      query(collection(db, 'clubs', CLUB_ID, 'messages'), where('clubId', '==', CLUB_ID), limit(100)),
      (snap) => {
        const list = snap.docs.map((docSnap) => {
          const d = docSnap.data();
          const kind = (
            d.kind === 'voice' || d.kind === 'poll' || d.kind === 'place' || d.kind === 'text'
              ? d.kind
              : 'text'
          ) as ChatMessageKind;
          const poll =
            d.poll && typeof d.poll === 'object'
              ? sanitizePollForFirestore(d.poll as ChatPoll)
              : undefined;
          const serverTs = tsMillis(d.createdAt);
          const createdAtMs =
            typeof d.createdAtMs === 'number' && Number.isFinite(d.createdAtMs) && d.createdAtMs > 0
              ? d.createdAtMs
              : serverTs;
          return {
            id: String(d.id ?? docSnap.id),
            senderId: d.senderId as MemberId,
            text: String(d.text ?? ''),
            kind,
            audioUrl: typeof d.audioUrl === 'string' && d.audioUrl ? d.audioUrl : undefined,
            audioDurationSec:
              typeof d.audioDurationSec === 'number' ? d.audioDurationSec : undefined,
            poll,
            replyTo: sanitizeReplyTo(d.replyTo),
            mentions: sanitizeMentions(d.mentions),
            placeCard: sanitizePlaceCard(d.placeCard),
            createdAt: String(d.createdLabel ?? 'الآن'),
            createdAtMs,
            encryptedTag: String(d.encryptedTag ?? 'E2EE'),
            reactions: Array.isArray(d.reactions) ? (d.reactions as MemberId[]) : [],
            _ts: createdAtMs || serverTs,
          };
        });
        list.sort((a, b) => a._ts - b._ts || a.id.localeCompare(b.id));
        callbacks.onMessages(list.map(({ _ts: _ignored, ...rest }) => rest));
      },
      (error) => handleFirestoreError(error, OperationType.LIST, messagesPath)
    )
  );

  // 12. Instant Snaps (24h ephemeral stories)
  const snapsPath = `clubs/${CLUB_ID}/snaps`;
  unsubscribers.push(
    onSnapshot(
      query(collection(db, 'clubs', CLUB_ID, 'snaps'), where('clubId', '==', CLUB_ID), limit(50)),
      (snap) => {
        const list = snap.docs.map((docSnap) => {
          const d = docSnap.data();
          const serverTs = tsMillis(d.createdAt);
          const createdAtMs =
            typeof d.createdAtMs === 'number' && d.createdAtMs > 0
              ? d.createdAtMs
              : serverTs;
          const expiresAtMs =
            typeof d.expiresAtMs === 'number' && d.expiresAtMs > 0
              ? d.expiresAtMs
              : createdAtMs > 0
                ? createdAtMs + 86_400_000
                : 0;
          return {
            id: String(d.id ?? docSnap.id),
            senderId: d.senderId as MemberId,
            caption: String(d.caption ?? ''),
            imageUrl: String(d.imageUrl ?? FALLBACK_SNAP),
            mediaId: sanitizeMediaId(d.mediaId),
            districtName: String(d.districtName ?? ''),
            createdAt: String(d.createdLabel ?? 'الآن'),
            createdAtMs,
            expiresAtMs,
            reactions: Array.isArray(d.reactions) ? (d.reactions as MemberId[]) : [],
            _ts: createdAtMs || serverTs,
          };
        });
        list.sort((a, b) => b._ts - a._ts);
        callbacks.onSnaps(list.map(({ _ts: _ignored, ...rest }) => rest));
      },
      (error) => handleFirestoreError(error, OperationType.LIST, snapsPath)
    )
  );

  // 13. Private Posts (with multi-image album support, Likes, Dislikes & Acknowledgements)
  const postsPath = `clubs/${CLUB_ID}/posts`;
  unsubscribers.push(
    onSnapshot(
      query(collection(db, 'clubs', CLUB_ID, 'posts'), where('clubId', '==', CLUB_ID), limit(50)),
      (snap) => {
        const list = snap.docs.map((docSnap) => {
          const d = docSnap.data();
          const serverTs = tsMillis(d.createdAt);
          const legacyImageUrl = d.imageUrl ? String(d.imageUrl) : '';
          const parsedAlbum = sanitizeImageArray(d.imageUrls, 4);
          const imageUrls =
            parsedAlbum.length > 0
              ? parsedAlbum
              : legacyImageUrl
                ? [legacyImageUrl]
                : undefined;
          const mediaIds = sanitizeMediaIdArray(d.mediaIds, 4);
          return {
            id: String(d.id ?? docSnap.id),
            authorId: d.authorSeatId as MemberId,
            title: String(d.title ?? ''),
            body: String(d.body ?? ''),
            imageUrl: imageUrls?.[0] ?? (legacyImageUrl || undefined),
            imageUrls,
            mediaIds: mediaIds.length > 0 ? mediaIds : undefined,
            createdAt: String(d.createdLabel ?? 'الآن'),
            createdAtMs: serverTs,
            acknowledgedBy: Array.isArray(d.acknowledgedBy) ? (d.acknowledgedBy as MemberId[]) : [],
            likes: Array.isArray(d.likes) ? (d.likes as MemberId[]) : [],
            dislikes: Array.isArray(d.dislikes) ? (d.dislikes as MemberId[]) : [],
            _ts: serverTs,
          };
        });
        list.sort((a, b) => b._ts - a._ts);
        callbacks.onPosts(list.map(({ _ts: _ignored, ...rest }) => rest));
      },
      (error) => handleFirestoreError(error, OperationType.LIST, postsPath)
    )
  );

  // 14. Post Comments (Text + Optional Image + Likes & Dislikes)
  const postCommentsPath = `clubs/${CLUB_ID}/postComments`;
  unsubscribers.push(
    onSnapshot(
      query(collection(db, 'clubs', CLUB_ID, 'postComments'), where('clubId', '==', CLUB_ID), limit(200)),
      (snap) => {
        const list = snap.docs.map((docSnap) => {
          const d = docSnap.data();
          const serverTs = tsMillis(d.createdAt);
          return {
            id: String(d.id ?? docSnap.id),
            postId: String(d.postId ?? ''),
            authorId: d.authorSeatId as MemberId,
            text: String(d.text ?? ''),
            imageUrl: d.imageUrl ? String(d.imageUrl) : undefined,
            mediaId: sanitizeMediaId(d.mediaId),
            createdAt: String(d.createdLabel ?? 'الآن'),
            createdAtMs: serverTs,
            likes: Array.isArray(d.likes) ? (d.likes as MemberId[]) : [],
            dislikes: Array.isArray(d.dislikes) ? (d.dislikes as MemberId[]) : [],
            _ts: serverTs,
          };
        });
        list.sort((a, b) => a._ts - b._ts || a.id.localeCompare(b.id));
        callbacks.onPostComments(list.map(({ _ts: _ignored, ...rest }) => rest));
      },
      (error) => handleFirestoreError(error, OperationType.LIST, postCommentsPath)
    )
  );

  // 15. Monthly Oudna Votes ("مستخدم العودنة")
  if (callbacks.onOudnaVotes) {
    const oudnaVotesPath = `clubs/${CLUB_ID}/oudnaVotes`;
    unsubscribers.push(
      onSnapshot(
        query(collection(db, 'clubs', CLUB_ID, 'oudnaVotes'), where('clubId', '==', CLUB_ID), limit(100)),
        (snap) => {
          const list: OudnaVote[] = snap.docs
            .map((docSnap): OudnaVote | null => {
              const d = docSnap.data();
              const voterId = d.voterId as MemberId;
              const nomineeId = d.nomineeId as MemberId;
              if (!VALID_SEATS.includes(voterId) || !VALID_SEATS.includes(nomineeId)) {
                return null;
              }
              const updatedAtMs =
                typeof d.updatedAtMs === 'number' && Number.isFinite(d.updatedAtMs)
                  ? d.updatedAtMs
                  : tsMillis(d.updatedAt);
              return {
                id: String(d.id ?? docSnap.id),
                monthKey: String(d.monthKey ?? ''),
                voterId,
                nomineeId,
                updatedAt: String(d.updatedLabel ?? 'الآن'),
                updatedAtMs,
              };
            })
            .filter((v): v is OudnaVote => v !== null);
          list.sort((a, b) => (b.updatedAtMs ?? 0) - (a.updatedAtMs ?? 0));
          callbacks.onOudnaVotes?.(list);
        },
        (error) => handleFirestoreError(error, OperationType.LIST, oudnaVotesPath)
      )
    );
  }

  // 16. Saved Memories Archive
  if (callbacks.onSavedMemories) {
    const memoriesPath = `clubs/${CLUB_ID}/savedMemories`;
    unsubscribers.push(
      onSnapshot(
        query(collection(db, 'clubs', CLUB_ID, 'savedMemories'), where('clubId', '==', CLUB_ID), limit(100)),
        (snap) => {
          const list = snap.docs
            .map((docSnap): (SavedMemory & { _ts: number }) | null => {
              const d = docSnap.data();
              const senderId = d.senderId as MemberId;
              const savedBy = (d.savedBySeatId ?? d.savedBy) as MemberId;
              if (!VALID_SEATS.includes(senderId) || !VALID_SEATS.includes(savedBy)) return null;
              const serverTs = tsMillis(d.createdAt);
              const createdAtMs =
                typeof d.savedAtMs === 'number' && Number.isFinite(d.savedAtMs) && d.savedAtMs > 0
                  ? d.savedAtMs
                  : typeof d.createdAtMs === 'number' && Number.isFinite(d.createdAtMs) && d.createdAtMs > 0
                    ? d.createdAtMs
                    : serverTs;
              const srcSnap = d.sourceSnapId ?? d.snapId;
              return {
                id: String(d.id ?? docSnap.id),
                snapId: typeof srcSnap === 'string' && srcSnap ? srcSnap : undefined,
                senderId,
                savedBy,
                caption: String(d.caption ?? ''),
                imageUrl: String(d.imageUrl ?? FALLBACK_SNAP),
                mediaId: sanitizeMediaId(d.mediaId),
                districtName: String(d.districtName ?? ''),
                monthKey: String(d.monthKey ?? ''),
                createdAt: String(d.createdLabel ?? 'الآن'),
                createdAtMs,
                _ts: createdAtMs || serverTs,
              };
            })
            .filter((item): item is SavedMemory & { _ts: number } => item !== null);
          list.sort((a, b) => b._ts - a._ts);
          callbacks.onSavedMemories?.(list.map(({ _ts: _ignored, ...rest }) => rest));
        },
        (error) => handleFirestoreError(error, OperationType.LIST, memoriesPath)
      )
    );
  }

  // 17. Auto Split Expenses
  if (callbacks.onSplitExpenses) {
    const splitsPath = `clubs/${CLUB_ID}/splitExpenses`;
    unsubscribers.push(
      onSnapshot(
        query(collection(db, 'clubs', CLUB_ID, 'splitExpenses'), where('clubId', '==', CLUB_ID), limit(100)),
        (snap) => {
          const list = snap.docs
            .map((docSnap): (SplitExpense & { _ts: number }) | null => {
              const d = docSnap.data();
              const paidBy = d.paidBy as MemberId;
              if (!VALID_SEATS.includes(paidBy)) return null;
              const participants = Array.isArray(d.participants)
                ? Array.from(new Set(d.participants.filter((m): m is MemberId => VALID_SEATS.includes(m))))
                : [];
              const settledBy = Array.isArray(d.settledBy)
                ? Array.from(new Set(d.settledBy.filter((m): m is MemberId => VALID_SEATS.includes(m))))
                : [];
              const serverTs = tsMillis(d.createdAt);
              const createdAtMs =
                typeof d.createdAtMs === 'number' && Number.isFinite(d.createdAtMs) && d.createdAtMs > 0
                  ? d.createdAtMs
                  : serverTs;
              return {
                id: String(d.id ?? docSnap.id),
                title: String(d.title ?? ''),
                totalAmount: Math.max(0, Number(d.totalAmount ?? 0)),
                paidBy,
                participants,
                settledBy,
                note: typeof d.note === 'string' && d.note ? d.note : undefined,
                monthKey: String(d.monthKey ?? ''),
                createdAt: String(d.createdLabel ?? 'الآن'),
                createdAtMs,
                _ts: createdAtMs || serverTs,
              };
            })
            .filter((item): item is SplitExpense & { _ts: number } => item !== null);
          list.sort((a, b) => b._ts - a._ts);
          callbacks.onSplitExpenses?.(list.map(({ _ts: _ignored, ...rest }) => rest));
        },
        (error) => handleFirestoreError(error, OperationType.LIST, splitsPath)
      )
    );
  }

  // 18. Weekly Quick Challenges
  if (callbacks.onWeeklyChallenges) {
    const challengesPath = `clubs/${CLUB_ID}/weeklyChallenges`;
    unsubscribers.push(
      onSnapshot(
        query(collection(db, 'clubs', CLUB_ID, 'weeklyChallenges'), where('clubId', '==', CLUB_ID), limit(60)),
        (snap) => {
          const list = snap.docs
            .map((docSnap): (WeeklyChallenge & { _ts: number }) | null => {
              const d = docSnap.data();
              const createdBy = d.createdBy as MemberId;
              if (!VALID_SEATS.includes(createdBy)) return null;
              const completedBy = Array.isArray(d.completedBy)
                ? Array.from(new Set(d.completedBy.filter((m): m is MemberId => VALID_SEATS.includes(m))))
                : [];
              const serverTs = tsMillis(d.createdAt);
              const createdAtMs =
                typeof d.createdAtMs === 'number' && Number.isFinite(d.createdAtMs) && d.createdAtMs > 0
                  ? d.createdAtMs
                  : serverTs;
              return {
                id: String(d.id ?? docSnap.id),
                title: String(d.title ?? ''),
                description: String(d.description ?? ''),
                points: Math.max(1, Number(d.rewardPoints ?? d.points ?? 2)),
                weekKey: String(d.weekKey ?? ''),
                createdBy,
                completedBy,
                createdAt: String(d.createdLabel ?? 'هذا الأسبوع'),
                createdAtMs,
                _ts: createdAtMs || serverTs,
              };
            })
            .filter((item): item is WeeklyChallenge & { _ts: number } => item !== null);
          list.sort((a, b) => b._ts - a._ts);
          callbacks.onWeeklyChallenges?.(list.map(({ _ts: _ignored, ...rest }) => rest));
        },
        (error) => handleFirestoreError(error, OperationType.LIST, challengesPath)
      )
    );
  }

  return () => {
    unsubscribers.forEach((unsub) => unsub());
  };
}

// --- Cloud Mutation Helpers (strictly aligned to firebase-blueprint.json & firestore.rules) ---

export async function cloudSwitchMemberSeat(uid: string, seatId: MemberId): Promise<void> {
  const path = `clubs/${CLUB_ID}/memberships/${uid}`;
  try {
    await updateDoc(doc(db, 'clubs', CLUB_ID, 'memberships', uid), {
      memberSeatId: seatId,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function cloudUpdateSeatProfile(
  uid: string,
  seatId: MemberId,
  patch: {
    name: string;
    avatarUrl: string;
    loreTitle?: string;
    deviceLabel?: string;
    bio?: string;
  }
): Promise<void> {
  const path = `clubs/${CLUB_ID}/squadSeats/${seatId}`;
  const payload: Record<string, unknown> = {
    name: clampText(patch.name, 60),
    avatarUrl: sanitizeImageUrl(patch.avatarUrl, ''),
    updatedBy: uid,
    updatedAt: serverTimestamp(),
  };
  if (patch.loreTitle !== undefined) {
    payload.loreTitle = clampText(patch.loreTitle, 80);
  }
  if (patch.deviceLabel !== undefined) {
    payload.deviceLabel = clampText(patch.deviceLabel, 80);
  }
  if (patch.bio !== undefined) {
    payload.bio = clampText(patch.bio, 240);
  }
  try {
    await updateDoc(doc(db, 'clubs', CLUB_ID, 'squadSeats', seatId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function cloudUpdateSeatCover(
  uid: string,
  seatId: MemberId,
  coverUrl: string | null,
  coverUpdatedAt: number | null
): Promise<void> {
  const path = `clubs/${CLUB_ID}/squadSeats/${seatId}`;
  const isHttpsUrl =
    typeof coverUrl === 'string' && /^https:\/\/.+/.test(coverUrl) && coverUrl.length <= 1024;
  const isDataUrl =
    typeof coverUrl === 'string' &&
    coverUrl.length <= 345_000 &&
    /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(coverUrl);
  const safeUrl = isHttpsUrl || isDataUrl ? coverUrl : null;
  const safeUpdatedAt =
    safeUrl && typeof coverUpdatedAt === 'number' && Number.isFinite(coverUpdatedAt) && coverUpdatedAt >= 0
      ? Math.round(coverUpdatedAt)
      : null;
  try {
    await updateDoc(doc(db, 'clubs', CLUB_ID, 'squadSeats', seatId), {
      coverUrl: safeUrl,
      coverUpdatedAt: safeUpdatedAt,
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function cloudUpdateSeatPinnedBadge(
  uid: string,
  seatId: MemberId,
  pinnedBadgeId: BadgeId | ''
): Promise<void> {
  const path = `clubs/${CLUB_ID}/squadSeats/${seatId}`;
  try {
    await updateDoc(doc(db, 'clubs', CLUB_ID, 'squadSeats', seatId), {
      pinnedBadgeId: clampText(pinnedBadgeId, 40),
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function cloudUpdateSeatPresence(
  uid: string,
  seatId: MemberId,
  presence: PresenceCode,
  customStatus: string
): Promise<void> {
  const path = `clubs/${CLUB_ID}/squadSeats/${seatId}`;
  try {
    await updateDoc(doc(db, 'clubs', CLUB_ID, 'squadSeats', seatId), {
      presence,
      customStatus: clampText(customStatus, 160),
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function cloudUpdateSeatOnlineHeartbeat(
  uid: string,
  seatId: MemberId,
  lastActiveAtMs = Date.now()
): Promise<void> {
  const path = `clubs/${CLUB_ID}/squadSeats/${seatId}`;
  try {
    await updateDoc(doc(db, 'clubs', CLUB_ID, 'squadSeats', seatId), {
      lastActiveAtMs: Math.max(0, Math.round(lastActiveAtMs)),
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Heartbeats are periodic best-effort signals and must not crash callers
  }
}

export async function cloudCastOudnaVote(
  uid: string,
  vote: OudnaVote
): Promise<void> {
  const path = `clubs/${CLUB_ID}/oudnaVotes/${vote.id}`;
  try {
    await setDoc(doc(db, 'clubs', CLUB_ID, 'oudnaVotes', vote.id), {
      clubId: CLUB_ID,
      id: vote.id,
      monthKey: clampText(vote.monthKey, 20),
      voterId: vote.voterId,
      nomineeId: vote.nomineeId,
      updatedLabel: clampText(vote.updatedAt, 40, 'الآن'),
      updatedAtMs: Math.max(0, Math.round(vote.updatedAtMs ?? Date.now())),
      authorId: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function cloudUpdateSeatLocation(
  uid: string,
  seatId: MemberId,
  loc: {
    lat: number;
    lng: number;
    mapX: number;
    mapY: number;
    districtId: string;
    lorePlaceName: string;
    source: 'manual' | 'gps';
    updatedAtLabel: string;
  }
): Promise<void> {
  const path = `clubs/${CLUB_ID}/squadSeats/${seatId}`;
  try {
    await updateDoc(doc(db, 'clubs', CLUB_ID, 'squadSeats', seatId), {
      lat: loc.lat,
      lng: loc.lng,
      mapX: loc.mapX,
      mapY: loc.mapY,
      districtId: clampText(loc.districtId, 128),
      lorePlaceName: clampText(loc.lorePlaceName, 160),
      locationSource: loc.source,
      locationUpdatedAt: clampText(loc.updatedAtLabel, 60),
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function cloudUpdateSeatBalance(
  uid: string,
  seatId: MemberId,
  personalBalance: number
): Promise<void> {
  const path = `clubs/${CLUB_ID}/squadSeats/${seatId}`;
  try {
    await updateDoc(doc(db, 'clubs', CLUB_ID, 'squadSeats', seatId), {
      personalBalance: Math.max(0, Math.round(personalBalance)),
      updatedBy: uid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function cloudSetWorkspaceFog(personalFogMode: boolean): Promise<void> {
  const path = `clubs/${CLUB_ID}`;
  try {
    await updateDoc(doc(db, 'clubs', CLUB_ID), {
      personalFogMode,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function cloudSetWorkspaceTradingBalance(tradingBalance: number): Promise<void> {
  const path = `clubs/${CLUB_ID}`;
  try {
    await updateDoc(doc(db, 'clubs', CLUB_ID), {
      tradingBalance: Math.max(0, tradingBalance),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function cloudSetInviteOpen(inviteOpen: boolean): Promise<void> {
  const path = `clubs/${CLUB_ID}`;
  try {
    await updateDoc(doc(db, 'clubs', CLUB_ID), {
      inviteOpen,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function cloudCreateDistrict(uid: string, district: LoreDistrict): Promise<void> {
  const path = `clubs/${CLUB_ID}/districts/${district.id}`;
  try {
    await setDoc(doc(db, 'clubs', CLUB_ID, 'districts', district.id), {
      clubId: CLUB_ID,
      id: district.id,
      loreName: clampText(district.loreName, 80),
      realAreaRef: clampText(district.realAreaRef, 120),
      threatLevel: district.threatLevel,
      riskSummary: clampText(district.riskSummary, 300),
      loreNotes: clampText(district.loreNotes, 500),
      sharedRevealed: district.sharedRevealed,
      revealedBy: district.revealedBy.slice(0, 3),
      crossedOut: Boolean(district.crossedOut),
      crossedOutReason: clampText(district.crossedOutReason, 160),
      coordinates: district.coordinates.slice(0, 40).map(([lat, lng]) => ({ lat, lng })),
      centerLat: district.centerLatLng.lat,
      centerLng: district.centerLatLng.lng,
      authorId: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function cloudUpdateDistrict(
  districtId: string,
  patch: Partial<{
    loreName: string;
    realAreaRef: string;
    threatLevel: LoreDistrict['threatLevel'];
    riskSummary: string;
    loreNotes: string;
    coordinates: [number, number][];
    centerLatLng: { lat: number; lng: number };
    sharedRevealed: boolean;
    revealedBy: MemberId[];
    crossedOut: boolean;
    crossedOutReason: string;
  }>
): Promise<void> {
  const path = `clubs/${CLUB_ID}/districts/${districtId}`;
  const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (patch.loreName !== undefined) payload.loreName = clampText(patch.loreName, 80);
  if (patch.realAreaRef !== undefined) payload.realAreaRef = clampText(patch.realAreaRef, 120);
  if (patch.threatLevel !== undefined) payload.threatLevel = patch.threatLevel;
  if (patch.riskSummary !== undefined) payload.riskSummary = clampText(patch.riskSummary, 300);
  if (patch.loreNotes !== undefined) payload.loreNotes = clampText(patch.loreNotes, 500);
  if (patch.coordinates !== undefined) {
    payload.coordinates = patch.coordinates.slice(0, 40).map(([lat, lng]) => ({ lat, lng }));
  }
  if (patch.centerLatLng !== undefined) {
    payload.centerLat = patch.centerLatLng.lat;
    payload.centerLng = patch.centerLatLng.lng;
  }
  if (patch.sharedRevealed !== undefined) payload.sharedRevealed = patch.sharedRevealed;
  if (patch.revealedBy !== undefined) payload.revealedBy = patch.revealedBy.slice(0, 3);
  if (patch.crossedOut !== undefined) payload.crossedOut = patch.crossedOut;
  if (patch.crossedOutReason !== undefined) {
    payload.crossedOutReason = clampText(patch.crossedOutReason, 160);
  }

  try {
    await updateDoc(doc(db, 'clubs', CLUB_ID, 'districts', districtId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function cloudDeleteDistrict(districtId: string): Promise<void> {
  const path = `clubs/${CLUB_ID}/districts/${districtId}`;
  try {
    await deleteDoc(doc(db, 'clubs', CLUB_ID, 'districts', districtId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function cloudCreateMarker(uid: string, marker: LoreEventMarker): Promise<void> {
  const path = `clubs/${CLUB_ID}/markers/${marker.id}`;
  try {
    await setDoc(doc(db, 'clubs', CLUB_ID, 'markers', marker.id), {
      clubId: CLUB_ID,
      id: marker.id,
      title: clampText(marker.title, 100),
      category: marker.category,
      ownerId: marker.ownerId ?? '',
      districtId: clampText(marker.districtId, 128),
      lat: marker.lat,
      lng: marker.lng,
      mapX: marker.mapX ?? 50,
      mapY: marker.mapY ?? 50,
      description: clampText(marker.description, 400),
      rewardPoints: Math.max(0, marker.rewardPoints),
      status: marker.status,
      crossedOut: Boolean(marker.crossedOut),
      crossedOutReason: clampText(marker.crossedOutReason, 160),
      createdBy: marker.createdBy,
      authorId: uid,
      timestampLabel: clampText(marker.timestamp, 60, 'الآن'),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function cloudUpdateMarker(
  markerId: string,
  patch: Partial<{
    title: string;
    category: LoreEventMarker['category'];
    ownerId: string;
    description: string;
    rewardPoints: number;
    lat: number;
    lng: number;
    mapX: number;
    mapY: number;
    status: 'active' | 'completed';
    crossedOut: boolean;
    crossedOutReason: string;
  }>
): Promise<void> {
  const path = `clubs/${CLUB_ID}/markers/${markerId}`;
  const payload: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (patch.title !== undefined) payload.title = clampText(patch.title, 100);
  if (patch.category !== undefined) payload.category = patch.category;
  if (patch.ownerId !== undefined) payload.ownerId = clampText(patch.ownerId, 32);
  if (patch.description !== undefined) payload.description = clampText(patch.description, 400);
  if (patch.rewardPoints !== undefined) payload.rewardPoints = Math.max(0, patch.rewardPoints);
  if (patch.lat !== undefined) payload.lat = patch.lat;
  if (patch.lng !== undefined) payload.lng = patch.lng;
  if (patch.mapX !== undefined) payload.mapX = patch.mapX;
  if (patch.mapY !== undefined) payload.mapY = patch.mapY;
  if (patch.status !== undefined) payload.status = patch.status;
  if (patch.crossedOut !== undefined) payload.crossedOut = patch.crossedOut;
  if (patch.crossedOutReason !== undefined) {
    payload.crossedOutReason = clampText(patch.crossedOutReason, 160);
  }

  try {
    await updateDoc(doc(db, 'clubs', CLUB_ID, 'markers', markerId), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function cloudUpdateMarkerRatings(
  markerId: string,
  ratings: Partial<Record<MemberId, PlaceRating>>
): Promise<void> {
  const path = `clubs/${CLUB_ID}/markers/${markerId}`;
  const cleaned = sanitizePlaceRatings(ratings) ?? {};
  try {
    await updateDoc(doc(db, 'clubs', CLUB_ID, 'markers', markerId), {
      ratings: cleaned,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function cloudDeleteMarker(markerId: string): Promise<void> {
  const path = `clubs/${CLUB_ID}/markers/${markerId}`;
  try {
    await deleteDoc(doc(db, 'clubs', CLUB_ID, 'markers', markerId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function cloudCreateAchievement(uid: string, item: Achievement): Promise<void> {
  const path = `clubs/${CLUB_ID}/achievements/${item.id}`;
  try {
    await setDoc(doc(db, 'clubs', CLUB_ID, 'achievements', item.id), {
      clubId: CLUB_ID,
      id: item.id,
      title: clampText(item.title, 120),
      description: clampText(item.description, 500),
      authorSeatId: item.authorId,
      authorId: uid,
      category: item.category,
      createdLabel: clampText(item.createdAt, 60, 'الآن'),
      votes: item.votes,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function cloudVoteAchievement(
  achievementId: string,
  votes: Partial<Record<MemberId, VoteValue>>
): Promise<void> {
  const path = `clubs/${CLUB_ID}/achievements/${achievementId}`;
  try {
    await updateDoc(doc(db, 'clubs', CLUB_ID, 'achievements', achievementId), {
      votes,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function cloudCreateTransaction(uid: string, tx: WalletTransaction): Promise<void> {
  const path = `clubs/${CLUB_ID}/transactions/${tx.id}`;
  try {
    await setDoc(doc(db, 'clubs', CLUB_ID, 'transactions', tx.id), {
      clubId: CLUB_ID,
      id: tx.id,
      memberId: tx.memberId,
      walletType: tx.walletType,
      direction: tx.direction,
      amount: Math.max(0, tx.amount),
      note: clampText(tx.note, 200),
      createdLabel: clampText(tx.createdAt, 60, 'الآن'),
      authorId: uid,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function cloudCreateTrade(uid: string, trade: TradeUpdate): Promise<void> {
  const path = `clubs/${CLUB_ID}/trades/${trade.id}`;
  try {
    await setDoc(doc(db, 'clubs', CLUB_ID, 'trades', trade.id), {
      clubId: CLUB_ID,
      id: trade.id,
      authorSeatId: trade.authorId,
      authorId: uid,
      asset: clampText(trade.asset, 40),
      side: trade.side,
      pnlChange: trade.pnlChange,
      summary: clampText(trade.summary, 300),
      createdLabel: clampText(trade.createdAt, 60, 'الآن'),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function cloudCreateGoal(uid: string, goal: ClubGoal): Promise<void> {
  const path = `clubs/${CLUB_ID}/goals/${goal.id}`;
  const cleanContribs = sanitizeContributions(goal.contributions);
  try {
    const payload: Record<string, unknown> = {
      clubId: CLUB_ID,
      id: goal.id,
      title: clampText(goal.title, 100),
      description: clampText(goal.description, 300),
      category: goal.category,
      currentValue: Math.max(0, goal.currentValue),
      targetValue: Math.max(1, goal.targetValue),
      unit: clampText(goal.unit, 30),
      authorId: uid,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (Object.keys(cleanContribs).length > 0) {
      payload.contributions = cleanContribs;
    }
    await setDoc(doc(db, 'clubs', CLUB_ID, 'goals', goal.id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function cloudUpdateGoalValue(goalId: string, currentValue: number): Promise<void> {
  const path = `clubs/${CLUB_ID}/goals/${goalId}`;
  try {
    await updateDoc(doc(db, 'clubs', CLUB_ID, 'goals', goalId), {
      currentValue: Math.max(0, currentValue),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function cloudContributeToGoal(
  goalId: string,
  currentValue: number,
  contributions: Partial<Record<MemberId, number>>
): Promise<void> {
  const path = `clubs/${CLUB_ID}/goals/${goalId}`;
  try {
    await updateDoc(doc(db, 'clubs', CLUB_ID, 'goals', goalId), {
      currentValue: Math.max(0, currentValue),
      contributions: sanitizeContributions(contributions),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function cloudCreateWord(uid: string, word: LexiconWord): Promise<void> {
  const path = `clubs/${CLUB_ID}/words/${word.id}`;
  try {
    await setDoc(doc(db, 'clubs', CLUB_ID, 'words', word.id), {
      clubId: CLUB_ID,
      id: word.id,
      term: clampText(word.term, 80),
      meaning: clampText(word.meaning, 300),
      example: clampText(word.example, 300),
      loreContext: clampText(word.loreContext, 200),
      authorSeatId: word.authorId,
      authorId: uid,
      monthKey: clampText(word.monthKey, 20),
      createdLabel: clampText(word.createdAt, 60, 'الآن'),
      ratings: word.ratings,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function cloudRateWord(
  wordId: string,
  ratings: Partial<Record<MemberId, number>>
): Promise<void> {
  const path = `clubs/${CLUB_ID}/words/${wordId}`;
  try {
    await updateDoc(doc(db, 'clubs', CLUB_ID, 'words', wordId), {
      ratings,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function cloudCreateResolution(uid: string, resItem: UnResolution): Promise<void> {
  const path = `clubs/${CLUB_ID}/resolutions/${resItem.id}`;
  try {
    await setDoc(doc(db, 'clubs', CLUB_ID, 'resolutions', resItem.id), {
      clubId: CLUB_ID,
      id: resItem.id,
      title: clampText(resItem.title, 120),
      description: clampText(resItem.description, 500),
      authorSeatId: resItem.authorId,
      authorId: uid,
      monthKey: clampText(resItem.monthKey, 20),
      createdLabel: clampText(resItem.createdAt, 60, 'الآن'),
      votes: resItem.votes,
      vetoedBy: '',
      status: 'active',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function cloudVoteResolution(
  resolutionId: string,
  votes: Partial<Record<MemberId, UnVoteChoice>>
): Promise<void> {
  const path = `clubs/${CLUB_ID}/resolutions/${resolutionId}`;
  try {
    await updateDoc(doc(db, 'clubs', CLUB_ID, 'resolutions', resolutionId), {
      votes,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function cloudVetoResolution(resolutionId: string, vetoedBy: MemberId): Promise<void> {
  const path = `clubs/${CLUB_ID}/resolutions/${resolutionId}`;
  try {
    await updateDoc(doc(db, 'clubs', CLUB_ID, 'resolutions', resolutionId), {
      vetoedBy,
      status: 'vetoed',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function cloudCreateMessage(uid: string, msg: ChatMessage): Promise<void> {
  const path = `clubs/${CLUB_ID}/messages/${msg.id}`;
  try {
    const payload: Record<string, unknown> = {
      clubId: CLUB_ID,
      id: msg.id,
      senderId: msg.senderId,
      authorId: uid,
      text: clampText(msg.text, 1000, 'رسالة'),
      createdLabel: clampText(msg.createdAt, 40, 'الآن'),
      createdAtMs: Math.max(0, Math.round(msg.createdAtMs ?? Date.now())),
      encryptedTag: clampText(msg.encryptedTag, 60, 'E2EE'),
      reactions: msg.reactions.slice(0, 3),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (msg.kind) {
      payload.kind = msg.kind;
    }
    if (msg.kind === 'voice' && msg.audioUrl) {
      const cleanAudio = sanitizeAudioDataUrl(msg.audioUrl);
      if (cleanAudio) {
        payload.audioUrl = cleanAudio;
      }
      if (typeof msg.audioDurationSec === 'number') {
        payload.audioDurationSec = Math.max(0, Math.min(180, Math.round(msg.audioDurationSec)));
      }
    }
    if (msg.kind === 'poll' && msg.poll) {
      payload.poll = sanitizePollForFirestore(msg.poll);
    }
    const cleanPlace = sanitizePlaceCard(msg.placeCard);
    if (msg.kind === 'place' && cleanPlace) {
      payload.placeCard = cleanPlace;
    }
    const cleanReply = sanitizeReplyTo(msg.replyTo);
    if (cleanReply) {
      payload.replyTo = cleanReply;
    }
    const cleanMentions = sanitizeMentions(msg.mentions);
    if (cleanMentions && cleanMentions.length > 0) {
      payload.mentions = cleanMentions;
    }

    await setDoc(doc(db, 'clubs', CLUB_ID, 'messages', msg.id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function cloudVoteMessagePoll(messageId: string, poll: ChatPoll): Promise<void> {
  const path = `clubs/${CLUB_ID}/messages/${messageId}`;
  try {
    await updateDoc(doc(db, 'clubs', CLUB_ID, 'messages', messageId), {
      poll: sanitizePollForFirestore(poll),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function cloudUpdateMessageReactions(
  messageId: string,
  reactions: MemberId[]
): Promise<void> {
  const path = `clubs/${CLUB_ID}/messages/${messageId}`;
  try {
    await updateDoc(doc(db, 'clubs', CLUB_ID, 'messages', messageId), {
      reactions: reactions.slice(0, 3),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function cloudCreateSnap(uid: string, snap: InstantSnap): Promise<void> {
  const path = `clubs/${CLUB_ID}/snaps/${snap.id}`;
  const nowMs = snap.createdAtMs && snap.createdAtMs > 0 ? snap.createdAtMs : Date.now();
  const expMs = snap.expiresAtMs && snap.expiresAtMs > 0 ? snap.expiresAtMs : nowMs + 86_400_000;
  try {
    const cleanMediaId = sanitizeMediaId(snap.mediaId);
    const payload: Record<string, unknown> = {
      clubId: CLUB_ID,
      id: snap.id,
      senderId: snap.senderId,
      authorId: uid,
      caption: clampText(snap.caption, 200),
      imageUrl: sanitizeImageUrl(snap.imageUrl, FALLBACK_SNAP),
      districtName: clampText(snap.districtName, 80),
      createdLabel: clampText(snap.createdAt, 40, 'الآن'),
      createdAtMs: nowMs,
      expiresAtMs: expMs,
      reactions: snap.reactions.slice(0, 3),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (cleanMediaId) payload.mediaId = cleanMediaId;
    await setDoc(doc(db, 'clubs', CLUB_ID, 'snaps', snap.id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function cloudUpdateSnapReactions(
  snapId: string,
  reactions: MemberId[]
): Promise<void> {
  const path = `clubs/${CLUB_ID}/snaps/${snapId}`;
  try {
    await updateDoc(doc(db, 'clubs', CLUB_ID, 'snaps', snapId), {
      reactions: reactions.slice(0, 3),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function cloudCreatePost(uid: string, post: PrivatePost): Promise<void> {
  const path = `clubs/${CLUB_ID}/posts/${post.id}`;
  try {
    const album = sanitizeImageArray(
      post.imageUrls && post.imageUrls.length > 0
        ? post.imageUrls
        : post.imageUrl
          ? [post.imageUrl]
          : [],
      4
    );
    const cleanMediaIds = sanitizeMediaIdArray(post.mediaIds, 4);
    const payload: Record<string, unknown> = {
      clubId: CLUB_ID,
      id: post.id,
      authorSeatId: post.authorId,
      authorId: uid,
      title: clampText(post.title, 120),
      body: clampText(post.body, 1500),
      imageUrl: album[0] ?? sanitizeImageUrl(post.imageUrl, ''),
      createdLabel: clampText(post.createdAt, 40, 'الآن'),
      acknowledgedBy: post.acknowledgedBy.slice(0, 3),
      likes: (post.likes ?? []).slice(0, 3),
      dislikes: (post.dislikes ?? []).slice(0, 3),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (album.length > 0) {
      payload.imageUrls = album;
    }
    if (cleanMediaIds.length > 0) {
      payload.mediaIds = cleanMediaIds;
    }
    await setDoc(doc(db, 'clubs', CLUB_ID, 'posts', post.id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function cloudUpdatePostAck(
  postId: string,
  acknowledgedBy: MemberId[]
): Promise<void> {
  const path = `clubs/${CLUB_ID}/posts/${postId}`;
  try {
    await updateDoc(doc(db, 'clubs', CLUB_ID, 'posts', postId), {
      acknowledgedBy: acknowledgedBy.slice(0, 3),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function cloudUpdatePostReactions(
  postId: string,
  likes: MemberId[],
  dislikes: MemberId[]
): Promise<void> {
  const path = `clubs/${CLUB_ID}/posts/${postId}`;
  try {
    await updateDoc(doc(db, 'clubs', CLUB_ID, 'posts', postId), {
      likes: likes.slice(0, 3),
      dislikes: dislikes.slice(0, 3),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function cloudCreatePostComment(
  uid: string,
  comment: PostComment
): Promise<void> {
  const path = `clubs/${CLUB_ID}/postComments/${comment.id}`;
  const cleanText = clampText(comment.text, 800);
  const cleanImage = sanitizeImageUrl(comment.imageUrl, '');
  const cleanMediaId = sanitizeMediaId(comment.mediaId);
  if (!cleanText && !cleanImage) return;
  try {
    const payload: Record<string, unknown> = {
      clubId: CLUB_ID,
      id: comment.id,
      postId: comment.postId,
      authorSeatId: comment.authorId,
      authorId: uid,
      text: cleanText,
      imageUrl: cleanImage,
      createdLabel: clampText(comment.createdAt, 40, 'الآن'),
      likes: (comment.likes ?? []).slice(0, 3),
      dislikes: (comment.dislikes ?? []).slice(0, 3),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (cleanMediaId) payload.mediaId = cleanMediaId;
    await setDoc(doc(db, 'clubs', CLUB_ID, 'postComments', comment.id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function cloudUpdatePostCommentReactions(
  commentId: string,
  likes: MemberId[],
  dislikes: MemberId[]
): Promise<void> {
  const path = `clubs/${CLUB_ID}/postComments/${commentId}`;
  try {
    await updateDoc(doc(db, 'clubs', CLUB_ID, 'postComments', commentId), {
      likes: likes.slice(0, 3),
      dislikes: dislikes.slice(0, 3),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// --- Saved Memories Archive ---

export async function cloudCreateSavedMemory(
  uid: string,
  memory: SavedMemory
): Promise<void> {
  const path = `clubs/${CLUB_ID}/savedMemories/${memory.id}`;
  try {
    const cleanMediaId = sanitizeMediaId(memory.mediaId);
    const payload: Record<string, unknown> = {
      clubId: CLUB_ID,
      id: memory.id,
      sourceSnapId: clampText(memory.snapId || memory.id, 128),
      senderId: memory.senderId,
      savedBySeatId: memory.savedBy,
      authorId: uid,
      caption: clampText(memory.caption, 200, 'ذكرى محفوظة'),
      imageUrl: sanitizeImageUrl(memory.imageUrl, FALLBACK_SNAP),
      districtName: clampText(memory.districtName, 80),
      monthKey: /^\d{4}-\d{2}$/.test(memory.monthKey) ? memory.monthKey : '2026-12',
      createdLabel: clampText(memory.createdAt, 40, 'الآن'),
      savedAtMs: Math.max(0, Math.round(memory.createdAtMs || Date.now())),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (cleanMediaId) payload.mediaId = cleanMediaId;
    await setDoc(doc(db, 'clubs', CLUB_ID, 'savedMemories', memory.id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function cloudDeleteSavedMemory(memoryId: string): Promise<void> {
  const path = `clubs/${CLUB_ID}/savedMemories/${memoryId}`;
  try {
    await deleteDoc(doc(db, 'clubs', CLUB_ID, 'savedMemories', memoryId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- Auto Split Expenses ---

export async function cloudCreateSplitExpense(
  uid: string,
  expense: SplitExpense,
  authorSeatId: MemberId = expense.paidBy
): Promise<void> {
  const path = `clubs/${CLUB_ID}/splitExpenses/${expense.id}`;
  try {
    await setDoc(doc(db, 'clubs', CLUB_ID, 'splitExpenses', expense.id), {
      clubId: CLUB_ID,
      id: expense.id,
      title: clampText(expense.title, 120, 'مصروف مشترك'),
      totalAmount: Math.max(1, Math.round(expense.totalAmount)),
      paidBy: expense.paidBy,
      participants: Array.from(new Set(expense.participants)).slice(0, 3),
      settledBy: Array.from(new Set(expense.settledBy)).slice(0, 3),
      authorSeatId,
      authorId: uid,
      monthKey: /^\d{4}-\d{2}$/.test(expense.monthKey) ? expense.monthKey : '2026-12',
      createdLabel: clampText(expense.createdAt, 40, 'الآن'),
      createdAtMs: Math.max(0, Math.round(expense.createdAtMs || Date.now())),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function cloudUpdateSplitExpenseSettled(
  expenseId: string,
  settledBy: MemberId[]
): Promise<void> {
  const path = `clubs/${CLUB_ID}/splitExpenses/${expenseId}`;
  try {
    await updateDoc(doc(db, 'clubs', CLUB_ID, 'splitExpenses', expenseId), {
      settledBy: Array.from(new Set(settledBy)).slice(0, 3),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// --- Weekly Quick Challenges ---

export async function cloudCreateWeeklyChallenge(
  uid: string,
  challenge: WeeklyChallenge
): Promise<void> {
  const path = `clubs/${CLUB_ID}/weeklyChallenges/${challenge.id}`;
  try {
    await setDoc(doc(db, 'clubs', CLUB_ID, 'weeklyChallenges', challenge.id), {
      clubId: CLUB_ID,
      id: challenge.id,
      title: clampText(challenge.title, 120, 'تحدي أسبوعي'),
      description: clampText(challenge.description, 300),
      rewardPoints: Math.max(1, Math.min(50, Math.round(challenge.points))),
      weekKey: clampText(challenge.weekKey, 20, '2026-W50'),
      createdBy: challenge.createdBy,
      authorId: uid,
      completedBy: Array.from(new Set(challenge.completedBy)).slice(0, 3),
      createdLabel: clampText(challenge.createdAt, 40, 'هذا الأسبوع'),
      createdAtMs: Math.max(0, Math.round(challenge.createdAtMs || Date.now())),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function cloudUpdateWeeklyChallengeCompleted(
  challengeId: string,
  completedBy: MemberId[]
): Promise<void> {
  const path = `clubs/${CLUB_ID}/weeklyChallenges/${challengeId}`;
  try {
    await updateDoc(doc(db, 'clubs', CLUB_ID, 'weeklyChallenges', challengeId), {
      completedBy: Array.from(new Set(completedBy)).slice(0, 3),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// --- Chunked Original Cloud Photo Storage (Zero Composite Indexes) ---

export async function cloudUploadOriginalMedia(
  uid: string,
  mediaId: string,
  rawDataUrl: string
): Promise<void> {
  const cleanId = sanitizeMediaId(mediaId);
  if (!cleanId || !rawDataUrl || !rawDataUrl.startsWith('data:image/')) return;
  const chunks = chunkStringPayload(rawDataUrl, MEDIA_CHUNK_MAX_CHARS);
  if (chunks.length === 0 || chunks.length > MAX_ORIGINAL_CHUNKS) return;
  const mimeType = extractDataUrlMimeType(rawDataUrl);

  await Promise.all(
    chunks.map((chunkData, chunkIndex) => {
      const chunkId = `${cleanId}_c${chunkIndex}`;
      return setDoc(doc(db, 'clubs', CLUB_ID, 'mediaChunks', chunkId), {
        clubId: CLUB_ID,
        id: chunkId,
        mediaId: cleanId,
        chunkIndex,
        totalChunks: chunks.length,
        mimeType,
        data: chunkData,
        authorId: uid,
        createdAt: serverTimestamp(),
      });
    })
  );
}

export async function cloudDownloadOriginalMedia(mediaId: string): Promise<string | null> {
  const cleanId = sanitizeMediaId(mediaId);
  if (!cleanId) return null;
  try {
    const firstSnap = await getDoc(doc(db, 'clubs', CLUB_ID, 'mediaChunks', `${cleanId}_c0`));
    if (!firstSnap.exists()) return null;
    const firstData = firstSnap.data();
    const totalChunks = Math.max(
      1,
      Math.min(MAX_ORIGINAL_CHUNKS, Number(firstData.totalChunks ?? 1))
    );
    const parts: { chunkIndex: number; data: string }[] = [
      { chunkIndex: 0, data: String(firstData.data ?? '') },
    ];
    if (totalChunks > 1) {
      const restSnaps = await Promise.all(
        Array.from({ length: totalChunks - 1 }, (_, i) =>
          getDoc(doc(db, 'clubs', CLUB_ID, 'mediaChunks', `${cleanId}_c${i + 1}`))
        )
      );
      restSnaps.forEach((snap, idx) => {
        if (snap.exists()) {
          parts.push({ chunkIndex: idx + 1, data: String(snap.data().data ?? '') });
        }
      });
    }
    if (parts.length !== totalChunks) return null;
    const full = reassembleStringChunks(parts);
    return full.startsWith('data:image/') ? full : null;
  } catch {
    return null;
  }
}

// --- WebRTC Mesh Call Signaling (Firestore callPeers + callSignals) ---

export function subscribeToCallRoom(callbacks: {
  onPeers: (peers: CallPeer[]) => void;
  onSignals: (signals: CallSignal[]) => void;
}): Unsubscribe {
  const peersPath = `clubs/${CLUB_ID}/callPeers`;
  const signalsPath = `clubs/${CLUB_ID}/callSignals`;

  const unsubPeers = onSnapshot(
    query(collection(db, 'clubs', CLUB_ID, 'callPeers'), where('clubId', '==', CLUB_ID), limit(10)),
    (snap) => {
      const list: CallPeer[] = snap.docs
        .map((dSnap): CallPeer | null => {
          const d = dSnap.data();
          const seatId = String(d.id ?? dSnap.id) as MemberId;
          if (!VALID_SEATS.includes(seatId)) return null;
          return {
            id: seatId,
            authorId: String(d.authorId ?? ''),
            sessionId: String(d.sessionId ?? ''),
            mode: d.mode === 'video' ? ('video' as const) : ('audio' as const),
            micMuted: Boolean(d.micMuted),
            camOn: Boolean(d.camOn),
            active: Boolean(d.active),
            updatedAtMs: tsMillis(d.updatedAt),
            heartbeatAtMs:
              typeof d.heartbeatAtMs === 'number' && Number.isFinite(d.heartbeatAtMs)
                ? d.heartbeatAtMs
                : tsMillis(d.updatedAt),
          };
        })
        .filter((p): p is CallPeer => p !== null);
      callbacks.onPeers(list);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, peersPath)
  );

  const unsubSignals = onSnapshot(
    query(collection(db, 'clubs', CLUB_ID, 'callSignals'), where('clubId', '==', CLUB_ID), limit(60)),
    (snap) => {
      const nowMs = Date.now();
      const list: CallSignal[] = snap.docs
        .map((dSnap) => {
          const d = dSnap.data();
          const fromSeat = d.fromSeat as MemberId;
          const toSeat = d.toSeat as MemberId;
          if (!VALID_SEATS.includes(fromSeat) || !VALID_SEATS.includes(toSeat)) return null;
          const createdAtMs = tsMillis(d.createdAt);
          if (createdAtMs > 0 && nowMs - createdAtMs > SIGNAL_STALE_MS) {
            return null;
          }
          return {
            id: String(d.id ?? dSnap.id),
            fromSeat,
            toSeat,
            callSessionId: String(d.callSessionId ?? ''),
            kind: d.kind as CallSignal['kind'],
            payload: String(d.payload ?? ''),
            authorId: String(d.authorId ?? ''),
            createdAtMs,
          };
        })
        .filter((s): s is CallSignal => s !== null);
      callbacks.onSignals(sortCallSignalsChronologically(list));
    },
    (error) => handleFirestoreError(error, OperationType.LIST, signalsPath)
  );

  return () => {
    unsubPeers();
    unsubSignals();
  };
}

export async function cloudUpsertCallPeer(
  uid: string,
  seatId: MemberId,
  peer: {
    sessionId: string;
    mode: 'audio' | 'video';
    micMuted: boolean;
    camOn: boolean;
    active: boolean;
    heartbeatAtMs?: number;
  }
): Promise<void> {
  const path = `clubs/${CLUB_ID}/callPeers/${seatId}`;
  const hb = Math.max(0, Math.round(peer.heartbeatAtMs ?? Date.now()));
  try {
    const existingSnap = await getDoc(doc(db, 'clubs', CLUB_ID, 'callPeers', seatId));
    if (existingSnap.exists()) {
      const existingData = existingSnap.data();
      if (existingData.authorId === uid) {
        await updateDoc(doc(db, 'clubs', CLUB_ID, 'callPeers', seatId), {
          sessionId: clampText(peer.sessionId, 128),
          mode: peer.mode,
          micMuted: peer.micMuted,
          camOn: peer.camOn,
          active: peer.active,
          heartbeatAtMs: hb,
          updatedAt: serverTimestamp(),
        });
        return;
      }
      // Replace stale seat doc owned by a previous browser session/UID
      await deleteDoc(doc(db, 'clubs', CLUB_ID, 'callPeers', seatId));
    }

    await setDoc(doc(db, 'clubs', CLUB_ID, 'callPeers', seatId), {
      clubId: CLUB_ID,
      id: seatId,
      authorId: uid,
      sessionId: clampText(peer.sessionId, 128),
      mode: peer.mode,
      micMuted: peer.micMuted,
      camOn: peer.camOn,
      active: peer.active,
      heartbeatAtMs: hb,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function cloudRemoveCallPeer(seatId: MemberId): Promise<void> {
  const path = `clubs/${CLUB_ID}/callPeers/${seatId}`;
  try {
    await deleteDoc(doc(db, 'clubs', CLUB_ID, 'callPeers', seatId));
  } catch {
    // ignore if already removed
  }
}

export async function cloudSendCallSignal(
  uid: string,
  signal: Omit<CallSignal, 'authorId' | 'createdAtMs'>
): Promise<void> {
  const path = `clubs/${CLUB_ID}/callSignals/${signal.id}`;
  try {
    await setDoc(doc(db, 'clubs', CLUB_ID, 'callSignals', signal.id), {
      clubId: CLUB_ID,
      id: signal.id,
      fromSeat: signal.fromSeat,
      toSeat: signal.toSeat,
      callSessionId: clampText(signal.callSessionId, 128),
      kind: signal.kind,
      payload: signal.payload.slice(0, 16000),
      authorId: uid,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function cloudDeleteCallSignal(signalId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'clubs', CLUB_ID, 'callSignals', signalId));
  } catch {
    // ignore cleanup race
  }
}
