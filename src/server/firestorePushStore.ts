import fs from 'node:fs';
import path from 'node:path';
import * as webpush from 'web-push';
import type { MemberId, NotificationPrefs } from '../types/club.ts';
import {
  firestoreRestUrl,
  fromFirestorePushDeviceDoc,
  fromFirestorePushMetaDoc,
  isExpiredPushStatusCode,
  pushDeviceDocId,
  toFirestorePushDeviceFields,
  toFirestorePushMetaFields,
  verifyFirebaseIdTokenJwt,
  type FirestoreRestDoc,
  type PushDispatchPayload,
  type StoredPushSubscription,
  type WebPushSubscriptionInput,
} from './pushLogic.ts';

export interface FirebaseRuntimeConfig {
  projectId: string;
  databaseId: string;
  clubId: string;
}

export interface VapidKeyPair {
  publicKey: string;
  privateKey: string;
}

export interface VerifiedCallerToken {
  idToken: string;
  uid: string;
  email: string;
}

const DEFAULT_FIREBASE_PROJECT_ID = 'capable-carver-kg33w';
const DEFAULT_FIRESTORE_DATABASE_ID = 'ai-studio-04554e46-c5cf-4528-b8f9-900d3b1e968c';
export const CLUB_ID = 'el-coach-main';

export function getFirebaseRuntimeConfig(): FirebaseRuntimeConfig {
  let projectId = DEFAULT_FIREBASE_PROJECT_ID;
  let databaseId = DEFAULT_FIRESTORE_DATABASE_ID;
  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (fs.existsSync(cfgPath)) {
      const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as {
        projectId?: string;
        firestoreDatabaseId?: string;
      };
      if (parsed.projectId) projectId = parsed.projectId;
      if (parsed.firestoreDatabaseId) databaseId = parsed.firestoreDatabaseId;
    }
  } catch {
    // Use defaults
  }
  return {
    projectId,
    databaseId,
    clubId: CLUB_ID,
  };
}

const GOOGLE_SECURETOKEN_CERTS_URL =
  'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com';

let cachedFirebaseCerts: { certs: Record<string, string>; expiresAtMs: number } = {
  certs: {},
  expiresAtMs: 0,
};

export async function getFirebasePublicCerts(): Promise<Record<string, string>> {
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

export async function verifyFirebaseBearerToken(
  authHeader: string | undefined
): Promise<VerifiedCallerToken | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const idToken = authHeader.slice(7).trim();
  if (!idToken) return null;

  try {
    const { projectId } = getFirebaseRuntimeConfig();
    const certs = await getFirebasePublicCerts();
    const verified = verifyFirebaseIdTokenJwt(idToken, {
      projectId,
      certsByKid: certs,
    });
    if (!verified) return null;
    return {
      idToken,
      uid: verified.uid,
      email: verified.email,
    };
  } catch {
    return null;
  }
}

export function getEnvVapidKeys(): VapidKeyPair | null {
  const envPublic = (process.env.VAPID_PUBLIC_KEY || '').trim();
  const envPrivate = (process.env.VAPID_PRIVATE_KEY || '').trim();
  if (envPublic && envPrivate) {
    return { publicKey: envPublic, privateKey: envPrivate };
  }
  return null;
}

function docResourceName(cfg: FirebaseRuntimeConfig, relPath: string): string {
  return `projects/${cfg.projectId}/databases/${cfg.databaseId}/documents/${relPath.replace(/^\/+/, '')}`;
}

async function fetchFirestoreGet(idToken: string, relPath: string): Promise<FirestoreRestDoc | null> {
  const cfg = getFirebaseRuntimeConfig();
  const res = await fetch(firestoreRestUrl(cfg.projectId, cfg.databaseId, relPath), {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${idToken}`,
    },
  });
  if (res.status === 404) return null;
  if (!res.ok) {
    const msg = await res.text().catch(() => '');
    throw new Error(`Firestore GET ${relPath} failed (${res.status}): ${msg.slice(0, 180)}`);
  }
  return (await res.json()) as FirestoreRestDoc;
}

export async function ensureClubVapidKeysFromFirestore(
  idToken: string,
  uid: string
): Promise<VapidKeyPair> {
  const envKeys = getEnvVapidKeys();
  if (envKeys) return envKeys;

  const cfg = getFirebaseRuntimeConfig();
  const relPath = `clubs/${cfg.clubId}/pushMeta/vapid_v1`;
  const existingDoc = await fetchFirestoreGet(idToken, relPath);
  const parsed = fromFirestorePushMetaDoc(existingDoc);
  if (parsed) return parsed;

  const generated = webpush.generateVAPIDKeys();
  const commitUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(cfg.projectId)}/databases/${encodeURIComponent(cfg.databaseId)}/documents:commit`;
  const commitRes = await fetch(commitUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${idToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      writes: [
        {
          update: {
            name: docResourceName(cfg, relPath),
            fields: toFirestorePushMetaFields({
              clubId: cfg.clubId,
              id: 'vapid_v1',
              publicKey: generated.publicKey,
              privateKey: generated.privateKey,
              authorId: uid,
            }),
          },
          updateTransforms: [
            { fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' },
            { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
          ],
          currentDocument: { exists: false },
        },
      ],
    }),
  });

  if (commitRes.ok) {
    return { publicKey: generated.publicKey, privateKey: generated.privateKey };
  }

  // Concurrent creation by another phone: re-read the winning VAPID keypair
  const retryDoc = await fetchFirestoreGet(idToken, relPath);
  const retryParsed = fromFirestorePushMetaDoc(retryDoc);
  if (retryParsed) return retryParsed;

  const errText = await commitRes.text().catch(() => '');
  throw new Error(`تعذر تهيئة مفاتيح الإشعارات السحابية (${commitRes.status}): ${errText.slice(0, 160)}`);
}

export async function listClubPushDevicesFromFirestore(
  idToken: string
): Promise<StoredPushSubscription[]> {
  const cfg = getFirebaseRuntimeConfig();
  const queryUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(cfg.projectId)}/databases/${encodeURIComponent(cfg.databaseId)}/documents/clubs/${encodeURIComponent(cfg.clubId)}:runQuery`;
  const res = await fetch(queryUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${idToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId: 'pushDevices' }],
        where: {
          fieldFilter: {
            field: { fieldPath: 'clubId' },
            op: 'EQUAL',
            value: { stringValue: cfg.clubId },
          },
        },
        limit: 100,
      },
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Firestore runQuery pushDevices failed (${res.status}): ${errText.slice(0, 160)}`);
  }

  const rows = (await res.json()) as Array<{ document?: FirestoreRestDoc }>;
  const devices: StoredPushSubscription[] = [];
  for (const row of rows) {
    const parsed = fromFirestorePushDeviceDoc(row.document);
    if (parsed) {
      devices.push(parsed);
    }
  }
  return devices.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
}

export async function upsertClubPushDeviceInFirestore(
  idToken: string,
  uid: string,
  params: {
    memberId: MemberId;
    sub: WebPushSubscriptionInput;
    prefs: NotificationPrefs;
    deviceLabel: string;
  }
): Promise<StoredPushSubscription> {
  const cfg = getFirebaseRuntimeConfig();
  const deviceId = pushDeviceDocId(params.sub.endpoint);
  const relPath = `clubs/${cfg.clubId}/pushDevices/${deviceId}`;
  const nowMs = Date.now();

  const existingDoc = await fetchFirestoreGet(idToken, relPath);
  const existingParsed = fromFirestorePushDeviceDoc(existingDoc);
  const createdAtMs = existingParsed?.createdAtMs || nowMs;

  const fields = toFirestorePushDeviceFields({
    clubId: cfg.clubId,
    deviceId,
    memberId: params.memberId,
    authorId: uid,
    sub: params.sub,
    prefs: params.prefs,
    deviceLabel: params.deviceLabel,
    createdAtMs,
    updatedAtMs: nowMs,
  });

  const commitUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(cfg.projectId)}/databases/${encodeURIComponent(cfg.databaseId)}/documents:commit`;
  const writeOp = existingDoc
    ? {
        update: {
          name: docResourceName(cfg, relPath),
          fields,
        },
        updateMask: {
          fieldPaths: Object.keys(fields),
        },
        updateTransforms: [
          { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
        ],
        currentDocument: { exists: true },
      }
    : {
        update: {
          name: docResourceName(cfg, relPath),
          fields,
        },
        updateTransforms: [
          { fieldPath: 'createdAt', setToServerValue: 'REQUEST_TIME' },
          { fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' },
        ],
        currentDocument: { exists: false },
      };

  const commitRes = await fetch(commitUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${idToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ writes: [writeOp] }),
  });

  if (!commitRes.ok) {
    const errText = await commitRes.text().catch(() => '');
    throw new Error(`تعذر حفظ جهاز الإشعارات (${commitRes.status}): ${errText.slice(0, 160)}`);
  }

  return {
    id: deviceId,
    memberId: params.memberId,
    endpoint: params.sub.endpoint,
    expirationTime: params.sub.expirationTime,
    keys: params.sub.keys,
    prefs: params.prefs,
    deviceLabel: params.deviceLabel,
    createdAtMs,
    updatedAtMs: nowMs,
  };
}

export async function updateClubPushDevicePrefsInFirestore(
  idToken: string,
  params: {
    memberId: MemberId;
    endpoint?: string;
    prefs: NotificationPrefs;
  }
): Promise<number> {
  const cfg = getFirebaseRuntimeConfig();
  const devices = await listClubPushDevicesFromFirestore(idToken);
  const matching = devices.filter(
    (d) =>
      d.memberId === params.memberId &&
      (!params.endpoint || d.endpoint === params.endpoint)
  );
  if (matching.length === 0) return 0;

  const nowMs = Date.now();
  const commitUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(cfg.projectId)}/databases/${encodeURIComponent(cfg.databaseId)}/documents:commit`;
  const writes = matching.map((d) => {
    const relPath = `clubs/${cfg.clubId}/pushDevices/${d.id}`;
    const partialFields = {
      prefsEnabled: { booleanValue: Boolean(params.prefs.enabled) },
      notifyChat: { booleanValue: Boolean(params.prefs.notifyChat) },
      notifyPosts: { booleanValue: Boolean(params.prefs.notifyPosts ?? true) },
      notifyUn: { booleanValue: Boolean(params.prefs.notifyUn) },
      notifySnaps: { booleanValue: Boolean(params.prefs.notifySnaps) },
      notifyCalls: { booleanValue: Boolean(params.prefs.notifyCalls) },
      updatedAtMs: { doubleValue: nowMs },
    };
    return {
      update: {
        name: docResourceName(cfg, relPath),
        fields: partialFields,
      },
      updateMask: {
        fieldPaths: Object.keys(partialFields),
      },
      updateTransforms: [{ fieldPath: 'updatedAt', setToServerValue: 'REQUEST_TIME' }],
      currentDocument: { exists: true },
    };
  });

  const res = await fetch(commitUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${idToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ writes }),
  });

  if (!res.ok) return 0;
  return matching.length;
}

export async function deleteClubPushDeviceInFirestore(
  idToken: string,
  endpoint: string
): Promise<boolean> {
  const cfg = getFirebaseRuntimeConfig();
  const deviceId = pushDeviceDocId(endpoint);
  const relPath = `clubs/${cfg.clubId}/pushDevices/${deviceId}`;
  const res = await fetch(firestoreRestUrl(cfg.projectId, cfg.databaseId, relPath), {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${idToken}`,
    },
  });
  return res.ok || res.status === 404;
}

export async function deliverWebPushWithKeys(
  targets: StoredPushSubscription[],
  payload: PushDispatchPayload,
  keys: VapidKeyPair,
  onExpiredEndpoints?: (expired: Set<string>) => Promise<void> | void
): Promise<{ sent: number; failed: number; removed: number }> {
  if (targets.length === 0) {
    return { sent: 0, failed: 0, removed: 0 };
  }

  const subject = (process.env.VAPID_SUBJECT || 'mailto:admin@elcoach.app').trim();
  webpush.setVapidDetails(subject, keys.publicKey, keys.privateKey);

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

  if (expiredEndpoints.size > 0 && onExpiredEndpoints) {
    await onExpiredEndpoints(expiredEndpoints);
  }

  return { sent, failed, removed: expiredEndpoints.size };
}
