import {
  SIGNAL_STALE_MS,
  decodeSignalEnvelope,
  encodeSignalEnvelope,
  sortCallSignalsChronologically,
} from '../logic/callSignalingLogic';
import type { CallPeer, CallSignal, MemberId } from '../types/club';

export const RTC_ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun2.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
];

const CONNECTING_WATCHDOG_MS = 8_000;

interface PendingIceEntry {
  candidate: RTCIceCandidateInit;
  fromSessionId?: string;
}

export interface WebRtcCallbacks {
  onRemoteStream: (seatId: MemberId, stream: MediaStream | null) => void;
  onPeerConnectionState: (seatId: MemberId, state: RTCPeerConnectionState) => void;
  onSendSignal: (toSeat: MemberId, kind: CallSignal['kind'], payload: string) => void;
  onConsumeSignal: (signalId: string) => void;
}

export class SquadWebRtcMesh {
  private readonly mySeat: MemberId;
  private readonly sessionId: string;
  private readonly callbacks: WebRtcCallbacks;
  private readonly iceServers: RTCIceServer[];
  private localStream: MediaStream | null = null;
  private peers = new Map<MemberId, RTCPeerConnection>();
  private peerSessions = new Map<MemberId, string>();
  private remoteStreams = new Map<MemberId, MediaStream>();
  private makingOfferBySeat = new Map<MemberId, boolean>();
  private initializingSeats = new Set<MemberId>();
  private connectingTimers = new Map<MemberId, number>();
  private processedSignalIds = new Set<string>();
  private pendingIceBySeat = new Map<MemberId, PendingIceEntry[]>();
  private signalQueue: Promise<void> = Promise.resolve();
  private signalSeq = 0;

  constructor(
    mySeat: MemberId,
    sessionId: string,
    callbacks: WebRtcCallbacks,
    iceServers?: RTCIceServer[]
  ) {
    this.mySeat = mySeat;
    this.sessionId = sessionId;
    this.callbacks = callbacks;
    this.iceServers =
      Array.isArray(iceServers) && iceServers.length > 0 ? iceServers : RTC_ICE_SERVERS;
  }

  private emitSignal(
    toSeat: MemberId,
    kind: CallSignal['kind'],
    rawPayload: string,
    targetSessionId?: string
  ): void {
    if (kind === 'bye') {
      this.callbacks.onSendSignal(toSeat, 'bye', rawPayload);
      return;
    }
    this.signalSeq += 1;
    const envelope = encodeSignalEnvelope(rawPayload, {
      seq: this.signalSeq,
      sentAtMs: Date.now(),
      fromSessionId: this.sessionId,
      toSessionId: targetSessionId ?? this.peerSessions.get(toSeat),
    });
    this.callbacks.onSendSignal(toSeat, kind, envelope);
  }

  private clearConnectingWatchdog(seat: MemberId): void {
    const timer = this.connectingTimers.get(seat);
    if (timer !== undefined && typeof window !== 'undefined') {
      window.clearTimeout(timer);
    }
    this.connectingTimers.delete(seat);
  }

  private armConnectingWatchdog(seat: MemberId, pc: RTCPeerConnection): void {
    if (typeof window === 'undefined') return;
    this.clearConnectingWatchdog(seat);
    const timer = window.setTimeout(() => {
      if (this.peers.get(seat) !== pc) return;
      if (pc.connectionState === 'connected' || pc.connectionState === 'closed') return;
      try {
        if (typeof pc.restartIce === 'function') {
          pc.restartIce();
        }
      } catch {
        // Ignore restartIce error in intermediate signaling state
      }
      // Only deterministic initiator triggers automatic ICE restart offer to prevent glare collisions
      if (pc.signalingState === 'stable' && this.mySeat < seat) {
        void this.renegotiatePeer(seat, pc, true);
      }
    }, CONNECTING_WATCHDOG_MS);
    this.connectingTimers.set(seat, timer);
  }

  public setLocalStream(stream: MediaStream | null): void {
    this.localStream = stream;
    if (!stream) return;

    for (const [remoteSeat, pc] of this.peers.entries()) {
      const senders = pc.getSenders();
      let addedNewTrack = false;

      for (const track of stream.getTracks()) {
        const existing = senders.find((s) => s.track?.kind === track.kind);
        if (existing) {
          if (existing.track !== track) {
            void existing.replaceTrack(track);
          }
        } else {
          pc.addTrack(track, stream);
          addedNewTrack = true;
        }
      }

      if (addedNewTrack && pc.signalingState === 'stable') {
        void this.renegotiatePeer(remoteSeat, pc);
      }
    }
  }

  private async renegotiatePeer(
    remoteSeat: MemberId,
    pc: RTCPeerConnection,
    iceRestart = false
  ): Promise<void> {
    if (this.makingOfferBySeat.get(remoteSeat)) return;
    if (pc.signalingState !== 'stable') return;

    this.makingOfferBySeat.set(remoteSeat, true);
    try {
      const offer = await pc.createOffer(iceRestart ? { iceRestart: true } : undefined);
      if (pc.signalingState !== 'stable') return;
      await pc.setLocalDescription(offer);
      if (pc.localDescription) {
        this.emitSignal(
          remoteSeat,
          'offer',
          JSON.stringify(pc.localDescription),
          this.peerSessions.get(remoteSeat)
        );
      }
    } catch {
      // Renegotiation will retry if needed
    } finally {
      this.makingOfferBySeat.set(remoteSeat, false);
    }
  }

  private teardownPeer(seat: MemberId, preservePendingIce: boolean): void {
    this.clearConnectingWatchdog(seat);
    this.initializingSeats.delete(seat);
    const pc = this.peers.get(seat);
    if (pc) {
      pc.onnegotiationneeded = null;
      pc.onicecandidate = null;
      pc.ontrack = null;
      pc.oniceconnectionstatechange = null;
      pc.onconnectionstatechange = null;
      pc.close();
      this.peers.delete(seat);
    }
    this.peerSessions.delete(seat);
    this.remoteStreams.delete(seat);
    this.makingOfferBySeat.delete(seat);
    if (!preservePendingIce) {
      this.pendingIceBySeat.delete(seat);
    }
  }

  private createPeerConnection(
    remoteSeat: MemberId,
    remoteSessionId: string,
    preservePendingIce = true
  ): RTCPeerConnection {
    this.teardownPeer(remoteSeat, preservePendingIce);

    if (preservePendingIce) {
      const existingPending = this.pendingIceBySeat.get(remoteSeat);
      if (existingPending && existingPending.length > 0 && remoteSessionId) {
        const filtered = existingPending.filter(
          (item) => !item.fromSessionId || item.fromSessionId === remoteSessionId
        );
        if (filtered.length > 0) {
          this.pendingIceBySeat.set(remoteSeat, filtered);
        } else {
          this.pendingIceBySeat.delete(remoteSeat);
        }
      }
    }

    const pc = new RTCPeerConnection({
      iceServers: this.iceServers,
      iceCandidatePoolSize: 4,
      bundlePolicy: 'max-bundle',
      rtcpMuxPolicy: 'require',
    });

    this.peers.set(remoteSeat, pc);
    this.peerSessions.set(remoteSeat, remoteSessionId);
    this.callbacks.onPeerConnectionState(remoteSeat, pc.connectionState);

    const bucketStream = new MediaStream();
    this.remoteStreams.set(remoteSeat, bucketStream);

    // Guard initial track attachment so onnegotiationneeded does not create a duplicate glare offer
    this.initializingSeats.add(remoteSeat);
    if (this.localStream) {
      for (const track of this.localStream.getTracks()) {
        pc.addTrack(track, this.localStream);
      }
    }
    queueMicrotask(() => {
      this.initializingSeats.delete(remoteSeat);
    });

    pc.onnegotiationneeded = () => {
      if (this.initializingSeats.has(remoteSeat)) return;
      if (pc.currentRemoteDescription || this.mySeat < remoteSeat) {
        void this.renegotiatePeer(remoteSeat, pc);
      }
    };

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        this.emitSignal(
          remoteSeat,
          'ice',
          JSON.stringify(event.candidate.toJSON()),
          remoteSessionId
        );
      }
    };

    pc.ontrack = (event) => {
      let target = this.remoteStreams.get(remoteSeat);
      if (!target) {
        target = new MediaStream();
        this.remoteStreams.set(remoteSeat, target);
      }

      // Remove stale/ended tracks of the same kind when a peer toggles camera
      for (const existing of target.getTracks()) {
        if (existing.kind === event.track.kind && existing.id !== event.track.id) {
          target.removeTrack(existing);
        }
      }

      if (!target.getTracks().some((t) => t.id === event.track.id)) {
        target.addTrack(event.track);
      }

      const emitUpdatedStream = () => {
        const current = this.remoteStreams.get(remoteSeat);
        if (!current) return;
        this.callbacks.onRemoteStream(remoteSeat, new MediaStream(current.getTracks()));
      };

      event.track.onunmute = emitUpdatedStream;
      event.track.onended = emitUpdatedStream;
      emitUpdatedStream();
    };

    pc.oniceconnectionstatechange = () => {
      if (
        (pc.iceConnectionState === 'failed' ||
          pc.iceConnectionState === 'disconnected') &&
        typeof pc.restartIce === 'function'
      ) {
        try {
          pc.restartIce();
        } catch {
          // Ignore if browser rejects restartIce in current state
        }
      }
    };

    pc.onconnectionstatechange = () => {
      this.callbacks.onPeerConnectionState(remoteSeat, pc.connectionState);
      if (pc.connectionState === 'connected') {
        this.clearConnectingWatchdog(remoteSeat);
      } else if (pc.connectionState === 'new' || pc.connectionState === 'connecting') {
        this.armConnectingWatchdog(remoteSeat, pc);
      } else if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
        this.clearConnectingWatchdog(remoteSeat);
        this.callbacks.onRemoteStream(remoteSeat, null);
      }
    };

    this.armConnectingWatchdog(remoteSeat, pc);
    return pc;
  }

  public async syncPeers(activePeers: CallPeer[]): Promise<void> {
    const others = activePeers.filter((p) => p.active && p.id !== this.mySeat);
    const activeIds = new Set(others.map((p) => p.id));

    for (const seat of Array.from(this.peers.keys())) {
      if (!activeIds.has(seat)) {
        this.closePeer(seat);
      }
    }

    for (const remote of others) {
      const prevSession = this.peerSessions.get(remote.id);
      if (!this.peers.has(remote.id) || prevSession !== remote.sessionId) {
        const pc = this.createPeerConnection(remote.id, remote.sessionId, true);
        // Deterministic initiator: lexicographically smaller seatId creates initial offer
        if (this.mySeat < remote.id) {
          await this.renegotiatePeer(remote.id, pc);
        }
      }
    }
  }

  public async reconnectPeer(seat: MemberId): Promise<void> {
    if (seat === this.mySeat) return;
    const knownSession = this.peerSessions.get(seat) ?? '';
    const pc = this.createPeerConnection(seat, knownSession, false);
    await this.renegotiatePeer(seat, pc, true);
  }

  public handleSignals(signals: CallSignal[]): Promise<void> {
    this.signalQueue = this.signalQueue
      .then(() => this.processSignalsBatch(signals))
      .catch(() => undefined);
    return this.signalQueue;
  }

  private async processSignalsBatch(signals: CallSignal[]): Promise<void> {
    const sorted = sortCallSignalsChronologically(signals);
    const now = Date.now();

    for (const sig of sorted) {
      if (sig.toSeat !== this.mySeat) continue;
      if (this.processedSignalIds.has(sig.id)) continue;
      this.processedSignalIds.add(sig.id);

      const dec = decodeSignalEnvelope(sig.payload);
      const effectiveSentAt = dec.sentAtMs > 0 ? dec.sentAtMs : sig.createdAtMs;

      if (effectiveSentAt > 0 && now - effectiveSentAt > SIGNAL_STALE_MS) {
        this.callbacks.onConsumeSignal(sig.id);
        continue;
      }

      if (dec.toSessionId && dec.toSessionId !== this.sessionId) {
        this.callbacks.onConsumeSignal(sig.id);
        continue;
      }

      const sigSessionId = dec.fromSessionId || sig.callSessionId;
      const currentRemoteSession = this.peerSessions.get(sig.fromSeat);

      try {
        if (sig.kind === 'bye') {
          if (!currentRemoteSession || !sigSessionId || currentRemoteSession === sigSessionId) {
            this.closePeer(sig.fromSeat);
          }
          this.callbacks.onConsumeSignal(sig.id);
          continue;
        }

        if (sig.kind !== 'offer' && currentRemoteSession && sigSessionId && currentRemoteSession !== sigSessionId) {
          this.callbacks.onConsumeSignal(sig.id);
          continue;
        }

        if (sig.kind === 'offer') {
          const desc = JSON.parse(dec.bodyJson) as RTCSessionDescriptionInit;
          let pc = this.peers.get(sig.fromSeat);
          if (!pc || this.peerSessions.get(sig.fromSeat) !== sigSessionId) {
            pc = this.createPeerConnection(sig.fromSeat, sigSessionId, true);
          }

          // Polite-peer glare resolution (critical when both sides initiate or toggle camera)
          const offerCollision =
            Boolean(this.makingOfferBySeat.get(sig.fromSeat)) ||
            pc.signalingState !== 'stable';
          const isPolite = this.mySeat > sig.fromSeat;

          if (offerCollision) {
            if (!isPolite) {
              this.callbacks.onConsumeSignal(sig.id);
              continue;
            }
            try {
              await pc.setLocalDescription({ type: 'rollback' });
            } catch {
              // Safari fallback: proceed to setRemoteDescription
            }
          }

          await pc.setRemoteDescription(new RTCSessionDescription(desc));
          await this.flushPendingIce(sig.fromSeat, pc, sigSessionId);
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          if (pc.localDescription) {
            this.emitSignal(
              sig.fromSeat,
              'answer',
              JSON.stringify(pc.localDescription),
              sigSessionId
            );
          }
        } else if (sig.kind === 'answer') {
          const desc = JSON.parse(dec.bodyJson) as RTCSessionDescriptionInit;
          const pc = this.peers.get(sig.fromSeat);
          if (pc && pc.signalingState === 'have-local-offer') {
            await pc.setRemoteDescription(new RTCSessionDescription(desc));
            await this.flushPendingIce(sig.fromSeat, pc, sigSessionId);
          }
        } else if (sig.kind === 'ice') {
          const cand = JSON.parse(dec.bodyJson) as RTCIceCandidateInit;
          const pc = this.peers.get(sig.fromSeat);
          if (pc && pc.remoteDescription) {
            await pc.addIceCandidate(new RTCIceCandidate(cand));
          } else {
            const list = this.pendingIceBySeat.get(sig.fromSeat) ?? [];
            list.push({ candidate: cand, fromSessionId: sigSessionId });
            this.pendingIceBySeat.set(sig.fromSeat, list);
          }
        }
      } catch {
        // Ignore malformed or out-of-order signaling packet
      } finally {
        this.callbacks.onConsumeSignal(sig.id);
      }
    }
  }

  private async flushPendingIce(
    seat: MemberId,
    pc: RTCPeerConnection,
    expectedSessionId?: string
  ): Promise<void> {
    const pending = this.pendingIceBySeat.get(seat);
    if (!pending || pending.length === 0) return;
    this.pendingIceBySeat.delete(seat);
    for (const entry of pending) {
      if (expectedSessionId && entry.fromSessionId && entry.fromSessionId !== expectedSessionId) {
        continue;
      }
      try {
        await pc.addIceCandidate(new RTCIceCandidate(entry.candidate));
      } catch {
        // ignore stale ICE candidate
      }
    }
  }

  public closePeer(seat: MemberId): void {
    this.teardownPeer(seat, false);
    this.callbacks.onRemoteStream(seat, null);
    this.callbacks.onPeerConnectionState(seat, 'closed');
  }

  public destroy(notifySeats: MemberId[] = []): void {
    for (const seat of notifySeats) {
      if (seat !== this.mySeat) {
        this.emitSignal(seat, 'bye', this.sessionId, this.peerSessions.get(seat));
      }
    }
    for (const seat of Array.from(this.peers.keys())) {
      this.closePeer(seat);
    }
    this.processedSignalIds.clear();
  }
}

export function startMicLevelMonitor(
  stream: MediaStream,
  onLevel: (level0to100: number) => void
): () => void {
  if (typeof window === 'undefined') return () => undefined;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx || stream.getAudioTracks().length === 0) {
    return () => undefined;
  }

  let rafId = 0;
  let closed = false;
  let ctx: AudioContext | null = null;
  let source: MediaStreamAudioSourceNode | null = null;

  try {
    ctx = new AudioCtx();
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => undefined);
    }
    source = ctx.createMediaStreamSource(stream);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 256;
    source.connect(analyser);
    const data = new Uint8Array(analyser.frequencyBinCount);

    const tick = () => {
      if (closed) return;
      analyser.getByteTimeDomainData(data);
      let peak = 0;
      for (let i = 0; i < data.length; i++) {
        const dist = Math.abs(data[i] - 128);
        if (dist > peak) peak = dist;
      }
      onLevel(Math.min(100, Math.round((peak / 64) * 100)));
      rafId = window.requestAnimationFrame(tick);
    };
    tick();
  } catch {
    return () => undefined;
  }

  return () => {
    closed = true;
    window.cancelAnimationFrame(rafId);
    try {
      source?.disconnect();
      if (ctx && ctx.state !== 'closed') {
        void ctx.close();
      }
    } catch {
      // ignore close errors
    }
  };
}
