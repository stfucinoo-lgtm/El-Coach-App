import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import * as webpush from 'web-push';
import { WebSocket, WebSocketServer, type RawData } from 'ws';
import {
  CALL_PEER_STALE_MS,
  ONLINE_HEARTBEAT_STALE_MS,
  SIGNAL_STALE_MS,
  isCallPeerFresh,
  sortCallSignalsChronologically,
} from './src/logic/callSignalingLogic.ts';
import { getCurrentMonthKey } from './src/logic/tacticalRules.ts';
import type { CallPeer, CallSignal, MemberId, OudnaVote } from './src/types/club.ts';
import {
  hashPasscode,
  isValidMemberId,
  parseCookieHeader,
  resolveOwnedProfileTarget,
  sanitizeMemberName,
  sanitizeOptionalProfileText,
  signSessionToken,
  validateAvatarUrl,
  validatePasscodeFormat,
  verifyEnvPasscode,
  verifyPasscodeHash,
  verifySessionToken,
  type MemberProfilesMap,
  type SessionPayload,
} from './src/server/authLogic.ts';
import {
  isExpiredPushStatusCode,
  normalizeNotificationPrefs,
  sanitizePushDispatchInput,
  selectTargetSubscriptions,
  upsertPushSubscription,
  validatePushSubscription,
  verifyFirebaseIdTokenJwt,
  type PushDispatchPayload,
  type StoredPushSubscription,
} from './src/server/pushLogic.ts';
import {
  deleteClubPushDeviceInFirestore,
  ensureClubVapidKeysFromFirestore,
  listClubPushDevicesFromFirestore,
  updateClubPushDevicePrefsInFirestore,
  upsertClubPushDeviceInFirestore,
  verifyFirebaseBearerToken,
  type VerifiedCallerToken,
} from './src/server/firestorePushStore.ts';

dotenv.config();

const PORT = Number(process.env.PORT) || 3000;
const SESSION_COOKIE_NAME = 'coach_session';
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 90; // 90 days for "sign in once" persistence
const SESSION_SECRET = process.env.SESSION_SECRET
  ? Buffer.from(process.env.SESSION_SECRET, 'utf8')
  : crypto.randomBytes(32);

const BASE_DIR = path.resolve(process.cwd());
const FIREBASE_PROJECT_ID: string = (() => {
  try {
    const raw = fs.readFileSync(path.resolve(BASE_DIR, 'firebase-applet-config.json'), 'utf8');
    const parsed = JSON.parse(raw) as { projectId?: string };
    return parsed.projectId || '';
  } catch {
    return '';
  }
})();
const STORE_PATH = path.resolve(BASE_DIR, '.coach-server-data.json');
if (!STORE_PATH.startsWith(BASE_DIR + path.sep)) {
  throw new Error('Invalid server store path');
}

const DEFAULT_PROFILES: MemberProfilesMap = {
  rashid: {
    name: 'ياسين',
    avatarUrl: '/src/assets/images/avatar_member_rashid_1796428451314.jpg',
  },
  sultan: {
    name: 'ياسر',
    avatarUrl: '/src/assets/images/avatar_member_sultan_1796428450131.jpg',
  },
  fahad: {
    name: 'سيفو',
    avatarUrl: '/src/assets/images/avatar_member_fahad_1796428450717.jpg',
  },
};

type MemberPasscodeHashes = Partial<Record<MemberId, string>>;

interface ServerVapidKeys {
  publicKey: string;
  privateKey: string;
}

interface ServerAuthStore {
  passcodeHashes: MemberPasscodeHashes;
  profiles: MemberProfilesMap;
  vapidKeys?: ServerVapidKeys;
  pushSubscriptions?: StoredPushSubscription[];
  oudnaVotes?: OudnaVote[];
}

const VALID_MONTH_KEY_RE = /^[0-9]{4}-[0-9]{2}$/;

function sanitizeOudnaVotesList(raw: unknown): OudnaVote[] {
  if (!Array.isArray(raw)) return [];
  const byId = new Map<string, OudnaVote>();
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Partial<OudnaVote>;
    if (
      typeof obj.monthKey !== 'string' ||
      !VALID_MONTH_KEY_RE.test(obj.monthKey) ||
      !isValidMemberId(obj.voterId) ||
      !isValidMemberId(obj.nomineeId)
    ) {
      continue;
    }
    const id = `${obj.monthKey}_${obj.voterId}`;
    byId.set(id, {
      id,
      monthKey: obj.monthKey,
      voterId: obj.voterId,
      nomineeId: obj.nomineeId,
      updatedAt:
        typeof obj.updatedAt === 'string' && obj.updatedAt.trim()
          ? obj.updatedAt.trim().slice(0, 40)
          : 'الآن',
    });
  }
  return Array.from(byId.values());
}

function loadStore(): ServerAuthStore {
  try {
    if (!fs.existsSync(STORE_PATH)) {
      return {
        passcodeHashes: {},
        profiles: {
          rashid: { ...DEFAULT_PROFILES.rashid },
          sultan: { ...DEFAULT_PROFILES.sultan },
          fahad: { ...DEFAULT_PROFILES.fahad },
        },
        pushSubscriptions: [],
        oudnaVotes: [],
      };
    }
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<ServerAuthStore>;
    const rawHashes = parsed.passcodeHashes ?? {};
    const passcodeHashes: MemberPasscodeHashes = {};
    if (typeof rawHashes.rashid === 'string') passcodeHashes.rashid = rawHashes.rashid;
    if (typeof rawHashes.sultan === 'string') passcodeHashes.sultan = rawHashes.sultan;
    if (typeof rawHashes.fahad === 'string') passcodeHashes.fahad = rawHashes.fahad;

    const vapidKeys =
      parsed.vapidKeys &&
      typeof parsed.vapidKeys.publicKey === 'string' &&
      typeof parsed.vapidKeys.privateKey === 'string'
        ? {
            publicKey: parsed.vapidKeys.publicKey,
            privateKey: parsed.vapidKeys.privateKey,
          }
        : undefined;

    const pushSubscriptions = Array.isArray(parsed.pushSubscriptions)
      ? parsed.pushSubscriptions.filter(
          (item): item is StoredPushSubscription =>
            Boolean(item && typeof item.endpoint === 'string' && isValidMemberId(item.memberId))
        )
      : [];

    const oudnaVotes = sanitizeOudnaVotesList(parsed.oudnaVotes);

    return {
      passcodeHashes,
      profiles: {
        rashid: {
          name: parsed.profiles?.rashid?.name || DEFAULT_PROFILES.rashid.name,
          avatarUrl: parsed.profiles?.rashid?.avatarUrl ?? DEFAULT_PROFILES.rashid.avatarUrl,
          loreTitle: parsed.profiles?.rashid?.loreTitle,
          deviceLabel: parsed.profiles?.rashid?.deviceLabel,
          bio: parsed.profiles?.rashid?.bio,
        },
        sultan: {
          name: parsed.profiles?.sultan?.name || DEFAULT_PROFILES.sultan.name,
          avatarUrl: parsed.profiles?.sultan?.avatarUrl ?? DEFAULT_PROFILES.sultan.avatarUrl,
          loreTitle: parsed.profiles?.sultan?.loreTitle,
          deviceLabel: parsed.profiles?.sultan?.deviceLabel,
          bio: parsed.profiles?.sultan?.bio,
        },
        fahad: {
          name: parsed.profiles?.fahad?.name || DEFAULT_PROFILES.fahad.name,
          avatarUrl: parsed.profiles?.fahad?.avatarUrl ?? DEFAULT_PROFILES.fahad.avatarUrl,
          loreTitle: parsed.profiles?.fahad?.loreTitle,
          deviceLabel: parsed.profiles?.fahad?.deviceLabel,
          bio: parsed.profiles?.fahad?.bio,
        },
      },
      vapidKeys,
      pushSubscriptions,
      oudnaVotes,
    };
  } catch {
    return {
      passcodeHashes: {},
      profiles: {
        rashid: { ...DEFAULT_PROFILES.rashid },
        sultan: { ...DEFAULT_PROFILES.sultan },
        fahad: { ...DEFAULT_PROFILES.fahad },
      },
      pushSubscriptions: [],
      oudnaVotes: [],
    };
  }
}

function saveStore(store: ServerAuthStore): void {
  fs.writeFileSync(STORE_PATH, JSON.stringify(store, null, 2), { mode: 0o600 });
}

const GOOGLE_SECURETOKEN_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

let cachedFirebaseCerts: { certs: Record<string, string>; expiresAtMs: number } = {
  certs: {},
  expiresAtMs: 0,
};

async function getFirebasePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (now < cachedFirebaseCerts.expiresAtMs && Object.keys(cachedFirebaseCerts.certs).length > 0) {
    return cachedFirebaseCerts.certs;
  }
  const resp = await fetch(GOOGLE_SECURETOKEN_CERTS_URL);
  if (!resp.ok) {
    return cachedFirebaseCerts.certs;
  }
  const certs = (await resp.json()) as Record<string, string>;
  const cacheControl = resp.headers.get('cache-control') || '';
  const maxAgeMatch = cacheControl.match(/max-age=(\d+)/i);
  const maxAgeMs = maxAgeMatch ? Number(maxAgeMatch[1]) * 1000 : 60 * 60 * 1000;
  cachedFirebaseCerts = {
    certs,
    expiresAtMs: now + Math.max(60_000, maxAgeMs),
  };
  return certs;
}

function ensureVapidKeysConfigured(): ServerVapidKeys {
  const envPublic = (process.env.VAPID_PUBLIC_KEY || '').trim();
  const envPrivate = (process.env.VAPID_PRIVATE_KEY || '').trim();
  const subject = (process.env.VAPID_SUBJECT || 'mailto:admin@elcoach.app').trim();

  if (envPublic && envPrivate) {
    webpush.setVapidDetails(subject, envPublic, envPrivate);
    return { publicKey: envPublic, privateKey: envPrivate };
  }

  const store = loadStore();
  let keys = store.vapidKeys;
  if (!keys) {
    const generated = webpush.generateVAPIDKeys();
    keys = {
      publicKey: generated.publicKey,
      privateKey: generated.privateKey,
    };
    saveStore({ ...store, vapidKeys: keys });
  }

  webpush.setVapidDetails(subject, keys.publicKey, keys.privateKey);
  return keys;
}

async function resolveVapidKeys(callerToken?: VerifiedCallerToken | null): Promise<ServerVapidKeys> {
  if (callerToken) {
    try {
      const cloudKeys = await ensureClubVapidKeysFromFirestore(
        callerToken.idToken,
        callerToken.uid
      );
      const store = loadStore();
      if (
        !store.vapidKeys ||
        store.vapidKeys.publicKey !== cloudKeys.publicKey ||
        store.vapidKeys.privateKey !== cloudKeys.privateKey
      ) {
        saveStore({ ...store, vapidKeys: cloudKeys });
      }
      const subject = (process.env.VAPID_SUBJECT || 'mailto:admin@elcoach.app').trim();
      webpush.setVapidDetails(subject, cloudKeys.publicKey, cloudKeys.privateKey);
      return cloudKeys;
    } catch {
      // Fallback cleanly to local/env VAPID keys if Firestore is unreachable
    }
  }
  return ensureVapidKeysConfigured();
}

function mergePushSubscriptionsByEndpoint(
  primary: StoredPushSubscription[],
  secondary: StoredPushSubscription[]
): StoredPushSubscription[] {
  const map = new Map<string, StoredPushSubscription>();
  for (const sub of secondary) {
    map.set(sub.endpoint, sub);
  }
  for (const sub of primary) {
    const existing = map.get(sub.endpoint);
    if (!existing || sub.updatedAtMs >= existing.updatedAtMs) {
      map.set(sub.endpoint, sub);
    }
  }
  return Array.from(map.values()).sort((a, b) => b.updatedAtMs - a.updatedAtMs);
}

async function resolvePushAuthContext(req: Request): Promise<{
  memberId: MemberId;
  cloudToken: VerifiedCallerToken | null;
} | null> {
  const cloudToken = await verifyFirebaseBearerToken(req.get('Authorization'));
  const cookieSession = getAuthenticatedSession(req);
  if (cookieSession) {
    return { memberId: cookieSession.memberId, cloudToken };
  }

  if (!cloudToken) return null;
  const candidateMember =
    (req.body && typeof req.body === 'object' ? (req.body as { memberId?: unknown }).memberId : undefined) ??
    req.get('X-Member-Id');
  if (isValidMemberId(candidateMember)) {
    return { memberId: candidateMember, cloudToken };
  }
  return null;
}

async function deliverPushToTargets(
  targets: StoredPushSubscription[],
  payload: PushDispatchPayload,
  cloudToken?: VerifiedCallerToken | null
): Promise<{ sent: number; failed: number; removed: number }> {
  if (targets.length === 0) {
    return { sent: 0, failed: 0, removed: 0 };
  }

  await resolveVapidKeys(cloudToken);
  const wirePayload = JSON.stringify({
    title: payload.title,
    body: payload.body,
    section: payload.section,
    tag: payload.tag,
    category: payload.category,
    urgent: payload.urgent,
    silent: false,
    url: `/?section=${encodeURIComponent(payload.section)}`,
  });

  const expiredEndpoints = new Set<string>();
  let sent = 0;
  let failed = 0;

  await Promise.all(
    targets.map(async (target) => {
      try {
        await webpush.sendNotification(
          {
            endpoint: target.endpoint,
            expirationTime: target.expirationTime,
            keys: target.keys,
          },
          wirePayload,
          {
            TTL: payload.urgent ? 60 : 86400,
            urgency: payload.urgent ? 'high' : 'normal',
            topic: payload.tag.slice(0, 32),
          }
        );
        sent += 1;
      } catch (err) {
        failed += 1;
        const statusCode = (err as { statusCode?: number } | null)?.statusCode;
        if (isExpiredPushStatusCode(statusCode)) {
          expiredEndpoints.add(target.endpoint);
        }
      }
    })
  );

  if (expiredEndpoints.size > 0) {
    const store = loadStore();
    const nextSubs = (store.pushSubscriptions ?? []).filter(
      (s) => !expiredEndpoints.has(s.endpoint)
    );
    saveStore({ ...store, pushSubscriptions: nextSubs });
    if (cloudToken) {
      await Promise.all(
        Array.from(expiredEndpoints).map((ep) =>
          deleteClubPushDeviceInFirestore(cloudToken.idToken, ep).catch(() => false)
        )
      );
    }
  }

  return { sent, failed, removed: expiredEndpoints.size };
}

function getConfiguredEnvPasscode(): string {
  return (process.env.COACH_CLUB_PASSCODE || '').trim();
}

function memberHasPasscode(store: ServerAuthStore, memberId: MemberId): boolean {
  return Boolean(store.passcodeHashes[memberId] || getConfiguredEnvPasscode());
}

function getHasPasscodeByMember(store: ServerAuthStore): Record<MemberId, boolean> {
  return {
    rashid: memberHasPasscode(store, 'rashid'),
    sultan: memberHasPasscode(store, 'sultan'),
    fahad: memberHasPasscode(store, 'fahad'),
  };
}

function verifyMemberPasscode(
  store: ServerAuthStore,
  memberId: MemberId,
  candidate: string
): boolean {
  const personalHash = store.passcodeHashes[memberId];
  if (personalHash) {
    return verifyPasscodeHash(candidate, personalHash);
  }
  const envPasscode = getConfiguredEnvPasscode();
  if (envPasscode) {
    return verifyEnvPasscode(candidate, envPasscode);
  }
  return false;
}

function setSessionCookie(res: Response, token: string): void {
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; Max-Age=${SESSION_TTL_SECONDS}; HttpOnly; Secure; SameSite=None; Partitioned`
  );
}

function clearSessionCookie(res: Response): void {
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=None; Partitioned`
  );
}

function getAuthenticatedSession(req: Request): SessionPayload | null {
  const token = parseCookieHeader(req.headers.cookie, SESSION_COOKIE_NAME);
  if (!token) return null;
  return verifySessionToken(token, SESSION_SECRET);
}

function verifyMutationCsrf(req: Request, res: Response, next: NextFunction): void {
  const requestedWith = req.get('X-Requested-With');
  if (requestedWith === 'TheCoachApp') {
    next();
    return;
  }
  const origin = req.get('Origin');
  const host = req.get('X-Forwarded-Host') || req.get('Host');
  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      if (originHost === host) {
        next();
        return;
      }
    } catch {
      // fall through
    }
  }
  res.status(403).json({ error: 'طلب غير مصرح به.' });
}

async function startServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/auth/session', (req, res) => {
    const store = loadStore();
    const session = getAuthenticatedSession(req);
    res.json({
      authenticated: Boolean(session),
      memberId: session?.memberId ?? null,
      profiles: store.profiles,
      hasPasscodeByMember: getHasPasscodeByMember(store),
    });
  });

  // First-run per-member password creation when entering their account for the first time
  app.post('/api/auth/setup', verifyMutationCsrf, (req, res) => {
    const store = loadStore();
    const { memberId, passcode } = req.body ?? {};
    if (!isValidMemberId(memberId)) {
      res.status(400).json({ error: 'يرجى اختيار أحد الأعضاء الثلاثة.' });
      return;
    }

    if (memberHasPasscode(store, memberId)) {
      res.status(409).json({ error: 'تم تعيين كلمة السر لهذا الحساب مسبقاً، استخدم شاشة الدخول.' });
      return;
    }

    const passcodeCheck = validatePasscodeFormat(passcode);
    if (!passcodeCheck.ok) {
      res.status(400).json({ error: passcodeCheck.error });
      return;
    }

    const nextStore: ServerAuthStore = {
      ...store,
      passcodeHashes: {
        ...store.passcodeHashes,
        [memberId]: hashPasscode(passcodeCheck.value),
      },
    };
    saveStore(nextStore);

    const token = signSessionToken(memberId, SESSION_SECRET, SESSION_TTL_SECONDS);
    setSessionCookie(res, token);

    res.status(201).json({
      authenticated: true,
      memberId,
      profiles: nextStore.profiles,
      hasPasscodeByMember: getHasPasscodeByMember(nextStore),
    });
  });

  app.post('/api/auth/login', verifyMutationCsrf, (req, res) => {
    const store = loadStore();
    const { memberId, passcode } = req.body ?? {};
    if (!isValidMemberId(memberId)) {
      res.status(400).json({ error: 'يرجى اختيار حساب العضو.' });
      return;
    }
    if (!memberHasPasscode(store, memberId)) {
      res.status(400).json({ error: 'يرجى إنشاء كلمة سر لحسابك عند الدخول الأول.' });
      return;
    }
    if (typeof passcode !== 'string' || !passcode.trim()) {
      res.status(400).json({ error: 'يرجى كتابة كلمة السر.' });
      return;
    }

    const candidate = passcode.trim();
    if (!verifyMemberPasscode(store, memberId, candidate)) {
      res.status(401).json({ error: 'كلمة السر غير صحيحة.' });
      return;
    }

    const token = signSessionToken(memberId, SESSION_SECRET, SESSION_TTL_SECONDS);
    setSessionCookie(res, token);

    res.json({
      authenticated: true,
      memberId,
      profiles: store.profiles,
      hasPasscodeByMember: getHasPasscodeByMember(store),
    });
  });

  // Update own password from Profile Settings
  app.patch('/api/auth/password', verifyMutationCsrf, (req, res) => {
    const session = getAuthenticatedSession(req);
    if (!session) {
      res.status(401).json({ error: 'يرجى تسجيل الدخول أولاً.' });
      return;
    }

    const store = loadStore();
    const { currentPasscode, newPasscode } = req.body ?? {};
    if (typeof currentPasscode !== 'string' || !currentPasscode.trim()) {
      res.status(400).json({ error: 'يرجى إدخال كلمة السر الحالية.' });
      return;
    }

    if (!verifyMemberPasscode(store, session.memberId, currentPasscode.trim())) {
      res.status(401).json({ error: 'كلمة السر الحالية غير صحيحة.' });
      return;
    }

    const newCheck = validatePasscodeFormat(newPasscode);
    if (!newCheck.ok) {
      res.status(400).json({ error: newCheck.error });
      return;
    }

    const nextStore: ServerAuthStore = {
      ...store,
      passcodeHashes: {
        ...store.passcodeHashes,
        [session.memberId]: hashPasscode(newCheck.value),
      },
    };
    saveStore(nextStore);

    res.json({
      ok: true,
      hasPasscodeByMember: getHasPasscodeByMember(nextStore),
    });
  });

  app.post('/api/auth/logout', verifyMutationCsrf, (_req, res) => {
    clearSessionCookie(res);
    res.json({ ok: true });
  });

  app.patch('/api/profile', verifyMutationCsrf, (req, res) => {
    const session = getAuthenticatedSession(req);
    if (!session) {
      res.status(401).json({ error: 'يرجى تسجيل الدخول أولاً.' });
      return;
    }

    const { targetMemberId, name, avatarUrl, loreTitle, deviceLabel, bio } = req.body ?? {};
    const targetCheck = resolveOwnedProfileTarget(session.memberId, targetMemberId);
    if (!targetCheck.ok) {
      res.status(targetCheck.status).json({ error: targetCheck.error });
      return;
    }
    const targetId = targetCheck.memberId;

    const nameCheck = sanitizeMemberName(name);
    if (!nameCheck.ok) {
      res.status(400).json({ error: nameCheck.error });
      return;
    }

    const avatarCheck = validateAvatarUrl(avatarUrl);
    if (!avatarCheck.ok) {
      res.status(400).json({ error: avatarCheck.error });
      return;
    }

    const store = loadStore();
    const prevProfile = store.profiles[targetId];
    const nextStore: ServerAuthStore = {
      ...store,
      profiles: {
        ...store.profiles,
        [targetId]: {
          name: nameCheck.value,
          avatarUrl: avatarCheck.value,
          loreTitle:
            typeof loreTitle === 'string'
              ? sanitizeOptionalProfileText(loreTitle, 60)
              : prevProfile.loreTitle,
          deviceLabel:
            typeof deviceLabel === 'string'
              ? sanitizeOptionalProfileText(deviceLabel, 60)
              : prevProfile.deviceLabel,
          bio:
            typeof bio === 'string'
              ? sanitizeOptionalProfileText(bio, 240)
              : prevProfile.bio,
        },
      },
    };
    saveStore(nextStore);

    res.json({
      memberId: targetId,
      profiles: nextStore.profiles,
    });
  });

  // Web Push public VAPID configuration (public key only)
  app.get('/api/push/config', async (req, res) => {
    const cloudToken = await verifyFirebaseBearerToken(req.get('Authorization'));
    const keys = await resolveVapidKeys(cloudToken);
    const store = loadStore();
    res.json({
      configured: true,
      publicKey: keys.publicKey,
      subscriptionsCount: (store.pushSubscriptions ?? []).length,
    });
  });

  // Register or refresh a device's Web Push subscription
  app.post('/api/push/subscribe', verifyMutationCsrf, async (req, res) => {
    const authCtx = await resolvePushAuthContext(req);
    if (!authCtx) {
      res.status(401).json({ error: 'يرجى تسجيل الدخول أولاً.' });
      return;
    }

    const { subscription, prefs, deviceLabel } = req.body ?? {};
    const subCheck = validatePushSubscription(subscription);
    if (!subCheck.ok) {
      res.status(400).json({ error: subCheck.error });
      return;
    }

    const normalizedPrefs = normalizeNotificationPrefs(prefs);
    const cleanLabel = typeof deviceLabel === 'string' ? deviceLabel : 'جهاز عضو';
    const store = loadStore();
    const nextSubs = upsertPushSubscription(store.pushSubscriptions ?? [], {
      memberId: authCtx.memberId,
      endpoint: subCheck.value.endpoint,
      expirationTime: subCheck.value.expirationTime,
      keys: subCheck.value.keys,
      prefs: normalizedPrefs,
      deviceLabel: cleanLabel,
    });

    saveStore({ ...store, pushSubscriptions: nextSubs });

    if (authCtx.cloudToken) {
      try {
        await upsertClubPushDeviceInFirestore(
          authCtx.cloudToken.idToken,
          authCtx.cloudToken.uid,
          {
            memberId: authCtx.memberId,
            sub: subCheck.value,
            prefs: normalizedPrefs,
            deviceLabel: cleanLabel,
          }
        );
      } catch {
        // Keep local server store active even if Firestore sync encounters transient error
      }
    }

    res.json({
      ok: true,
      memberId: authCtx.memberId,
      devicesForMember: nextSubs.filter((s) => s.memberId === authCtx.memberId).length,
      totalClubDevices: nextSubs.length,
    });
  });

  // Sync notification category preferences for subscribed device(s)
  app.patch('/api/push/prefs', verifyMutationCsrf, async (req, res) => {
    const authCtx = await resolvePushAuthContext(req);
    if (!authCtx) {
      res.status(401).json({ error: 'يرجى تسجيل الدخول أولاً.' });
      return;
    }

    const { endpoint, prefs } = req.body ?? {};
    const normalizedPrefs = normalizeNotificationPrefs(prefs);
    const store = loadStore();
    let updated = 0;
    const nextSubs = (store.pushSubscriptions ?? []).map((item) => {
      const matchesEndpoint = typeof endpoint === 'string' && endpoint ? item.endpoint === endpoint : true;
      if (item.memberId === authCtx.memberId && matchesEndpoint) {
        updated += 1;
        return { ...item, prefs: normalizedPrefs, updatedAtMs: Date.now() };
      }
      return item;
    });

    if (updated > 0) {
      saveStore({ ...store, pushSubscriptions: nextSubs });
    }
    if (authCtx.cloudToken) {
      try {
        const cloudUpdated = await updateClubPushDevicePrefsInFirestore(authCtx.cloudToken.idToken, {
          memberId: authCtx.memberId,
          endpoint: typeof endpoint === 'string' && endpoint ? endpoint : undefined,
          prefs: normalizedPrefs,
        });
        updated = Math.max(updated, cloudUpdated);
      } catch {
        // Non-blocking
      }
    }
    res.json({ ok: true, updated });
  });

  // Unsubscribe device endpoint cleanly
  app.delete('/api/push/subscribe', verifyMutationCsrf, async (req, res) => {
    const authCtx = await resolvePushAuthContext(req);
    if (!authCtx) {
      res.status(401).json({ error: 'يرجى تسجيل الدخول أولاً.' });
      return;
    }

    const { endpoint } = req.body ?? {};
    if (typeof endpoint !== 'string' || !endpoint.trim()) {
      res.status(400).json({ error: 'رابط الاشتراك مطلوب.' });
      return;
    }

    const store = loadStore();
    const nextSubs = (store.pushSubscriptions ?? []).filter(
      (item) => !(item.memberId === authCtx.memberId && item.endpoint === endpoint.trim())
    );
    saveStore({ ...store, pushSubscriptions: nextSubs });
    if (authCtx.cloudToken) {
      await deleteClubPushDeviceInFirestore(authCtx.cloudToken.idToken, endpoint.trim()).catch(
        () => false
      );
    }
    res.json({ ok: true, remaining: nextSubs.length });
  });

  // Broadcast real Web Push notification to other club members' registered devices
  app.post('/api/push/send', verifyMutationCsrf, async (req, res) => {
    const authCtx = await resolvePushAuthContext(req);
    if (!authCtx) {
      res.status(401).json({ error: 'يرجى تسجيل الدخول أولاً.' });
      return;
    }

    const dispatchCheck = sanitizePushDispatchInput(req.body);
    if (!dispatchCheck.ok) {
      res.status(400).json({ error: dispatchCheck.error });
      return;
    }

    const senderEndpoint =
      req.body && typeof req.body === 'object' && typeof (req.body as { senderEndpoint?: unknown }).senderEndpoint === 'string'
        ? (req.body as { senderEndpoint: string }).senderEndpoint
        : undefined;

    const store = loadStore();
    let allSubs = store.pushSubscriptions ?? [];
    if (authCtx.cloudToken) {
      try {
        const cloudSubs = await listClubPushDevicesFromFirestore(authCtx.cloudToken.idToken);
        allSubs = mergePushSubscriptionsByEndpoint(cloudSubs, allSubs);
      } catch {
        // Fallback to local store
      }
    }

    const targets = selectTargetSubscriptions(allSubs, {
      senderMemberId: authCtx.memberId,
      senderEndpoint,
      category: dispatchCheck.value.category,
      targetMemberIds: dispatchCheck.value.targetMemberIds,
    });

    const stats = await deliverPushToTargets(targets, dispatchCheck.value, authCtx.cloudToken);
    res.json({ ok: true, ...stats, targetsCount: targets.length });
  });

  // Send a real server-initiated Web Push test notification (supports optional delaySec for testing while app is closed)
  app.post('/api/push/test', verifyMutationCsrf, async (req, res) => {
    const authCtx = await resolvePushAuthContext(req);
    if (!authCtx) {
      res.status(401).json({ error: 'يرجى تسجيل الدخول أولاً.' });
      return;
    }

    const { endpoint, delaySec, memberName } = req.body ?? {};
    const store = loadStore();
    let allSubs = store.pushSubscriptions ?? [];
    if (authCtx.cloudToken) {
      try {
        const cloudSubs = await listClubPushDevicesFromFirestore(authCtx.cloudToken.idToken);
        allSubs = mergePushSubscriptionsByEndpoint(cloudSubs, allSubs);
      } catch {
        // Fallback to local store
      }
    }
    const ownSubs = allSubs.filter((s) => s.memberId === authCtx.memberId);
    const matchingEndpoint =
      typeof endpoint === 'string' && endpoint.trim()
        ? ownSubs.filter((s) => s.endpoint === endpoint.trim())
        : [];
    const targets = matchingEndpoint.length > 0 ? matchingEndpoint : ownSubs;

    if (targets.length === 0) {
      res.status(404).json({
        error: 'هذا الجهاز غير مسجل لإشعارات الخلفية بعد. اضغط «تفعيل إشعارات الخلفية» أولاً.',
      });
      return;
    }

    const cleanDelay =
      typeof delaySec === 'number' && Number.isFinite(delaySec)
        ? Math.max(0, Math.min(15, Math.round(delaySec)))
        : 0;
    const cleanName =
      typeof memberName === 'string' && memberName.trim()
        ? memberName.trim().slice(0, 32)
        : store.profiles[authCtx.memberId]?.name ?? 'عضو الثلاثي';

    const payload: PushDispatchPayload = {
      category: 'test',
      title: 'El Coach App — إشعار خارج التطبيق',
      body: `مرحباً ${cleanName}! تصلك هذه الرسالة بنجاح حتى عند إغلاق التطبيق.`,
      section: 'overview',
      tag: `test_push_${Date.now()}`,
      urgent: true,
    };

    if (cleanDelay > 0) {
      setTimeout(() => {
        void deliverPushToTargets(targets, payload, authCtx.cloudToken);
      }, cleanDelay * 1000);
      res.json({
        ok: true,
        scheduled: true,
        delaySec: cleanDelay,
        targetsCount: targets.length,
      });
      return;
    }

    const stats = await deliverPushToTargets(targets, payload, authCtx.cloudToken);
    res.json({ ok: true, scheduled: false, ...stats, targetsCount: targets.length });
  });

  // --- Realtime Presence, WebRTC Call Room & Monthly Oudna Vote Hub ---
  const onlineHeartbeatsBySeat: Partial<Record<MemberId, number>> = {};
  const activeCallPeersBySeat = new Map<MemberId, CallPeer>();
  const typingStateBySeat = new Map<MemberId, { activity: 'typing' | 'recording'; expiresAtMs: number }>();
  let serverCallSignals: CallSignal[] = [];
  const wsTickets = new Map<string, { memberId: MemberId; expiresAtMs: number }>();

  interface WsClientEntry {
    ws: WebSocket;
    memberId: MemberId;
  }
  const wsClients = new Set<WsClientEntry>();

  function getTypingSnapshot(nowMs = Date.now()): Partial<Record<MemberId, 'typing' | 'recording'>> {
    const out: Partial<Record<MemberId, 'typing' | 'recording'>> = {};
    for (const [seat, state] of typingStateBySeat.entries()) {
      if (state.expiresAtMs > nowMs) {
        out[seat] = state.activity;
      } else {
        typingStateBySeat.delete(seat);
      }
    }
    return out;
  }

  function pruneRealtimeState(nowMs = Date.now()): boolean {
    let changed = false;
    for (const seat of Object.keys(onlineHeartbeatsBySeat) as MemberId[]) {
      const ts = onlineHeartbeatsBySeat[seat] ?? 0;
      if (nowMs - ts > ONLINE_HEARTBEAT_STALE_MS) {
        delete onlineHeartbeatsBySeat[seat];
        changed = true;
      }
    }
    for (const [seat, tState] of typingStateBySeat.entries()) {
      if (tState.expiresAtMs <= nowMs) {
        typingStateBySeat.delete(seat);
        changed = true;
      }
    }
    for (const [seat, peer] of activeCallPeersBySeat.entries()) {
      if (!isCallPeerFresh(peer, nowMs)) {
        activeCallPeersBySeat.delete(seat);
        changed = true;
      }
    }
    const prevSigLen = serverCallSignals.length;
    serverCallSignals = serverCallSignals.filter(
      (s) => s.createdAtMs <= 0 || nowMs - s.createdAtMs <= SIGNAL_STALE_MS
    );
    if (serverCallSignals.length > 140) {
      serverCallSignals = serverCallSignals.slice(-140);
    }
    if (serverCallSignals.length !== prevSigLen) {
      changed = true;
    }
    return changed;
  }

  function buildRealtimeSnapshot(nowMs = Date.now()) {
    pruneRealtimeState(nowMs);
    const store = loadStore();
    return {
      serverNowMs: nowMs,
      onlineBySeat: { ...onlineHeartbeatsBySeat },
      typingByMember: getTypingSnapshot(nowMs),
      callPeers: Array.from(activeCallPeersBySeat.values()),
      callSignals: sortCallSignalsChronologically(serverCallSignals),
      oudnaVotes: store.oudnaVotes ?? [],
    };
  }

  function broadcastWsJson(payload: Record<string, unknown>, targetSeat?: MemberId): void {
    const serialized = JSON.stringify(payload);
    for (const client of wsClients) {
      if (targetSeat && client.memberId !== targetSeat) continue;
      if (client.ws.readyState === WebSocket.OPEN) {
        try {
          client.ws.send(serialized);
        } catch {
          // Ignore broken socket write; close listener cleans up
        }
      }
    }
  }

  function broadcastRealtimeState(nowMs = Date.now()): void {
    const snap = buildRealtimeSnapshot(nowMs);
    broadcastWsJson({ type: 'realtime_state', ...snap });
  }

  function upsertServerCallPeer(
    memberId: MemberId,
    input: {
      sessionId?: unknown;
      mode?: unknown;
      micMuted?: unknown;
      camOn?: unknown;
    }
  ): void {
    const nowMs = Date.now();
    const existing = activeCallPeersBySeat.get(memberId);
    const cleanSession =
      typeof input.sessionId === 'string' && input.sessionId.trim()
        ? input.sessionId.trim().slice(0, 80)
        : existing?.sessionId || `sess_${nowMs}`;
    const cleanMode: 'audio' | 'video' = input.mode === 'video' ? 'video' : 'audio';
    const nextPeer: CallPeer = {
      id: memberId,
      authorId: `server_${memberId}`,
      sessionId: cleanSession,
      mode: cleanMode,
      micMuted: Boolean(input.micMuted),
      camOn: Boolean(input.camOn),
      active: true,
      updatedAtMs: nowMs,
      heartbeatAtMs: nowMs,
    };
    activeCallPeersBySeat.set(memberId, nextPeer);
    onlineHeartbeatsBySeat[memberId] = nowMs;
  }

  function removeServerCallPeer(memberId: MemberId): void {
    activeCallPeersBySeat.delete(memberId);
    onlineHeartbeatsBySeat[memberId] = Date.now();
  }

  function pushServerCallSignal(
    fromSeat: MemberId,
    input: {
      id?: unknown;
      toSeat?: unknown;
      callSessionId?: unknown;
      kind?: unknown;
      payload?: unknown;
    }
  ): CallSignal | null {
    if (!isValidMemberId(input.toSeat) || input.toSeat === fromSeat) return null;
    const kind = input.kind;
    if (kind !== 'offer' && kind !== 'answer' && kind !== 'ice' && kind !== 'bye') {
      return null;
    }
    const rawPayload = typeof input.payload === 'string' ? input.payload : '';
    if (!rawPayload || rawPayload.length > 20_000) return null;
    const cleanSession =
      typeof input.callSessionId === 'string' ? input.callSessionId.slice(0, 80) : '';
    const cleanId =
      typeof input.id === 'string' && /^[a-zA-Z0-9_-]{3,90}$/.test(input.id)
        ? input.id
        : `sig_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

    const signal: CallSignal = {
      id: cleanId,
      fromSeat,
      toSeat: input.toSeat,
      callSessionId: cleanSession,
      kind,
      payload: rawPayload,
      authorId: `server_${fromSeat}`,
      createdAtMs: Date.now(),
    };
    serverCallSignals = serverCallSignals.filter((s) => s.id !== signal.id);
    serverCallSignals.push(signal);
    if (serverCallSignals.length > 140) {
      serverCallSignals = serverCallSignals.slice(-140);
    }
    return signal;
  }

  const realtimePruneInterval = setInterval(() => {
    const prevTyping = typingStateBySeat.size;
    const changed = pruneRealtimeState(Date.now());
    if (changed) {
      if (typingStateBySeat.size !== prevTyping) {
        broadcastWsJson({ type: 'typing_state', typingByMember: getTypingSnapshot() });
      }
      broadcastRealtimeState();
    }
  }, 4_500);
  realtimePruneInterval.unref();

  app.post('/api/realtime/ws-ticket', verifyMutationCsrf, async (req, res) => {
    const authCtx = await resolvePushAuthContext(req);
    if (!authCtx) {
      res.status(401).json({ error: 'يرجى تسجيل الدخول أولاً.' });
      return;
    }
    const now = Date.now();
    for (const [k, v] of wsTickets.entries()) {
      if (v.expiresAtMs <= now) wsTickets.delete(k);
    }
    const ticket = crypto.randomBytes(24).toString('base64url');
    wsTickets.set(ticket, { memberId: authCtx.memberId, expiresAtMs: now + 30_000 });
    res.json({ ok: true, ticket });
  });

  app.get('/api/realtime/state', async (req, res) => {
    const authCtx = await resolvePushAuthContext(req);
    if (!authCtx) {
      res.status(401).json({ error: 'يرجى تسجيل الدخول أولاً.' });
      return;
    }
    onlineHeartbeatsBySeat[authCtx.memberId] = Date.now();
    res.json({ ok: true, ...buildRealtimeSnapshot() });
  });

  app.post('/api/realtime/presence', verifyMutationCsrf, async (req, res) => {
    const authCtx = await resolvePushAuthContext(req);
    if (!authCtx) {
      res.status(401).json({ error: 'يرجى تسجيل الدخول أولاً.' });
      return;
    }
    const nowMs = Date.now();
    onlineHeartbeatsBySeat[authCtx.memberId] = nowMs;
    const snap = buildRealtimeSnapshot(nowMs);
    broadcastWsJson({ type: 'realtime_state', ...snap });
    res.json({ ok: true, ...snap });
  });

  app.post('/api/calls/join', verifyMutationCsrf, async (req, res) => {
    const authCtx = await resolvePushAuthContext(req);
    if (!authCtx) {
      res.status(401).json({ error: 'يرجى تسجيل الدخول أولاً.' });
      return;
    }
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    upsertServerCallPeer(authCtx.memberId, body);
    const snap = buildRealtimeSnapshot();
    broadcastWsJson({ type: 'realtime_state', ...snap });
    res.json({ ok: true, ...snap });
  });

  app.post('/api/calls/heartbeat', verifyMutationCsrf, async (req, res) => {
    const authCtx = await resolvePushAuthContext(req);
    if (!authCtx) {
      res.status(401).json({ error: 'يرجى تسجيل الدخول أولاً.' });
      return;
    }
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    upsertServerCallPeer(authCtx.memberId, body);
    const snap = buildRealtimeSnapshot();
    broadcastWsJson({ type: 'realtime_state', ...snap });
    res.json({ ok: true, ...snap });
  });

  app.post('/api/calls/leave', async (req, res) => {
    const requestedWith = req.get('X-Requested-With');
    const origin = req.get('Origin');
    const host = req.get('X-Forwarded-Host') || req.get('Host');
    let sameOriginOk = requestedWith === 'TheCoachApp';
    if (!sameOriginOk && origin && host) {
      try {
        sameOriginOk = new URL(origin).host === host;
      } catch {
        sameOriginOk = false;
      }
    }
    if (!sameOriginOk) {
      res.status(403).json({ error: 'طلب غير مصرح به.' });
      return;
    }
    const authCtx = await resolvePushAuthContext(req);
    if (!authCtx) {
      res.status(401).json({ error: 'يرجى تسجيل الدخول أولاً.' });
      return;
    }
    removeServerCallPeer(authCtx.memberId);
    const snap = buildRealtimeSnapshot();
    broadcastWsJson({ type: 'realtime_state', ...snap });
    res.json({ ok: true, ...snap });
  });

  app.post('/api/calls/signal', verifyMutationCsrf, async (req, res) => {
    const authCtx = await resolvePushAuthContext(req);
    if (!authCtx) {
      res.status(401).json({ error: 'يرجى تسجيل الدخول أولاً.' });
      return;
    }
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const signal = pushServerCallSignal(authCtx.memberId, body);
    if (!signal) {
      res.status(400).json({ error: 'بيانات إشارة الاتصال غير صالحة.' });
      return;
    }
    broadcastWsJson({ type: 'call_signal', signal }, signal.toSeat);
    res.json({ ok: true, signal });
  });

  app.delete('/api/calls/signal/:id', verifyMutationCsrf, async (req, res) => {
    const authCtx = await resolvePushAuthContext(req);
    if (!authCtx) {
      res.status(401).json({ error: 'يرجى تسجيل الدخول أولاً.' });
      return;
    }
    const signalId = req.params.id;
    serverCallSignals = serverCallSignals.filter(
      (s) => !(s.id === signalId && (s.toSeat === authCtx.memberId || s.fromSeat === authCtx.memberId))
    );
    res.json({ ok: true });
  });

  app.get('/api/calls/ice-servers', async (req, res) => {
    const authCtx = await resolvePushAuthContext(req);
    if (!authCtx) {
      res.status(401).json({ error: 'يرجى تسجيل الدخول أولاً.' });
      return;
    }
    const iceServers: Array<Record<string, unknown>> = [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
      { urls: 'stun:stun2.l.google.com:19302' },
      { urls: 'stun:stun.cloudflare.com:3478' },
    ];
    const cfTokenId = (process.env.CLOUDFLARE_TURN_TOKEN_ID || '').trim();
    const cfApiToken = (process.env.CLOUDFLARE_TURN_API_TOKEN || '').trim();
    if (cfTokenId && cfApiToken) {
      try {
        const cfRes = await fetch(
          `https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(cfTokenId)}/credentials/generate-ice-servers`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${cfApiToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({ ttl: 3600 }),
          }
        );
        if (cfRes.ok) {
          const cfData = (await cfRes.json()) as { iceServers?: Array<Record<string, unknown>> };
          if (Array.isArray(cfData.iceServers) && cfData.iceServers.length > 0) {
            iceServers.push(...cfData.iceServers);
          }
        }
      } catch {
        // Fallback to static TURN/STUN config
      }
    }
    const turnUrlsRaw = (process.env.TURN_URLS || '').trim();
    const turnUser = (process.env.TURN_USERNAME || '').trim();
    const turnCred = (process.env.TURN_CREDENTIAL || '').trim();
    if (turnUrlsRaw) {
      const urls = turnUrlsRaw
        .split(',')
        .map((u) => u.trim())
        .filter(Boolean);
      if (urls.length > 0) {
        iceServers.push({
          urls,
          ...(turnUser ? { username: turnUser } : {}),
          ...(turnCred ? { credential: turnCred } : {}),
        });
      }
    }
    res.json({ ok: true, iceServers });
  });

  app.get('/api/oudna-votes', async (req, res) => {
    const authCtx = await resolvePushAuthContext(req);
    if (!authCtx) {
      res.status(401).json({ error: 'يرجى تسجيل الدخول أولاً.' });
      return;
    }
    const store = loadStore();
    res.json({ ok: true, oudnaVotes: store.oudnaVotes ?? [] });
  });

  app.post('/api/oudna-votes', verifyMutationCsrf, async (req, res) => {
    const authCtx = await resolvePushAuthContext(req);
    if (!authCtx) {
      res.status(401).json({ error: 'يرجى تسجيل الدخول أولاً.' });
      return;
    }
    const { nomineeId, monthKey } = (req.body ?? {}) as {
      nomineeId?: unknown;
      monthKey?: unknown;
    };
    if (!isValidMemberId(nomineeId)) {
      res.status(400).json({ error: 'يرجى اختيار أحد الأعضاء للتصويت.' });
      return;
    }
    const resolvedMonthKey =
      typeof monthKey === 'string' && VALID_MONTH_KEY_RE.test(monthKey)
        ? monthKey
        : getCurrentMonthKey();

    const store = loadStore();
    const voteId = `${resolvedMonthKey}_${authCtx.memberId}`;
    const nextVote: OudnaVote = {
      id: voteId,
      monthKey: resolvedMonthKey,
      voterId: authCtx.memberId,
      nomineeId,
      updatedAt: 'الآن',
    };
    const nextVotes = [
      nextVote,
      ...(store.oudnaVotes ?? []).filter((v) => v.id !== voteId),
    ];
    saveStore({ ...store, oudnaVotes: nextVotes });
    broadcastWsJson({ type: 'oudna_votes', oudnaVotes: nextVotes });
    res.json({ ok: true, vote: nextVote, oudnaVotes: nextVotes });
  });

  const httpServer = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });

  wss.on('connection', (ws: WebSocket, _req: http.IncomingMessage, memberId: MemberId) => {
    const entry: WsClientEntry = { ws, memberId };
    wsClients.add(entry);
    onlineHeartbeatsBySeat[memberId] = Date.now();

    try {
      ws.send(JSON.stringify({ type: 'realtime_state', ...buildRealtimeSnapshot() }));
    } catch {
      // ignore initial write error
    }
    broadcastRealtimeState();

    ws.on('message', (raw: RawData) => {
      try {
        const msg = JSON.parse(raw.toString('utf8')) as Record<string, unknown>;
        const msgType = msg.type;
        if (msgType === 'ping' || msgType === 'presence') {
          onlineHeartbeatsBySeat[memberId] = Date.now();
          broadcastRealtimeState();
        } else if (msgType === 'call_join' || msgType === 'call_heartbeat') {
          upsertServerCallPeer(memberId, msg);
          broadcastRealtimeState();
        } else if (msgType === 'call_leave') {
          removeServerCallPeer(memberId);
          broadcastRealtimeState();
        } else if (msgType === 'call_signal') {
          const signal = pushServerCallSignal(memberId, msg);
          if (signal) {
            broadcastWsJson({ type: 'call_signal', signal }, signal.toSeat);
          }
        } else if (msgType === 'call_consume' && typeof msg.signalId === 'string') {
          serverCallSignals = serverCallSignals.filter(
            (s) => !(s.id === msg.signalId && (s.toSeat === memberId || s.fromSeat === memberId))
          );
        } else if (msgType === 'typing') {
          const activity = msg.activity;
          if (activity === 'typing' || activity === 'recording') {
            typingStateBySeat.set(memberId, {
              activity,
              expiresAtMs: Date.now() + 4_500,
            });
          } else {
            typingStateBySeat.delete(memberId);
          }
          broadcastWsJson({
            type: 'typing_state',
            typingByMember: getTypingSnapshot(),
          });
        }
      } catch {
        // Ignore malformed WS frames
      }
    });

    ws.on('close', () => {
      wsClients.delete(entry);
      if (typingStateBySeat.delete(memberId)) {
        broadcastWsJson({
          type: 'typing_state',
          typingByMember: getTypingSnapshot(),
        });
      }
    });
  });

  httpServer.on('upgrade', (req, socket, head) => {
    let pathname = '';
    let ticket = '';
    try {
      const parsed = new URL(req.url || '/', 'http://localhost');
      pathname = parsed.pathname;
      ticket = parsed.searchParams.get('ticket') || '';
    } catch {
      socket.destroy();
      return;
    }

    if (pathname !== '/ws/realtime') {
      return;
    }

    let memberId: MemberId | null = null;
    const cookieSession = getAuthenticatedSession(req as unknown as Request);
    if (cookieSession) {
      memberId = cookieSession.memberId;
    } else if (ticket) {
      const entry = wsTickets.get(ticket);
      wsTickets.delete(ticket);
      if (entry && entry.expiresAtMs > Date.now()) {
        memberId = entry.memberId;
      }
    }

    if (!memberId) {
      socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
      socket.destroy();
      return;
    }

    wss.handleUpgrade(req, socket, head, (ws: WebSocket) => {
      wss.emit('connection', ws, req, memberId);
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR === 'true' ? false : { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(BASE_DIR, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`El Coach App server running on http://0.0.0.0:${PORT}`);
    void CALL_PEER_STALE_MS;
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
