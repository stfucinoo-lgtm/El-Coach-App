import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  BarChart2,
  Camera,
  Check,
  FileText,
  Heart,
  ImagePlus,
  Lock,
  MessageSquare,
  Mic,
  MicOff,
  Pause,
  Phone,
  PhoneOff,
  Play,
  Plus,
  Radio,
  RefreshCw,
  Send,
  Shield,
  Square,
  Trash2,
  Video,
  VideoOff,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { PRESENCE_META } from '../../data/seedData';
import {
  filterActiveStories,
  formatRemainingStoryHours,
} from '../../logic/tacticalRules';
import { sanitizeAudioDataUrl } from '../../services/firestoreSync';
import { useClub } from '../../store/ClubContext';
import type { Member } from '../../types/club';
import { compressPhotoFile } from '../../utils/imageResize';
import { ActionModal } from '../common/ActionModal';
import { ImageLightboxModal } from '../common/ImageLightboxModal';
import { MemberAvatar } from '../common/MemberAvatar';
import { PostFeedCard } from '../common/PostFeedCard';
import { EmptyState, SegmentedControl } from '../ui/StudioPrimitives';

type CommsTab = 'chat' | 'call' | 'instant' | 'posts';

const PRESET_SNAP_IMAGES = [
  {
    label: 'إطلالة السطح الليلية',
    url: '/src/assets/images/instant_rooftop_night_1796428451052.jpg',
  },
  {
    label: 'مكتب جلسة التداول',
    url: '/src/assets/images/instant_trading_desk_1796428453471.jpg',
  },
];

const QUICK_POLL_TEMPLATES = [
  {
    label: 'قهوة الليلة؟',
    question: 'قهوة الليلة؟',
    options: ['أكيد بعد المغرب', 'مؤجلة للغد', 'جلسة أونلاين فقط'],
  },
  {
    label: 'أين نجتمع؟',
    question: 'أين نجتمع اليوم؟',
    options: ['القهوة المعتادة', 'كورنيش وهران', 'وسط المدينة'],
  },
];

const MAX_VOICE_SECONDS = 32;
const PLAYBACK_SPEEDS = [1, 1.5, 2] as const;

const VOICE_AUDIO_CONSTRAINTS: MediaTrackConstraints = {
  echoCancellation: true,
  noiseSuppression: true,
  autoGainControl: true,
  sampleRate: 48_000,
  channelCount: 1,
};

function createCrispVoiceRecorder(
  stream: MediaStream,
  mimeType: string
): MediaRecorder {
  const attempts: MediaRecorderOptions[] = mimeType
    ? [
        { mimeType, audioBitsPerSecond: 128_000 },
        { mimeType, audioBitsPerSecond: 96_000 },
        { mimeType },
      ]
    : [{ audioBitsPerSecond: 128_000 }, { audioBitsPerSecond: 96_000 }, {}];

  for (const opts of attempts) {
    try {
      return new MediaRecorder(stream, opts);
    } catch {
      // Try next supported bitrate/container combination
    }
  }
  return new MediaRecorder(stream);
}

function formatSeconds(sec: number): string {
  const clean = Math.max(0, Math.floor(sec));
  const mins = Math.floor(clean / 60);
  const rem = clean % 60;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

function pickSupportedAudioMime(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
  ];
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return '';
}

function VoiceMessageBubble({
  audioUrl,
  durationSec,
}: {
  audioUrl: string;
  durationSec?: number;
}) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [speedIdx, setSpeedIdx] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [totalDuration, setTotalDuration] = useState(durationSec ?? 0);

  const speed = PLAYBACK_SPEEDS[speedIdx];

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    el.playbackRate = speed;
  }, [speed]);

  const togglePlay = async () => {
    const el = audioRef.current;
    if (!el) return;
    if (playing) {
      el.pause();
      setPlaying(false);
      return;
    }
    try {
      el.playbackRate = speed;
      await el.play();
      setPlaying(true);
    } catch {
      setPlaying(false);
    }
  };

  const cycleSpeed = () => {
    setSpeedIdx((prev) => (prev + 1) % PLAYBACK_SPEEDS.length);
  };

  const progress =
    totalDuration > 0
      ? Math.min(100, Math.round((currentTime / totalDuration) * 100))
      : 0;

  return (
    <div className="bg-[var(--bg-surface)] border border-[var(--border-subtle)] rounded-2xl px-3 py-2 flex items-center gap-2.5 min-w-[215px]">
      <audio
        ref={audioRef}
        src={audioUrl}
        playsInline
        preload="metadata"
        onLoadedMetadata={(e) => {
          const dur = e.currentTarget.duration;
          if (Number.isFinite(dur) && dur > 0) {
            setTotalDuration(Math.round(dur));
          }
        }}
        onTimeUpdate={(e) => {
          setCurrentTime(e.currentTarget.currentTime);
        }}
        onEnded={() => {
          setPlaying(false);
          setCurrentTime(0);
        }}
      />

      <button
        type="button"
        onClick={() => void togglePlay()}
        aria-label={playing ? 'إيقاف المقطع الصوتي' : 'تشغيل المقطع الصوتي'}
        className="w-10 h-10 rounded-xl btn-cta-emerald flex items-center justify-center shrink-0"
      >
        {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
      </button>

      <div className="flex-1 min-w-0 space-y-1">
        <div className="h-1.5 rounded-full bg-[var(--bg-chip)] overflow-hidden">
          <div
            className="h-full bg-[var(--accent-primary)] transition-all"
            style={{ width: `${progress}%` }}
          />
        </div>
        <div className="flex items-center justify-between text-xs font-mono-nums text-[var(--text-muted)]">
          <span>{formatSeconds(playing ? currentTime : totalDuration)}</span>
          <span>صوتية</span>
        </div>
      </div>

      <button
        type="button"
        onClick={cycleSpeed}
        aria-label="تغيير سرعة التشغيل"
        className="min-w-[40px] min-h-[34px] px-2 rounded-lg btn-surface-pill text-xs font-bold font-mono-nums text-[var(--accent-primary)] shrink-0"
      >
        x{speed}
      </button>
    </div>
  );
}

function RemoteStreamAudioVideo({
  stream,
  muted,
  showVideo,
  memberName,
  resumeTick,
  onAudioBlocked,
}: {
  stream: MediaStream;
  muted: boolean;
  showVideo: boolean;
  memberName: string;
  resumeTick: number;
  onAudioBlocked: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    const vEl = videoRef.current;
    if (vEl && showVideo) {
      vEl.srcObject = stream;
      void vEl.play().catch(() => undefined);
    }
    const aEl = audioRef.current;
    if (aEl) {
      aEl.srcObject = stream;
      aEl.muted = muted;
      if (!muted) {
        void aEl.play().catch((err) => {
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
    }
  }, [stream, showVideo, muted, resumeTick, onAudioBlocked]);

  return (
    <>
      <audio ref={audioRef} autoPlay playsInline muted={muted} />
      {showVideo && (
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          aria-label={`بث فيديو ${memberName}`}
          className="w-full h-40 rounded-2xl object-cover bg-slate-950 border border-white/15"
        />
      )}
    </>
  );
}

export function CommsSection() {
  const {
    members,
    activeMember,
    onlineByMember,
    districts,
    messages,
    snaps,
    posts,
    postComments,
    callPeers,
    inCall,
    callMode,
    micMuted,
    camOff,
    speakerOn,
    audioBlocked,
    audioResumeTick,
    localStream,
    localStreamVersion,
    callError,
    micLevel,
    remoteStreams,
    peerConnStates,
    sendMessage,
    sendVoiceMessage,
    sendPollMessage,
    voteChatPoll,
    toggleMessageReaction,
    sendInstantSnap,
    toggleSnapReaction,
    addPrivatePost,
    togglePostAcknowledge,
    togglePostLike,
    togglePostDislike,
    addPostComment,
    toggleCommentLike,
    toggleCommentDislike,
    openMemberProfile,
    startCall,
    hangUpCall,
    toggleMicMute,
    toggleCamera,
    toggleSpeaker,
    reconnectCallPeer,
    markAudioBlocked,
    resumeBlockedAudio,
    clearCallError,
  } = useClub();

  const [tab, setTab] = useState<CommsTab>(() => (inCall ? 'call' : 'chat'));

  // Chat state
  const [msgText, setMsgText] = useState('');
  const [showComposerMenu, setShowComposerMenu] = useState(false);
  const [voiceRecording, setVoiceRecording] = useState(false);
  const [voiceSeconds, setVoiceSeconds] = useState(0);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recorderChunksRef = useRef<Blob[]>([]);
  const recorderStreamRef = useRef<MediaStream | null>(null);
  const voiceTimerRef = useRef<number | null>(null);
  const voiceSecondsRef = useRef(0);
  const discardVoiceRef = useRef(false);
  const chatScrollRef = useRef<HTMLDivElement | null>(null);
  const composerMenuRef = useRef<HTMLDivElement | null>(null);

  // Quick Poll modal state
  const [showPollModal, setShowPollModal] = useState(false);
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState<string[]>(['', '']);

  const localVideoRef = useRef<HTMLVideoElement | null>(null);

  // Lightbox Zoom state for posts & comments
  const [zoomTarget, setZoomTarget] = useState<
    | { kind: 'post'; id: string; author?: Member }
    | { kind: 'comment'; id: string; author?: Member }
    | null
  >(null);

  // Instant snap state
  const [showSnapModal, setShowSnapModal] = useState(false);
  const [snapCaption, setSnapCaption] = useState('');
  const [snapDistrict, setSnapDistrict] = useState(
    districts[0]?.loreName ?? 'ولاية وهران'
  );
  const [snapImage, setSnapImage] = useState(PRESET_SNAP_IMAGES[0].url);
  const [snapUploading, setSnapUploading] = useState(false);
  const [snapUploadError, setSnapUploadError] = useState<string | null>(null);

  // Private post state
  const [showPostModal, setShowPostModal] = useState(false);
  const [postTitle, setPostTitle] = useState('');
  const [postBody, setPostBody] = useState('');
  const [postImage, setPostImage] = useState('');
  const [postUploading, setPostUploading] = useState(false);
  const [postUploadError, setPostUploadError] = useState<string | null>(null);

  useEffect(() => {
    if (!showComposerMenu) return;
    const onOutside = (e: MouseEvent) => {
      if (
        composerMenuRef.current &&
        !composerMenuRef.current.contains(e.target as Node)
      ) {
        setShowComposerMenu(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [showComposerMenu]);

  useEffect(() => {
    if (tab !== 'chat') return;
    const el = chatScrollRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [tab, messages.length]);

  useEffect(() => {
    return () => {
      if (voiceTimerRef.current !== null) {
        window.clearInterval(voiceTimerRef.current);
      }
      if (
        mediaRecorderRef.current &&
        mediaRecorderRef.current.state !== 'inactive'
      ) {
        discardVoiceRef.current = true;
        mediaRecorderRef.current.stop();
      }
      if (recorderStreamRef.current) {
        recorderStreamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  useEffect(() => {
    const el = localVideoRef.current;
    if (el && inCall && !camOff && localStream) {
      el.srcObject = localStream;
      void el.play().catch(() => undefined);
    }
  }, [inCall, camOff, localStream, localStreamVersion, tab]);

  const handleSendMsg = (e: React.FormEvent) => {
    e.preventDefault();
    if (!msgText.trim()) return;
    sendMessage(msgText);
    setMsgText('');
  };

  const stopVoiceRecording = (discard = false) => {
    discardVoiceRef.current = discard;
    if (voiceTimerRef.current !== null) {
      window.clearInterval(voiceTimerRef.current);
      voiceTimerRef.current = null;
    }
    const rec = mediaRecorderRef.current;
    if (rec && rec.state !== 'inactive') {
      rec.stop();
    } else {
      setVoiceRecording(false);
    }
  };

  const startVoiceRecording = async () => {
    setVoiceError(null);
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      setVoiceError('المتصفح الحالي لا يدعم تسجيل الرسائل الصوتية.');
      return;
    }

    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: VOICE_AUDIO_CONSTRAINTS,
        });
      } catch {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      }
      recorderStreamRef.current = stream;
      recorderChunksRef.current = [];
      discardVoiceRef.current = false;
      voiceSecondsRef.current = 0;
      setVoiceSeconds(0);

      const mimeType = pickSupportedAudioMime();
      const recorder = createCrispVoiceRecorder(stream, mimeType);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          recorderChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        recorderStreamRef.current = null;
        setVoiceRecording(false);

        if (discardVoiceRef.current) {
          recorderChunksRef.current = [];
          return;
        }

        const duration = Math.max(1, voiceSecondsRef.current);
        const blob = new Blob(recorderChunksRef.current, {
          type: recorder.mimeType || 'audio/webm',
        });
        recorderChunksRef.current = [];
        if (blob.size < 200) {
          setVoiceError('التسجيل قصير جداً، حاول التحدث لفترة أطول.');
          return;
        }

        const reader = new FileReader();
        reader.onloadend = () => {
          const rawUrl = typeof reader.result === 'string' ? reader.result : '';
          const cleanUrl = sanitizeAudioDataUrl(rawUrl);
          if (!cleanUrl) {
            setVoiceError(
              'حجم المقطع الصوتي كبير للحفظ — سجل رسالة أقصر (حتى 32 ثانية).'
            );
            return;
          }
          sendVoiceMessage(cleanUrl, duration);
        };
        reader.readAsDataURL(blob);
      };

      recorder.start(500);
      setVoiceRecording(true);
      voiceTimerRef.current = window.setInterval(() => {
        voiceSecondsRef.current += 1;
        setVoiceSeconds(voiceSecondsRef.current);
        if (voiceSecondsRef.current >= MAX_VOICE_SECONDS) {
          stopVoiceRecording(false);
        }
      }, 1000);
    } catch {
      setVoiceError('تعذر تشغيل الميكروفون — تحقق من السماح للمتصفح باستخدام الصوت.');
    }
  };

  const handleSubmitPoll = (e: React.FormEvent) => {
    e.preventDefault();
    const q = pollQuestion.trim();
    const validOpts = pollOptions.map((o) => o.trim()).filter(Boolean);
    if (!q || validOpts.length < 2) return;
    sendPollMessage(q, validOpts);
    setPollQuestion('');
    setPollOptions(['', '']);
    setShowPollModal(false);
  };



  const handleSnapFileUpload = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setSnapUploadError(null);
    setSnapUploading(true);
    try {
      const compressed = await compressPhotoFile(file, 800);
      setSnapImage(compressed);
    } catch (err) {
      setSnapUploadError(
        err instanceof Error ? err.message : 'تعذر قراءة الصورة المختارة.'
      );
    } finally {
      setSnapUploading(false);
    }
  };

  const handlePostFileUpload = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPostUploadError(null);
    setPostUploading(true);
    try {
      const compressed = await compressPhotoFile(file, 800);
      setPostImage(compressed);
    } catch (err) {
      setPostUploadError(
        err instanceof Error ? err.message : 'تعذر قراءة الصورة المختارة.'
      );
    } finally {
      setPostUploading(false);
    }
  };

  const handleSendSnap = (e: React.FormEvent) => {
    e.preventDefault();
    if (!snapCaption.trim() || snapUploading) return;
    sendInstantSnap({
      caption: snapCaption.trim(),
      imageUrl: snapImage,
      districtName: snapDistrict,
    });
    setSnapCaption('');
    setSnapUploadError(null);
    setShowSnapModal(false);
  };

  const handleCreatePost = (e: React.FormEvent) => {
    e.preventDefault();
    if (!postTitle.trim() || !postBody.trim() || postUploading) return;
    addPrivatePost({
      title: postTitle.trim(),
      body: postBody.trim(),
      imageUrl: postImage || undefined,
    });
    setPostTitle('');
    setPostBody('');
    setPostImage('');
    setPostUploadError(null);
    setShowPostModal(false);
  };

  const activeSnaps = filterActiveStories(snaps);
  const activeRemotePeersCount = callPeers.filter(
    (p) => p.active && p.id !== activeMember.id
  ).length;
  const hasDraftText = msgText.trim().length > 0;

  return (
    <div className="space-y-4">
      {/* Comms Interactive Liquid Glass Segmented Tabs */}
      <SegmentedControl
        ariaLabel="أقسام التواصل"
        value={tab}
        onChange={setTab}
        scrollable
        options={[
          { id: 'chat', label: 'الدردشة', icon: MessageSquare },
          {
            id: 'call',
            label: activeRemotePeersCount > 0 ? 'مكالمة جارية' : 'الاتصال',
            icon: Phone,
            badge: activeRemotePeersCount > 0 ? activeRemotePeersCount : undefined,
          },
          { id: 'instant', label: 'لحظات فورية', icon: Camera },
          { id: 'posts', label: 'المنشورات', icon: FileText },
        ]}
      />

      {/* 1. Private 3-Member Encrypted Chat (Single Scroll Container + Clean Bubbles + Slim 1-Row Composer) */}
      {tab === 'chat' && (
        <section className="clean-card rounded-[24px] overflow-hidden flex flex-col h-[calc(100dvh-15.5rem)] sm:h-[620px] min-h-[430px]">
          <div className="px-4 sm:px-5 py-3 border-b border-[var(--border-subtle)] flex flex-wrap items-center justify-between gap-2 bg-[var(--bg-surface-soft)] shrink-0">
            <div className="flex items-center gap-2">
              <Lock className="w-4 h-4 text-[var(--accent-primary)] shrink-0" />
              <h2 className="text-base font-bold font-display text-[var(--text-primary)]">
                غرفة الثلاثي الخاصة
              </h2>
              <span className="text-xs text-[var(--text-faint)] hidden sm:inline">
                · مشفرة للثلاثي
              </span>
            </div>
            <div className="flex items-center gap-2.5 text-xs text-[var(--text-muted)]">
              {members.map((m) => {
                const isOnline = onlineByMember[m.id];
                return (
                  <span
                    key={m.id}
                    title={isOnline ? `${m.name}: متصل الآن` : `${m.name}: غير متصل`}
                    className="flex items-center gap-1"
                  >
                    <span
                      className="w-2 h-2 rounded-full shrink-0"
                      style={{ backgroundColor: isOnline ? '#10B981' : '#64748B' }}
                      aria-hidden="true"
                    />
                    <span className={isOnline ? 'text-[var(--text-primary)] font-semibold' : ''}>
                      {m.name.split(' ')[0]}
                    </span>
                  </span>
                );
              })}
            </div>
          </div>

          <div
            ref={chatScrollRef}
            className="flex-1 min-h-0 p-4 sm:p-5 space-y-3 overflow-y-auto overscroll-contain"
          >
            {messages.length === 0 ? (
              <div className="h-full flex items-center justify-center">
                <EmptyState
                  icon={MessageSquare}
                  title="لا توجد رسائل بعد"
                  description="ابدأ المحادثة الأولى للثلاثي برسالة نصية أو صوتية أو استطلاع سريع."
                />
              </div>
            ) : (
              messages.map((msg) => {
                const sender = members.find((m) => m.id === msg.senderId);
                const isMine = msg.senderId === activeMember.id;
                const pollTotalVotes = msg.poll
                  ? msg.poll.options.reduce(
                      (sum, opt) => sum + opt.votes.length,
                      0
                    )
                  : 0;

                return (
                  <div
                    key={msg.id}
                    className={`flex items-end gap-2.5 ${
                      isMine ? 'flex-row-reverse' : ''
                    }`}
                  >
                    {sender && (
                      <MemberAvatar
                        name={sender.name}
                        avatarUrl={sender.avatarUrl}
                        accentColor={sender.accentColor}
                        size="sm"
                        rounded="full"
                        presence={sender.presence}
                        online={onlineByMember[sender.id]}
                      />
                    )}

                    <div
                      className={`max-w-[78%] rounded-[20px] px-4 py-3 border space-y-2 ${
                        isMine
                          ? 'rounded-bl-md bg-[var(--accent-primary-soft)] border-[var(--accent-primary-border)]'
                          : 'rounded-br-md bg-[var(--bg-surface-soft)] border-[var(--border-subtle)]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-4 text-xs text-[var(--text-muted)]">
                        <strong className="text-[var(--text-primary)] font-semibold">
                          {sender?.name}
                        </strong>
                        <span className="font-mono-nums">{msg.createdAt}</span>
                      </div>

                      {msg.kind === 'voice' && msg.audioUrl ? (
                        <VoiceMessageBubble
                          audioUrl={msg.audioUrl}
                          durationSec={msg.audioDurationSec}
                        />
                      ) : msg.kind === 'poll' && msg.poll ? (
                        <div className="space-y-2 min-w-[220px]">
                          <div className="flex items-center gap-1.5 text-sm font-bold text-[var(--text-primary)]">
                            <BarChart2 className="w-4 h-4 text-[var(--accent-primary)] shrink-0" />
                            <span>{msg.poll.question}</span>
                          </div>
                          <div className="space-y-1.5">
                            {msg.poll.options.map((opt) => {
                              const voted = opt.votes.includes(activeMember.id);
                              const pct =
                                pollTotalVotes > 0
                                  ? Math.round(
                                      (opt.votes.length / pollTotalVotes) * 100
                                    )
                                  : 0;
                              const voterNames = opt.votes
                                .map(
                                  (vid) =>
                                    members
                                      .find((m) => m.id === vid)
                                      ?.name.split(' ')[0]
                                )
                                .filter(Boolean);

                              return (
                                <button
                                  key={opt.id}
                                  type="button"
                                  onClick={() => voteChatPoll(msg.id, opt.id)}
                                  className={`w-full min-h-[44px] rounded-xl border px-3 py-2 text-right relative overflow-hidden ${
                                    voted
                                      ? 'border-[var(--accent-primary)] bg-[var(--accent-primary-soft)]'
                                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)]'
                                  }`}
                                >
                                  <div
                                    className="absolute inset-y-0 right-0 bg-[var(--accent-primary-soft)] transition-all pointer-events-none"
                                    style={{ width: `${pct}%` }}
                                  />
                                  <div className="relative flex items-center justify-between gap-2 text-xs">
                                    <span className="font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                                      {voted && (
                                        <Check className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                                      )}
                                      <span>{opt.text}</span>
                                    </span>
                                    <span className="font-mono-nums text-xs font-bold text-[var(--accent-primary)]">
                                      {opt.votes.length} ({pct}%)
                                    </span>
                                  </div>
                                  {voterNames.length > 0 && (
                                    <div className="relative text-xs text-[var(--text-muted)] mt-0.5">
                                      {voterNames.join('، ')}
                                    </div>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      ) : (
                        <p className="text-sm sm:text-[15px] text-[var(--text-primary)] leading-relaxed">
                          {msg.text}
                        </p>
                      )}

                      <div className="flex items-center justify-end pt-0.5">
                        <button
                          type="button"
                          aria-pressed={msg.reactions.includes(activeMember.id)}
                          onClick={() => toggleMessageReaction(msg.id)}
                          className={`min-h-[32px] flex items-center gap-1 px-2.5 py-0.5 rounded-full border text-xs ${
                            msg.reactions.includes(activeMember.id)
                              ? 'bg-[var(--danger-soft)] border-[var(--danger-border)] text-[var(--danger)]'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                          }`}
                        >
                          <Heart className="w-3.5 h-3.5" />
                          <span className="font-mono-nums">
                            {msg.reactions.length}
                          </span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {voiceError && (
            <div
              role="alert"
              className="mx-4 mb-2 flex items-center justify-between gap-2 rounded-xl bg-[var(--danger-soft)] border border-[var(--danger-border)] px-3 py-2 text-xs text-[var(--danger)] shrink-0"
            >
              <span className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{voiceError}</span>
              </span>
              <button
                type="button"
                onClick={() => setVoiceError(null)}
                aria-label="إغلاق تنبيه الصوت"
                className="p-1 hover:opacity-75"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Slim 1-Row Chat Composer Bar */}
          <div className="p-3 sm:p-3.5 border-t border-[var(--border-subtle)] bg-[var(--bg-surface-soft)] shrink-0">
            {voiceRecording ? (
              <div className="flex items-center justify-between gap-3 bg-[var(--bg-surface)] border border-[var(--danger-border)] rounded-full px-4 py-1.5 min-h-[48px]">
                <div className="flex items-center gap-2.5 text-xs text-[var(--danger)] font-semibold">
                  <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-pulse" />
                  <span>جاري التسجيل...</span>
                  <span className="font-mono-nums text-[var(--text-primary)]">
                    {formatSeconds(voiceSeconds)} / {formatSeconds(MAX_VOICE_SECONDS)}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => stopVoiceRecording(true)}
                    className="min-h-[40px] px-3.5 rounded-full btn-surface-pill text-xs font-medium"
                  >
                    إلغاء
                  </button>
                  <button
                    type="button"
                    onClick={() => stopVoiceRecording(false)}
                    className="min-h-[40px] px-4 rounded-full btn-cta-emerald text-xs font-bold flex items-center gap-1.5"
                  >
                    <Square className="w-3.5 h-3.5" />
                    <span>إرسال</span>
                  </button>
                </div>
              </div>
            ) : (
              <form
                onSubmit={handleSendMsg}
                className="flex items-center gap-2 relative"
              >
                <div ref={composerMenuRef} className="relative shrink-0">
                  <button
                    type="button"
                    aria-label="خيارات الرسالة السريعة"
                    aria-expanded={showComposerMenu}
                    onClick={() => setShowComposerMenu((v) => !v)}
                    className="w-11 h-11 rounded-full btn-surface-pill flex items-center justify-center shrink-0"
                  >
                    <Plus className="w-4 h-4 text-[var(--accent-primary)]" />
                  </button>

                  {showComposerMenu && (
                    <div className="animate-sheet-up absolute bottom-14 right-0 w-48 rounded-[20px] liquid-glass p-1.5 z-30">
                      <button
                        type="button"
                        onClick={() => {
                          setShowComposerMenu(false);
                          setShowPollModal(true);
                        }}
                        className="w-full min-h-[44px] px-3 rounded-xl flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                      >
                        <BarChart2 className="w-4 h-4 text-[var(--accent-primary)]" />
                        <span>إنشاء استطلاع سريع</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setShowComposerMenu(false);
                          void startVoiceRecording();
                        }}
                        className="w-full min-h-[44px] px-3 rounded-xl flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
                      >
                        <Mic className="w-4 h-4 text-[var(--accent-primary)]" />
                        <span>تسجيل رسالة صوتية</span>
                      </button>
                    </div>
                  )}
                </div>

                <input
                  type="text"
                  aria-label="نص الرسالة الخاصة"
                  value={msgText}
                  onChange={(e) => setMsgText(e.target.value)}
                  placeholder={`اكتب رسالة باسم ${activeMember.name}...`}
                  className="flex-1 min-w-0 min-h-[44px] bg-[var(--bg-input)] border border-[var(--border-subtle)] focus:border-[var(--accent-primary)] rounded-full px-4 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-faint)] outline-none"
                />

                {hasDraftText ? (
                  <button
                    type="submit"
                    aria-label="إرسال"
                    className="min-h-[44px] px-4 rounded-full btn-cta-emerald text-xs sm:text-sm font-bold flex items-center gap-1.5 shrink-0"
                  >
                    <Send className="w-4 h-4" />
                    <span className="hidden sm:inline">إرسال</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void startVoiceRecording()}
                    aria-label="تسجيل رسالة صوتية"
                    className="w-11 h-11 sm:w-auto sm:px-4 rounded-full btn-cta-emerald text-xs font-bold flex items-center justify-center gap-1.5 shrink-0"
                  >
                    <Mic className="w-4 h-4" />
                    <span className="hidden sm:inline">صوت</span>
                  </button>
                )}
              </form>
            )}
          </div>
        </section>
      )}

      {/* 2. Real WebRTC Audio/Video Call Room (Full Dark Stage when Active + 64px Controls) */}
      {tab === 'call' && (
        <section
          className={`rounded-[24px] p-5 sm:p-6 space-y-6 transition-colors ${
            inCall
              ? 'bg-[#0B0E14] text-white border border-white/15 shadow-2xl'
              : 'clean-card'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div
                className={`flex items-center gap-2 text-xs font-semibold ${
                  inCall ? 'text-emerald-400' : 'text-[var(--accent-primary)]'
                }`}
              >
                <Shield className="w-4 h-4" />
                <span>اتصال مشفر WebRTC مباشر</span>
              </div>
              <h2
                className={`text-lg sm:text-xl font-bold font-display mt-1 ${
                  inCall ? 'text-white' : 'text-[var(--text-primary)]'
                }`}
              >
                {inCall
                  ? `مكالمة ${callMode === 'video' ? 'مرئية' : 'صوتية'} نشطة للثلاثي`
                  : 'غرفة الاتصال الآمن للثلاثي'}
              </h2>
            </div>

            {!inCall && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void startCall('audio')}
                  className="min-h-[44px] px-4 rounded-full btn-cta-emerald text-xs font-bold flex items-center gap-2"
                >
                  <Phone className="w-4 h-4" />
                  <span>
                    {activeRemotePeersCount > 0 ? 'انضمام للمكالمة' : 'اتصال صوتي'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => void startCall('video')}
                  className="min-h-[44px] px-4 rounded-full btn-cta-solid text-xs font-bold flex items-center gap-2"
                >
                  <Video className="w-4 h-4" />
                  <span>اتصال مرئي</span>
                </button>
              </div>
            )}
          </div>

          {callError && (
            <div
              role="alert"
              className="flex items-center justify-between gap-2 rounded-2xl bg-[var(--danger-soft)] border border-[var(--danger-border)] px-3.5 py-2.5 text-xs text-[var(--danger)]"
            >
              <span className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{callError}</span>
              </span>
              <button
                type="button"
                onClick={clearCallError}
                aria-label="إغلاق تنبيه المكالمة"
                className="p-1 hover:opacity-75"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {inCall && audioBlocked && (
            <div className="rounded-2xl bg-emerald-500/15 border border-emerald-400/40 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-white">
              <span className="font-semibold">
                المتصفح حجب تشغيل الصوت التلقائي — اضغط للتفعيل الآن:
              </span>
              <button
                type="button"
                onClick={resumeBlockedAudio}
                className="min-h-[44px] px-4 rounded-full btn-cta-emerald text-xs font-bold flex items-center gap-1.5"
              >
                <Volume2 className="w-4 h-4" />
                <span>تفعيل سماعة الهاتف</span>
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {members.map((m) => {
              const isMe = m.id === activeMember.id;
              const isOnline = onlineByMember[m.id];
              const cloudPeer = callPeers.find((p) => p.id === m.id && p.active);
              const remoteStream = remoteStreams[m.id];
              const connState = peerConnStates[m.id];
              const isPeerInCall = isMe
                ? inCall
                : Boolean(cloudPeer || remoteStream);
              const hasRemoteVideoTrack = Boolean(
                remoteStream
                  ?.getVideoTracks()
                  .some((t) => t.enabled && t.readyState === 'live')
              );
              const showRemoteVideo = Boolean(
                remoteStream && (cloudPeer?.camOn || hasRemoteVideoTrack)
              );

              let statusText = isOnline
                ? `متصل الآن · ${PRESENCE_META[m.presence].label}`
                : `غير متصل · ${PRESENCE_META[m.presence].label}`;
              if (isMe && inCall) {
                statusText = micMuted ? 'الميكروفون مكتوم' : 'صوتك متصل الآن';
              } else if (!isMe && cloudPeer) {
                if (connState === 'connected') {
                  statusText = cloudPeer.micMuted
                    ? 'متصل (صامت)'
                    : 'متصل بالبث الصوتي المباشر';
                } else if (connState === 'disconnected') {
                  statusText = 'انقطع الاتصال مؤقتاً — جاري الإعادة...';
                } else if (connState === 'failed') {
                  statusText = 'تعذر اختراق الشبكة (جرب إعادة الربط)';
                } else if (connState === 'connecting' || connState === 'new' || inCall) {
                  statusText = 'جاري تأسيس اتصال WebRTC...';
                } else {
                  statusText = 'متواجد في غرفة الاتصال الآن';
                }
              } else if (inCall && !isMe) {
                statusText = isOnline
                  ? 'متصل الآن · بانتظار انضمامه للمكالمة'
                  : 'غير متصل حالياً';
              }

              const showReconnectButton = Boolean(
                inCall && !isMe && cloudPeer && connState !== 'connected'
              );

              return (
                <div
                  key={m.id}
                  className={`border rounded-[20px] p-5 flex flex-col items-center text-center gap-3 transition-colors ${
                    inCall
                      ? isPeerInCall
                        ? 'bg-white/[0.06] border-emerald-400/50'
                        : 'bg-white/[0.03] border-white/10'
                      : isPeerInCall
                        ? 'bg-[var(--bg-surface-soft)] border-[var(--accent-primary-border)]'
                        : 'bg-[var(--bg-surface-soft)] border-[var(--border-subtle)]'
                  }`}
                >
                  {isMe && inCall && !camOff ? (
                    <video
                      ref={localVideoRef}
                      autoPlay
                      muted
                      playsInline
                      aria-label="معاينة الكاميرا المحلية"
                      className="w-full h-40 rounded-2xl object-cover bg-slate-950 border border-white/15 -scale-x-100"
                    />
                  ) : !isMe && remoteStream ? (
                    <>
                      <RemoteStreamAudioVideo
                        stream={remoteStream}
                        muted={!speakerOn}
                        showVideo={showRemoteVideo}
                        memberName={m.name}
                        resumeTick={audioResumeTick}
                        onAudioBlocked={markAudioBlocked}
                      />
                      {!showRemoteVideo && (
                        <MemberAvatar
                          name={m.name}
                          avatarUrl={m.avatarUrl}
                          accentColor={m.accentColor}
                          size="lg"
                          rounded="full"
                          presence={m.presence}
                          online={isOnline}
                        />
                      )}
                    </>
                  ) : (
                    <MemberAvatar
                      name={m.name}
                      avatarUrl={m.avatarUrl}
                      accentColor={m.accentColor}
                      size="lg"
                      rounded="full"
                      presence={m.presence}
                      online={isOnline}
                    />
                  )}

                  <div>
                    <div
                      className={`text-base font-bold ${
                        inCall ? 'text-white' : 'text-[var(--text-primary)]'
                      }`}
                    >
                      {m.name}
                    </div>
                    <div
                      className={`text-xs mt-0.5 ${
                        inCall ? 'text-slate-300' : 'text-[var(--text-muted)]'
                      }`}
                    >
                      {m.deviceLabel}
                    </div>
                  </div>

                  {isMe && inCall && (
                    <div className="w-full max-w-[180px] space-y-1.5">
                      <div className="h-1.5 rounded-full bg-white/15 overflow-hidden">
                        <div
                          className={`h-full transition-all ${
                            micMuted ? 'bg-rose-500' : 'bg-emerald-400'
                          }`}
                          style={{
                            width: `${micMuted ? 0 : Math.max(6, micLevel)}%`,
                          }}
                        />
                      </div>
                      <div className="text-xs text-slate-300 flex items-center justify-center gap-1">
                        <Radio className="w-3.5 h-3.5 text-emerald-400" />
                        <span>مستوى الميكروفون</span>
                      </div>
                    </div>
                  )}

                  <div
                    className={`text-xs font-semibold ${
                      isPeerInCall
                        ? connState === 'failed'
                          ? 'text-rose-400'
                          : inCall
                            ? 'text-emerald-300'
                            : 'text-[var(--success)]'
                        : isOnline
                          ? inCall
                            ? 'text-emerald-200'
                            : 'text-[var(--accent-primary)]'
                          : inCall
                            ? 'text-slate-400'
                            : 'text-[var(--text-muted)]'
                    }`}
                  >
                    {statusText}
                  </div>

                  {showReconnectButton && (
                    <button
                      type="button"
                      onClick={() => void reconnectCallPeer(m.id)}
                      className="min-h-[36px] px-3 rounded-full bg-white/10 hover:bg-white/20 border border-white/20 text-xs font-semibold text-white flex items-center gap-1.5 transition-colors"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>إعادة ربط</span>
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {inCall && (
            <div className="flex flex-wrap items-center justify-center gap-4 pt-2">
              <div className="flex flex-col items-center gap-1.5">
                <button
                  type="button"
                  onClick={toggleMicMute}
                  aria-label={micMuted ? 'إلغاء كتم الصوت' : 'كتم الصوت'}
                  className={`w-16 h-16 rounded-full border flex items-center justify-center transition-colors ${
                    micMuted
                      ? 'bg-rose-500/25 border-rose-400 text-rose-200'
                      : 'bg-white/10 border-white/20 text-white hover:bg-white/20'
                  }`}
                >
                  {micMuted ? (
                    <MicOff className="w-6 h-6" />
                  ) : (
                    <Mic className="w-6 h-6" />
                  )}
                </button>
                <span className="text-xs text-slate-300">
                  {micMuted ? 'مكتوم' : 'الميكروفون'}
                </span>
              </div>

              <div className="flex flex-col items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void toggleCamera()}
                  aria-label={camOff ? 'تشغيل الكاميرا' : 'إيقاف الكاميرا'}
                  className={`w-16 h-16 rounded-full border flex items-center justify-center transition-colors ${
                    camOff
                      ? 'bg-white/10 border-white/20 text-white hover:bg-white/20'
                      : 'bg-sky-500/25 border-sky-400 text-sky-200'
                  }`}
                >
                  {camOff ? (
                    <VideoOff className="w-6 h-6" />
                  ) : (
                    <Video className="w-6 h-6" />
                  )}
                </button>
                <span className="text-xs text-slate-300">
                  {camOff ? 'الكاميرا' : 'إيقاف'}
                </span>
              </div>

              <div className="flex flex-col items-center gap-1.5">
                <button
                  type="button"
                  onClick={toggleSpeaker}
                  aria-label={speakerOn ? 'كتم السماعة' : 'تشغيل السماعة'}
                  className="w-16 h-16 rounded-full bg-white/10 border border-white/20 text-white hover:bg-white/20 flex items-center justify-center transition-colors"
                >
                  {speakerOn ? (
                    <Volume2 className="w-6 h-6 text-emerald-400" />
                  ) : (
                    <VolumeX className="w-6 h-6 text-rose-300" />
                  )}
                </button>
                <span className="text-xs text-slate-300">
                  {speakerOn ? 'السماعة' : 'صامت'}
                </span>
              </div>

              <div className="flex flex-col items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void hangUpCall()}
                  aria-label="إنهاء المكالمة"
                  className="w-16 h-16 rounded-full bg-rose-600 hover:bg-rose-500 text-white flex items-center justify-center shadow-lg transition-colors"
                >
                  <PhoneOff className="w-6 h-6" />
                </button>
                <span className="text-xs text-rose-300 font-semibold">إنهاء</span>
              </div>
            </div>
          )}
        </section>
      )}

      {/* 3. Instant Photo Snaps (24-Hour Ephemeral Stories) */}
      {tab === 'instant' && (
        <section className="space-y-4">
          <div className="clean-card rounded-[20px] px-5 py-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Camera className="w-5 h-5 text-[var(--accent-primary)]" />
              <div>
                <h3 className="text-base font-bold font-display text-[var(--text-primary)]">
                  اللحظات الفورية · 24 ساعة ({activeSnaps.length})
                </h3>
                <p className="text-xs text-[var(--text-muted)]">
                  تظهر كقصة سريعة وتختفي تلقائياً بعد 24 ساعة
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowSnapModal(true)}
              className="min-h-[44px] px-4 rounded-full btn-cta-emerald text-xs font-bold flex items-center gap-1.5 whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>إرسال لحظة</span>
            </button>
          </div>

          {activeSnaps.length === 0 ? (
            <EmptyState
              icon={Camera}
              title="لا توجد لحظات نشطة خلال 24 ساعة"
              description="التقط أول لحظة ميدانية ليراها الثلاثي في شريط القصص العلوي."
              action={
                <button
                  type="button"
                  onClick={() => setShowSnapModal(true)}
                  className="min-h-[44px] px-5 rounded-full btn-cta-emerald text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4" />
                  <span>إرسال لحظة الآن</span>
                </button>
              }
            />
          ) : (
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-3.5">
              {activeSnaps.map((snap) => {
                const sender = members.find((m) => m.id === snap.senderId);
                const reacted = snap.reactions.includes(activeMember.id);
                return (
                  <article
                    key={snap.id}
                    className="clean-card-interactive aspect-[3/4] rounded-[24px] overflow-hidden relative bg-[#0B0E14] group"
                  >
                    <img
                      src={snap.imageUrl}
                      alt={snap.caption}
                      loading="lazy"
                      decoding="async"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-black/30 pointer-events-none" />

                    <div className="absolute top-3 inset-x-3 flex items-center justify-between gap-2">
                      <span className="px-2.5 py-1 rounded-full bg-black/55 backdrop-blur-md border border-white/15 text-xs font-bold text-white truncate max-w-[68%]">
                        {sender?.name}
                      </span>
                      <button
                        type="button"
                        onClick={() => toggleSnapReaction(snap.id)}
                        aria-label={`تفاعل على صورة ${sender?.name ?? ''}`}
                        className={`min-h-[36px] px-2.5 rounded-full backdrop-blur-md border text-xs font-semibold flex items-center gap-1 ${
                          reacted
                            ? 'bg-rose-500/85 border-rose-300/60 text-white'
                            : 'bg-black/45 border-white/15 text-white/90 hover:bg-black/65'
                        }`}
                      >
                        <Heart className="w-3.5 h-3.5" />
                        <span className="font-mono-nums">
                          {snap.reactions.length}
                        </span>
                      </button>
                    </div>

                    <div className="absolute bottom-3.5 inset-x-3.5 space-y-1">
                      <p className="text-xs sm:text-sm font-semibold text-white line-clamp-2 leading-snug">
                        {snap.caption}
                      </p>
                      <div className="flex items-center justify-between text-xs text-white/85">
                        <span className="truncate">{snap.districtName}</span>
                        <span className="shrink-0 font-mono-nums">
                          {formatRemainingStoryHours(snap)}
                        </span>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* 4. Private 3-Member Posts & Diaries */}
      {tab === 'posts' && (
        <section className="space-y-4">
          <div className="clean-card rounded-[20px] px-5 py-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <FileText className="w-5 h-5 text-[var(--accent-primary)]" />
              <div>
                <h3 className="text-base font-bold font-display text-[var(--text-primary)]">
                  المنشورات واليوميات الخاصة ({posts.length})
                </h3>
                <p className="text-xs text-[var(--text-muted)]">
                  اضغط على الصورة للتكبير أو مرتين للإعجاب
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowPostModal(true)}
              className="min-h-[44px] px-4 rounded-full btn-cta-emerald text-xs font-bold flex items-center gap-1.5 whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>منشور جديد</span>
            </button>
          </div>

          {posts.length === 0 ? (
            <EmptyState
              icon={FileText}
              title="لا توجد منشورات خاصة بعد"
              description="شارك أول منشور أو يومية مصورة مع الثلاثي."
              action={
                <button
                  type="button"
                  onClick={() => setShowPostModal(true)}
                  className="min-h-[44px] px-5 rounded-full btn-cta-emerald text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4" />
                  <span>نشر منشور</span>
                </button>
              }
            />
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {posts.map((post) => {
                const author = members.find((m) => m.id === post.authorId);
                return (
                  <PostFeedCard
                    key={post.id}
                    post={post}
                    author={author}
                    members={members}
                    comments={postComments.filter((c) => c.postId === post.id)}
                    activeMemberId={activeMember.id}
                    onToggleLike={togglePostLike}
                    onToggleDislike={togglePostDislike}
                    onToggleAck={togglePostAcknowledge}
                    onAddComment={addPostComment}
                    onToggleCommentLike={toggleCommentLike}
                    onToggleCommentDislike={toggleCommentDislike}
                    onOpenAuthorProfile={openMemberProfile}
                    onOpenZoom={(p, a) =>
                      setZoomTarget({ kind: 'post', id: p.id, author: a })
                    }
                    onOpenCommentZoom={(c, a) =>
                      setZoomTarget({ kind: 'comment', id: c.id, author: a })
                    }
                  />
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Pop-up Modal: Quick Poll */}
      <ActionModal
        open={showPollModal}
        onClose={() => setShowPollModal(false)}
        title="إنشاء استطلاع سريع"
        subtitle="تصويت بضغطة واحدة داخل غرفة الدردشة"
      >
        <form onSubmit={handleSubmitPoll} className="space-y-4">
          <div className="flex flex-wrap items-center gap-1.5">
            {QUICK_POLL_TEMPLATES.map((tpl) => (
              <button
                key={tpl.label}
                type="button"
                onClick={() => {
                  setPollQuestion(tpl.question);
                  setPollOptions(tpl.options);
                }}
                className="min-h-[36px] px-3 py-1 rounded-xl btn-surface-pill text-xs font-medium"
              >
                قالب: {tpl.label}
              </button>
            ))}
          </div>

          <input
            type="text"
            required
            autoFocus
            maxLength={180}
            aria-label="سؤال الاستطلاع"
            value={pollQuestion}
            onChange={(e) => setPollQuestion(e.target.value)}
            placeholder="مثال: قهوة الليلة؟ أو أين نجتمع؟"
            className="w-full min-h-[44px] bg-[var(--bg-input)] border border-[var(--border-subtle)] focus:border-[var(--accent-primary)] rounded-xl px-3.5 text-sm text-[var(--text-primary)] outline-none"
          />

          <div className="space-y-2">
            {pollOptions.map((opt, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <input
                  type="text"
                  required
                  maxLength={80}
                  aria-label={`الخيار ${idx + 1}`}
                  value={opt}
                  onChange={(e) => {
                    const next = [...pollOptions];
                    next[idx] = e.target.value;
                    setPollOptions(next);
                  }}
                  placeholder={`الخيار ${idx + 1}`}
                  className="flex-1 min-h-[44px] bg-[var(--bg-input)] border border-[var(--border-subtle)] focus:border-[var(--accent-primary)] rounded-xl px-3 text-xs text-[var(--text-primary)] outline-none"
                />
                {pollOptions.length > 2 && (
                  <button
                    type="button"
                    onClick={() =>
                      setPollOptions(
                        pollOptions.filter((_, itemIdx) => itemIdx !== idx)
                      )
                    }
                    aria-label={`حذف الخيار ${idx + 1}`}
                    className="min-w-[44px] min-h-[44px] rounded-xl bg-[var(--danger-soft)] border border-[var(--danger-border)] text-[var(--danger)] flex items-center justify-center"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}

            {pollOptions.length < 4 && (
              <button
                type="button"
                onClick={() => setPollOptions([...pollOptions, ''])}
                className="min-h-[36px] text-xs font-semibold text-[var(--accent-primary)] flex items-center gap-1 pt-1"
              >
                <Plus className="w-4 h-4" />
                <span>إضافة خيار</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 pt-1">
            <button
              type="submit"
              className="flex-1 min-h-[44px] rounded-xl btn-cta-emerald text-sm font-bold"
            >
              نشر الاستطلاع في الدردشة
            </button>
            <button
              type="button"
              onClick={() => setShowPollModal(false)}
              className="min-h-[44px] px-4 rounded-xl btn-surface-pill text-xs font-medium"
            >
              إلغاء
            </button>
          </div>
        </form>
      </ActionModal>

      {/* Pop-up Modal: Instant Snap */}
      <ActionModal
        open={showSnapModal}
        onClose={() => setShowSnapModal(false)}
        title="إرسال صورة فورية (لحظة حية)"
        subtitle={`باسم: ${activeMember.name}`}
      >
        <form onSubmit={handleSendSnap} className="space-y-4">
          <div className="aspect-[4/3] rounded-2xl overflow-hidden bg-[var(--bg-input)] border border-[var(--border-subtle)]">
            <img
              src={snapImage}
              alt="معاينة الصورة الفورية"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            {PRESET_SNAP_IMAGES.map((preset) => (
              <button
                key={preset.url}
                type="button"
                onClick={() => {
                  setSnapImage(preset.url);
                  setSnapUploadError(null);
                }}
                className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-medium ${
                  snapImage === preset.url
                    ? 'bg-[var(--accent-primary-soft)] border-[var(--accent-primary)] text-[var(--accent-primary)] font-semibold'
                    : 'btn-surface-pill'
                }`}
              >
                {preset.label}
              </button>
            ))}
            <label className="min-h-[38px] px-3 py-1.5 rounded-xl btn-surface-pill text-xs font-medium flex items-center gap-1.5 cursor-pointer">
              <ImagePlus className="w-4 h-4 text-[var(--accent-primary)]" />
              <span>{snapUploading ? 'جاري ضغط الصورة...' : 'رفع من الجهاز'}</span>
              <input
                type="file"
                accept="image/*"
                disabled={snapUploading}
                onChange={handleSnapFileUpload}
                className="sr-only"
              />
            </label>
          </div>

          {snapUploadError && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-xl bg-[var(--danger-soft)] border border-[var(--danger-border)] px-3 py-2 text-xs text-[var(--danger)]"
            >
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{snapUploadError}</span>
            </div>
          )}

          <select
            aria-label="المنطقة"
            value={snapDistrict}
            onChange={(e) => setSnapDistrict(e.target.value)}
            className="w-full min-h-[44px] bg-[var(--bg-input)] border border-[var(--border-subtle)] focus:border-[var(--accent-primary)] rounded-xl px-3.5 text-sm text-[var(--text-primary)] outline-none"
          >
            {districts.length === 0 ? (
              <option value="ولاية وهران">ولاية وهران</option>
            ) : (
              districts.map((d) => (
                <option key={d.id} value={d.loreName}>
                  {d.loreName}
                </option>
              ))
            )}
          </select>

          <input
            type="text"
            required
            autoFocus
            aria-label="تعليق اللحظة الفورية"
            value={snapCaption}
            onChange={(e) => setSnapCaption(e.target.value)}
            placeholder="ماذا يحدث الآن في هذه اللحظة؟"
            className="w-full min-h-[44px] bg-[var(--bg-input)] border border-[var(--border-subtle)] focus:border-[var(--accent-primary)] rounded-xl px-3.5 text-sm text-[var(--text-primary)] outline-none"
          />

          <div className="flex items-center gap-2 pt-1">
            <button
              type="submit"
              disabled={snapUploading}
              className="flex-1 min-h-[44px] rounded-xl btn-cta-emerald disabled:opacity-60 text-sm font-bold"
            >
              بث اللحظة للثلاثي
            </button>
            <button
              type="button"
              onClick={() => setShowSnapModal(false)}
              className="min-h-[44px] px-4 rounded-xl btn-surface-pill text-xs font-medium"
            >
              إلغاء
            </button>
          </div>
        </form>
      </ActionModal>

      {/* Pop-up Modal: Private Post */}
      <ActionModal
        open={showPostModal}
        onClose={() => setShowPostModal(false)}
        title="نشر يومية أو ملاحظة خاصة"
        subtitle={`باسم: ${activeMember.name}`}
      >
        <form onSubmit={handleCreatePost} className="space-y-4">
          <input
            type="text"
            required
            autoFocus
            aria-label="عنوان المنشور"
            value={postTitle}
            onChange={(e) => setPostTitle(e.target.value)}
            placeholder="عنوان الملاحظة أو اليومية"
            className="w-full min-h-[44px] bg-[var(--bg-input)] border border-[var(--border-subtle)] focus:border-[var(--accent-primary)] rounded-xl px-3.5 text-sm text-[var(--text-primary)] outline-none"
          />
          <textarea
            required
            rows={4}
            aria-label="محتوى المنشور"
            value={postBody}
            onChange={(e) => setPostBody(e.target.value)}
            placeholder="اكتب التفاصيل التي لا يراها أحد غير الثلاثي..."
            className="w-full bg-[var(--bg-input)] border border-[var(--border-subtle)] focus:border-[var(--accent-primary)] rounded-xl p-3.5 text-sm text-[var(--text-primary)] outline-none"
          />

          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[var(--text-secondary)]">
                إرفاق صورة (اختياري)
              </span>
              <div className="flex items-center gap-2">
                <label className="min-h-[40px] px-3 rounded-xl btn-surface-pill text-xs font-medium flex items-center gap-1.5 cursor-pointer">
                  <ImagePlus className="w-4 h-4 text-[var(--accent-primary)]" />
                  <span>{postUploading ? 'جاري المعالجة...' : 'رفع صورة من الجهاز'}</span>
                  <input
                    id="post-image-upload"
                    type="file"
                    accept="image/*"
                    disabled={postUploading}
                    onChange={handlePostFileUpload}
                    className="sr-only"
                  />
                </label>
                {postImage && (
                  <button
                    type="button"
                    onClick={() => {
                      setPostImage('');
                      setPostUploadError(null);
                    }}
                    className="min-h-[40px] px-3 rounded-xl bg-[var(--danger-soft)] border border-[var(--danger-border)] text-xs font-semibold text-[var(--danger)] flex items-center gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>إزالة</span>
                  </button>
                )}
              </div>
            </div>

            {postImage && (
              <div className="aspect-[16/9] rounded-xl overflow-hidden bg-[var(--bg-input)] border border-[var(--border-subtle)]">
                <img
                  src={postImage}
                  alt="معاينة صورة المنشور"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
            )}

            <div className="flex flex-wrap gap-1.5">
              {PRESET_SNAP_IMAGES.map((img) => (
                <button
                  key={img.url}
                  type="button"
                  onClick={() => {
                    setPostImage(img.url);
                    setPostUploadError(null);
                  }}
                  className={`min-h-[36px] px-3 py-1 rounded-xl border text-xs font-medium ${
                    postImage === img.url
                      ? 'bg-[var(--accent-primary-soft)] border-[var(--accent-primary)] text-[var(--accent-primary)] font-semibold'
                      : 'btn-surface-pill'
                  }`}
                >
                  {img.label}
                </button>
              ))}
            </div>

            {postUploadError && (
              <div
                role="alert"
                className="flex items-center gap-2 rounded-xl bg-[var(--danger-soft)] border border-[var(--danger-border)] px-3 py-2 text-xs text-[var(--danger)]"
              >
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{postUploadError}</span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 pt-1">
            <button
              type="submit"
              disabled={postUploading}
              className="flex-1 min-h-[44px] rounded-xl btn-cta-emerald disabled:opacity-60 text-sm font-bold"
            >
              نشر للثلاثي فقط
            </button>
            <button
              type="button"
              onClick={() => setShowPostModal(false)}
              className="min-h-[44px] px-4 rounded-xl btn-surface-pill text-xs font-medium"
            >
              إلغاء
            </button>
          </div>
        </form>
      </ActionModal>

      <ImageLightboxModal
        open={Boolean(
          (zoomTarget?.kind === 'post' &&
            posts.find((p) => p.id === zoomTarget.id)?.imageUrl) ||
            (zoomTarget?.kind === 'comment' &&
              postComments.find((c) => c.id === zoomTarget.id)?.imageUrl)
        )}
        onClose={() => setZoomTarget(null)}
        imageUrl={
          (zoomTarget?.kind === 'post'
            ? posts.find((p) => p.id === zoomTarget.id)?.imageUrl
            : zoomTarget?.kind === 'comment'
              ? postComments.find((c) => c.id === zoomTarget.id)?.imageUrl
              : '') ?? ''
        }
        title={
          zoomTarget?.kind === 'post'
            ? posts.find((p) => p.id === zoomTarget.id)?.title ?? ''
            : zoomTarget?.author?.name
              ? `صورة تعليق ${zoomTarget.author.name}`
              : 'صورة تعليق'
        }
        subtitle={(() => {
          if (zoomTarget?.kind === 'post') {
            const zp = posts.find((p) => p.id === zoomTarget.id);
            return zp ? `${zoomTarget.author?.name ?? ''} · ${zp.createdAt}` : undefined;
          }
          if (zoomTarget?.kind === 'comment') {
            const zc = postComments.find((c) => c.id === zoomTarget.id);
            return zc ? `${zoomTarget.author?.name ?? ''} · ${zc.createdAt}` : undefined;
          }
          return undefined;
        })()}
        body={
          zoomTarget?.kind === 'post'
            ? posts.find((p) => p.id === zoomTarget.id)?.body
            : zoomTarget?.kind === 'comment'
              ? postComments.find((c) => c.id === zoomTarget.id)?.text || undefined
              : undefined
        }
        liked={(() => {
          if (zoomTarget?.kind === 'post') {
            const zp = posts.find((p) => p.id === zoomTarget.id);
            return Boolean(zp && (zp.likes ?? []).includes(activeMember.id));
          }
          if (zoomTarget?.kind === 'comment') {
            const zc = postComments.find((c) => c.id === zoomTarget.id);
            return Boolean(zc && (zc.likes ?? []).includes(activeMember.id));
          }
          return false;
        })()}
        likesCount={(() => {
          if (zoomTarget?.kind === 'post') {
            return posts.find((p) => p.id === zoomTarget.id)?.likes?.length ?? 0;
          }
          if (zoomTarget?.kind === 'comment') {
            return (
              postComments.find((c) => c.id === zoomTarget.id)?.likes?.length ?? 0
            );
          }
          return 0;
        })()}
        onToggleLike={
          zoomTarget?.kind === 'post'
            ? () => togglePostLike(zoomTarget.id)
            : zoomTarget?.kind === 'comment'
              ? () => toggleCommentLike(zoomTarget.id)
              : undefined
        }
        onDoubleTapLike={
          zoomTarget?.kind === 'post'
            ? () => togglePostLike(zoomTarget.id, { fromDoubleTap: true })
            : undefined
        }
        disliked={(() => {
          if (zoomTarget?.kind === 'post') {
            const zp = posts.find((p) => p.id === zoomTarget.id);
            return Boolean(zp && (zp.dislikes ?? []).includes(activeMember.id));
          }
          if (zoomTarget?.kind === 'comment') {
            const zc = postComments.find((c) => c.id === zoomTarget.id);
            return Boolean(zc && (zc.dislikes ?? []).includes(activeMember.id));
          }
          return false;
        })()}
        dislikesCount={(() => {
          if (zoomTarget?.kind === 'post') {
            return (
              posts.find((p) => p.id === zoomTarget.id)?.dislikes?.length ?? 0
            );
          }
          if (zoomTarget?.kind === 'comment') {
            return (
              postComments.find((c) => c.id === zoomTarget.id)?.dislikes?.length ??
              0
            );
          }
          return 0;
        })()}
        onToggleDislike={
          zoomTarget?.kind === 'post'
            ? () => togglePostDislike(zoomTarget.id)
            : zoomTarget?.kind === 'comment'
              ? () => toggleCommentDislike(zoomTarget.id)
              : undefined
        }
      />
    </div>
  );
}
