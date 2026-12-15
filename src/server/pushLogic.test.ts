import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';
import {
  isExpiredPushStatusCode,
  normalizeNotificationPrefs,
  sanitizePushDispatchInput,
  selectTargetSubscriptions,
  upsertPushSubscription,
  validatePushSubscription,
  verifyFirebaseIdTokenJwt,
  type StoredPushSubscription,
} from './pushLogic.ts';

test('validatePushSubscription accepts valid HTTPS FCM/Apple endpoints and blocks SSRF targets', () => {
  const valid = validatePushSubscription({
    endpoint: 'https://fcm.googleapis.com/fcm/send/abc123_xyz',
    expirationTime: null,
    keys: {
      p256dh: 'BO7kG_3r8s9t0u1v2w3x4y5z6A7B8C9D0E1F2G3H4I5J',
      auth: 'k9LmNoPqRsTuVwXy',
    },
  });
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.value.endpoint, 'https://fcm.googleapis.com/fcm/send/abc123_xyz');
  }

  for (const unsafeEndpoint of [
    'http://fcm.googleapis.com/fcm/send/abc',
    'https://localhost:3000/push',
    'https://127.0.0.1/push',
    'https://192.168.1.10/push',
    'https://169.254.169.254/latest/meta-data',
    'https://10.0.0.5/hook',
    'https://internal.local/push',
  ]) {
    const res = validatePushSubscription({
      endpoint: unsafeEndpoint,
      keys: {
        p256dh: 'BO7kG_3r8s9t0u1v2w3x4y5z6A7B8C9D0E1F2G3H4I5J',
        auth: 'k9LmNoPqRsTuVwXy',
      },
    });
    assert.equal(res.ok, false, `Expected ${unsafeEndpoint} to be rejected`);
  }
});

test('selectTargetSubscriptions excludes sender and respects muted categories', () => {
  const baseSub: StoredPushSubscription = {
    id: 'ps_1',
    memberId: 'sultan',
    endpoint: 'https://web.push.apple.com/QABCD',
    expirationTime: null,
    keys: {
      p256dh: 'BO7kG_3r8s9t0u1v2w3x4y5z6A7B8C9D0E1F2G3H4I5J',
      auth: 'k9LmNoPqRsTuVwXy',
    },
    prefs: normalizeNotificationPrefs({ enabled: true, notifyChat: true, notifyCalls: false }),
    deviceLabel: 'iPhone',
    createdAtMs: 1000,
    updatedAtMs: 1000,
  };

  const subs: StoredPushSubscription[] = [
    baseSub,
    {
      ...baseSub,
      id: 'ps_sender',
      memberId: 'rashid',
      endpoint: 'https://fcm.googleapis.com/fcm/send/rashid1',
      prefs: normalizeNotificationPrefs({ enabled: true }),
    },
    {
      ...baseSub,
      id: 'ps_fahad',
      memberId: 'fahad',
      endpoint: 'https://fcm.googleapis.com/fcm/send/fahad1',
      prefs: normalizeNotificationPrefs({ enabled: true, notifyCalls: true }),
    },
  ];

  const chatTargets = selectTargetSubscriptions(subs, {
    senderMemberId: 'rashid',
    category: 'chat',
  });
  assert.deepEqual(
    chatTargets.map((s) => s.memberId),
    ['sultan', 'fahad']
  );

  const callTargets = selectTargetSubscriptions(subs, {
    senderMemberId: 'rashid',
    category: 'calls',
  });
  assert.deepEqual(
    callTargets.map((s) => s.memberId),
    ['fahad']
  );

  const mentionTargets = selectTargetSubscriptions(subs, {
    senderMemberId: 'rashid',
    category: 'chat',
    targetMemberIds: ['fahad'],
  });
  assert.deepEqual(
    mentionTargets.map((s) => s.memberId),
    ['fahad']
  );
});

test('upsertPushSubscription deduplicates by endpoint and preserves latest member assignment', () => {
  const first = upsertPushSubscription(
    [],
    {
      memberId: 'rashid',
      endpoint: 'https://fcm.googleapis.com/fcm/send/dev1',
      expirationTime: null,
      keys: {
        p256dh: 'BO7kG_3r8s9t0u1v2w3x4y5z6A7B8C9D0E1F2G3H4I5J',
        auth: 'k9LmNoPqRsTuVwXy',
      },
      prefs: normalizeNotificationPrefs({ enabled: true }),
      deviceLabel: 'Chrome',
    },
    1000
  );
  assert.equal(first.length, 1);

  const updated = upsertPushSubscription(
    first,
    {
      memberId: 'sultan',
      endpoint: 'https://fcm.googleapis.com/fcm/send/dev1',
      expirationTime: null,
      keys: {
        p256dh: 'BO7kG_3r8s9t0u1v2w3x4y5z6A7B8C9D0E1F2G3H4I5J',
        auth: 'k9LmNoPqRsTuVwXy',
      },
      prefs: normalizeNotificationPrefs({ enabled: true, notifyChat: false }),
      deviceLabel: 'Pixel',
    },
    2000
  );
  assert.equal(updated.length, 1);
  assert.equal(updated[0].memberId, 'sultan');
  assert.equal(updated[0].prefs.notifyChat, false);
  assert.equal(updated[0].createdAtMs, 1000);
  assert.equal(updated[0].updatedAtMs, 2000);
});

test('sanitizePushDispatchInput cleans control chars and marks calls urgent', () => {
  const res = sanitizePushDispatchInput({
    category: 'calls',
    title: '  مكالمة\u0007 واردة  ',
    body: 'انضم الآن',
    section: 'comms',
    tag: 'call/123',
  });
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.value.title, 'مكالمة واردة');
    assert.equal(res.value.urgent, true);
    assert.equal(res.value.tag, 'call_123');
    assert.equal(res.value.section, 'comms');
  }
  assert.equal(isExpiredPushStatusCode(410), true);
  assert.equal(isExpiredPushStatusCode(404), true);
  assert.equal(isExpiredPushStatusCode(429), false);
});

test('verifyFirebaseIdTokenJwt validates RS256 signature, issuer, audience, and expiry', () => {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });

  const nowSec = 1_760_000_000;
  const signJwt = (payloadObj: Record<string, unknown>) => {
    const h = Buffer.from(JSON.stringify({ alg: 'RS256', kid: 'kid-1', typ: 'JWT' })).toString(
      'base64url'
    );
    const p = Buffer.from(JSON.stringify(payloadObj)).toString('base64url');
    const signer = crypto.createSign('RSA-SHA256');
    signer.update(`${h}.${p}`);
    signer.end();
    const s = signer.sign(privateKey).toString('base64url');
    return `${h}.${p}.${s}`;
  };

  const validJwt = signJwt({
    iss: 'https://securetoken.google.com/capable-carver-kg33w',
    aud: 'capable-carver-kg33w',
    sub: 'uid_member_1',
    email: 'member@example.com',
    email_verified: true,
    iat: nowSec - 10,
    exp: nowSec + 3600,
  });

  const verified = verifyFirebaseIdTokenJwt(validJwt, {
    projectId: 'capable-carver-kg33w',
    certsByKid: { 'kid-1': publicKey },
    nowSec,
  });
  assert.deepEqual(verified, { uid: 'uid_member_1', email: 'member@example.com' });

  const expiredJwt = signJwt({
    iss: 'https://securetoken.google.com/capable-carver-kg33w',
    aud: 'capable-carver-kg33w',
    sub: 'uid_member_1',
    email_verified: true,
    iat: nowSec - 4000,
    exp: nowSec - 10,
  });
  assert.equal(
    verifyFirebaseIdTokenJwt(expiredJwt, {
      projectId: 'capable-carver-kg33w',
      certsByKid: { 'kid-1': publicKey },
      nowSec,
    }),
    null
  );
});

import {
  firestoreRestUrl,
  fromFirestorePushDeviceDoc,
  fromFirestorePushMetaDoc,
  pushDeviceDocId,
  toFirestorePushDeviceFields,
  toFirestorePushMetaFields,
} from './pushLogic.ts';

test('Firestore REST push helpers generate safe doc IDs and round-trip PushMetaDoc & PushDeviceDoc cleanly', () => {
  const ep = 'https://web.push.apple.com/QABCD_1234567890';
  const docId = pushDeviceDocId(ep);
  assert.match(docId, /^pd_[0-9a-f]{24}$/);
  assert.equal(pushDeviceDocId(ep), docId);

  const url = firestoreRestUrl('proj-1', 'db-1', '/clubs/el-coach-main/pushMeta/vapid_v1');
  assert.equal(
    url,
    'https://firestore.googleapis.com/v1/projects/proj-1/databases/db-1/documents/clubs/el-coach-main/pushMeta/vapid_v1'
  );

  const metaFields = toFirestorePushMetaFields({
    clubId: 'el-coach-main',
    id: 'vapid_v1',
    publicKey: 'BPubKeyExample1234567890',
    privateKey: 'PrivKeyExample1234567890',
    authorId: 'uid_admin_1',
  });
  assert.deepEqual(fromFirestorePushMetaDoc({ fields: metaFields }), {
    publicKey: 'BPubKeyExample1234567890',
    privateKey: 'PrivKeyExample1234567890',
  });

  const devFields = toFirestorePushDeviceFields({
    clubId: 'el-coach-main',
    deviceId: docId,
    memberId: 'fahad',
    authorId: 'uid_fahad',
    sub: {
      endpoint: ep,
      expirationTime: null,
      keys: {
        p256dh: 'BO7kG_3r8s9t0u1v2w3x4y5z6A7B8C9D0E1F2G3H4I5J',
        auth: 'k9LmNoPqRsTuVwXy',
      },
    },
    prefs: normalizeNotificationPrefs({ enabled: true, notifyChat: true, notifyCalls: false }),
    deviceLabel: 'iPhone PWA',
    createdAtMs: 1700000000000,
    updatedAtMs: 1700000500000,
  });

  const decoded = fromFirestorePushDeviceDoc({ fields: devFields });
  assert.ok(decoded);
  assert.equal(decoded.id, docId);
  assert.equal(decoded.memberId, 'fahad');
  assert.equal(decoded.endpoint, ep);
  assert.equal(decoded.prefs.enabled, true);
  assert.equal(decoded.prefs.notifyCalls, false);
  assert.equal(decoded.deviceLabel, 'iPhone PWA');
  assert.equal(decoded.createdAtMs, 1700000000000);
  assert.equal(decoded.updatedAtMs, 1700000500000);
});
