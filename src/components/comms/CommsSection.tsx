import { useState } from 'react';
import {
  AlertCircle,
  Camera,
  FileText,
  Heart,
  ImagePlus,
  Lock,
  MessageSquare,
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  Plus,
  Send,
  Shield,
  Trash2,
  Video,
  VideoOff,
  Volume2,
} from 'lucide-react';
import { PRESENCE_META } from '../../data/seedData';
import { useClub } from '../../store/ClubContext';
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

export function CommsSection() {
  const {
    members,
    activeMember,
    districts,
    messages,
    snaps,
    posts,
    sendMessage,
    toggleMessageReaction,
    sendInstantSnap,
    toggleSnapReaction,
    addPrivatePost,
    togglePostAcknowledge,
  } = useClub();

  const [tab, setTab] = useState<CommsTab>('chat');

  // Chat state
  const [msgText, setMsgText] = useState('');

  // Call state
  const [inCall, setInCall] = useState(false);
  const [callMode, setCallMode] = useState<'audio' | 'video'>('audio');
  const [micMuted, setMicMuted] = useState(false);
  const [camOff, setCamOff] = useState(true);
  const [speakerOn, setSpeakerOn] = useState(true);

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

  const handleSendMsg = (e: React.FormEvent) => {
    e.preventDefault();
    if (!msgText.trim()) return;
    sendMessage(msgText);
    setMsgText('');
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

  return (
    <div className="space-y-5">
      {/* Comms Sub-navigation Segmented Tabs */}
      <div className="bg-[#131822] border border-[#242D3F] rounded-xl p-2 flex flex-wrap gap-1.5">
        {[
          { id: 'chat', label: 'الدردشة المشفرة', icon: MessageSquare },
          { id: 'call', label: 'الاتصال المشفر', icon: Phone },
          { id: 'instant', label: 'صور فورية (Instant)', icon: Camera },
          { id: 'posts', label: 'منشورات خاصة', icon: FileText },
        ].map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id as CommsTab)}
              className={`flex-1 min-w-[140px] min-h-[42px] px-3.5 py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 transition-colors whitespace-nowrap ${
                active
                  ? 'bg-[#E5A93C] text-[#0B0E14]'
                  : 'text-[#94A3B8] hover:text-[#EDF1F7] hover:bg-[#1A2130]'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* 1. Private 3-Member Encrypted Chat */}
      {tab === 'chat' && (
        <section className="bg-[#131822] border border-[#242D3F] rounded-xl overflow-hidden flex flex-col min-h-[480px]">
          <div className="px-5 py-3.5 border-b border-[#242D3F] flex flex-wrap items-center justify-between gap-2 bg-[#0E131C]">
            <div className="flex items-center gap-2">
              <Lock className="w-4 h-4 text-[#E5A93C]" />
              <h2 className="text-base font-bold font-display text-[#EDF1F7]">
                غرفة الثلاثي الخاصة
              </h2>
            </div>
            <div className="flex items-center gap-3 text-xs text-[#94A3B8]">
              {members.map((m) => (
                <span key={m.id} className={PRESENCE_META[m.presence].colorClass}>
                  {m.name.split(' ')[0]} ({PRESENCE_META[m.presence].label})
                </span>
              ))}
            </div>
          </div>

          <div className="flex-1 p-5 space-y-4 overflow-y-auto max-h-[420px]">
            {messages.length === 0 ? (
              <div className="h-full min-h-[260px] flex items-center justify-center text-center text-xs text-[#64748B]">
                لا توجد رسائل بعد — ابدأ المحادثة الأولى للثلاثي.
              </div>
            ) : messages.map((msg) => {
              const sender = members.find((m) => m.id === msg.senderId);
              const isMine = msg.senderId === activeMember.id;
              const pMeta = sender ? PRESENCE_META[sender.presence] : null;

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
                    className={`max-w-[80%] sm:max-w-[68%] rounded-xl px-4 py-3 border space-y-1.5 ${
                      isMine
                        ? 'bg-[#1C2331] border-[#E5A93C]/35'
                        : 'bg-[#0B0E14] border-[#242D3F]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-4 text-[11px] text-[#94A3B8]">
                      <span>
                        <strong className="text-[#EDF1F7]">{sender?.name}</strong> ·{' '}
                        <span className={pMeta?.colorClass}>{pMeta?.label}</span>
                      </span>
                      <span className="font-mono-nums">{msg.createdAt}</span>
                    </div>
                    <p className="text-sm text-[#EDF1F7] leading-relaxed">{msg.text}</p>
                    <div className="flex items-center justify-between gap-3 pt-1 text-[11px] text-[#64748B]">
                      <span>{msg.encryptedTag}</span>
                      <button
                        type="button"
                        onClick={() => toggleMessageReaction(msg.id)}
                        className={`flex items-center gap-1 px-2 py-0.5 rounded border transition-colors ${
                          msg.reactions.includes(activeMember.id)
                            ? 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                            : 'border-[#242D3F] text-[#94A3B8] hover:text-[#EDF1F7]'
                        }`}
                      >
                        <Heart className="w-3 h-3" />
                        <span className="font-mono-nums">{msg.reactions.length}</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <form
            onSubmit={handleSendMsg}
            className="p-4 border-t border-[#242D3F] bg-[#0E131C] flex gap-2.5"
          >
            <input
              type="text"
              aria-label="نص الرسالة الخاصة"
              value={msgText}
              onChange={(e) => setMsgText(e.target.value)}
              placeholder={`اكتب رسالة باسم ${activeMember.name}...`}
              className="flex-1 min-h-[44px] bg-[#0B0E14] border border-[#242D3F] rounded-lg px-3.5 text-sm text-[#EDF1F7]"
            />
            <button
              type="submit"
              className="min-h-[44px] px-5 rounded-lg bg-[#E5A93C] hover:bg-[#d6992d] text-[#0B0E14] text-sm font-bold flex items-center gap-1.5 whitespace-nowrap"
            >
              <Send className="w-4 h-4" />
              <span>إرسال</span>
            </button>
          </form>
        </section>
      )}

      {/* 2. Encrypted Audio/Video Call Room */}
      {tab === 'call' && (
        <section className="bg-[#131822] border border-[#242D3F] rounded-xl p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 text-xs text-emerald-400">
                <Shield className="w-4 h-4" />
                <span>قناة اتصال مشفرة من الطرف للطرف (WebRTC DTLS-SRTP)</span>
              </div>
              <h2 className="text-lg font-bold font-display text-[#EDF1F7] mt-1">
                {inCall
                  ? `مكالمة ${callMode === 'video' ? 'مرئية' : 'صوتية'} نشطة للثلاثي`
                  : 'غرفة الاتصال الآمن للثلاثي'}
              </h2>
            </div>

            <div className="flex items-center gap-2">
              {!inCall ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setCallMode('audio');
                      setCamOff(true);
                      setInCall(true);
                    }}
                    className="min-h-[44px] px-4 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#0B0E14] text-xs font-bold flex items-center gap-2"
                  >
                    <Phone className="w-4 h-4" />
                    <span>بدء اتصال صوتي</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCallMode('video');
                      setCamOff(false);
                      setInCall(true);
                    }}
                    className="min-h-[44px] px-4 rounded-lg bg-[#E5A93C] hover:bg-[#d6992d] text-[#0B0E14] text-xs font-bold flex items-center gap-2"
                  >
                    <Video className="w-4 h-4" />
                    <span>بدء اتصال مرئي</span>
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => setInCall(false)}
                  className="min-h-[44px] px-4 rounded-lg bg-rose-500 hover:bg-rose-400 text-white text-xs font-bold flex items-center gap-2"
                >
                  <PhoneOff className="w-4 h-4" />
                  <span>إنهاء المكالمة</span>
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {members.map((m) => {
              const isMe = m.id === activeMember.id;
              return (
                <div
                  key={m.id}
                  className={`bg-[#0B0E14] border rounded-xl p-5 flex flex-col items-center text-center gap-3 ${
                    inCall ? 'border-emerald-500/35' : 'border-[#242D3F]'
                  }`}
                >
                  <MemberAvatar
                    name={m.name}
                    avatarUrl={m.avatarUrl}
                    accentColor={m.accentColor}
                    size="lg"
                  />
                  <div>
                    <div className="text-base font-bold text-[#EDF1F7]">{m.name}</div>
                    <div className="text-xs text-[#94A3B8] mt-0.5">{m.deviceLabel}</div>
                  </div>
                  <div className="text-xs font-medium text-[#CBD5E1]">
                    {!inCall
                      ? `الحالة: ${PRESENCE_META[m.presence].label}`
                      : isMe && micMuted
                        ? 'الميكروفون مكتوم'
                        : isMe && camOff
                          ? 'صوت مشفر نشط'
                          : 'متصل بالبث المشفر'}
                  </div>
                </div>
              );
            })}
          </div>

          {inCall && (
            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setMicMuted((v) => !v)}
                className={`min-h-[44px] px-4 rounded-lg border text-xs font-medium flex items-center gap-2 ${
                  micMuted
                    ? 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                    : 'bg-[#0B0E14] border-[#242D3F] text-[#EDF1F7]'
                }`}
              >
                {micMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                <span>{micMuted ? 'إلغاء الكتم' : 'كتم الصوت'}</span>
              </button>

              <button
                type="button"
                onClick={() => setCamOff((v) => !v)}
                className={`min-h-[44px] px-4 rounded-lg border text-xs font-medium flex items-center gap-2 ${
                  camOff
                    ? 'bg-[#0B0E14] border-[#242D3F] text-[#94A3B8]'
                    : 'bg-sky-500/15 border-sky-500/40 text-sky-300'
                }`}
              >
                {camOff ? <VideoOff className="w-4 h-4" /> : <Video className="w-4 h-4" />}
                <span>{camOff ? 'تشغيل الكاميرا' : 'إيقاف الكاميرا'}</span>
              </button>

              <button
                type="button"
                onClick={() => setSpeakerOn((v) => !v)}
                className="min-h-[44px] px-4 rounded-lg bg-[#0B0E14] border border-[#242D3F] text-xs font-medium text-[#EDF1F7] flex items-center gap-2"
              >
                <Volume2 className="w-4 h-4 text-[#E5A93C]" />
                <span>{speakerOn ? 'مكبر الصوت: يعمل' : 'سماعة الأذن'}</span>
              </button>
            </div>
          )}

          <p className="text-xs text-[#94A3B8] bg-[#0B0E14] border border-[#242D3F] rounded-lg p-3.5 leading-relaxed">
            جاهز للربط الفعلي: في مرحلة الإنتاج يتم ربط هذه الواجهة بخادم LiveKit أو خادم WebRTC Signaling عبر WebSocket مع خادم TURN لضمان اختراق الشبكات بين iPhone و Redmi، مع تفعيل تشفير E2EE Insertable Streams.
          </p>
        </section>
      )}

      {/* 3. Instant Photo Snaps — History First + Side Action Button */}
      {tab === 'instant' && (
        <section className="space-y-4">
          <div className="bg-[#131822] border border-[#242D3F] rounded-xl px-5 py-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Camera className="w-5 h-5 text-[#E5A93C]" />
              <div>
                <h3 className="text-base font-bold font-display text-[#EDF1F7]">
                  سجل اللحظات الفورية ({snaps.length})
                </h3>
                <p className="text-xs text-[#94A3B8]">
                  أحدث الصور واللقطات الميدانية بين الثلاثي
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowSnapModal(true)}
              className="min-h-[40px] px-4 py-1.5 rounded-lg bg-[#E5A93C] hover:bg-[#d6992d] text-[#0B0E14] text-xs font-bold flex items-center gap-1.5 whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>إرسال صورة فورية</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {snaps.length === 0 ? (
              <div className="md:col-span-2 lg:col-span-3 bg-[#131822] border border-dashed border-[#242D3F] rounded-xl p-8 text-center text-xs text-[#94A3B8]">
                لا توجد صور فورية بعد — التقط أول لحظة ميدانية.
              </div>
            ) : snaps.map((snap) => {
              const sender = members.find((m) => m.id === snap.senderId);
              return (
                <article
                  key={snap.id}
                  className="bg-[#131822] border border-[#242D3F] rounded-xl overflow-hidden flex flex-col"
                >
                  <div className="aspect-[4/3] relative bg-[#0B0E14]">
                    <img
                      src={snap.imageUrl}
                      alt={snap.caption}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/80 via-black/35 to-transparent" />
                    <div className="absolute bottom-2.5 right-3 left-3 flex items-center justify-between text-xs text-white">
                      <span className="font-semibold">{sender?.name}</span>
                      <span>{snap.districtName}</span>
                    </div>
                  </div>
                  <div className="p-4 flex items-center justify-between gap-3">
                    <div>
                      <p className="text-sm text-[#EDF1F7]">{snap.caption}</p>
                      <span className="text-xs text-[#94A3B8]">{snap.createdAt}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => toggleSnapReaction(snap.id)}
                      className={`min-h-[38px] px-3 rounded-lg border text-xs flex items-center gap-1.5 shrink-0 ${
                        snap.reactions.includes(activeMember.id)
                          ? 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                          : 'bg-[#0B0E14] border-[#242D3F] text-[#94A3B8]'
                      }`}
                    >
                      <Heart className="w-3.5 h-3.5" />
                      <span className="font-mono-nums">{snap.reactions.length}</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* 4. Private 3-Member Posts & Diaries — History First + Side Action Button */}
      {tab === 'posts' && (
        <section className="space-y-4">
          <div className="bg-[#131822] border border-[#242D3F] rounded-xl px-5 py-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <FileText className="w-5 h-5 text-[#E5A93C]" />
              <div>
                <h3 className="text-base font-bold font-display text-[#EDF1F7]">
                  سجل المنشورات واليوميات الخاصة ({posts.length})
                </h3>
                <p className="text-xs text-[#94A3B8]">
                  تقارير ويوميات خاصة للثلاثي فقط
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowPostModal(true)}
              className="min-h-[40px] px-4 py-1.5 rounded-lg bg-[#E5A93C] hover:bg-[#d6992d] text-[#0B0E14] text-xs font-bold flex items-center gap-1.5 whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>منشور خاص جديد</span>
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {posts.length === 0 ? (
              <div className="lg:col-span-2 bg-[#131822] border border-dashed border-[#242D3F] rounded-xl p-8 text-center text-xs text-[#94A3B8]">
                لا توجد منشورات خاصة بعد — أضف أول منشور للثلاثي.
              </div>
            ) : posts.map((post) => {
              const author = members.find((m) => m.id === post.authorId);
              const acked = post.acknowledgedBy.includes(activeMember.id);

              return (
                <article
                  key={post.id}
                  className="bg-[#131822] border border-[#242D3F] rounded-xl p-5 space-y-3"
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
                    <div className="aspect-[16/9] rounded-lg overflow-hidden bg-[#0B0E14] border border-[#242D3F]">
                      <img
                        src={post.imageUrl}
                        alt={post.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                  )}

                  <div className="pt-2 border-t border-[#1E2636] flex items-center justify-between text-xs text-[#94A3B8]">
                    <span>
                      اطّلع عليها: {post.acknowledgedBy.length} / 3 أعضاء
                    </span>
                    <button
                      type="button"
                      onClick={() => togglePostAcknowledge(post.id)}
                      className={`min-h-[36px] px-3 rounded-lg border transition-colors ${
                        acked
                          ? 'bg-[#E5A93C]/15 border-[#E5A93C]/50 text-[#E5A93C]'
                          : 'bg-[#0B0E14] border-[#242D3F] text-[#CBD5E1]'
                      }`}
                    >
                      {acked ? 'تم الاطلاع ✓' : 'تأكيد الاطلاع'}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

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

          {/* Post Image Attachment: Device upload + preview + optional presets */}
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
