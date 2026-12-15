import crypto from 'node:crypto';
import type { MemberId, NavSection, NotificationPrefs } from '../types/club';

export type PushCategory = 'chat' | 'posts' | 'snaps' | 'un' | 'calls' | 'test';

export interface PushSubscriptionKeys {
  p256dh: string;
  auth: string;
}

export interface WebPushSubscriptionInput {
  endpoint: string;
  expirationTime: number | null;
  keys: PushSubscriptionKeys;
}

export interface StoredPushSubscription {
  id: string;
  memberId: MemberId;
  endpoint: string;
  expirationTime: number | null;
  keys: PushSubscriptionKeys;
  prefs: NotificationPrefs;
  deviceLabel: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface PushDispatchPayload {
  category: PushCategory;
  title: string;
  body: string;
  section: NavSection;
  tag: string;
  urgent: boolean;
  targetMemberIds?: MemberId[];
}

const VALID_CATEGORIES = new Set<PushCategory>([
  'chat',
  'posts',
  'snaps',
  'un',
  'calls',
  'test',
]);

const VALID_SECTIONS = new Set<NavSection>([
  'overview',
  'map',
  'league',
  'vault',
  'un',
  'lexicon',
  'comms',
  'profile',
]);

const BASE64URL_KEY_RE = /^[A-Za-z0-9_-]{12,256}={0,2}$/;

function isBlockedPushHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (!lower) return true;
  if (
    lower === 'localhost' ||
    lower === '::1' ||
    lower === '0.0.0.0' ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal') ||
    lower.endsWith('.localhost')
  ) {
    return true;
  }

  // Block private IPv4 ranges & link-local (SSRF protection)
  const ipv4Parts = lower.split('.').map((p) => Number(p));
  if (
    ipv4Parts.length === 4 &&
    ipv4Parts.every((n) => Number.isInteger(n) && n >= 0 && n <= 255)
  ) {
    const [a, b] = ipv4Parts;
    if (a === 127 || a === 10 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 192 && b === 168) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
  }

  // Block private/link-local IPv6
  if (lower.includes(':')) {
    if (
      lower.startsWith('fe80:') ||
      lower.startsWith('fc') ||
      lower.startsWith('fd') ||
      lower === '::'
    ) {
      return true;
    }
  }

  return false;
}

export function validatePushSubscription(
  raw: unknown
): { ok: true; value: WebPushSubscriptionInput } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'بيانات اشتراك الإشعارات غير صالحة.' };
  }

  const candidate = raw as {
    endpoint?: unknown;
    expirationTime?: unknown;
    keys?: { p256dh?: unknown; auth?: unknown } | unknown;
  };

  if (typeof candidate.endpoint !== 'string') {
    return { ok: false, error: 'رابط استقبال الإشعارات مفقود.' };
  }
  const endpointTrimmed = candidate.endpoint.trim();
  if (!endpointTrimmed || endpointTrimmed.length > 1024) {
    return { ok: false, error: 'طول رابط الإشعارات غير صالح.' };
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(endpointTrimmed);
  } catch {
    return { ok: false, error: 'صيغة رابط الإشعارات غير صالحة.' };
  }

  if (parsedUrl.protocol !== 'https:' || isBlockedPushHostname(parsedUrl.hostname)) {
    return { ok: false, error: 'رابط خادم الإشعارات غير موثوق أو غير آمن.' };
  }

  if (!candidate.keys || typeof candidate.keys !== 'object') {
    return { ok: false, error: 'مفاتيح تشفير الإشعارات مفقودة.' };
  }

  const keys = candidate.keys as { p256dh?: unknown; auth?: unknown };
  if (
    typeof keys.p256dh !== 'string' ||
    !BASE64URL_KEY_RE.test(keys.p256dh.trim()) ||
    keys.p256dh.trim().length < 20
  ) {
    return { ok: false, error: 'مفتاح التشفير p256dh غير صالح.' };
  }
  if (typeof keys.auth !== 'string' || !BASE64URL_KEY_RE.test(keys.auth.trim())) {
    return { ok: false, error: 'مفتاح التحقق auth غير صالح.' };
  }

  const expTime =
    typeof candidate.expirationTime === 'number' && Number.isFinite(candidate.expirationTime)
      ? candidate.expirationTime
      : null;

  return {
    ok: true,
    value: {
      endpoint: parsedUrl.toString(),
      expirationTime: expTime,
      keys: {
        p256dh: keys.p256dh.trim(),
        auth: keys.auth.trim(),
      },
    },
  };
}

export function normalizeNotificationPrefs(raw: unknown): NotificationPrefs {
  const input = (raw && typeof raw === 'object' ? raw : {}) as Partial<NotificationPrefs>;
  return {
    enabled: input.enabled ?? true,
    notifyChat: input.notifyChat ?? true,
    notifyPosts: input.notifyPosts ?? true,
    notifyUn: input.notifyUn ?? true,
    notifySnaps: input.notifySnaps ?? true,
    notifyCalls: input.notifyCalls ?? true,
  };
}

function cleanPushText(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function sanitizePushDispatchInput(
  raw: unknown
): { ok: true; value: PushDispatchPayload } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'بيانات التنبيه غير صالحة.' };
  }
  const input = raw as {
    category?: unknown;
    title?: unknown;
    body?: unknown;
    section?: unknown;
    tag?: unknown;
    urgent?: unknown;
    targetMemberIds?: unknown;
  };

  const category =
    typeof input.category === 'string' && VALID_CATEGORIES.has(input.category as PushCategory)
      ? (input.category as PushCategory)
      : 'chat';

  const title = cleanPushText(input.title, 80);
  if (!title) {
    return { ok: false, error: 'عنوان التنبيه مطلوب.' };
  }

  const body = cleanPushText(input.body, 200) || 'تحديث جديد في El Coach App';
  const section =
    typeof input.section === 'string' && VALID_SECTIONS.has(input.section as NavSection)
      ? (input.section as NavSection)
      : 'overview';

  const rawTag = typeof input.tag === 'string' ? input.tag.trim() : '';
  const safeTag = rawTag.replace(/[^A-Za-z0-9_.-]/g, '_').slice(0, 64) || `${category}_${Date.now()}`;

  const rawTargets = Array.isArray(input.targetMemberIds)
    ? Array.from(
        new Set(
          input.targetMemberIds.filter(
            (id): id is MemberId => id === 'rashid' || id === 'sultan' || id === 'fahad'
          )
        )
      ).slice(0, 3)
    : undefined;

  return {
    ok: true,
    value: {
      category,
      title,
      body,
      section,
      tag: safeTag,
      urgent: Boolean(input.urgent) || category === 'calls',
      ...(rawTargets && rawTargets.length > 0 ? { targetMemberIds: rawTargets } : {}),
    },
  };
}

export function shouldDeliverCategory(
  prefs: NotificationPrefs,
  category: PushCategory
): boolean {
  if (category === 'test') return true;
  if (!prefs.enabled) return false;
  switch (category) {
    case 'chat':
      return prefs.notifyChat;
    case 'posts':
      return prefs.notifyPosts ?? true;
    case 'snaps':
      return prefs.notifySnaps;
    case 'un':
      return prefs.notifyUn;
    case 'calls':
      return prefs.notifyCalls;
    default:
      return false;
  }
}

export function selectTargetSubscriptions(
  subscriptions: StoredPushSubscription[],
  opts: {
    senderMemberId: MemberId;
    senderEndpoint?: string;
    category: PushCategory;
    targetMemberIds?: MemberId[];
  }
): StoredPushSubscription[] {
  const targetSet =
    opts.targetMemberIds && opts.targetMemberIds.length > 0
      ? new Set<MemberId>(opts.targetMemberIds)
      : null;
  return subscriptions.filter((sub) => {
    if (opts.category !== 'test' && sub.memberId === opts.senderMemberId) {
      return false;
    }
    if (targetSet && !targetSet.has(sub.memberId)) {
      return false;
    }
    if (opts.senderEndpoint && sub.endpoint === opts.senderEndpoint && opts.category !== 'test') {
      return false;
    }
    return shouldDeliverCategory(sub.prefs, opts.category);
  });
}

export function upsertPushSubscription(
  existingList: StoredPushSubscription[],
  entry: Omit<StoredPushSubscription, 'id' | 'createdAtMs' | 'updatedAtMs'>,
  nowMs = Date.now(),
  maxSubscriptions = 24
): StoredPushSubscription[] {
  const existing = existingList.find((item) => item.endpoint === entry.endpoint);
  const nextRecord: StoredPushSubscription = {
    id: existing?.id ?? `ps_${crypto.createHash('sha256').update(entry.endpoint).digest('hex').slice(0, 16)}`,
    memberId: entry.memberId,
    endpoint: entry.endpoint,
    expirationTime: entry.expirationTime,
    keys: entry.keys,
    prefs: entry.prefs,
    deviceLabel: cleanPushText(entry.deviceLabel, 60) || 'جهاز عضو',
    createdAtMs: existing?.createdAtMs ?? nowMs,
    updatedAtMs: nowMs,
  };

  const filtered = existingList.filter((item) => item.endpoint !== entry.endpoint);
  const combined = [nextRecord, ...filtered].sort((a, b) => b.updatedAtMs - a.updatedAtMs);
  return combined.slice(0, maxSubscriptions);
}

export function isExpiredPushStatusCode(statusCode: number | undefined): boolean {
  return statusCode === 404 || statusCode === 410;
}

export interface VerifiedFirebaseToken {
  uid: string;
  email: string;
}

export function verifyFirebaseIdTokenJwt(
  idToken: string,
  opts: {
    projectId: string;
    certsByKid: Record<string, string>;
    nowSec?: number;
  }
): VerifiedFirebaseToken | null {
  if (!idToken || typeof idToken !== 'string') return null;
  const parts = idToken.split('.');
  if (parts.length !== 3) return null;

  const [headerB64, payloadB64, sigB64] = parts;
  if (!headerB64 || !payloadB64 || !sigB64) return null;

  let header: { alg?: unknown; kid?: unknown };
  let payload: {
    iss?: unknown;
    aud?: unknown;
    sub?: unknown;
    exp?: unknown;
    iat?: unknown;
    email?: unknown;
    email_verified?: unknown;
  };
  try {
    header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8'));
    payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8'));
  } catch {
    return null;
  }

  if (header.alg !== 'RS256' || typeof header.kid !== 'string') return null;
  const certPem = opts.certsByKid[header.kid];
  if (!certPem) return null;

  try {
    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${headerB64}.${payloadB64}`);
    verifier.end();
    const signature = Buffer.from(sigB64, 'base64url');
    if (!verifier.verify(certPem, signature)) {
      return null;
    }
  } catch {
    return null;
  }

  const nowSec = opts.nowSec ?? Math.floor(Date.now() / 1000);
  const expectedIssuer = `https://securetoken.google.com/${opts.projectId}`;
  if (payload.iss !== expectedIssuer || payload.aud !== opts.projectId) {
    return null;
  }
  if (typeof payload.exp !== 'number' || payload.exp <= nowSec) {
    return null;
  }
  if (typeof payload.iat !== 'number' || payload.iat > nowSec + 300) {
    return null;
  }
  if (typeof payload.sub !== 'string' || !payload.sub || payload.sub.length > 128) {
    return null;
  }
  if (payload.email_verified !== true) {
    return null;
  }

  return {
    uid: payload.sub,
    email: typeof payload.email === 'string' ? payload.email : '',
  };
}

export function pushDeviceDocId(endpoint: string): string {
  return `pd_${crypto.createHash('sha256').update(endpoint).digest('hex').slice(0, 24)}`;
}

export function firestoreRestUrl(
  projectId: string,
  databaseId: string,
  suffix: string
): string {
  const cleanSuffix = suffix.replace(/^\/+/, '');
  return `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/${encodeURIComponent(databaseId)}/documents${cleanSuffix ? `/${cleanSuffix}` : ''}`;
}

export type FirestoreFieldValue =
  | { stringValue: string }
  | { booleanValue: boolean }
  | { doubleValue: number }
  | { integerValue: string }
  | { timestampValue: string }
  | { nullValue: null };

export interface FirestoreRestDoc {
  name?: string;
  fields?: Record<string, FirestoreFieldValue | undefined>;
  createTime?: string;
  updateTime?: string;
}

function readFsString(fields: Record<string, FirestoreFieldValue | undefined>, key: string): string {
  const v = fields[key];
  if (v && 'stringValue' in v && typeof v.stringValue === 'string') {
    return v.stringValue;
  }
  return '';
}

function readFsBool(
  fields: Record<string, FirestoreFieldValue | undefined>,
  key: string,
  fallback: boolean
): boolean {
  const v = fields[key];
  if (v && 'booleanValue' in v && typeof v.booleanValue === 'boolean') {
    return v.booleanValue;
  }
  return fallback;
}

function readFsNumber(
  fields: Record<string, FirestoreFieldValue | undefined>,
  key: string,
  fallback = 0
): number {
  const v = fields[key];
  if (!v) return fallback;
  if ('doubleValue' in v && typeof v.doubleValue === 'number' && Number.isFinite(v.doubleValue)) {
    return v.doubleValue;
  }
  if ('integerValue' in v && typeof v.integerValue === 'string') {
    const parsed = Number(v.integerValue);
    return Number.isFinite(parsed) ? parsed : fallback;
  }
  return fallback;
}

export function toFirestorePushMetaFields(params: {
  clubId: string;
  id: 'vapid_v1';
  publicKey: string;
  privateKey: string;
  authorId: string;
}): Record<string, FirestoreFieldValue> {
  return {
    clubId: { stringValue: params.clubId },
    id: { stringValue: params.id },
    publicKey: { stringValue: params.publicKey },
    privateKey: { stringValue: params.privateKey },
    authorId: { stringValue: params.authorId },
  };
}

export function fromFirestorePushMetaDoc(
  doc: FirestoreRestDoc | null | undefined
): { publicKey: string; privateKey: string } | null {
  const fields = doc?.fields;
  if (!fields) return null;
  const publicKey = readFsString(fields, 'publicKey');
  const privateKey = readFsString(fields, 'privateKey');
  if (!publicKey || !privateKey) return null;
  return { publicKey, privateKey };
}

export function toFirestorePushDeviceFields(params: {
  clubId: string;
  deviceId: string;
  memberId: MemberId;
  authorId: string;
  sub: WebPushSubscriptionInput;
  prefs: NotificationPrefs;
  deviceLabel: string;
  createdAtMs: number;
  updatedAtMs: number;
}): Record<string, FirestoreFieldValue> {
  return {
    clubId: { stringValue: params.clubId },
    id: { stringValue: params.deviceId },
    memberId: { stringValue: params.memberId },
    authorId: { stringValue: params.authorId },
    endpoint: { stringValue: params.sub.endpoint },
    p256dh: { stringValue: params.sub.keys.p256dh },
    authKey: { stringValue: params.sub.keys.auth },
    deviceLabel: { stringValue: cleanPushText(params.deviceLabel, 80) || 'جهاز عضو' },
    prefsEnabled: { booleanValue: Boolean(params.prefs.enabled) },
    notifyChat: { booleanValue: Boolean(params.prefs.notifyChat) },
    notifyPosts: { booleanValue: Boolean(params.prefs.notifyPosts ?? true) },
    notifyUn: { booleanValue: Boolean(params.prefs.notifyUn) },
    notifySnaps: { booleanValue: Boolean(params.prefs.notifySnaps) },
    notifyCalls: { booleanValue: Boolean(params.prefs.notifyCalls) },
    createdAtMs: { doubleValue: Math.max(0, Number(params.createdAtMs) || 0) },
    updatedAtMs: { doubleValue: Math.max(0, Number(params.updatedAtMs) || 0) },
  };
}

export function fromFirestorePushDeviceDoc(
  doc: FirestoreRestDoc | null | undefined
): StoredPushSubscription | null {
  const fields = doc?.fields;
  if (!fields) return null;
  const memberId = readFsString(fields, 'memberId');
  if (memberId !== 'rashid' && memberId !== 'sultan' && memberId !== 'fahad') {
    return null;
  }
  const endpoint = readFsString(fields, 'endpoint');
  const p256dh = readFsString(fields, 'p256dh');
  const authKey = readFsString(fields, 'authKey');
  if (!endpoint || !p256dh || !authKey) {
    return null;
  }
  const id = readFsString(fields, 'id') || pushDeviceDocId(endpoint);
  return {
    id,
    memberId,
    endpoint,
    expirationTime: null,
    keys: {
      p256dh,
      auth: authKey,
    },
    prefs: normalizeNotificationPrefs({
      enabled: readFsBool(fields, 'prefsEnabled', true),
      notifyChat: readFsBool(fields, 'notifyChat', true),
      notifyPosts: readFsBool(fields, 'notifyPosts', true),
      notifyUn: readFsBool(fields, 'notifyUn', true),
      notifySnaps: readFsBool(fields, 'notifySnaps', true),
      notifyCalls: readFsBool(fields, 'notifyCalls', true),
    }),
    deviceLabel: readFsString(fields, 'deviceLabel') || 'جهاز عضو',
    createdAtMs: readFsNumber(fields, 'createdAtMs', 0),
    updatedAtMs: readFsNumber(fields, 'updatedAtMs', 0),
  };
}
