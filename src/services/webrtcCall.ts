import type { CallPeer, CallSignal, MemberId } from '../types/club';

export const RTC_ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun2.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
  // Public open TURN relays for iOS Safari / 4G mobile symmetric NAT traversal
  {
    urls: 'turn:openrelay.metered.ca:80',
    username: 'openrelayproject',
    credential: 'openrelayproject',
  },
  {
    urls: 'turn:openrelay.metered.ca:443',
    username: 'openrelayproject',
    credential: 'openrelayproject',
  },
  {
    urls: 'turn:openrelay.metered.ca:443?transport=tcp',
    username: 'openrelayproject',
    credential: 'openrelayproject',
  },
];

const STALE_SIGNAL_MS = 60_000;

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
  private localStream: MediaStream | null = null;
  private peers = new Map<MemberId, RTCPeerConnection>();
  private peerSessions = new Map<MemberId, string>();
  private remoteStreams = new Map<MemberId, MediaStream>();
  private makingOfferBySeat = new Map<MemberId, boolean>();
  private processedSignalIds = new Set<string>();
  private pendingIceBySeat = new Map<MemberId, RTCIceCandidateInit[]>();

  constructor(mySeat: MemberId, sessionId: string, callbacks: WebRtcCallbacks) {
    this.mySeat = mySeat;
    this.sessionId = sessionId;
    this.callbacks = callbacks;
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
    pc: RTCPeerConnection
  ): Promise<void> {
    if (this.makingOfferBySeat.get(remoteSeat)) return;
    if (pc.signalingState !== 'stable') return;

    this.makingOfferBySeat.set(remoteSeat, true);
    try {
      const offer = await pc.createOffer();
      if (pc.signalingState !== 'stable') return;
      await pc.setLocalDescription(offer);
      if (pc.localDescription) {
        this.callbacks.onSendSignal(
          remoteSeat,
          'offer',
          JSON.stringify(pc.localDescription)
        );
      }
    } catch {
      // Renegotiation will retry if needed
    } finally {
      this.makingOfferBySeat.set(remoteSeat, false);
    }
  }

  private createPeerConnection(
    remoteSeat: MemberId,
    remoteSessionId: string
  ): RTCPeerConnection {
    this.closePeer(remoteSeat);

    const pc = new RTCPeerConnection({
      iceServers: RTC_ICE_SERVERS,
      iceCandidatePoolSize: 4,
      bundlePolicy: 'max-bundle',
      rtcpMuxPolicy: 'require',
    });

    this.peers.set(remoteSeat, pc);
    this.peerSessions.set(remoteSeat, remoteSessionId);

    const bucketStream = new MediaStream();
    this.remoteStreams.set(remoteSeat, bucketStream);

    if (this.localStream) {
      for (const track of this.localStream.getTracks()) {
        pc.addTrack(track, this.localStream);
      }
    }

    pc.onnegotiationneeded = () => {
      // Only trigger automatic renegotiation when already connected/established,
      // or if we are the deterministic initiator.
      if (pc.currentRemoteDescription || this.mySeat < remoteSeat) {
        void this.renegotiatePeer(remoteSeat, pc);
      }
    };

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        this.callbacks.onSendSignal(
          remoteSeat,
          'ice',
          JSON.stringify(event.candidate.toJSON())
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
        // Clone MediaStream container reference so React effects always rebind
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
      if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
        this.callbacks.onRemoteStream(remoteSeat, null);
      }
    };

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
        const pc = this.createPeerConnection(remote.id, remote.sessionId);
        // Deterministic initiator: lexicographically smaller seatId creates initial offer
        if (this.mySeat < remote.id) {
          await this.renegotiatePeer(remote.id, pc);
        }
      }
    }
  }

  public async handleSignals(signals: CallSignal[]): Promise<void> {
    const sorted = [...signals].sort((a, b) => a.createdAtMs - b.createdAtMs);
    const now = Date.now();

    for (const sig of sorted) {
      if (sig.toSeat !== this.mySeat) continue;
      if (this.processedSignalIds.has(sig.id)) continue;
      this.processedSignalIds.add(sig.id);

      // Drop leftover signals older than 60s so they never corrupt fresh calls on iOS
      if (sig.createdAtMs > 0 && now - sig.createdAtMs > STALE_SIGNAL_MS) {
        this.callbacks.onConsumeSignal(sig.id);
        continue;
      }

      try {
        if (sig.kind === 'bye') {
          this.closePeer(sig.fromSeat);
          this.callbacks.onConsumeSignal(sig.id);
          continue;
        }

        if (sig.kind === 'offer') {
          const desc = JSON.parse(sig.payload) as RTCSessionDescriptionInit;
          let pc = this.peers.get(sig.fromSeat);
          if (!pc || this.peerSessions.get(sig.fromSeat) !== sig.callSessionId) {
            pc = this.createPeerConnection(sig.fromSeat, sig.callSessionId);
          }

          // Polite-peer glare resolution (critical when both sides toggle camera)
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
          await this.flushPendingIce(sig.fromSeat, pc);
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          if (pc.localDescription) {
            this.callbacks.onSendSignal(
              sig.fromSeat,
              'answer',
              JSON.stringify(pc.localDescription)
            );
          }
        } else if (sig.kind === 'answer') {
          const desc = JSON.parse(sig.payload) as RTCSessionDescriptionInit;
          const pc = this.peers.get(sig.fromSeat);
          if (pc && pc.signalingState === 'have-local-offer') {
            await pc.setRemoteDescription(new RTCSessionDescription(desc));
            await this.flushPendingIce(sig.fromSeat, pc);
          }
        } else if (sig.kind === 'ice') {
          const cand = JSON.parse(sig.payload) as RTCIceCandidateInit;
          const pc = this.peers.get(sig.fromSeat);
          if (pc && pc.remoteDescription) {
            await pc.addIceCandidate(new RTCIceCandidate(cand));
          } else {
            const list = this.pendingIceBySeat.get(sig.fromSeat) ?? [];
            list.push(cand);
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

  private async flushPendingIce(seat: MemberId, pc: RTCPeerConnection): Promise<void> {
    const pending = this.pendingIceBySeat.get(seat);
    if (!pending || pending.length === 0) return;
    this.pendingIceBySeat.delete(seat);
    for (const c of pending) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(c));
      } catch {
        // ignore stale ICE candidate
      }
    }
  }

  public closePeer(seat: MemberId): void {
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
    this.pendingIceBySeat.delete(seat);
    this.callbacks.onRemoteStream(seat, null);
    this.callbacks.onPeerConnectionState(seat, 'closed');
  }

  public destroy(notifySeats: MemberId[] = []): void {
    for (const seat of notifySeats) {
      if (seat !== this.mySeat) {
        this.callbacks.onSendSignal(seat, 'bye', this.sessionId);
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
