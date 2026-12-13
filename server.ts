import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import * as webpush from 'web-push';
import type { MemberId } from './src/types/club.ts';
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

  const httpServer = http.createServer(app);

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
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
