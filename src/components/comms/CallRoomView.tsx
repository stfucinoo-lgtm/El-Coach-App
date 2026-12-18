import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  RefreshCw,
  Shield,
  Users,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { PRESENCE_META } from '../../data/seedData';
import type { CallPeer, Member, MemberId } from '../../types/club';
import { MemberAvatar } from '../common/MemberAvatar';
import {
  ParticipantTile,
  RoundIconButton,
  StatusRing,
} from '../ui/CommsPrimitives';

function formatCallDuration(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return hrs > 0 ? `${hrs}:${pad(mins)}:${pad(secs)}` : `${pad(mins)}:${pad(secs)}`;
}

function LocalVideoPreview({
  stream,
  className = '',
}: {
  stream: MediaStream | null;
  className?: string;
}) {
  const ref = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (el && stream) {
      el.srcObject = stream;
      void el.play().catch(() => undefined);
    }
  }, [stream]);

  return (
    <video
      ref={ref}
      autoPlay
      muted
      playsInline
      aria-label="معاينة الكاميرا المحلية"
      className={`w-full h-full object-cover bg-[var(--call-stage)] -scale-x-100 ${className}`}
    />
  );
}

function RemoteVideoSurface({
  stream,
  memberName,
}: {
  stream: MediaStream;
  memberName: string;
}) {
  const ref = useRef<HTMLVideoElement | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (el) {
      el.srcObject = stream;
      void el.play().catch(() => undefined);
    }
  }, [stream]);

  return (
    <video
      ref={ref}
      autoPlay
      playsInline
      muted
      aria-label={`بث فيديو ${memberName}`}
      className="w-full h-full object-cover bg-[var(--call-stage)]"
    />
  );
}

function RemoteAudioSink({
  stream,
  muted,
  resumeTick,
  onAudioBlocked,
}: {
  stream: MediaStream;
  muted: boolean;
  resumeTick: number;
  onAudioBlocked: () => void;
}) {
  const ref = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.srcObject = stream;
    el.muted = muted;
    if (!muted) {
      void el.play().catch((err) => {
        if (
          err &&
          typeof err === 'object' &&
          'name' in err &&
          err.name === 'NotAllowedError'
        ) {
          onAudioBlocked();
        }
      });
    }
  }, [stream, muted, resumeTick, onAudioBlocked]);

  return <audio ref={ref} autoPlay playsInline muted={muted} className="hidden" />;
}

export interface CallRoomViewProps {
  members: Member[];
  activeMember: Member;
  onlineByMember: Record<MemberId, boolean>;
  callPeers: CallPeer[];
  inCall: boolean;
  callMode: 'audio' | 'video';
  micMuted: boolean;
  camOff: boolean;
  speakerOn: boolean;
  audioBlocked: boolean;
  audioResumeTick: number;
  localStream: MediaStream | null;
  callError: string | null;
  micLevel: number;
  remoteStreams: Partial<Record<MemberId, MediaStream>>;
  peerConnStates: Partial<Record<MemberId, RTCPeerConnectionState>>;
  onStartCall: (mode: 'audio' | 'video') => void;
  onHangUp: () => void;
  onToggleMic: () => void;
  onToggleCamera: () => void;
  onToggleSpeaker: () => void;
  onReconnectPeer: (memberId: MemberId) => void;
  onMarkAudioBlocked: () => void;
  onResumeAudio: () => void;
  onClearError: () => void;
  onMinimize: () => void;
}

export function CallRoomView({
  members,
  activeMember,
  onlineByMember,
  callPeers,
  inCall,
  callMode,
  micMuted,
  camOff,
  speakerOn,
  audioBlocked,
  audioResumeTick,
  localStream,
  callError,
  micLevel,
  remoteStreams,
  peerConnStates,
  onStartCall,
  onHangUp,
  onToggleMic,
  onToggleCamera,
  onToggleSpeaker,
  onReconnectPeer,
  onMarkAudioBlocked,
  onResumeAudio,
  onClearError,
  onMinimize,
}: CallRoomViewProps) {
  const [pinnedId, setPinnedId] = useState<MemberId | null>(null);
  const [callSeconds, setCallSeconds] = useState(0);
  const [lastCallSummary, setLastCallSummary] = useState<{
    durationSec: number;
    mode: 'audio' | 'video';
  } | null>(null);
  const [dismissedIncomingKey, setDismissedIncomingKey] = useState<string | null>(null);

  // Draggable self-view PiP state (for 1:1 full-screen remote video layout)
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [pipOffset, setPipOffset] = useState<{ x: number; y: number }>({ x: 16, y: 16 });
  const dragStateRef = useRef<{
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

  const prevInCallRef = useRef(inCall);
  const lastModeRef = useRef(callMode);
  const lastSecondsRef = useRef(0);

  // Pure UI call timer + "Call ended" summary
  useEffect(() => {
    if (inCall) {
      setLastCallSummary(null);
      setCallSeconds(0);
      lastSecondsRef.current = 0;
      const startedAt = Date.now();
      const id = window.setInterval(() => {
        const elapsed = Math.floor((Date.now() - startedAt) / 1000);
        lastSecondsRef.current = elapsed;
        setCallSeconds(elapsed);
      }, 1000);
      prevInCallRef.current = true;
      lastModeRef.current = callMode;
      return () => window.clearInterval(id);
    }

    if (prevInCallRef.current) {
      setLastCallSummary({
        durationSec: lastSecondsRef.current,
        mode: lastModeRef.current,
      });
      setPinnedId(null);
      prevInCallRef.current = false;
    }
  }, [inCall, callMode]);

  const otherMembers = useMemo(
    () => members.filter((m) => m.id !== activeMember.id),
    [members, activeMember.id]
  );

  const activeRemotePeers = useMemo(
    () => callPeers.filter((p) => p.active && p.id !== activeMember.id),
    [callPeers, activeMember.id]
  );

  const otherOnlineCount = otherMembers.filter((m) => onlineByMember[m.id]).length;
  const canPlaceCall = otherOnlineCount > 0 || activeRemotePeers.length > 0;

  // Incoming call detection (pure UI overlay over existing active WebRTC peer presence)
  const incomingPeer = activeRemotePeers[0];
  const incomingKey = incomingPeer ? `${incomingPeer.id}_${incomingPeer.sessionId}` : null;
  const incomingCaller = incomingPeer
    ? members.find((m) => m.id === incomingPeer.id)
    : undefined;
  const showIncomingOverlay = Boolean(
    !inCall && incomingPeer && incomingCaller && dismissedIncomingKey !== incomingKey
  );

  // Build participant view models when inside call
  const participants = useMemo(() => {
    return members
      .filter((m) => {
        if (m.id === activeMember.id) return inCall;
        return Boolean(
          callPeers.find((p) => p.id === m.id && p.active) || remoteStreams[m.id]
        );
      })
      .map((m) => {
        const isMe = m.id === activeMember.id;
        const cloudPeer = callPeers.find((p) => p.id === m.id && p.active);
        const stream = isMe ? localStream : remoteStreams[m.id] ?? null;
        const connState = isMe ? 'connected' : peerConnStates[m.id];
        const hasLiveVideo = Boolean(
          stream
            ?.getVideoTracks()
            .some((t) => t.enabled && t.readyState === 'live')
        );
        const cameraOff = isMe
          ? camOff || !localStream
          : !(stream && (cloudPeer?.camOn || hasLiveVideo));
        const muted = isMe ? micMuted : Boolean(cloudPeer?.micMuted);
        const speaking = isMe
          ? !micMuted && micLevel > 14
          : connState === 'connected' && !cloudPeer?.micMuted;

        return {
          member: m,
          isMe,
          stream,
          connState,
          cameraOff,
          muted,
          speaking,
          cloudPeer,
        };
      });
  }, [
    members,
    activeMember.id,
    inCall,
    callPeers,
    remoteStreams,
    localStream,
    peerConnStates,
    camOff,
    micMuted,
    micLevel,
  ]);

  const remoteParticipants = participants.filter((p) => !p.isMe);
  const selfParticipant = participants.find((p) => p.isMe);
  const hasAnyVideo = participants.some((p) => !p.cameraOff && p.stream);
  const isVoiceOnlyMode = callMode === 'audio' && !hasAnyVideo;

  // Overall connection quality label
  const connectionBanner = useMemo(() => {
    if (!inCall) return null;
    if (remoteParticipants.length === 0) {
      return {
        label: 'جاري الاتصال بالثلاثي...',
        tone: 'calling' as const,
      };
    }
    const states = remoteParticipants.map((p) => p.connState);
    if (states.some((s) => s === 'failed' || s === 'disconnected')) {
      return {
        label: 'جاري إعادة الاتصال...',
        tone: 'reconnecting' as const,
      };
    }
    if (states.some((s) => s === 'connecting' || s === 'new' || !s)) {
      return {
        label: 'جاري الربط...',
        tone: 'connecting' as const,
      };
    }
    return {
      label: 'اتصال ممتاز',
      tone: 'connected' as const,
    };
  }, [inCall, remoteParticipants]);

  const handlePiPPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    dragStateRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: pipOffset.x,
      origY: pipOffset.y,
    };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePiPPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    const stage = stageRef.current;
    if (!drag || !stage) return;
    const rect = stage.getBoundingClientRect();
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    const nextX = Math.max(12, Math.min(rect.width - 124, drag.origX - dx));
    const nextY = Math.max(12, Math.min(rect.height - 168, drag.origY + dy));
    setPipOffset({ x: nextX, y: nextY });
  };

  const handlePiPPointerUp = () => {
    dragStateRef.current = null;
  };

  /* ------------------------------------------------------------------------ */
  /* C) Full-Screen Incoming Call Overlay                                     */
  /* ------------------------------------------------------------------------ */
  if (showIncomingOverlay && incomingCaller && incomingPeer) {
    const callerMode: 'audio' | 'video' = incomingPeer.mode;
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`مكالمة واردة من ${incomingCaller.name}`}
        className="fixed inset-0 z-50 flex flex-col items-center justify-between px-6 pt-[max(3rem,env(safe-area-inset-top))] pb-[max(2.75rem,env(safe-area-inset-bottom))] text-white"
        style={{
          background:
            'radial-gradient(ellipse 90% 60% at 50% 25%, rgba(16, 185, 129, 0.28) 0%, transparent 72%), var(--call-stage)',
        }}
      >
        <div className="inline-flex items-center gap-2 rounded-full bg-white/10 backdrop-blur-md px-3.5 py-1.5 text-xs font-semibold text-white/90">
          <Shield className="w-3.5 h-3.5 text-[var(--accent-primary)]" strokeWidth={1.9} />
          <span>مكالمة مشفرة</span>
        </div>

        <div className="flex flex-col items-center text-center gap-5">
          <div className="relative flex items-center justify-center">
            <span
              aria-hidden="true"
              className="absolute inset-[-18px] rounded-full border-2 border-[var(--accent-primary)]/45 animate-call-breathe"
            />
            <span
              aria-hidden="true"
              className="absolute inset-[-36px] rounded-full border border-[var(--accent-primary)]/25 animate-call-breathe"
              style={{ animationDelay: '0.45s' }}
            />
            <StatusRing online speaking size="xl">
              <MemberAvatar
                name={incomingCaller.name}
                avatarUrl={incomingCaller.avatarUrl}
                accentColor={incomingCaller.accentColor}
                size="xl"
                rounded="full"
              />
            </StatusRing>
          </div>

          <div className="space-y-1.5">
            <h2 className="text-[28px] font-bold font-display leading-[1.3]">
              {incomingCaller.name}
            </h2>
            <p className="text-base text-white/80">
              يتصل بك الآن · {callerMode === 'video' ? 'مكالمة مرئية' : 'مكالمة صوتية'}
            </p>
          </div>
        </div>

        <div className="flex items-center justify-center gap-12">
          <RoundIconButton
            icon={PhoneOff}
            label="رفض"
            variant="danger"
            size="xl"
            showLabel
            onClick={() => setDismissedIncomingKey(incomingKey)}
          />
          <RoundIconButton
            icon={callerMode === 'video' ? Video : Phone}
            label="قبول"
            variant="primary"
            size="xl"
            showLabel
            onClick={() => onStartCall(callerMode)}
          />
        </div>
      </div>
    );
  }

  /* ------------------------------------------------------------------------ */
  /* B) Full-Screen In-Call Stage (hides bottom nav while active)             */
  /* ------------------------------------------------------------------------ */
  if (inCall) {
    const pinnedParticipant = pinnedId
      ? participants.find((p) => p.member.id === pinnedId)
      : undefined;

    const renderTileContent = (
      p: (typeof participants)[number],
      compact = false,
      className = ''
    ) => {
      const isPinned = pinnedId === p.member.id;
      const showReconnect = Boolean(!p.isMe && p.cloudPeer && p.connState !== 'connected');
      return (
        <ParticipantTile
          key={p.member.id}
          name={p.isMe ? `${p.member.name.split(' ')[0]} (أنت)` : p.member.name.split(' ')[0]}
          subtitle={
            p.isMe
              ? p.muted
                ? 'الميكروفون مكتوم'
                : 'صوتك متصل'
              : p.connState === 'connected'
                ? p.muted
                  ? 'مكتوم'
                  : 'متصل بالبث المباشر'
                : p.connState === 'disconnected'
                  ? 'إعادة الاتصال...'
                  : p.connState === 'failed'
                    ? 'انقطع الربط'
                    : 'جاري الربط...'
          }
          avatarUrl={p.member.avatarUrl}
          accentColor={p.member.accentColor}
          muted={p.muted}
          speaking={p.speaking}
          cameraOff={p.cameraOff}
          pinned={isPinned}
          compact={compact}
          className={className}
          ariaLabel={
            isPinned
              ? `إلغاء تثبيت ${p.member.name}`
              : `تثبيت ${p.member.name} في الواجهة`
          }
          onClick={
            participants.length >= 2
              ? () => setPinnedId((prev) => (prev === p.member.id ? null : p.member.id))
              : undefined
          }
          videoContent={
            !p.cameraOff && p.stream ? (
              p.isMe ? (
                <LocalVideoPreview stream={p.stream} />
              ) : (
                <RemoteVideoSurface stream={p.stream} memberName={p.member.name} />
              )
            ) : undefined
          }
          statusBadge={
            showReconnect ? (
              <span
                role="button"
                tabIndex={0}
                onClick={(e) => {
                  e.stopPropagation();
                  onReconnectPeer(p.member.id);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    e.stopPropagation();
                    onReconnectPeer(p.member.id);
                  }
                }}
                className="pointer-events-auto inline-flex items-center gap-1 rounded-full bg-black/65 hover:bg-black/85 backdrop-blur-md px-2.5 py-1 text-[11px] font-semibold text-white"
              >
                <RefreshCw className="w-3 h-3" strokeWidth={2} />
                <span>إعادة ربط</span>
              </span>
            ) : undefined
          }
        />
      );
    };

    const showOneToOnePiP =
      !isVoiceOnlyMode &&
      !pinnedParticipant &&
      remoteParticipants.length === 1 &&
      Boolean(selfParticipant);

    return (
      <div
        role="region"
        aria-label={`مكالمة ${callMode === 'video' ? 'مرئية' : 'صوتية'} نشطة`}
        className="fixed inset-0 z-50 flex flex-col bg-[var(--call-stage)] text-white overflow-hidden"
        style={{
          background:
            'radial-gradient(ellipse 95% 48% at 50% -10%, rgba(16, 185, 129, 0.18) 0%, transparent 70%), var(--call-stage)',
        }}
      >
        {/* Persistent hidden audio sinks so remote audio never drops on layout swap */}
        {members.map((m) => {
          const stream = m.id !== activeMember.id ? remoteStreams[m.id] : undefined;
          if (!stream) return null;
          return (
            <RemoteAudioSink
              key={`audio_${m.id}`}
              stream={stream}
              muted={!speakerOn}
              resumeTick={audioResumeTick}
              onAudioBlocked={onMarkAudioBlocked}
            />
          );
        })}

        {/* Top Bar: Minimize + Timer + Encryption/Quality + Participants Count Chip */}
        <header className="relative z-20 shrink-0 pt-[max(0.75rem,env(safe-area-inset-top))] pb-2.5 px-3.5 sm:px-5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <RoundIconButton
              icon={ArrowRight}
              label="تصغير المكالمة"
              variant="default"
              size="sm"
              onClick={onMinimize}
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-sm sm:text-base font-bold font-display truncate">
                  غرفة الثلاثي
                </span>
                <span className="font-mono-nums tabular-nums text-xs sm:text-sm font-semibold text-[var(--success)]">
                  {formatCallDuration(callSeconds)}
                </span>
              </div>
              <div className="flex items-center gap-1.5 text-[11px] text-white/75 truncate">
                <Shield className="w-3 h-3 text-[var(--accent-primary)] shrink-0" strokeWidth={2} />
                {connectionBanner?.tone === 'reconnecting' ? (
                  <WifiOff className="w-3 h-3 text-[var(--warning)] shrink-0" strokeWidth={2} />
                ) : (
                  <Wifi className="w-3 h-3 text-[var(--success)] shrink-0" strokeWidth={2} />
                )}
                <span className="truncate">{connectionBanner?.label ?? 'مشفر'}</span>
              </div>
            </div>
          </div>

          <div
            aria-label={`عدد المشاركين: ${participants.length}`}
            className="inline-flex items-center gap-1.5 rounded-full bg-white/10 backdrop-blur-md border border-white/15 px-3 min-h-[36px] text-xs font-bold tabular-nums shrink-0"
          >
            <Users className="w-3.5 h-3.5 text-[var(--accent-primary)]" strokeWidth={2} />
            <span>{participants.length}</span>
          </div>
        </header>

        {/* Alerts inside active call */}
        {(callError || audioBlocked) && (
          <div className="relative z-20 shrink-0 px-3.5 sm:px-5 pb-2 space-y-2">
            {callError && (
              <div
                role="alert"
                className="flex items-center justify-between gap-2 rounded-[14px] bg-[var(--danger-soft)] border border-[var(--danger-border)] px-3.5 py-2 text-xs text-white"
              >
                <span className="flex items-center gap-2 min-w-0">
                  <AlertCircle className="w-4 h-4 text-[var(--danger)] shrink-0" />
                  <span className="truncate">{callError}</span>
                </span>
                <button
                  type="button"
                  onClick={onClearError}
                  aria-label="إغلاق تنبيه المكالمة"
                  className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-white/10 shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {audioBlocked && (
              <div className="rounded-[14px] bg-[var(--accent-primary-soft)] border border-[var(--accent-primary-border)] px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-white">
                  المتصفح حجب تشغيل الصوت التلقائي
                </span>
                <button
                  type="button"
                  onClick={onResumeAudio}
                  className="min-h-[36px] px-3.5 rounded-full bg-[var(--accent-primary)] text-[var(--accent-ink)] text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <Volume2 className="w-4 h-4" />
                  <span>تفعيل الصوت</span>
                </button>
              </div>
            )}
          </div>
        )}

        {/* Adaptive Main Stage */}
        <div
          ref={stageRef}
          className="relative flex-1 min-h-0 px-2.5 sm:px-4 pb-2 flex flex-col gap-2 overflow-hidden"
        >
          {/* Voice-Only Mode: Centered Avatars with Animated Speaking Rings */}
          {isVoiceOnlyMode ? (
            <div className="flex-1 flex flex-col items-center justify-center gap-8 px-4">
              {participants.length === 1 && selfParticipant ? (
                <div className="flex flex-col items-center text-center gap-5">
                  <div className="relative flex items-center justify-center">
                    <span
                      aria-hidden="true"
                      className="absolute inset-[-18px] rounded-full border border-[var(--accent-primary)]/40 animate-call-breathe"
                    />
                    <StatusRing speaking={selfParticipant.speaking} online size="xl">
                      <MemberAvatar
                        name={selfParticipant.member.name}
                        avatarUrl={selfParticipant.member.avatarUrl}
                        accentColor={selfParticipant.member.accentColor}
                        size="xl"
                        rounded="full"
                      />
                    </StatusRing>
                  </div>
                  <div className="space-y-1">
                    <div className="text-xl font-bold font-display">
                      جاري الاتصال بالثلاثي...
                    </div>
                    <p className="text-sm text-white/70">
                      بانتظار انضمام ياسين أو ياسر أو سيفو
                    </p>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-center gap-6 sm:gap-10">
                  {participants.map((p) => (
                    <div
                      key={p.member.id}
                      className="flex flex-col items-center gap-3 text-center"
                    >
                      <StatusRing speaking={p.speaking} online={!p.muted} size="xl">
                        <MemberAvatar
                          name={p.member.name}
                          avatarUrl={p.member.avatarUrl}
                          accentColor={p.member.accentColor}
                          size="xl"
                          rounded="full"
                        />
                      </StatusRing>
                      <div className="space-y-0.5">
                        <div className="text-base font-bold text-white flex items-center justify-center gap-1.5">
                          <span>
                            {p.isMe
                              ? `${p.member.name.split(' ')[0]} (أنت)`
                              : p.member.name.split(' ')[0]}
                          </span>
                          {p.muted && (
                            <MicOff className="w-3.5 h-3.5 text-[var(--danger)]" strokeWidth={2.2} />
                          )}
                        </div>
                        <div className="text-xs text-white/65">
                          {p.isMe
                            ? p.muted
                              ? 'مكتوم'
                              : 'يتحدث'
                            : p.connState === 'connected'
                              ? p.muted
                                ? 'مكتوم'
                                : 'متصل'
                              : 'جاري الربط...'}
                        </div>
                      </div>
                      {!p.isMe && p.cloudPeer && p.connState !== 'connected' && (
                        <button
                          type="button"
                          onClick={() => onReconnectPeer(p.member.id)}
                          className="min-h-[34px] px-3 rounded-full bg-white/10 hover:bg-white/20 text-xs font-semibold inline-flex items-center gap-1"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          <span>إعادة ربط</span>
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : pinnedParticipant ? (
            /* Pinned Speaker Layout: Large Top Tile + Small Thumbnail Strip at Bottom (Ref layout 2) */
            <>
              <div className="flex-1 min-h-0">
                {renderTileContent(pinnedParticipant, false, 'h-full w-full')}
              </div>
              {participants.length > 1 && (
                <div className="shrink-0 h-[108px] sm:h-[124px] flex items-stretch gap-2 overflow-x-auto no-scrollbar">
                  {participants
                    .filter((p) => p.member.id !== pinnedParticipant.member.id)
                    .map((p) => (
                      <div key={p.member.id} className="w-[100px] sm:w-[132px] shrink-0 h-full">
                        {renderTileContent(p, true, 'h-full w-full')}
                      </div>
                    ))}
                </div>
              )}
            </>
          ) : showOneToOnePiP && remoteParticipants[0] && selfParticipant ? (
            /* 1:1 Remote Full-Screen + Draggable Self-View PiP */
            <div className="relative flex-1 min-h-0">
              {renderTileContent(remoteParticipants[0], false, 'h-full w-full')}
              <div
                onPointerDown={handlePiPPointerDown}
                onPointerMove={handlePiPPointerMove}
                onPointerUp={handlePiPPointerUp}
                onPointerCancel={handlePiPPointerUp}
                style={{ insetInlineStart: `${pipOffset.x}px`, top: `${pipOffset.y}px` }}
                className="absolute z-20 w-[108px] sm:w-[132px] h-[148px] sm:h-[176px] touch-none cursor-grab active:cursor-grabbing shadow-2xl rounded-[20px]"
              >
                {renderTileContent(selfParticipant, true, 'h-full w-full')}
              </div>
            </div>
          ) : (
            /* Adaptive Grid (2x2 / 3-participant clean 20px tiles with 8px gaps like Ref layout 1) */
            <div
              className={`flex-1 min-h-0 grid gap-2 ${
                participants.length === 1
                  ? 'grid-cols-1'
                  : participants.length === 2
                    ? 'grid-cols-1 sm:grid-cols-2'
                    : 'grid-cols-2 grid-rows-2'
              }`}
            >
              {participants.map((p, idx) =>
                renderTileContent(
                  p,
                  false,
                  participants.length === 3 && idx === 0
                    ? 'col-span-2 h-full w-full'
                    : 'h-full w-full'
                )
              )}
            </div>
          )}
        </div>

        {/* Bottom Control Bar: Round 56px Buttons + Distinct Red End-Call Button */}
        <footer className="relative z-20 shrink-0 px-4 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] flex items-center justify-center gap-3.5 sm:gap-5 bg-gradient-to-t from-[var(--call-stage)] via-[var(--call-stage)]/90 to-transparent">
          <RoundIconButton
            icon={speakerOn ? Volume2 : VolumeX}
            label={speakerOn ? 'السماعة' : 'صامت'}
            variant={speakerOn ? 'active' : 'default'}
            size="md"
            active={speakerOn}
            onClick={onToggleSpeaker}
          />
          <RoundIconButton
            icon={camOff ? VideoOff : Video}
            label={camOff ? 'تشغيل الكاميرا' : 'إيقاف الكاميرا'}
            variant={camOff ? 'default' : 'active'}
            size="md"
            active={!camOff}
            onClick={() => void onToggleCamera()}
          />
          <RoundIconButton
            icon={micMuted ? MicOff : Mic}
            label={micMuted ? 'إلغاء الكتم' : 'كتم الميكروفون'}
            variant={micMuted ? 'off' : 'default'}
            size="md"
            active={micMuted}
            onClick={onToggleMic}
          />
          <RoundIconButton
            icon={PhoneOff}
            label="إنهاء المكالمة"
            variant="danger"
            size="lg"
            onClick={() => void onHangUp()}
          />
        </footer>
      </div>
    );
  }

  /* ------------------------------------------------------------------------ */
  /* A) Compact Call Lobby (3 slim rows + clear Video primary / Voice second) */
  /* ------------------------------------------------------------------------ */
  return (
    <section className="space-y-5 max-w-2xl mx-auto">
      {/* Lobby Header + Encrypted WebRTC Shield Chip */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <h2 className="text-[22px] sm:text-[26px] font-bold font-display text-[var(--text-primary)] leading-[1.3]">
            غرفة الاتصال
          </h2>
          <p className="text-sm text-[var(--text-muted)]">
            مكالمات صوتية ومرئية مباشرة بين الثلاثي
          </p>
        </div>

        <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-primary-soft)] text-[var(--accent-primary)] px-3 py-1.5 text-xs font-semibold shrink-0">
          <Shield className="w-3.5 h-3.5" strokeWidth={2} />
          <span>WebRTC مشفر</span>
        </span>
      </div>

      {/* Call Ended Summary Strip */}
      {lastCallSummary && (
        <div className="rounded-[16px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="text-sm font-bold text-[var(--text-primary)]">
              انتهت المكالمة
            </div>
            <div className="text-xs text-[var(--text-muted)] font-mono-nums tabular-nums">
              {lastCallSummary.mode === 'video' ? 'مكالمة مرئية' : 'مكالمة صوتية'} · المدة{' '}
              {formatCallDuration(lastCallSummary.durationSec)}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onStartCall(lastCallSummary.mode)}
              className="min-h-[40px] px-4 rounded-full bg-[var(--accent-primary-soft)] text-[var(--accent-primary)] text-xs font-bold transition-transform active:scale-[0.97]"
            >
              إعادة الاتصال
            </button>
            <button
              type="button"
              onClick={() => setLastCallSummary(null)}
              aria-label="إغلاق ملخص المكالمة"
              className="w-10 h-10 rounded-full hover:bg-[var(--bg-hover)] text-[var(--text-muted)] flex items-center justify-center"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {callError && (
        <div
          role="alert"
          className="flex items-center justify-between gap-2 rounded-[16px] bg-[var(--danger-soft)] border border-[var(--danger-border)] px-4 py-3 text-xs text-[var(--danger)]"
        >
          <span className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{callError}</span>
          </span>
          <button
            type="button"
            onClick={onClearError}
            aria-label="إغلاق تنبيه المكالمة"
            className="w-9 h-9 rounded-full flex items-center justify-center hover:bg-black/10 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Active Call waiting banner if another peer is already in room */}
      {activeRemotePeers.length > 0 && (
        <div className="rounded-[16px] bg-[var(--accent-primary-soft)] border border-[var(--accent-primary-border)] px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="text-sm font-bold text-[var(--text-primary)]">
              مكالمة نشطة الآن ({activeRemotePeers.length})
            </div>
            <p className="text-xs text-[var(--text-secondary)]">
              {activeRemotePeers
                .map((p) => members.find((m) => m.id === p.id)?.name.split(' ')[0])
                .filter(Boolean)
                .join('، ')}{' '}
              في انتظارك داخل الغرفة
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              onStartCall(activeRemotePeers.some((p) => p.camOn) ? 'video' : 'audio')
            }
            className="min-h-[44px] px-5 rounded-full btn-cta-emerald text-sm font-bold inline-flex items-center gap-2 transition-transform active:scale-[0.97]"
          >
            <Phone className="w-4 h-4" strokeWidth={2} />
            <span>انضمام الآن</span>
          </button>
        </div>
      )}

      {/* 3 Compact Slim Member Rows (No tall cards; offline dimmed) */}
      <div className="rounded-[20px] bg-[var(--bg-surface)] divide-y divide-[var(--border-subtle)] overflow-hidden">
        {members.map((m) => {
          const isMe = m.id === activeMember.id;
          const isOnline = onlineByMember[m.id];
          const inRoom = callPeers.some((p) => p.id === m.id && p.active);

          return (
            <div
              key={m.id}
              className={`px-4 py-3.5 flex items-center justify-between gap-3 transition-opacity ${
                !isMe && !isOnline && !inRoom ? 'opacity-55' : 'opacity-100'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <StatusRing online={isOnline || inRoom} speaking={inRoom} size="sm">
                  <MemberAvatar
                    name={m.name}
                    avatarUrl={m.avatarUrl}
                    accentColor={m.accentColor}
                    size="md"
                    rounded="full"
                  />
                </StatusRing>

                <div className="min-w-0">
                  <div className="text-sm sm:text-base font-bold text-[var(--text-primary)] truncate">
                    {m.name}
                    {isMe ? ' (أنت)' : ''}
                  </div>
                  <div
                    className={`text-xs truncate ${
                      inRoom
                        ? 'text-[var(--accent-primary)] font-semibold'
                        : isOnline
                          ? 'text-[var(--success)]'
                          : 'text-[var(--text-muted)]'
                    }`}
                  >
                    {inRoom
                      ? 'متواجد داخل المكالمة الآن'
                      : isOnline
                        ? `متصل الآن · ${PRESENCE_META[m.presence].label}`
                        : 'غير متصل'}
                  </div>
                </div>
              </div>

              {m.deviceLabel && (
                <span className="text-xs text-[var(--text-faint)] hidden sm:inline shrink-0">
                  {m.deviceLabel}
                </span>
              )}
            </div>
          );
        })}
      </div>

      {/* Primary Video Call + Secondary Voice Call Actions */}
      <div className="space-y-2.5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <button
            type="button"
            disabled={!canPlaceCall}
            onClick={() => onStartCall('video')}
            className="min-h-[52px] px-6 rounded-full btn-cta-emerald text-sm font-bold flex items-center justify-center gap-2 transition-all duration-150 ease-out active:scale-[0.97] disabled:opacity-45 disabled:pointer-events-none"
          >
            <Video className="w-5 h-5" strokeWidth={2} />
            <span>{activeRemotePeers.length > 0 ? 'انضمام بالفيديو' : 'اتصال مرئي'}</span>
          </button>

          <button
            type="button"
            disabled={!canPlaceCall}
            onClick={() => onStartCall('audio')}
            className="min-h-[52px] px-6 rounded-full btn-surface-pill text-sm font-semibold flex items-center justify-center gap-2 transition-all duration-150 ease-out active:scale-[0.97] disabled:opacity-45 disabled:pointer-events-none"
          >
            <Phone className="w-5 h-5 text-[var(--accent-primary)]" strokeWidth={1.9} />
            <span>{activeRemotePeers.length > 0 ? 'انضمام بالصوت' : 'اتصال صوتي'}</span>
          </button>
        </div>

        {!canPlaceCall && (
          <p className="text-center text-xs text-[var(--text-muted)]">
            لا يوجد عضو آخر متصل حالياً — سيتاح الاتصال فور دخول أحدهم.
          </p>
        )}
      </div>
    </section>
  );
}
