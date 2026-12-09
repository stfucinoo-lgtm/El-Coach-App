import { useCallback, useEffect, useRef, useState } from 'react';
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
import { sanitizeAudioDataUrl } from '../../services/firestoreSync';
import { SquadWebRtcMesh, startMicLevelMonitor } from '../../services/webrtcCall';
import { useClub } from '../../store/ClubContext';
import type { MemberId } from '../../types/club';
import { compressPhotoFile } from '../../utils/imageResize';
import { ActionModal } from '../common/ActionModal';
import { MemberAvatar } from '../common/MemberAvatar';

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

const MAX_VOICE_SECONDS = 40;
const PLAYBACK_SPEEDS = [1, 1.5, 2] as const;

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
    totalDuration > 0 ? Math.min(100, Math.round((currentTime / totalDuration) * 100)) : 0;

  return (
    <div className="bg-[#0B0E14]/90 border border-[#2F3B52] rounded-lg px-3 py-2 flex items-center gap-2.5 min-w-[210px]">
      <audio
        ref={audioRef}
        src={audioUrl}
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
        className="w-9 h-9 rounded-lg bg-[#E5A93C] hover:bg-[#d6992d] text-[#0B0E14] flex items-center justify-center shrink-0 transition-colors"
      >
        {playing ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
      </button>

      <div className="flex-1 min-w-0 space-y-1">
        <div className="h-1.5 rounded-full bg-[#1C2331] overflow-hidden">
          <div
            className="h-full bg-[#E5A93C] transition-all"
            style={{ width: `${progress}%` }}
          />
        </div>
        <div className="flex items-center justify-between text-[10px] font-mono-nums text-[#94A3B8]">
          <span>{formatSeconds(playing ? currentTime : totalDuration)}</span>
          <span>رسالة صوتية</span>
        </div>
      </div>

      <button
        type="button"
        onClick={cycleSpeed}
        aria-label="تغيير سرعة التشغيل"
        className="min-w-[38px] min-h-[30px] px-1.5 rounded-md bg-[#1A2130] border border-[#2F3B52] text-[11px] font-bold font-mono-nums text-[#E5A93C] hover:border-[#E5A93C] transition-colors shrink-0"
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
}: {
  stream: MediaStream;
  muted: boolean;
  showVideo: boolean;
  memberName: string;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    if (videoRef.current && showVideo) {
      videoRef.current.srcObject = stream;
    }
    if (audioRef.current) {
      audioRef.current.srcObject = stream;
    }
  }, [stream, showVideo]);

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
          className="w-full h-36 rounded-lg object-cover bg-[#0B0E14] border border-[#242D3F]"
        />
      )}
    </>
  );
}

export function CommsSection() {
  const {
    members,
    activeMember,
    districts,
    messages,
    snaps,
    posts,
    cloudConnected,
    callPeers,
    callSignals,
    sendMessage,
    sendVoiceMessage,
    sendPollMessage,
    voteChatPoll,
    toggleMessageReaction,
    sendInstantSnap,
    toggleSnapReaction,
    addPrivatePost,
    togglePostAcknowledge,
    joinCloudCall,
    updateCloudCallState,
    leaveCloudCall,
    sendWebRtcSignal,
    consumeWebRtcSignal,
  } = useClub();

  const [tab, setTab] = useState<CommsTab>('chat');

  // Chat state
  const [msgText, setMsgText] = useState('');
  const [voiceRecording, setVoiceRecording] = useState(false);
  const [voiceSeconds, setVoiceSeconds] = useState(0);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recorderChunksRef = useRef<Blob[]>([]);
  const recorderStreamRef = useRef<MediaStream | null>(null);
  const voiceTimerRef = useRef<number | null>(null);
  const voiceSecondsRef = useRef(0);
  const discardVoiceRef = useRef(false);

  // Quick Poll modal state
  const [showPollModal, setShowPollModal] = useState(false);
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState<string[]>(['', '']);

  // Real WebRTC Call state
  const [inCall, setInCall] = useState(false);
  const [callMode, setCallMode] = useState<'audio' | 'video'>('audio');
  const [micMuted, setMicMuted] = useState(false);
  const [camOff, setCamOff] = useState(true);
  const [speakerOn, setSpeakerOn] = useState(true);
  const [callError, setCallError] = useState<string | null>(null);
  const [micLevel, setMicLevel] = useState(0);
  const [remoteStreams, setRemoteStreams] = useState<Partial<Record<MemberId, MediaStream>>>({});
  const [peerConnStates, setPeerConnStates] = useState<
    Partial<Record<MemberId, RTCPeerConnectionState>>
  >({});

  const callSessionIdRef = useRef<string>('');
  const localStreamRef = useRef<MediaStream | null>(null);
  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const meshRef = useRef<SquadWebRtcMesh | null>(null);
  const stopMicMonitorRef = useRef<(() => void) | null>(null);

  // Instant snap state
  const [showSnapModal, setShowSnapModal] = useState(false);
  const [snapCaption, setSnapCaption] = useState('');
  const [snapDistrict, setSnapDistrict] = useState(districts[0]?.loreName ?? 'ولاية وهران');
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

  // Clean up voice timer & recorder on unmount
  useEffect(() => {
    return () => {
      if (voiceTimerRef.current !== null) {
        window.clearInterval(voiceTimerRef.current);
      }
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        discardVoiceRef.current = true;
        mediaRecorderRef.current.stop();
      }
      if (recorderStreamRef.current) {
        recorderStreamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  const stopCallResources = useCallback(
    (notifyRemote = true) => {
      if (stopMicMonitorRef.current) {
        stopMicMonitorRef.current();
        stopMicMonitorRef.current = null;
      }
      if (meshRef.current) {
        const activeOtherSeats = notifyRemote
          ? callPeers.filter((p) => p.active && p.id !== activeMember.id).map((p) => p.id)
          : [];
        meshRef.current.destroy(activeOtherSeats);
        meshRef.current = null;
      }
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((t) => t.stop());
        localStreamRef.current = null;
      }
      if (localVideoRef.current) {
        localVideoRef.current.srcObject = null;
      }
      setMicLevel(0);
      setRemoteStreams({});
      setPeerConnStates({});
    },
    [activeMember.id, callPeers]
  );

  // Clean up WebRTC call on unmount
  useEffect(() => {
    return () => {
      if (inCall) {
        stopCallResources(true);
        void leaveCloudCall();
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync local video preview element whenever stream or camera state changes
  useEffect(() => {
    if (localVideoRef.current && localStreamRef.current && !camOff) {
      localVideoRef.current.srcObject = localStreamRef.current;
    }
  }, [inCall, camOff]);

  // Sync WebRTC peers when Firestore callPeers update
  useEffect(() => {
    if (!inCall || !cloudConnected || !meshRef.current) return;
    void meshRef.current.syncPeers(callPeers);
  }, [inCall, cloudConnected, callPeers]);

  // Handle incoming WebRTC signaling packets from Firestore
  useEffect(() => {
    if (!inCall || !cloudConnected || !meshRef.current || callSignals.length === 0) return;
    void meshRef.current.handleSignals(callSignals);
  }, [inCall, cloudConnected, callSignals]);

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
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setVoiceError('المتصفح الحالي لا يدعم تسجيل الرسائل الصوتية.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      recorderStreamRef.current = stream;
      recorderChunksRef.current = [];
      discardVoiceRef.current = false;
      voiceSecondsRef.current = 0;
      setVoiceSeconds(0);

      const mimeType = pickSupportedAudioMime();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType, audioBitsPerSecond: 24_000 })
        : new MediaRecorder(stream, { audioBitsPerSecond: 24_000 });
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
            setVoiceError('حجم المقطع الصوتي كبير للحفظ — سجل رسالة أقصر (حتى 35 ثانية).');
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

  const handleStartCall = async (mode: 'audio' | 'video') => {
    setCallError(null);
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setCallError('المتصفح الحالي لا يدعم مكالمات WebRTC الصوتية.');
      return;
    }

    let stream: MediaStream;
    let actualMode = mode;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: mode === 'video',
      });
    } catch {
      if (mode === 'video') {
        try {
          stream = await navigator.mediaDevices.getUserMedia({ audio: true });
          actualMode = 'audio';
          setCallError('تعذر تشغيل الكاميرا، تم فتح المكالمة بالصوت فقط.');
        } catch {
          setCallError('تعذر الوصول للميكروفون — تحقق من أذونات الجهاز.');
          return;
        }
      } else {
        setCallError('تعذر الوصول للميكروفون — تحقق من أذونات الجهاز.');
        return;
      }
    }

    const sessionId = `sess_${Date.now()}`;
    callSessionIdRef.current = sessionId;
    localStreamRef.current = stream;

    const hasVideo = stream.getVideoTracks().length > 0;
    setCallMode(actualMode);
    setMicMuted(false);
    setCamOff(!hasVideo);
    setInCall(true);

    let lastLevelAt = 0;
    let lastLevelVal = -1;
    stopMicMonitorRef.current = startMicLevelMonitor(stream, (lvl) => {
      const now = Date.now();
      if (now - lastLevelAt > 110 && Math.abs(lvl - lastLevelVal) >= 4) {
        lastLevelAt = now;
        lastLevelVal = lvl;
        setMicLevel(lvl);
      }
    });

    const mesh = new SquadWebRtcMesh(activeMember.id, sessionId, {
      onRemoteStream: (seatId, remoteStream) => {
        setRemoteStreams((prev) => {
          const next = { ...prev };
          if (remoteStream) {
            next[seatId] = remoteStream;
          } else {
            delete next[seatId];
          }
          return next;
        });
      },
      onPeerConnectionState: (seatId, state) => {
        setPeerConnStates((prev) => ({ ...prev, [seatId]: state }));
      },
      onSendSignal: (toSeat, kind, payload) => {
        if (cloudConnected) {
          sendWebRtcSignal(toSeat, sessionId, kind, payload);
        }
      },
      onConsumeSignal: (signalId) => {
        if (cloudConnected) {
          consumeWebRtcSignal(signalId);
        }
      },
    });
    mesh.setLocalStream(stream);
    meshRef.current = mesh;

    if (cloudConnected) {
      await joinCloudCall(actualMode, false, hasVideo, sessionId);
      await mesh.syncPeers(callPeers);
    }
  };

  const handleToggleMicMute = () => {
    const nextMuted = !micMuted;
    if (localStreamRef.current) {
      localStreamRef.current.getAudioTracks().forEach((t) => {
        t.enabled = !nextMuted;
      });
    }
    setMicMuted(nextMuted);
    if (cloudConnected && callSessionIdRef.current) {
      updateCloudCallState({
        mode: callMode,
        micMuted: nextMuted,
        camOn: !camOff,
        sessionId: callSessionIdRef.current,
      });
    }
  };

  const handleToggleCamera = async () => {
    const nextCamOff = !camOff;
    const stream = localStreamRef.current;

    if (!nextCamOff && stream && stream.getVideoTracks().length === 0) {
      try {
        const videoStream = await navigator.mediaDevices.getUserMedia({ video: true });
        const vTrack = videoStream.getVideoTracks()[0];
        if (vTrack) {
          stream.addTrack(vTrack);
          meshRef.current?.setLocalStream(stream);
          setCallMode('video');
        }
      } catch {
        setCallError('تعذر تشغيل الكاميرا على هذا الجهاز.');
        return;
      }
    } else if (stream) {
      stream.getVideoTracks().forEach((t) => {
        t.enabled = !nextCamOff;
      });
    }

    setCamOff(nextCamOff);
    if (cloudConnected && callSessionIdRef.current) {
      updateCloudCallState({
        mode: nextCamOff ? 'audio' : 'video',
        micMuted,
        camOn: !nextCamOff,
        sessionId: callSessionIdRef.current,
      });
    }
  };

  const handleHangUp = async () => {
    stopCallResources(true);
    setInCall(false);
    setCallError(null);
    if (cloudConnected) {
      await leaveCloudCall();
    }
  };

  const handleSnapFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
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

  const handlePostFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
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

  const activeRemotePeersCount = callPeers.filter(
    (p) => p.active && p.id !== activeMember.id
  ).length;

  return (
    <div className="space-y-5">
      {/* Comms Sub-navigation Frosted Capsule Tabs */}
      <div className="bg-white/[0.04] backdrop-blur-xl border border-white/10 rounded-full p-1 flex items-center gap-1 overflow-x-auto no-scrollbar">
        {[
          { id: 'chat', label: 'الدردشة', icon: MessageSquare },
          {
            id: 'call',
            label: activeRemotePeersCount > 0 ? 'مكالمة جارية' : 'الاتصال',
            icon: Phone,
          },
          { id: 'instant', label: 'لحظات فورية', icon: Camera },
          { id: 'posts', label: 'المنشورات', icon: FileText },
        ].map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id as CommsTab)}
              className={`flex-1 min-h-[42px] px-4 py-2 rounded-full text-xs font-semibold flex items-center justify-center gap-1.5 transition-all whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-[#E5A93C] text-[#0B0E14] shadow-sm'
                  : 'text-[#94A3B8] hover:text-[#EDF1F7] hover:bg-white/[0.06]'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* 1. Private 3-Member Encrypted Chat (Text + Voice Notes + Quick Polls) */}
      {tab === 'chat' && (
        <section className="bg-[#121724]/82 backdrop-blur-xl border border-white/10 rounded-3xl overflow-hidden flex flex-col min-h-[500px]">
          <div className="px-5 py-3.5 border-b border-white/10 flex flex-wrap items-center justify-between gap-2 bg-[#0B0E14]/55">
            <div className="flex items-center gap-2">
              <Lock className="w-4 h-4 text-[#E5A93C]" />
              <h2 className="text-base font-bold font-display text-[#EDF1F7]">
                غرفة الثلاثي الخاصة
              </h2>
            </div>
            <div className="flex items-center gap-3 text-xs text-[#94A3B8]">
              {members.map((m) => (
                <span key={m.id} className={PRESENCE_META[m.presence].colorClass}>
                  {m.name.split(' ')[0]} · {PRESENCE_META[m.presence].label}
                </span>
              ))}
            </div>
          </div>

          <div className="flex-1 p-4 sm:p-5 space-y-3.5 overflow-y-auto max-h-[480px]">
            {messages.length === 0 ? (
              <div className="h-full min-h-[260px] flex items-center justify-center text-center text-xs text-[#64748B]">
                لا توجد رسائل بعد — ابدأ المحادثة الأولى للثلاثي.
              </div>
            ) : (
              messages.map((msg) => {
                const sender = members.find((m) => m.id === msg.senderId);
                const isMine = msg.senderId === activeMember.id;
                const pMeta = sender ? PRESENCE_META[sender.presence] : null;
                const pollTotalVotes = msg.poll
                  ? msg.poll.options.reduce((sum, opt) => sum + opt.votes.length, 0)
                  : 0;

                return (
                  <div
                    key={msg.id}
                    className={`flex gap-3 ${isMine ? 'flex-row-reverse' : ''}`}
                  >
                    {sender && (
                      <MemberAvatar
                        name={sender.name}
                        avatarUrl={sender.avatarUrl}
                        accentColor={sender.accentColor}
                        size="sm"
                      />
                    )}
                    <div
                      className={`max-w-[85%] sm:max-w-[70%] rounded-3xl px-4 py-3 border space-y-2 ${
                        isMine
                          ? 'rounded-tl-md bg-[#E5A93C]/[0.11] border-[#E5A93C]/35'
                          : 'rounded-tr-md bg-white/[0.04] border-white/10'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-4 text-[11px] text-[#94A3B8]">
                        <span>
                          <strong className="text-[#EDF1F7]">{sender?.name}</strong> ·{' '}
                          <span className={pMeta?.colorClass}>{pMeta?.label}</span>
                        </span>
                        <span className="font-mono-nums">{msg.createdAt}</span>
                      </div>

                      {msg.kind === 'voice' && msg.audioUrl ? (
                        <VoiceMessageBubble
                          audioUrl={msg.audioUrl}
                          durationSec={msg.audioDurationSec}
                        />
                      ) : msg.kind === 'poll' && msg.poll ? (
                        <div className="space-y-2 min-w-[220px]">
                          <div className="flex items-center gap-1.5 text-sm font-bold text-[#EDF1F7]">
                            <BarChart2 className="w-4 h-4 text-[#E5A93C] shrink-0" />
                            <span>{msg.poll.question}</span>
                          </div>
                          <div className="space-y-1.5">
                            {msg.poll.options.map((opt) => {
                              const voted = opt.votes.includes(activeMember.id);
                              const pct =
                                pollTotalVotes > 0
                                  ? Math.round((opt.votes.length / pollTotalVotes) * 100)
                                  : 0;
                              const voterNames = opt.votes
                                .map((vid) => members.find((m) => m.id === vid)?.name.split(' ')[0])
                                .filter(Boolean);

                              return (
                                <button
                                  key={opt.id}
                                  type="button"
                                  onClick={() => voteChatPoll(msg.id, opt.id)}
                                  className={`w-full rounded-2xl border px-3 py-2 text-right transition-colors relative overflow-hidden ${
                                    voted
                                      ? 'border-[#E5A93C] bg-[#E5A93C]/12'
                                      : 'border-white/10 bg-[#0B0E14]/55 hover:border-white/25'
                                  }`}
                                >
                                  <div
                                    className="absolute inset-y-0 right-0 bg-[#E5A93C]/15 transition-all pointer-events-none"
                                    style={{ width: `${pct}%` }}
                                  />
                                  <div className="relative flex items-center justify-between gap-2 text-xs">
                                    <span className="font-semibold text-[#EDF1F7] flex items-center gap-1.5">
                                      {voted && <Check className="w-3.5 h-3.5 text-[#E5A93C]" />}
                                      <span>{opt.text}</span>
                                    </span>
                                    <span className="font-mono-nums text-[11px] text-[#E5A93C]">
                                      {opt.votes.length} ({pct}%)
                                    </span>
                                  </div>
                                  {voterNames.length > 0 && (
                                    <div className="relative text-[10px] text-[#94A3B8] mt-0.5">
                                      {voterNames.join('، ')}
                                    </div>
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      ) : (
                        <p className="text-sm text-[#EDF1F7] leading-relaxed">{msg.text}</p>
                      )}

                      <div className="flex items-center justify-between gap-3 pt-1 text-[11px] text-[#64748B]">
                        <span>{msg.encryptedTag}</span>
                        <button
                          type="button"
                          onClick={() => toggleMessageReaction(msg.id)}
                          className={`flex items-center gap-1 px-2.5 py-0.5 rounded-full border transition-colors ${
                            msg.reactions.includes(activeMember.id)
                              ? 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                              : 'border-white/10 text-[#94A3B8] hover:text-[#EDF1F7]'
                          }`}
                        >
                          <Heart className="w-3 h-3" />
                          <span className="font-mono-nums">{msg.reactions.length}</span>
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
              className="mx-4 mb-2 flex items-center justify-between gap-2 rounded-lg bg-rose-500/10 border border-rose-500/35 px-3 py-2 text-xs text-rose-300"
            >
              <span className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{voiceError}</span>
              </span>
              <button
                type="button"
                onClick={() => setVoiceError(null)}
                className="text-rose-200 hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Chat Composer Bar */}
          <div className="p-3.5 sm:p-4 border-t border-white/10 bg-[#0B0E14]/65 space-y-2">
            {voiceRecording ? (
              <div className="flex items-center justify-between gap-3 bg-white/[0.04] border border-rose-500/45 rounded-full px-4 py-2">
                <div className="flex items-center gap-2.5 text-xs text-rose-300 font-semibold">
                  <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-pulse" />
                  <span>جاري التسجيل الصوتي...</span>
                  <span className="font-mono-nums text-[#EDF1F7]">
                    {formatSeconds(voiceSeconds)} / {formatSeconds(MAX_VOICE_SECONDS)}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => stopVoiceRecording(true)}
                    className="min-h-[36px] px-3 rounded-full bg-white/10 text-xs text-[#CBD5E1] hover:text-white"
                  >
                    إلغاء
                  </button>
                  <button
                    type="button"
                    onClick={() => stopVoiceRecording(false)}
                    className="min-h-[36px] px-4 rounded-full bg-[#E5A93C] text-[#0B0E14] text-xs font-bold flex items-center gap-1.5"
                  >
                    <Square className="w-3.5 h-3.5" />
                    <span>إرسال</span>
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSendMsg} className="flex flex-wrap sm:flex-nowrap gap-2">
                <input
                  type="text"
                  aria-label="نص الرسالة الخاصة"
                  value={msgText}
                  onChange={(e) => setMsgText(e.target.value)}
                  placeholder={`اكتب رسالة باسم ${activeMember.name}...`}
                  className="flex-1 min-w-[180px] min-h-[44px] bg-white/[0.04] border border-white/10 focus:border-[#E5A93C]/50 rounded-full px-4 text-sm text-[#EDF1F7] outline-none"
                />
                <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
                  <button
                    type="button"
                    onClick={() => void startVoiceRecording()}
                    title="إرسال رسالة صوتية"
                    aria-label="تسجيل رسالة صوتية"
                    className="min-h-[44px] px-3.5 rounded-full bg-white/[0.05] hover:bg-white/10 border border-white/10 text-[#EDF1F7] text-xs font-semibold flex items-center gap-1.5"
                  >
                    <Mic className="w-4 h-4 text-[#E5A93C]" />
                    <span className="hidden sm:inline">صوت</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowPollModal(true)}
                    title="إنشاء استطلاع سريع"
                    aria-label="إنشاء استطلاع سريع"
                    className="min-h-[44px] px-3.5 rounded-full bg-white/[0.05] hover:bg-white/10 border border-white/10 text-[#EDF1F7] text-xs font-semibold flex items-center gap-1.5"
                  >
                    <BarChart2 className="w-4 h-4 text-[#E5A93C]" />
                    <span>استطلاع</span>
                  </button>
                  <button
                    type="submit"
                    className="min-h-[44px] px-5 rounded-full bg-[#E5A93C] hover:bg-[#d6992d] text-[#0B0E14] text-sm font-bold flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Send className="w-4 h-4" />
                    <span>إرسال</span>
                  </button>
                </div>
              </form>
            )}
          </div>
        </section>
      )}

      {/* 2. Real WebRTC Audio/Video Call Room */}
      {tab === 'call' && (
        <section className="bg-[#121724]/82 backdrop-blur-xl border border-white/10 rounded-3xl p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 text-xs text-emerald-400">
                <Shield className="w-4 h-4" />
                <span>اتصال مشفر WebRTC مباشر</span>
              </div>
              <h2 className="text-lg font-bold font-display text-[#EDF1F7] mt-1">
                {inCall
                  ? `مكالمة ${callMode === 'video' ? 'مرئية' : 'صوتية'} نشطة للثلاثي`
                  : 'غرفة الاتصال الآمن للثلاثي'}
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {!inCall ? (
                <>
                  <button
                    type="button"
                    onClick={() => void handleStartCall('audio')}
                    className="min-h-[44px] px-4 rounded-full bg-emerald-500 hover:bg-emerald-400 text-[#0B0E14] text-xs font-bold flex items-center gap-2"
                  >
                    <Phone className="w-4 h-4" />
                    <span>
                      {activeRemotePeersCount > 0 ? 'انضمام للمكالمة' : 'اتصال صوتي'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleStartCall('video')}
                    className="min-h-[44px] px-4 rounded-full bg-[#E5A93C] hover:bg-[#d6992d] text-[#0B0E14] text-xs font-bold flex items-center gap-2"
                  >
                    <Video className="w-4 h-4" />
                    <span>اتصال مرئي</span>
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleHangUp()}
                  className="min-h-[44px] px-4 rounded-full bg-rose-500 hover:bg-rose-400 text-white text-xs font-bold flex items-center gap-2"
                >
                  <PhoneOff className="w-4 h-4" />
                  <span>إنهاء المكالمة</span>
                </button>
              )}
            </div>
          </div>

          {callError && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-2xl bg-rose-500/10 border border-rose-500/35 px-3.5 py-2.5 text-xs text-rose-300"
            >
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{callError}</span>
            </div>
          )}

          {!cloudConnected && (
            <div className="rounded-2xl bg-amber-500/10 border border-amber-500/30 px-4 py-3 text-xs text-amber-200 leading-relaxed">
              تعمل المكالمات الصوتية الحقيقية بين الهواتف عبر المزامنة السحابية (Google). حالياً يمكنك تجربة الميكروفون والكاميرا محلياً، وعند ربط Google من الملف الشخصي سيتصل الثلاثي مباشرة.
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {members.map((m) => {
              const isMe = m.id === activeMember.id;
              const cloudPeer = callPeers.find((p) => p.id === m.id && p.active);
              const remoteStream = remoteStreams[m.id];
              const connState = peerConnStates[m.id];
              const isPeerInCall = isMe ? inCall : Boolean(cloudPeer || remoteStream);
              const showRemoteVideo = Boolean(remoteStream && cloudPeer?.camOn);

              let statusText = `الحالة: ${PRESENCE_META[m.presence].label}`;
              if (isMe && inCall) {
                statusText = micMuted ? 'الميكروفون مكتوم' : 'صوتك متصل الآن';
              } else if (!isMe && cloudPeer) {
                if (connState === 'connected') {
                  statusText = cloudPeer.micMuted ? 'متصل (صامت)' : 'متصل بالبث الصوتي المباشر';
                } else if (connState === 'connecting' || connState === 'new') {
                  statusText = 'جاري تأسيس اتصال WebRTC...';
                } else if (connState === 'failed') {
                  statusText = 'تعذر اختراق الشبكة (جرب إعادة الاتصال)';
                } else {
                  statusText = 'متواجد في الغرفة';
                }
              } else if (inCall && !isMe) {
                statusText = 'بانتظار انضمامه للمكالمة';
              }

              return (
                <div
                  key={m.id}
                  className={`bg-[#0B0E14]/60 border rounded-3xl p-5 flex flex-col items-center text-center gap-3 ${
                    isPeerInCall ? 'border-emerald-500/45' : 'border-white/10'
                  }`}
                >
                  {isMe && inCall && !camOff ? (
                    <video
                      ref={localVideoRef}
                      autoPlay
                      muted
                      playsInline
                      aria-label="معاينة الكاميرا المحلية"
                      className="w-full h-36 rounded-lg object-cover bg-[#131822] border border-[#242D3F]"
                    />
                  ) : !isMe && remoteStream ? (
                    <>
                      <RemoteStreamAudioVideo
                        stream={remoteStream}
                        muted={!speakerOn}
                        showVideo={showRemoteVideo}
                        memberName={m.name}
                      />
                      {!showRemoteVideo && (
                        <MemberAvatar
                          name={m.name}
                          avatarUrl={m.avatarUrl}
                          accentColor={m.accentColor}
                          size="lg"
                        />
                      )}
                    </>
                  ) : (
                    <MemberAvatar
                      name={m.name}
                      avatarUrl={m.avatarUrl}
                      accentColor={m.accentColor}
                      size="lg"
                    />
                  )}

                  <div>
                    <div className="text-base font-bold text-[#EDF1F7]">{m.name}</div>
                    <div className="text-xs text-[#94A3B8] mt-0.5">{m.deviceLabel}</div>
                  </div>

                  {isMe && inCall && (
                    <div className="w-full max-w-[180px] space-y-1">
                      <div className="h-1.5 rounded-full bg-[#1C2331] overflow-hidden">
                        <div
                          className={`h-full transition-all ${
                            micMuted ? 'bg-rose-500' : 'bg-emerald-400'
                          }`}
                          style={{ width: `${micMuted ? 0 : Math.max(6, micLevel)}%` }}
                        />
                      </div>
                      <div className="text-[10px] text-[#64748B] flex items-center justify-center gap-1">
                        <Radio className="w-3 h-3 text-emerald-400" />
                        <span>مستوى الميكروفون المباشر</span>
                      </div>
                    </div>
                  )}

                  <div
                    className={`text-xs font-medium ${
                      isPeerInCall ? 'text-emerald-300' : 'text-[#94A3B8]'
                    }`}
                  >
                    {statusText}
                  </div>
                </div>
              );
            })}
          </div>

          {inCall && (
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={handleToggleMicMute}
                className={`min-h-[44px] px-4 rounded-full border text-xs font-medium flex items-center gap-2 ${
                  micMuted
                    ? 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                    : 'bg-white/[0.04] border-white/10 text-[#EDF1F7]'
                }`}
              >
                {micMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                <span>{micMuted ? 'إلغاء الكتم' : 'كتم الصوت'}</span>
              </button>

              <button
                type="button"
                onClick={() => void handleToggleCamera()}
                className={`min-h-[44px] px-4 rounded-full border text-xs font-medium flex items-center gap-2 ${
                  camOff
                    ? 'bg-white/[0.04] border-white/10 text-[#94A3B8]'
                    : 'bg-sky-500/15 border-sky-500/40 text-sky-300'
                }`}
              >
                {camOff ? <VideoOff className="w-4 h-4" /> : <Video className="w-4 h-4" />}
                <span>{camOff ? 'تشغيل الكاميرا' : 'إيقاف الكاميرا'}</span>
              </button>

              <button
                type="button"
                onClick={() => setSpeakerOn((v) => !v)}
                className="min-h-[44px] px-4 rounded-full bg-white/[0.04] border border-white/10 text-xs font-medium text-[#EDF1F7] flex items-center gap-2"
              >
                {speakerOn ? (
                  <Volume2 className="w-4 h-4 text-[#E5A93C]" />
                ) : (
                  <VolumeX className="w-4 h-4 text-rose-300" />
                )}
                <span>{speakerOn ? 'السماعة: تعمل' : 'السماعة مكتومة'}</span>
              </button>
            </div>
          )}
        </section>
      )}

      {/* 3. Instant Photo Snaps (Full-Bleed Portrait BeReal Cards) */}
      {tab === 'instant' && (
        <section className="space-y-4">
          <div className="bg-[#121724]/82 backdrop-blur-xl border border-white/10 rounded-3xl px-5 py-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Camera className="w-5 h-5 text-[#E5A93C]" />
              <div>
                <h3 className="text-base font-bold font-display text-[#EDF1F7]">
                  اللحظات الفورية ({snaps.length})
                </h3>
                <p className="text-xs text-[#94A3B8]">
                  لقطات ميدانية حية بين الثلاثي
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowSnapModal(true)}
              className="min-h-[42px] px-4 rounded-full bg-[#E5A93C] hover:bg-[#d6992d] text-[#0B0E14] text-xs font-bold flex items-center gap-1.5 whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>إرسال لحظة</span>
            </button>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-3 gap-3.5">
            {snaps.length === 0 ? (
              <div className="col-span-2 lg:col-span-3 bg-[#121724]/60 border border-dashed border-white/10 rounded-3xl p-8 text-center text-xs text-[#94A3B8]">
                لا توجد صور فورية بعد — التقط أول لحظة ميدانية.
              </div>
            ) : (
              snaps.map((snap) => {
                const sender = members.find((m) => m.id === snap.senderId);
                const reacted = snap.reactions.includes(activeMember.id);
                return (
                  <article
                    key={snap.id}
                    className="aspect-[3/4] rounded-3xl overflow-hidden relative border border-white/10 bg-[#0B0E14] group"
                  >
                    <img
                      src={snap.imageUrl}
                      alt={snap.caption}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/25 to-black/35 pointer-events-none" />

                    {/* Top Row: Sender + Reaction */}
                    <div className="absolute top-3 inset-x-3 flex items-center justify-between gap-2">
                      <span className="px-2.5 py-1 rounded-full bg-black/50 backdrop-blur-md border border-white/15 text-[11px] font-bold text-white truncate max-w-[68%]">
                        {sender?.name}
                      </span>
                      <button
                        type="button"
                        onClick={() => toggleSnapReaction(snap.id)}
                        aria-label={`تفاعل على صورة ${sender?.name ?? ''}`}
                        className={`min-h-[32px] px-2.5 rounded-full backdrop-blur-md border text-[11px] font-semibold flex items-center gap-1 transition-colors ${
                          reacted
                            ? 'bg-rose-500/80 border-rose-300/60 text-white'
                            : 'bg-black/45 border-white/15 text-white/90 hover:bg-black/65'
                        }`}
                      >
                        <Heart className="w-3 h-3" />
                        <span className="font-mono-nums">{snap.reactions.length}</span>
                      </button>
                    </div>

                    {/* Bottom Info Scrim */}
                    <div className="absolute bottom-3.5 inset-x-3.5 space-y-1">
                      <p className="text-xs sm:text-sm font-semibold text-white line-clamp-2 leading-snug">
                        {snap.caption}
                      </p>
                      <div className="flex items-center justify-between text-[10px] text-white/75">
                        <span className="truncate">{snap.districtName}</span>
                        <span className="shrink-0 font-mono-nums">{snap.createdAt}</span>
                      </div>
                    </div>
                  </article>
                );
              })
            )}
          </div>
        </section>
      )}

      {/* 4. Private 3-Member Posts & Diaries */}
      {tab === 'posts' && (
        <section className="space-y-4">
          <div className="bg-[#121724]/82 backdrop-blur-xl border border-white/10 rounded-3xl px-5 py-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <FileText className="w-5 h-5 text-[#E5A93C]" />
              <div>
                <h3 className="text-base font-bold font-display text-[#EDF1F7]">
                  المنشورات واليوميات الخاصة ({posts.length})
                </h3>
                <p className="text-xs text-[#94A3B8]">
                  تقارير ويوميات سرية للثلاثي فقط
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowPostModal(true)}
              className="min-h-[42px] px-4 rounded-full bg-[#E5A93C] hover:bg-[#d6992d] text-[#0B0E14] text-xs font-bold flex items-center gap-1.5 whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>منشور جديد</span>
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {posts.length === 0 ? (
              <div className="lg:col-span-2 bg-[#121724]/60 border border-dashed border-white/10 rounded-3xl p-8 text-center text-xs text-[#94A3B8]">
                لا توجد منشورات خاصة بعد — أضف أول منشور للثلاثي.
              </div>
            ) : (
              posts.map((post) => {
                const author = members.find((m) => m.id === post.authorId);
                const acked = post.acknowledgedBy.includes(activeMember.id);

                return (
                  <article
                    key={post.id}
                    className="bg-[#121724]/82 backdrop-blur-xl border border-white/10 rounded-3xl p-5 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        {author && (
                          <MemberAvatar
                            name={author.name}
                            avatarUrl={author.avatarUrl}
                            accentColor={author.accentColor}
                            size="sm"
                          />
                        )}
                        <div>
                          <h4 className="text-base font-bold font-display text-[#EDF1F7]">
                            {post.title}
                          </h4>
                          <div className="text-xs text-[#94A3B8]">
                            {author?.name} · {post.createdAt}
                          </div>
                        </div>
                      </div>
                    </div>

                    <p className="text-sm text-[#CBD5E1] leading-relaxed">{post.body}</p>

                    {post.imageUrl && (
                      <div className="aspect-[16/9] rounded-2xl overflow-hidden bg-[#0B0E14] border border-white/10">
                        <img
                          src={post.imageUrl}
                          alt={post.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      </div>
                    )}

                    <div className="pt-2.5 border-t border-white/[0.08] flex items-center justify-between text-xs text-[#94A3B8]">
                      <span>
                        اطّلع عليها: {post.acknowledgedBy.length} / 3 أعضاء
                      </span>
                      <button
                        type="button"
                        onClick={() => togglePostAcknowledge(post.id)}
                        className={`min-h-[36px] px-3.5 rounded-full border transition-colors ${
                          acked
                            ? 'bg-[#E5A93C]/15 border-[#E5A93C]/50 text-[#E5A93C]'
                            : 'bg-white/[0.04] border-white/10 text-[#CBD5E1]'
                        }`}
                      >
                        {acked ? 'تم الاطلاع ✓' : 'تأكيد الاطلاع'}
                      </button>
                    </div>
                  </article>
                );
              })
            )}
          </div>
        </section>
      )}

      {/* Pop-up Modal: Quick Poll */}
      <ActionModal
        open={showPollModal}
        onClose={() => setShowPollModal(false)}
        title="إنشاء استطلاع سريع"
        subtitle="تصويت بضغطة واحدة داخل غرفة الدردشة"
      >
        <form onSubmit={handleSubmitPoll} className="space-y-3.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {QUICK_POLL_TEMPLATES.map((tpl) => (
              <button
                key={tpl.label}
                type="button"
                onClick={() => {
                  setPollQuestion(tpl.question);
                  setPollOptions(tpl.options);
                }}
                className="px-2.5 py-1 rounded-lg bg-[#0B0E14] border border-[#242D3F] hover:border-[#E5A93C]/50 text-[11px] text-[#CBD5E1]"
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
            className="w-full min-h-[42px] bg-[#0B0E14] border border-[#242D3F] rounded-lg px-3 text-sm text-[#EDF1F7]"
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
                  className="flex-1 min-h-[40px] bg-[#0B0E14] border border-[#242D3F] rounded-lg px-3 text-xs text-[#EDF1F7]"
                />
                {pollOptions.length > 2 && (
                  <button
                    type="button"
                    onClick={() =>
                      setPollOptions(pollOptions.filter((_, itemIdx) => itemIdx !== idx))
                    }
                    aria-label={`حذف الخيار ${idx + 1}`}
                    className="min-w-[38px] min-h-[40px] rounded-lg bg-[#1A2130] text-rose-300 flex items-center justify-center"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}

            {pollOptions.length < 4 && (
              <button
                type="button"
                onClick={() => setPollOptions([...pollOptions, ''])}
                className="text-xs font-semibold text-[#E5A93C] flex items-center gap-1 pt-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>إضافة خيار</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 pt-1">
            <button
              type="submit"
              className="flex-1 min-h-[42px] rounded-lg bg-[#E5A93C] hover:bg-[#d6992d] text-[#0B0E14] text-sm font-bold"
            >
              نشر الاستطلاع في الدردشة
            </button>
            <button
              type="button"
              onClick={() => setShowPollModal(false)}
              className="min-h-[42px] px-4 rounded-lg bg-[#1A2130] text-xs text-[#CBD5E1]"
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
        <form onSubmit={handleSendSnap} className="space-y-3.5">
          <div className="aspect-[4/3] rounded-lg overflow-hidden bg-[#0B0E14] border border-[#242D3F]">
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
                className={`px-2.5 py-1.5 rounded-lg border text-xs ${
                  snapImage === preset.url
                    ? 'bg-[#E5A93C]/15 border-[#E5A93C] text-[#E5A93C]'
                    : 'bg-[#0B0E14] border-[#242D3F] text-[#94A3B8]'
                }`}
              >
                {preset.label}
              </button>
            ))}
            <label className="px-2.5 py-1.5 rounded-lg border border-[#242D3F] bg-[#1A2130] hover:bg-[#232D42] text-xs text-[#EDF1F7] flex items-center gap-1.5 cursor-pointer">
              <ImagePlus className="w-3.5 h-3.5 text-[#E5A93C]" />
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
              className="flex items-center gap-2 rounded-lg bg-rose-500/10 border border-rose-500/35 px-3 py-2 text-xs text-rose-300"
            >
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{snapUploadError}</span>
            </div>
          )}

          <select
            aria-label="المنطقة"
            value={snapDistrict}
            onChange={(e) => setSnapDistrict(e.target.value)}
            className="w-full min-h-[42px] bg-[#0B0E14] border border-[#242D3F] rounded-lg px-3 text-sm text-[#EDF1F7]"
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
            className="w-full min-h-[42px] bg-[#0B0E14] border border-[#242D3F] rounded-lg px-3 text-sm text-[#EDF1F7]"
          />

          <div className="flex items-center gap-2 pt-1">
            <button
              type="submit"
              disabled={snapUploading}
              className="flex-1 min-h-[42px] rounded-lg bg-[#E5A93C] hover:bg-[#d6992d] disabled:opacity-60 text-[#0B0E14] text-sm font-bold"
            >
              بث اللحظة للثلاثي
            </button>
            <button
              type="button"
              onClick={() => setShowSnapModal(false)}
              className="min-h-[42px] px-4 rounded-lg bg-[#1A2130] text-xs text-[#CBD5E1]"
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
        <form onSubmit={handleCreatePost} className="space-y-3.5">
          <input
            type="text"
            required
            autoFocus
            aria-label="عنوان المنشور"
            value={postTitle}
            onChange={(e) => setPostTitle(e.target.value)}
            placeholder="عنوان الملاحظة أو اليومية"
            className="w-full min-h-[42px] bg-[#0B0E14] border border-[#242D3F] rounded-lg px-3 text-sm text-[#EDF1F7]"
          />
          <textarea
            required
            rows={4}
            aria-label="محتوى المنشور"
            value={postBody}
            onChange={(e) => setPostBody(e.target.value)}
            placeholder="اكتب التفاصيل التي لا يراها أحد غير الثلاثي..."
            className="w-full bg-[#0B0E14] border border-[#242D3F] rounded-lg p-3 text-sm text-[#EDF1F7]"
          />

          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#CBD5E1]">
                إرفاق صورة (اختياري)
              </span>
              <div className="flex items-center gap-2">
                <label className="min-h-[34px] px-3 rounded-lg bg-[#1A2130] hover:bg-[#232D42] border border-[#2F3B52] text-xs font-medium text-[#EDF1F7] flex items-center gap-1.5 cursor-pointer transition-colors">
                  <ImagePlus className="w-3.5 h-3.5 text-[#E5A93C]" />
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
                    className="min-h-[34px] px-2.5 rounded-lg bg-rose-500/10 border border-rose-500/35 text-xs text-rose-300 flex items-center gap-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>إزالة</span>
                  </button>
                )}
              </div>
            </div>

            {postImage && (
              <div className="aspect-[16/9] rounded-lg overflow-hidden bg-[#0B0E14] border border-[#242D3F]">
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
                  className={`px-2.5 py-1 rounded-lg border text-[11px] ${
                    postImage === img.url
                      ? 'bg-[#E5A93C]/15 border-[#E5A93C] text-[#E5A93C]'
                      : 'bg-[#0B0E14] border-[#242D3F] text-[#94A3B8]'
                  }`}
                >
                  {img.label}
                </button>
              ))}
            </div>

            {postUploadError && (
              <div
                role="alert"
                className="flex items-center gap-2 rounded-lg bg-rose-500/10 border border-rose-500/35 px-3 py-2 text-xs text-rose-300"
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
              className="flex-1 min-h-[42px] rounded-lg bg-[#E5A93C] hover:bg-[#d6992d] disabled:opacity-60 text-[#0B0E14] text-sm font-bold"
            >
              نشر للثلاثي فقط
            </button>
            <button
              type="button"
              onClick={() => setShowPostModal(false)}
              className="min-h-[42px] px-4 rounded-lg bg-[#1A2130] text-xs text-[#CBD5E1]"
            >
              إلغاء
            </button>
          </div>
        </form>
      </ActionModal>
    </div>
  );
}
