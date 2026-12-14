import type { CallPeer, CallSignal, Member, MemberId } from '../types/club';

export const ONLINE_HEARTBEAT_STALE_MS = 45_000;
export const CALL_PEER_STALE_MS = 45_000;
export const SIGNAL_STALE_MS = 90_000;

export interface SignalEnvelopeMeta {
  seq: number;
  sentAtMs: number;
  fromSessionId?: string;
  toSessionId?: string;
}

export interface DecodedSignalEnvelope {
  bodyJson: string;
  seq: number;
  sentAtMs: number;
  fromSessionId?: string;
  toSessionId?: string;
}

interface RawSignalEnvelope {
  _v: 2;
  seq: number;
  sentAtMs: number;
  fromSessionId?: string;
  toSessionId?: string;
  body: string;
}

export function encodeSignalEnvelope(
  bodyJson: string,
  meta: SignalEnvelopeMeta
): string {
  const envelope: RawSignalEnvelope = {
    _v: 2,
    seq: Number.isFinite(meta.seq) ? Math.max(0, Math.round(meta.seq)) : 0,
    sentAtMs: Number.isFinite(meta.sentAtMs) ? Math.round(meta.sentAtMs) : Date.now(),
    ...(meta.fromSessionId ? { fromSessionId: meta.fromSessionId } : {}),
    ...(meta.toSessionId ? { toSessionId: meta.toSessionId } : {}),
    body: bodyJson,
  };
  return JSON.stringify(envelope);
}

export function decodeSignalEnvelope(payload: string): DecodedSignalEnvelope {
  if (typeof payload !== 'string' || !payload.trim()) {
    return { bodyJson: '', seq: 0, sentAtMs: 0 };
  }
  try {
    const parsed = JSON.parse(payload) as Partial<RawSignalEnvelope>;
    if (parsed && parsed._v === 2 && typeof parsed.body === 'string') {
      return {
        bodyJson: parsed.body,
        seq: typeof parsed.seq === 'number' && Number.isFinite(parsed.seq) ? parsed.seq : 0,
        sentAtMs:
          typeof parsed.sentAtMs === 'number' && Number.isFinite(parsed.sentAtMs)
            ? parsed.sentAtMs
            : 0,
        fromSessionId:
          typeof parsed.fromSessionId === 'string' && parsed.fromSessionId
            ? parsed.fromSessionId
            : undefined,
        toSessionId:
          typeof parsed.toSessionId === 'string' && parsed.toSessionId
            ? parsed.toSessionId
            : undefined,
      };
    }
  } catch {
    // Legacy or malformed payload falls through cleanly
  }
  return {
    bodyJson: payload,
    seq: 0,
    sentAtMs: 0,
  };
}

export function sortCallSignalsChronologically(signals: CallSignal[]): CallSignal[] {
  return [...signals]
    .map((sig) => {
      const dec = decodeSignalEnvelope(sig.payload);
      const time = sig.createdAtMs > 0 ? sig.createdAtMs : dec.sentAtMs;
      return { sig, time, seq: dec.seq };
    })
    .sort((a, b) => {
      if (a.time !== b.time) return a.time - b.time;
      if (a.seq !== b.seq) return a.seq - b.seq;
      return a.sig.id.localeCompare(b.sig.id);
    })
    .map((entry) => entry.sig);
}

function getPeerTimestampMs(peer: CallPeer): number {
  const hb = typeof peer.heartbeatAtMs === 'number' ? peer.heartbeatAtMs : 0;
  const upd = typeof peer.updatedAtMs === 'number' ? peer.updatedAtMs : 0;
  return Math.max(hb, upd);
}

export function isCallPeerFresh(peer: CallPeer, nowMs = Date.now()): boolean {
  if (!peer.active) return false;
  const ts = getPeerTimestampMs(peer);
  if (ts <= 0) return true;
  return nowMs - ts <= CALL_PEER_STALE_MS;
}

export function filterFreshCallPeers(
  peers: CallPeer[],
  nowMs = Date.now()
): CallPeer[] {
  return peers.filter((p) => isCallPeerFresh(p, nowMs));
}

export function mergeCallPeers(
  cloudPeers: CallPeer[],
  serverPeers: CallPeer[],
  nowMs = Date.now()
): CallPeer[] {
  const bySeat = new Map<MemberId, CallPeer>();
  const consider = (peer: CallPeer) => {
    if (!isCallPeerFresh(peer, nowMs)) return;
    const existing = bySeat.get(peer.id);
    if (!existing) {
      bySeat.set(peer.id, peer);
      return;
    }
    if (getPeerTimestampMs(peer) >= getPeerTimestampMs(existing)) {
      bySeat.set(peer.id, peer);
    }
  };
  for (const p of cloudPeers) consider(p);
  for (const p of serverPeers) consider(p);
  return Array.from(bySeat.values());
}

export function mergeCallSignals(
  cloudSignals: CallSignal[],
  serverSignals: CallSignal[]
): CallSignal[] {
  const byId = new Map<string, CallSignal>();
  for (const sig of cloudSignals) {
    if (sig && sig.id) byId.set(sig.id, sig);
  }
  for (const sig of serverSignals) {
    if (sig && sig.id && !byId.has(sig.id)) {
      byId.set(sig.id, sig);
    }
  }
  return sortCallSignalsChronologically(Array.from(byId.values()));
}

export function isMemberOnlineNow(
  member: Member,
  callPeers: CallPeer[],
  activeMemberId: MemberId,
  nowMs = Date.now(),
  serverOnlineBySeat?: Partial<Record<MemberId, number>>
): boolean {
  if (member.id === activeMemberId) return true;

  if (callPeers.some((p) => p.id === member.id && isCallPeerFresh(p, nowMs))) {
    return true;
  }

  const serverTs = serverOnlineBySeat?.[member.id] ?? 0;
  if (serverTs > 0 && nowMs - serverTs <= ONLINE_HEARTBEAT_STALE_MS) {
    return true;
  }

  const cloudTs = typeof member.lastActiveAtMs === 'number' ? member.lastActiveAtMs : 0;
  if (cloudTs > 0 && nowMs - cloudTs <= ONLINE_HEARTBEAT_STALE_MS) {
    return true;
  }

  return false;
}
