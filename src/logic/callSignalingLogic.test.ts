import test from 'node:test';
import assert from 'node:assert/strict';
import { INITIAL_MEMBERS } from '../data/seedData';
import type { CallPeer, CallSignal } from '../types/club';
import {
  CALL_PEER_STALE_MS,
  ONLINE_HEARTBEAT_STALE_MS,
  decodeSignalEnvelope,
  encodeSignalEnvelope,
  filterFreshCallPeers,
  isCallPeerFresh,
  isMemberOnlineNow,
  mergeCallPeers,
  mergeCallSignals,
  sortCallSignalsChronologically,
} from './callSignalingLogic';

test('encodeSignalEnvelope and decodeSignalEnvelope round-trip metadata cleanly', () => {
  const rawSdp = JSON.stringify({ type: 'offer', sdp: 'v=0...' });
  const encoded = encodeSignalEnvelope(rawSdp, {
    seq: 4,
    sentAtMs: 1_750_000_000_000,
    fromSessionId: 'sess_a',
    toSessionId: 'sess_b',
  });
  const decoded = decodeSignalEnvelope(encoded);
  assert.equal(decoded.bodyJson, rawSdp);
  assert.equal(decoded.seq, 4);
  assert.equal(decoded.sentAtMs, 1_750_000_000_000);
  assert.equal(decoded.fromSessionId, 'sess_a');
  assert.equal(decoded.toSessionId, 'sess_b');
});

test('decodeSignalEnvelope preserves legacy non-envelope JSON strings gracefully', () => {
  const legacy = JSON.stringify({ candidate: 'candidate:1 1 udp 2122 1.2.3.4 5000 typ host' });
  const decoded = decodeSignalEnvelope(legacy);
  assert.equal(decoded.bodyJson, legacy);
  assert.equal(decoded.seq, 0);
  assert.equal(decoded.sentAtMs, 0);
});

test('sortCallSignalsChronologically orders by timestamp then envelope seq', () => {
  const s3: CallSignal = {
    id: 'sig3',
    fromSeat: 'rashid',
    toSeat: 'sultan',
    callSessionId: 'sess1',
    kind: 'ice',
    payload: encodeSignalEnvelope('{}', { seq: 3, sentAtMs: 1000 }),
    authorId: 'u1',
    createdAtMs: 1000,
  };
  const s1: CallSignal = {
    id: 'sig1',
    fromSeat: 'rashid',
    toSeat: 'sultan',
    callSessionId: 'sess1',
    kind: 'offer',
    payload: encodeSignalEnvelope('{}', { seq: 1, sentAtMs: 1000 }),
    authorId: 'u1',
    createdAtMs: 1000,
  };
  const s2: CallSignal = {
    id: 'sig2',
    fromSeat: 'rashid',
    toSeat: 'sultan',
    callSessionId: 'sess1',
    kind: 'ice',
    payload: encodeSignalEnvelope('{}', { seq: 2, sentAtMs: 1000 }),
    authorId: 'u1',
    createdAtMs: 1000,
  };

  const sorted = sortCallSignalsChronologically([s3, s1, s2]);
  assert.deepEqual(
    sorted.map((s) => s.id),
    ['sig1', 'sig2', 'sig3']
  );
});

test('isCallPeerFresh and filterFreshCallPeers drop inactive and stale peers', () => {
  const now = 2_000_000;
  const freshPeer: CallPeer = {
    id: 'sultan',
    authorId: 'u2',
    sessionId: 'sess_fresh',
    mode: 'audio',
    micMuted: false,
    camOn: false,
    active: true,
    updatedAtMs: now - 5_000,
    heartbeatAtMs: now - 5_000,
  };
  const stalePeer: CallPeer = {
    id: 'fahad',
    authorId: 'u3',
    sessionId: 'sess_stale',
    mode: 'audio',
    micMuted: false,
    camOn: false,
    active: true,
    updatedAtMs: now - (CALL_PEER_STALE_MS + 1_000),
    heartbeatAtMs: now - (CALL_PEER_STALE_MS + 1_000),
  };

  assert.equal(isCallPeerFresh(freshPeer, now), true);
  assert.equal(isCallPeerFresh(stalePeer, now), false);
  const filtered = filterFreshCallPeers([freshPeer, stalePeer], now);
  assert.deepEqual(
    filtered.map((p) => p.id),
    ['sultan']
  );
});

test('mergeCallPeers keeps newer session per seat and mergeCallSignals deduplicates', () => {
  const now = 3_000_000;
  const olderCloud: CallPeer = {
    id: 'sultan',
    authorId: 'u2',
    sessionId: 'sess_old',
    mode: 'audio',
    micMuted: false,
    camOn: false,
    active: true,
    updatedAtMs: now - 10_000,
  };
  const newerServer: CallPeer = {
    id: 'sultan',
    authorId: 'server_sultan',
    sessionId: 'sess_new',
    mode: 'video',
    micMuted: true,
    camOn: true,
    active: true,
    updatedAtMs: now - 2_000,
    heartbeatAtMs: now - 2_000,
  };

  const mergedPeers = mergeCallPeers([olderCloud], [newerServer], now);
  assert.equal(mergedPeers.length, 1);
  assert.equal(mergedPeers[0].sessionId, 'sess_new');
  assert.equal(mergedPeers[0].mode, 'video');

  const sigA: CallSignal = {
    id: 'a',
    fromSeat: 'rashid',
    toSeat: 'sultan',
    callSessionId: 's1',
    kind: 'offer',
    payload: '{}',
    authorId: 'u1',
    createdAtMs: 500,
  };
  const sigB: CallSignal = {
    id: 'b',
    fromSeat: 'sultan',
    toSeat: 'rashid',
    callSessionId: 's1',
    kind: 'answer',
    payload: '{}',
    authorId: 'u2',
    createdAtMs: 700,
  };

  const mergedSignals = mergeCallSignals([sigB], [sigB, sigA]);
  assert.deepEqual(
    mergedSignals.map((s) => s.id),
    ['a', 'b']
  );
});

test('isMemberOnlineNow checks self, active calls, server heartbeats, and cloud lastActiveAtMs', () => {
  const now = 5_000_000;
  const rashid = INITIAL_MEMBERS[0];
  const sultan = { ...INITIAL_MEMBERS[1], lastActiveAtMs: now - (ONLINE_HEARTBEAT_STALE_MS + 5000) };
  const fahad = { ...INITIAL_MEMBERS[2], lastActiveAtMs: now - 4_000 };

  assert.equal(isMemberOnlineNow(rashid, [], 'rashid', now, {}), true);
  assert.equal(isMemberOnlineNow(sultan, [], 'rashid', now, {}), false);
  assert.equal(isMemberOnlineNow(sultan, [], 'rashid', now, { sultan: now - 2_000 }), true);
  assert.equal(isMemberOnlineNow(fahad, [], 'rashid', now, {}), true);
});
