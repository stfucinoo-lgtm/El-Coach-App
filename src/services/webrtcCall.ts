import type { CallPeer, CallSignal, MemberId } from '../types/club';

export const RTC_ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun2.l.google.com:19302' },
];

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
    for (const pc of this.peers.values()) {
      const senders = pc.getSenders();
      for (const track of stream.getTracks()) {
        const existing = senders.find((s) => s.track?.kind === track.kind);
        if (existing) {
          void existing.replaceTrack(track);
        } else {
          pc.addTrack(track, stream);
        }
      }
    }
  }

  private createPeerConnection(remoteSeat: MemberId, remoteSessionId: string): RTCPeerConnection {
    this.closePeer(remoteSeat);
    const pc = new RTCPeerConnection({ iceServers: RTC_ICE_SERVERS });
    this.peers.set(remoteSeat, pc);
    this.peerSessions.set(remoteSeat, remoteSessionId);

    if (this.localStream) {
      for (const track of this.localStream.getTracks()) {
        pc.addTrack(track, this.localStream);
      }
    }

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
      const stream = event.streams[0];
      if (stream) {
        this.callbacks.onRemoteStream(remoteSeat, stream);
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
        // Deterministic initiator: lexicographically smaller seatId creates offer
        if (this.mySeat < remote.id) {
          try {
            const offer = await pc.createOffer();
            await pc.setLocalDescription(offer);
            if (pc.localDescription) {
              this.callbacks.onSendSignal(
                remote.id,
                'offer',
                JSON.stringify(pc.localDescription)
              );
            }
          } catch {
            // Peer will retry on renegotiation
          }
        }
      }
    }
  }

  public async handleSignals(signals: CallSignal[]): Promise<void> {
    for (const sig of signals) {
      if (sig.toSeat !== this.mySeat) continue;
      if (this.processedSignalIds.has(sig.id)) continue;
      this.processedSignalIds.add(sig.id);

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
      pc.onicecandidate = null;
      pc.ontrack = null;
      pc.onconnectionstatechange = null;
      pc.close();
      this.peers.delete(seat);
    }
    this.peerSessions.delete(seat);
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
  const ctx = new AudioCtx();
  const source = ctx.createMediaStreamSource(stream);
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

  return () => {
    closed = true;
    window.cancelAnimationFrame(rafId);
    try {
      source.disconnect();
      void ctx.close();
    } catch {
      // ignore close errors
    }
  };
}
