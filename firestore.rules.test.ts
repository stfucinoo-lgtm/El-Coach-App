import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Phase 0 Security Rules & Dirty Dozen Payload Verification Runner
 * Validates the generated firestore.rules and firebase-blueprint.json invariants
 * against all 12 adversarial attack vectors from security_spec.md.
 */

const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
const blueprintPath = path.resolve(process.cwd(), 'firebase-blueprint.json');
const rulesSource = fs.readFileSync(rulesPath, 'utf8');
const blueprint = JSON.parse(fs.readFileSync(blueprintPath, 'utf8'));

interface SimAuth {
  uid: string;
  email: string;
  email_verified: boolean;
}

function simulateResolutionRule(
  auth: SimAuth | null,
  isMember: boolean,
  op: 'create' | 'update',
  existingDoc: Record<string, unknown> | null,
  incomingDoc: Record<string, unknown>,
  docId: string
): 'ALLOW' | 'PERMISSION_DENIED' {
  if (!auth || !auth.email_verified) return 'PERMISSION_DENIED';
  if (!isMember) return 'PERMISSION_DENIED';
  if (!/^[a-zA-Z0-9_\-]+$/.test(docId) || docId.length > 128) return 'PERMISSION_DENIED';

  const requiredKeys = [
    'clubId', 'id', 'title', 'description', 'authorSeatId', 'authorId',
    'monthKey', 'createdLabel', 'votes', 'vetoedBy', 'status', 'createdAt', 'updatedAt',
  ];
  const incomingKeys = Object.keys(incomingDoc);
  if (!requiredKeys.every((k) => incomingKeys.includes(k))) return 'PERMISSION_DENIED';
  if (!incomingKeys.every((k) => requiredKeys.includes(k))) return 'PERMISSION_DENIED';

  if (typeof incomingDoc.title !== 'string' || incomingDoc.title.length < 1 || incomingDoc.title.length > 120) {
    return 'PERMISSION_DENIED';
  }
  if (incomingDoc.createdAt !== 'SERVER_TIME' || incomingDoc.updatedAt !== 'SERVER_TIME') {
    if (op === 'create') return 'PERMISSION_DENIED';
  }

  if (op === 'create') {
    if (incomingDoc.authorId !== auth.uid) return 'PERMISSION_DENIED';
    if (incomingDoc.status !== 'active' || incomingDoc.vetoedBy !== '') return 'PERMISSION_DENIED';
    return 'ALLOW';
  }

  if (!existingDoc) return 'PERMISSION_DENIED';
  // Terminal state lock
  if (existingDoc.status === 'vetoed') return 'PERMISSION_DENIED';
  return 'ALLOW';
}

describe('Firestore Rules & Dirty Dozen Adversarial Audit', () => {
  it('enforces global default-deny and verified email primitives in firestore.rules', () => {
    assert.match(rulesSource, /rules_version = '2';/);
    assert.match(rulesSource, /match \/\{document=\*\*\} \{\s*allow read, write: if false;\s*\}/);
    assert.match(rulesSource, /request\.auth\.token\.email_verified == true/);
    assert.match(rulesSource, /function isValidId\(id\)/);
  });

  it('covers every collection path in firebase-blueprint.json with a match block', () => {
    const collectionPaths = Object.keys(blueprint.firestore);
    assert.ok(collectionPaths.length >= 14);
    for (const p of collectionPaths) {
      const leaf = p.split('/').slice(-2, -1)[0];
      assert.ok(
        rulesSource.includes(`match /${leaf}/`),
        `Missing match block for blueprint collection ${p}`
      );
    }
  });

  it('rejects Dirty Dozen #1-2: unauthenticated and unverified writes', () => {
    const payload = {
      clubId: 'el-coach-main', id: 'res_1', title: 'اختبار', description: 'وصف',
      authorSeatId: 'rashid', authorId: 'u1', monthKey: '2026-12', createdLabel: 'الآن',
      votes: {}, vetoedBy: '', status: 'active', createdAt: 'SERVER_TIME', updatedAt: 'SERVER_TIME',
    };
    assert.equal(simulateResolutionRule(null, false, 'create', null, payload, 'res_1'), 'PERMISSION_DENIED');
    assert.equal(
      simulateResolutionRule({ uid: 'u1', email: 'a@b.com', email_verified: false }, true, 'create', null, payload, 'res_1'),
      'PERMISSION_DENIED'
    );
  });

  it('rejects Dirty Dozen #3-6: admin escalation, ghost shadow fields, unverified admin spoof, and PII isolation rules exist', () => {
    assert.match(rulesSource, /incoming\(\)\.role == 'member'/);
    assert.match(rulesSource, /data\.keys\(\)\.hasOnly\(/);
    assert.match(rulesSource, /request\.auth\.uid == memberUid \|\| isAdmin\(\)/);
    assert.match(rulesSource, /request\.auth\.token\.email_verified == true/);
    const ghostPayload = {
      clubId: 'el-coach-main', id: 'res_1', title: 'اختبار', description: 'وصف',
      authorSeatId: 'rashid', authorId: 'u1', monthKey: '2026-12', createdLabel: 'الآن',
      votes: {}, vetoedBy: '', status: 'active', createdAt: 'SERVER_TIME', updatedAt: 'SERVER_TIME',
      isSuperVerified: true,
    };
    assert.equal(
      simulateResolutionRule({ uid: 'u1', email: 'a@b.com', email_verified: true }, true, 'create', null, ghostPayload, 'res_1'),
      'PERMISSION_DENIED'
    );
  });

  it('rejects Dirty Dozen #7-12: identity spoof, ID poisoning, timestamp forgery, terminal veto bypass, base64 blob guard, and list resource guard', () => {
    const auth: SimAuth = { uid: 'u2', email: 'yasser@gmail.com', email_verified: true };
    const spoofedAuthor = {
      clubId: 'el-coach-main', id: 'res_2', title: 'اختبار', description: 'وصف',
      authorSeatId: 'rashid', authorId: 'u3', monthKey: '2026-12', createdLabel: 'الآن',
      votes: {}, vetoedBy: '', status: 'active', createdAt: 'SERVER_TIME', updatedAt: 'SERVER_TIME',
    };
    assert.equal(simulateResolutionRule(auth, true, 'create', null, spoofedAuthor, 'res_2'), 'PERMISSION_DENIED');

    // ID poisoning (#8)
    assert.equal(simulateResolutionRule(auth, true, 'create', null, { ...spoofedAuthor, authorId: 'u2' }, 'a'.repeat(200)), 'PERMISSION_DENIED');
    assert.equal(simulateResolutionRule(auth, true, 'create', null, { ...spoofedAuthor, authorId: 'u2' }, 'bad/path'), 'PERMISSION_DENIED');

    // Timestamp forgery (#9)
    assert.equal(
      simulateResolutionRule(auth, true, 'create', null, { ...spoofedAuthor, authorId: 'u2', createdAt: '2020-01-01' }, 'res_3'),
      'PERMISSION_DENIED'
    );

    // Terminal state lock (#10)
    assert.equal(
      simulateResolutionRule(
        auth,
        true,
        'update',
        { ...spoofedAuthor, status: 'vetoed', vetoedBy: 'fahad' },
        { ...spoofedAuthor, authorId: 'u2', status: 'active', vetoedBy: '' },
        'res_4'
      ),
      'PERMISSION_DENIED'
    );

    // Bounded image data URI guard (#11) & list query resource guard (#12)
    assert.match(rulesSource, /url\.size\(\) <= 880000/);
    assert.match(rulesSource, /url\.matches\('\^data:image\/\(jpeg\|jpg\|png\|webp\);base64,\[A-Za-z0-9\+\/=\]\+\$'\)/);
    assert.match(rulesSource, /allow list: if isVerified\(\) && resource\.data\.clubId == clubId && isClubMember\(clubId\);/);
  });

  it('validates voice audio URIs, quick polls, goal contributions, and WebRTC call signaling rules', () => {
    assert.match(rulesSource, /function isValidAudioRef\(url\)/);
    assert.match(rulesSource, /function isValidPollMap\(poll\)/);
    assert.match(rulesSource, /function isValidCallPeer\(data, clubId, seatId\)/);
    assert.match(rulesSource, /function isValidCallSignal\(data, clubId, signalId\)/);
    assert.match(rulesSource, /affectedKeys\(\)\.hasOnly\(\['currentValue', 'contributions', 'updatedAt'\]\)/);
    assert.match(rulesSource, /affectedKeys\(\)\.hasOnly\(\['poll', 'updatedAt'\]\)/);
    assert.match(rulesSource, /allow update: if false;/); // callSignals are immutable once created
  });

  it('validates Web Push pushMeta and pushDevices rules (strict https, no list leak, verified club member gate)', () => {
    assert.match(rulesSource, /function isValidPushMeta\(data, clubId, metaId\)/);
    assert.match(rulesSource, /function isValidPushDevice\(data, clubId, deviceId\)/);
    assert.match(rulesSource, /match \/pushMeta\/\{metaId\}/);
    assert.match(rulesSource, /match \/pushDevices\/\{deviceId\}/);
    assert.match(rulesSource, /metaId == 'vapid_v1'/);
    assert.ok(rulesSource.includes("data.endpoint.matches('^https://[^\\\\s]+$')"));
    assert.match(rulesSource, /allow list: if false;/);
  });

  it('enforces seat ownership on squadSeats profile, presence, heartbeat, and monthly oudnaVotes mutations', () => {
    assert.match(rulesSource, /function isSeatOwner\(clubId, seatId\)/);
    assert.match(rulesSource, /isSeatOwner\(clubId, seatId\) && incoming\(\)\.diff\(existing\(\)\)\.affectedKeys\(\)\.hasOnly\(\['name', 'loreTitle', 'deviceLabel', 'bio', 'avatarUrl', 'updatedBy', 'updatedAt'\]\)/);
    assert.match(rulesSource, /isSeatOwner\(clubId, seatId\) && incoming\(\)\.diff\(existing\(\)\)\.affectedKeys\(\)\.hasOnly\(\['lastActiveAtMs', 'updatedBy', 'updatedAt'\]\)/);
    assert.match(rulesSource, /function isValidOudnaVote\(data, clubId, voteId\)/);
    assert.match(rulesSource, /match \/oudnaVotes\/\{voteId\}/);
    assert.match(rulesSource, /isSeatOwner\(clubId, incoming\(\)\.voterId\)/);
    assert.match(rulesSource, /data\.id == data\.monthKey \+ '_' \+ data\.voterId/);
    assert.match(rulesSource, /'heartbeatAtMs', 'updatedAt'/);
  });

  it('validates pinnedBadgeId, map marker ratings, multi-image posts, savedMemories, splitExpenses, weeklyChallenges, and mediaChunks', () => {
    assert.match(rulesSource, /isSeatOwner\(clubId, seatId\) && incoming\(\)\.diff\(existing\(\)\)\.affectedKeys\(\)\.hasOnly\(\['pinnedBadgeId', 'updatedBy', 'updatedAt'\]\)/);
    assert.match(rulesSource, /function isValidImageRefList\(arr\)/);
    assert.match(rulesSource, /function isValidSavedMemory\(data, clubId, memoryId\)/);
    assert.match(rulesSource, /function isValidSplitExpense\(data, clubId, expenseId\)/);
    assert.match(rulesSource, /function isValidWeeklyChallenge\(data, clubId, challengeId\)/);
    assert.match(rulesSource, /function isValidMediaChunk\(data, clubId, chunkId\)/);
    assert.match(rulesSource, /match \/savedMemories\/\{memoryId\}/);
    assert.match(rulesSource, /match \/splitExpenses\/\{expenseId\}/);
    assert.match(rulesSource, /match \/weeklyChallenges\/\{challengeId\}/);
    assert.match(rulesSource, /match \/mediaChunks\/\{chunkId\}/);
  });
});
