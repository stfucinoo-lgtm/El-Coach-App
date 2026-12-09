import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Award,
  Bell,
  BellRing,
  Check,
  Cloud,
  Eye,
  EyeOff,
  FileText,
  ImagePlus,
  KeyRound,
  Link2,
  Lock,
  LogOut,
  RotateCcw,
  Shield,
  Smartphone,
  User,
} from 'lucide-react';
import { useClub } from '../../store/ClubContext';
import type { MemberId } from '../../types/club';
import { compressAvatarFile } from '../../utils/imageResize';
import { ActionModal } from '../common/ActionModal';
import { BadgesGrid } from '../common/BadgesGrid';
import { MemberAvatar } from '../common/MemberAvatar';

interface ProfileModalProps {
  open: boolean;
  onClose: () => void;
  initialMemberId?: MemberId;
}

type ProfileTab = 'info' | 'badges_alerts' | 'password';

const PRESET_AVATARS = [
  {
    label: 'شخصية 1',
    url: '/src/assets/images/avatar_member_rashid_1796428451314.jpg',
  },
  {
    label: 'شخصية 2',
    url: '/src/assets/images/avatar_member_sultan_1796428450131.jpg',
  },
  {
    label: 'شخصية 3',
    url: '/src/assets/images/avatar_member_fahad_1796428450717.jpg',
  },
  {
    label: 'شعار المدرب',
    url: '/src/assets/images/el_coach_sunglasses_1796474667002.jpg',
  },
];

export function ProfileModal({ open, onClose, initialMemberId }: ProfileModalProps) {
  const {
    members,
    activeMember,
    setActiveMemberId,
    updateMemberProfile,
    changeMemberPassword,
    logoutSession,
    cloudConnected,
    cloudEmail,
    cloudInviteOpen,
    isCloudOwnerOrAdmin,
    cloudAuthError,
    clearCloudAuthError,
    loginWithGoogle,
    toggleCloudInviteOpen,
    badgesByMember,
    notificationPrefs,
    notificationPermission,
    enableBrowserNotifications,
    updateNotificationPrefs,
    sendTestNotification,
  } = useClub();

  const [tab, setTab] = useState<ProfileTab>('info');

  // Target profile being edited (defaults to initialMemberId or activeMember)
  const [editingMemberId, setEditingMemberId] = useState<MemberId>(
    initialMemberId ?? activeMember.id
  );
  const editingMember =
    members.find((m) => m.id === editingMemberId) ?? activeMember;

  // Name, codename, device label, bio & avatar state
  const [draftName, setDraftName] = useState(editingMember.name);
  const [draftLoreTitle, setDraftLoreTitle] = useState(editingMember.loreTitle);
  const [draftDeviceLabel, setDraftDeviceLabel] = useState(editingMember.deviceLabel);
  const [draftBio, setDraftBio] = useState(editingMember.bio ?? '');
  const [draftAvatar, setDraftAvatar] = useState(editingMember.avatarUrl);
  const [urlInput, setUrlInput] = useState('');
  const [showUrlField, setShowUrlField] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  // Password change state
  const [currentPasscode, setCurrentPasscode] = useState('');
  const [newPasscode, setNewPasscode] = useState('');
  const [showCurrentPass, setShowCurrentPass] = useState(false);
  const [showNewPass, setShowNewPass] = useState(false);
  const [savingPass, setSavingPass] = useState(false);
  const [passError, setPassError] = useState<string | null>(null);
  const [passSaved, setPassSaved] = useState(false);

  const [loggingOut, setLoggingOut] = useState(false);
  const [googleLinking, setGoogleLinking] = useState(false);
  const [googleError, setGoogleError] = useState<string | null>(null);
  const [testingNotify, setTestingNotify] = useState(false);

  const syncDraftsFromMember = (targetId: MemberId) => {
    const m = members.find((item) => item.id === targetId) ?? activeMember;
    setDraftName(m.name);
    setDraftLoreTitle(m.loreTitle);
    setDraftDeviceLabel(m.deviceLabel);
    setDraftBio(m.bio ?? '');
    setDraftAvatar(m.avatarUrl);
    setUrlInput(m.avatarUrl.startsWith('http') ? m.avatarUrl : '');
    setShowUrlField(false);
    setErrorMsg(null);
    setSavedNotice(false);
  };

  useEffect(() => {
    if (open) {
      const targetId = initialMemberId ?? activeMember.id;
      setTab('info');
      setEditingMemberId(targetId);
      syncDraftsFromMember(targetId);
      setCurrentPasscode('');
      setNewPasscode('');
      setShowCurrentPass(false);
      setShowNewPass(false);
      setPassError(null);
      setPassSaved(false);
      setGoogleError(null);
      clearCloudAuthError();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, activeMember.id, initialMemberId]);

  const handleSelectEditingMember = (memberId: MemberId) => {
    setEditingMemberId(memberId);
    syncDraftsFromMember(memberId);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg(null);
    setSavedNotice(false);
    setUploadingAvatar(true);
    try {
      const compressed = await compressAvatarFile(file, 256);
      setDraftAvatar(compressed);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'تعذر قراءة الصورة المختارة، جرب صورة أخرى.'
      );
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleApplyUrl = () => {
    const clean = urlInput.trim();
    if (!clean) {
      setDraftAvatar('');
      return;
    }
    if (!clean.startsWith('https://') && !clean.startsWith('http://')) {
      setErrorMsg('يجب أن يبدأ رابط الصورة بـ https:// أو http://');
      return;
    }
    setErrorMsg(null);
    setDraftAvatar(clean);
  };

  const handleSubmitProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSavedNotice(false);

    const trimmedName = draftName.trim();
    if (trimmedName.length < 2) {
      setErrorMsg('يجب أن يتكون الاسم من حرفين على الأقل.');
      return;
    }

    setSaving(true);
    try {
      const res = await updateMemberProfile(trimmedName, draftAvatar, {
        targetMemberId: editingMemberId,
        loreTitle: draftLoreTitle,
        deviceLabel: draftDeviceLabel,
        bio: draftBio,
      });
      if (!res.ok) {
        setErrorMsg(res.error ?? 'تعذر حفظ الملف الشخصي.');
        return;
      }
      setSavedNotice(true);
    } finally {
      setSaving(false);
    }
  };

  const handleSubmitPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPassError(null);
    setPassSaved(false);

    if (!currentPasscode.trim()) {
      setPassError('يرجى إدخال كلمة السر الحالية.');
      return;
    }
    if (newPasscode.trim().length < 4) {
      setPassError('يجب أن تتكون كلمة السر الجديدة من 4 أحرف أو أرقام على الأقل.');
      return;
    }

    setSavingPass(true);
    try {
      const res = await changeMemberPassword(
        currentPasscode.trim(),
        newPasscode.trim()
      );
      if (!res.ok) {
        setPassError(res.error ?? 'تعذر تحديث كلمة السر.');
        return;
      }
      setCurrentPasscode('');
      setNewPasscode('');
      setPassSaved(true);
    } finally {
      setSavingPass(false);
    }
  };

  const handleLogout = async () => {
    setLoggingOut(true);
    try {
      await logoutSession();
      onClose();
    } finally {
      setLoggingOut(false);
    }
  };

  return (
    <ActionModal
      open={open}
      onClose={onClose}
      title="الملف الشخصي"
      subtitle={`${activeMember.loreTitle} · ${activeMember.deviceLabel}`}
    >
      <div className="space-y-4">
        {/* Segmented Tabs: Profile Info | Badges & Alerts | Change Password */}
        <div className="bg-[#0B0E14] border border-[#242D3F] rounded-xl p-1 grid grid-cols-3 gap-1">
          <button
            type="button"
            onClick={() => setTab('info')}
            className={`min-h-[38px] px-2 rounded-lg text-[11px] sm:text-xs font-semibold flex items-center justify-center gap-1 transition-colors ${
              tab === 'info'
                ? 'bg-[#E5A93C] text-[#0B0E14]'
                : 'text-[#94A3B8] hover:text-[#EDF1F7]'
            }`}
          >
            <User className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">البيانات</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('badges_alerts')}
            className={`min-h-[38px] px-2 rounded-lg text-[11px] sm:text-xs font-semibold flex items-center justify-center gap-1 transition-colors ${
              tab === 'badges_alerts'
                ? 'bg-[#E5A93C] text-[#0B0E14]'
                : 'text-[#94A3B8] hover:text-[#EDF1F7]'
            }`}
          >
            <Award className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">الأوسمة والتنبيهات</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('password')}
            className={`min-h-[38px] px-2 rounded-lg text-[11px] sm:text-xs font-semibold flex items-center justify-center gap-1 transition-colors ${
              tab === 'password'
                ? 'bg-[#E5A93C] text-[#0B0E14]'
                : 'text-[#94A3B8] hover:text-[#EDF1F7]'
            }`}
          >
            <KeyRound className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">كلمة السر</span>
          </button>
        </div>

        {tab === 'info' && (
          <form onSubmit={handleSubmitProfile} className="space-y-4">
            {/* Pick which of the 3 member profiles to edit */}
            <div className="space-y-1.5">
              <span className="block text-[11px] font-semibold text-[#94A3B8]">
                اختر الملف الشخصي للتعديل
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                {members.map((m) => {
                  const selected = m.id === editingMemberId;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => handleSelectEditingMember(m.id)}
                      className={`min-h-[38px] px-2 py-1.5 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                        selected
                          ? 'bg-[#E5A93C]/15 border-[#E5A93C] text-[#E5A93C]'
                          : 'bg-[#0B0E14] border-[#242D3F] text-[#94A3B8] hover:text-[#EDF1F7]'
                      }`}
                    >
                      <MemberAvatar
                        name={m.name}
                        avatarUrl={m.avatarUrl}
                        accentColor={m.accentColor}
                        size="sm"
                      />
                      <span className="truncate">{m.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Live Preview Header */}
            <div className="bg-[#0B0E14] border border-[#242D3F] rounded-xl p-4 flex items-center gap-4">
              <MemberAvatar
                name={draftName || editingMember.name}
                avatarUrl={draftAvatar}
                accentColor={editingMember.accentColor}
                size="lg"
              />
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="text-base font-bold font-display text-[#EDF1F7] truncate">
                  {draftName.trim() || editingMember.name}
                </div>
                <div className="text-xs text-[#E5A93C] truncate">
                  {draftLoreTitle.trim() || 'بدون اسم حركي'} ·{' '}
                  <span className="text-[#94A3B8]">{draftDeviceLabel.trim() || 'حساب عضو'}</span>
                </div>
                {draftBio.trim() && (
                  <p className="text-[11px] text-[#CBD5E1] line-clamp-2 pt-0.5">
                    {draftBio.trim()}
                  </p>
                )}
              </div>
            </div>

            {/* Display Name & Codename */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label
                  htmlFor="profile-name-input"
                  className="flex items-center gap-1.5 text-xs font-semibold text-[#CBD5E1]"
                >
                  <User className="w-3.5 h-3.5 text-[#E5A93C]" />
                  <span>الاسم الشخصي</span>
                </label>
                <input
                  id="profile-name-input"
                  type="text"
                  required
                  minLength={2}
                  maxLength={32}
                  value={draftName}
                  onChange={(e) => {
                    setDraftName(e.target.value);
                    setSavedNotice(false);
                    setErrorMsg(null);
                  }}
                  placeholder="اكتب الاسم الظاهر للأعضاء..."
                  className="w-full min-h-[42px] bg-[#0B0E14] border border-[#242D3F] rounded-lg px-3.5 text-sm text-[#EDF1F7] placeholder:text-[#64748B] focus:outline-none focus:border-[#E5A93C]"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="profile-codename-input"
                  className="flex items-center gap-1.5 text-xs font-semibold text-[#CBD5E1]"
                >
                  <Shield className="w-3.5 h-3.5 text-[#E5A93C]" />
                  <span>الاسم الحركي (اللقب)</span>
                </label>
                <input
                  id="profile-codename-input"
                  type="text"
                  maxLength={40}
                  value={draftLoreTitle}
                  onChange={(e) => {
                    setDraftLoreTitle(e.target.value);
                    setSavedNotice(false);
                    setErrorMsg(null);
                  }}
                  placeholder="مثال: الشبح الميداني، القائد..."
                  className="w-full min-h-[42px] bg-[#0B0E14] border border-[#242D3F] rounded-lg px-3.5 text-sm text-[#EDF1F7] placeholder:text-[#64748B] focus:outline-none focus:border-[#E5A93C]"
                />
              </div>
            </div>

            {/* Device / Tactical Label */}
            <div className="space-y-1.5">
              <label
                htmlFor="profile-device-input"
                className="flex items-center gap-1.5 text-xs font-semibold text-[#CBD5E1]"
              >
                <Smartphone className="w-3.5 h-3.5 text-[#E5A93C]" />
                <span>الوسم أو الجهاز</span>
              </label>
              <input
                id="profile-device-input"
                type="text"
                maxLength={40}
                value={draftDeviceLabel}
                onChange={(e) => {
                  setDraftDeviceLabel(e.target.value);
                  setSavedNotice(false);
                  setErrorMsg(null);
                }}
                placeholder="مثال: iPhone 15 · خبير الخريطة"
                className="w-full min-h-[42px] bg-[#0B0E14] border border-[#242D3F] rounded-lg px-3.5 text-sm text-[#EDF1F7] placeholder:text-[#64748B] focus:outline-none focus:border-[#E5A93C]"
              />
            </div>

            {/* Bio */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="profile-bio-input"
                  className="flex items-center gap-1.5 text-xs font-semibold text-[#CBD5E1]"
                >
                  <FileText className="w-3.5 h-3.5 text-[#E5A93C]" />
                  <span>النبذة الشخصية (Bio)</span>
                </label>
                <span className="text-[10px] text-[#64748B] font-mono-nums">
                  {draftBio.length}/200
                </span>
              </div>
              <textarea
                id="profile-bio-input"
                rows={2}
                maxLength={200}
                value={draftBio}
                onChange={(e) => {
                  setDraftBio(e.target.value);
                  setSavedNotice(false);
                  setErrorMsg(null);
                }}
                placeholder="اكتب نبذة قصيرة أو جملة تعريفية تظهر لبقية الأعضاء..."
                className="w-full bg-[#0B0E14] border border-[#242D3F] rounded-lg px-3.5 py-2.5 text-sm text-[#EDF1F7] placeholder:text-[#64748B] focus:outline-none focus:border-[#E5A93C]"
              />
            </div>

            {/* Profile Picture Picker */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#CBD5E1]">الصورة الشخصية</span>
                <div className="flex items-center gap-2">
                  <label className="min-h-[34px] px-3 rounded-lg bg-[#1A2130] hover:bg-[#232D42] border border-[#2F3B52] text-xs font-medium text-[#EDF1F7] flex items-center gap-1.5 cursor-pointer transition-colors">
                    <ImagePlus className="w-3.5 h-3.5 text-[#E5A93C]" />
                    <span>{uploadingAvatar ? 'جاري المعالجة...' : 'رفع صورة من الجهاز'}</span>
                    <input
                      id="profile-avatar-upload"
                      type="file"
                      accept="image/*"
                      disabled={uploadingAvatar}
                      onChange={handleFileChange}
                      className="sr-only"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowUrlField((v) => !v)}
                    className="min-h-[34px] px-2.5 rounded-lg bg-[#0B0E14] border border-[#242D3F] hover:border-[#E5A93C]/50 text-xs text-[#94A3B8] hover:text-[#EDF1F7] flex items-center gap-1 transition-colors"
                  >
                    <Link2 className="w-3.5 h-3.5" />
                    <span>رابط</span>
                  </button>
                </div>
              </div>

              {showUrlField && (
                <div className="flex gap-2">
                  <input
                    type="url"
                    aria-label="رابط الصورة الشخصية"
                    value={urlInput}
                    onChange={(e) => setUrlInput(e.target.value)}
                    placeholder="https://example.com/avatar.jpg"
                    className="flex-1 min-h-[38px] bg-[#0B0E14] border border-[#242D3F] rounded-lg px-3 text-xs text-[#EDF1F7] placeholder:text-[#64748B] focus:outline-none focus:border-[#E5A93C]"
                  />
                  <button
                    type="button"
                    onClick={handleApplyUrl}
                    className="min-h-[38px] px-3 rounded-lg bg-[#1A2130] border border-[#2F3B52] text-xs font-medium text-[#EDF1F7]"
                  >
                    تطبيق
                  </button>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2">
                {PRESET_AVATARS.map((preset) => {
                  const selected = draftAvatar === preset.url;
                  return (
                    <button
                      key={preset.url}
                      type="button"
                      onClick={() => {
                        setDraftAvatar(preset.url);
                        setSavedNotice(false);
                        setErrorMsg(null);
                      }}
                      title={preset.label}
                      className={`p-1 rounded-xl border transition-colors ${
                        selected
                          ? 'border-[#E5A93C] bg-[#E5A93C]/10'
                          : 'border-[#242D3F] bg-[#0B0E14] hover:border-[#3A4761]'
                      }`}
                    >
                      <img
                        src={preset.url}
                        alt={preset.label}
                        referrerPolicy="no-referrer"
                        className="w-10 h-10 rounded-lg object-cover"
                      />
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => {
                    setDraftAvatar('');
                    setSavedNotice(false);
                  }}
                  className="min-h-[40px] px-3 rounded-xl border border-[#242D3F] bg-[#0B0E14] hover:border-[#3A4761] text-[11px] text-[#94A3B8] flex items-center gap-1"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>بدون صورة</span>
                </button>
              </div>
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="flex items-center gap-2 rounded-lg bg-rose-500/10 border border-rose-500/35 px-3 py-2 text-xs text-rose-300"
              >
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {savedNotice && (
              <div
                role="status"
                className="flex items-center gap-2 rounded-lg bg-emerald-500/10 border border-emerald-500/35 px-3 py-2 text-xs text-emerald-300"
              >
                <Check className="w-4 h-4 shrink-0" />
                <span>تم حفظ بيانات الملف الشخصي والصورة بنجاح.</span>
              </div>
            )}

            <div className="flex items-center gap-2 pt-1">
              <button
                type="submit"
                disabled={saving || uploadingAvatar}
                className="flex-1 min-h-[42px] px-4 rounded-lg bg-[#E5A93C] hover:bg-[#d6992d] disabled:opacity-60 text-[#0B0E14] text-sm font-bold flex items-center justify-center gap-1.5 transition-colors"
              >
                <Check className="w-4 h-4" />
                <span>{saving ? 'جاري الحفظ...' : 'حفظ التعديلات'}</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="min-h-[42px] px-4 rounded-lg bg-[#1A2130] text-xs text-[#CBD5E1]"
              >
                إغلاق
              </button>
            </div>
          </form>
        )}

        {tab === 'badges_alerts' && (
          <div className="space-y-4">
            {/* Member Selector for Badges */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#EDF1F7] flex items-center gap-1.5">
                  <Award className="w-4 h-4 text-[#E5A93C]" />
                  <span>سجل الأوسمة والألقاب</span>
                </span>
                <span className="text-[11px] text-[#94A3B8]">
                  يُحتسب تلقائياً من نشاط العضو
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {members.map((m) => {
                  const selected = m.id === editingMemberId;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => handleSelectEditingMember(m.id)}
                      className={`min-h-[36px] px-2 py-1 rounded-lg border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                        selected
                          ? 'bg-[#E5A93C]/15 border-[#E5A93C] text-[#E5A93C]'
                          : 'bg-[#0B0E14] border-[#242D3F] text-[#94A3B8] hover:text-[#EDF1F7]'
                      }`}
                    >
                      <MemberAvatar
                        name={m.name}
                        avatarUrl={m.avatarUrl}
                        accentColor={m.accentColor}
                        size="sm"
                      />
                      <span className="truncate">{m.name}</span>
                    </button>
                  );
                })}
              </div>

              <BadgesGrid badges={badgesByMember[editingMemberId] ?? []} />
            </div>

            {/* Phone Push Notifications Panel */}
            <div className="bg-[#0B0E14] border border-[#242D3F] rounded-xl p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-[#EDF1F7]">
                  <Bell className="w-4 h-4 text-[#E5A93C]" />
                  <span>إشعارات الهاتف والتنبيهات الفورية</span>
                </div>
                <span
                  className={`text-[10px] font-semibold px-2 py-0.5 rounded-md ${
                    notificationPermission === 'granted'
                      ? 'bg-emerald-500/15 text-emerald-300'
                      : notificationPermission === 'denied'
                        ? 'bg-rose-500/15 text-rose-300'
                        : 'bg-[#1A2130] text-[#94A3B8]'
                  }`}
                >
                  {notificationPermission === 'granted'
                    ? 'إذن النظام مفعّل'
                    : notificationPermission === 'denied'
                      ? 'مرفوض من المتصفح'
                      : notificationPermission === 'unsupported'
                        ? 'تنبيهات داخل التطبيق'
                        : 'بانتظار التفعيل'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                {[
                  { key: 'notifyUn' as const, label: 'قرارات الأمم المتحدة والفيتو' },
                  { key: 'notifySnaps' as const, label: 'الصور الفورية (Instant)' },
                  { key: 'notifyChat' as const, label: 'الرسائل، الصوتيات والاستطلاعات' },
                  { key: 'notifyCalls' as const, label: 'انضمام عضو للمكالمة الصوتية' },
                ].map((item) => {
                  const checked = notificationPrefs[item.key];
                  return (
                    <label
                      key={item.key}
                      className="min-h-[38px] px-3 py-2 rounded-lg bg-[#131822] border border-[#242D3F] flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <span className="text-[11px] text-[#CBD5E1]">{item.label}</span>
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) =>
                          updateNotificationPrefs({ [item.key]: e.target.checked })
                        }
                        className="accent-[#E5A93C] w-4 h-4 shrink-0"
                      />
                    </label>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {notificationPermission !== 'granted' && notificationPermission !== 'unsupported' && (
                  <button
                    type="button"
                    onClick={() => void enableBrowserNotifications()}
                    className="min-h-[38px] px-3.5 rounded-lg bg-[#E5A93C] hover:bg-[#d6992d] text-[#0B0E14] text-xs font-bold flex items-center gap-1.5"
                  >
                    <BellRing className="w-3.5 h-3.5" />
                    <span>تفعيل إشعارات الهاتف</span>
                  </button>
                )}

                <button
                  type="button"
                  disabled={testingNotify}
                  onClick={async () => {
                    setTestingNotify(true);
                    try {
                      await sendTestNotification();
                    } finally {
                      setTestingNotify(false);
                    }
                  }}
                  className="min-h-[38px] px-3.5 rounded-lg bg-[#1A2130] hover:bg-[#232D42] border border-[#2F3B52] text-xs font-semibold text-[#EDF1F7] flex items-center gap-1.5"
                >
                  <Bell className="w-3.5 h-3.5 text-[#E5A93C]" />
                  <span>{testingNotify ? 'جاري الإرسال...' : 'إرسال تنبيه تجريبي'}</span>
                </button>
              </div>

              <p className="text-[11px] text-[#64748B] leading-relaxed">
                لآيفون (iOS): أضف التطبيق للشاشة الرئيسية (Add to Home Screen) ثم افتحه واضغط «تفعيل إشعارات الهاتف» ليصلك التنبيه في شاشة القفل.
              </p>
            </div>
          </div>
        )}

        {tab === 'password' && (
          <form onSubmit={handleSubmitPassword} className="space-y-4">
            <p className="text-xs text-[#94A3B8] leading-relaxed">
              تعديل كلمة السر الخاصة بحساب <strong className="text-[#EDF1F7]">{activeMember.name}</strong>.
            </p>

            <div className="space-y-1.5">
              <label
                htmlFor="current-password-input"
                className="block text-xs font-semibold text-[#CBD5E1]"
              >
                كلمة السر الحالية
              </label>
              <div className="relative flex items-center">
                <input
                  id="current-password-input"
                  type={showCurrentPass ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={currentPasscode}
                  onChange={(e) => {
                    setCurrentPasscode(e.target.value);
                    setPassError(null);
                    setPassSaved(false);
                  }}
                  placeholder="أدخل كلمة السر الحالية..."
                  className="w-full min-h-[42px] bg-[#0B0E14] border border-[#242D3F] rounded-lg px-3.5 pl-10 text-sm text-[#EDF1F7] placeholder:text-[#64748B] focus:outline-none focus:border-[#E5A93C]"
                />
                <button
                  type="button"
                  onClick={() => setShowCurrentPass((v) => !v)}
                  aria-label={showCurrentPass ? 'إخفاء كلمة السر الحالية' : 'إظهار كلمة السر الحالية'}
                  className="w-8 h-8 rounded-lg text-[#94A3B8] hover:text-[#EDF1F7] flex items-center justify-center absolute left-1.5"
                >
                  {showCurrentPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="new-password-input"
                className="block text-xs font-semibold text-[#CBD5E1]"
              >
                كلمة السر الجديدة
              </label>
              <div className="relative flex items-center">
                <input
                  id="new-password-input"
                  type={showNewPass ? 'text' : 'password'}
                  required
                  minLength={4}
                  maxLength={128}
                  autoComplete="new-password"
                  value={newPasscode}
                  onChange={(e) => {
                    setNewPasscode(e.target.value);
                    setPassError(null);
                    setPassSaved(false);
                  }}
                  placeholder="اكتب كلمة سر جديدة من 4 أحرف أو أكثر..."
                  className="w-full min-h-[42px] bg-[#0B0E14] border border-[#242D3F] rounded-lg px-3.5 pl-10 text-sm text-[#EDF1F7] placeholder:text-[#64748B] focus:outline-none focus:border-[#E5A93C]"
                />
                <button
                  type="button"
                  onClick={() => setShowNewPass((v) => !v)}
                  aria-label={showNewPass ? 'إخفاء كلمة السر الجديدة' : 'إظهار كلمة السر الجديدة'}
                  className="w-8 h-8 rounded-lg text-[#94A3B8] hover:text-[#EDF1F7] flex items-center justify-center absolute left-1.5"
                >
                  {showNewPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {passError && (
              <div
                role="alert"
                className="flex items-center gap-2 rounded-lg bg-rose-500/10 border border-rose-500/35 px-3 py-2 text-xs text-rose-300"
              >
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{passError}</span>
              </div>
            )}

            {passSaved && (
              <div
                role="status"
                className="flex items-center gap-2 rounded-lg bg-emerald-500/10 border border-emerald-500/35 px-3 py-2 text-xs text-emerald-300"
              >
                <Check className="w-4 h-4 shrink-0" />
                <span>تم تحديث كلمة السر بنجاح.</span>
              </div>
            )}

            <div className="flex items-center gap-2 pt-1">
              <button
                type="submit"
                disabled={savingPass}
                className="flex-1 min-h-[42px] px-4 rounded-lg bg-[#E5A93C] hover:bg-[#d6992d] disabled:opacity-60 text-[#0B0E14] text-sm font-bold flex items-center justify-center gap-1.5 transition-colors"
              >
                <KeyRound className="w-4 h-4" />
                <span>{savingPass ? 'جاري التحديث...' : 'تحديث كلمة السر'}</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="min-h-[42px] px-4 rounded-lg bg-[#1A2130] text-xs text-[#CBD5E1]"
              >
                إغلاق
              </button>
            </div>
          </form>
        )}

        {/* Cloud Database Sync Panel */}
        <div className="bg-[#0B0E14] border border-[#242D3F] rounded-xl p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-[#EDF1F7]">
              <Cloud className="w-4 h-4 text-[#E5A93C]" />
              <span>المزامنة السحابية (Firebase)</span>
            </div>
            <span
              className={`text-[10px] font-semibold px-2 py-0.5 rounded-md ${
                cloudConnected
                  ? 'bg-emerald-500/15 text-emerald-300'
                  : 'bg-[#1A2130] text-[#94A3B8]'
              }`}
            >
              {cloudConnected ? 'متصل بالسحابة' : 'محلي فقط'}
            </span>
          </div>

          {cloudConnected ? (
            <div className="space-y-2.5">
              <p className="text-[11px] text-[#94A3B8]">
                حساب المزامنة: <span dir="ltr" className="text-[#EDF1F7]">{cloudEmail}</span>
              </p>
              <div className="flex flex-wrap items-center gap-1.5">
                {members.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setActiveMemberId(m.id)}
                    className={`min-h-[30px] px-2.5 rounded-lg border text-[11px] font-semibold transition-colors ${
                      m.id === activeMember.id
                        ? 'bg-[#E5A93C]/15 border-[#E5A93C] text-[#E5A93C]'
                        : 'bg-[#131822] border-[#242D3F] text-[#94A3B8] hover:text-[#EDF1F7]'
                    }`}
                  >
                    أنا: {m.name}
                  </button>
                ))}
              </div>
              {isCloudOwnerOrAdmin && (
                <button
                  type="button"
                  onClick={() => void toggleCloudInviteOpen(!cloudInviteOpen)}
                  className="w-full min-h-[34px] px-3 rounded-lg bg-[#131822] border border-[#242D3F] hover:border-[#E5A93C]/50 text-[11px] text-[#CBD5E1] flex items-center justify-between gap-2"
                >
                  <span className="flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 text-[#E5A93C]" />
                    <span>{cloudInviteOpen ? 'انضمام الأعضاء الجدد مفتوح' : 'تم قفل الانضمام السحابي'}</span>
                  </span>
                  <span className="text-[#E5A93C] font-semibold">
                    {cloudInviteOpen ? 'قفل الآن' : 'فتح'}
                  </span>
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-2.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <p className="text-[11px] text-[#94A3B8]">
                  اربط حسابك بـ Google لمشاركة الخريطة، الصندوق، والأمم المتحدة بين هواتفكم لحظياً.
                </p>
                <button
                  type="button"
                  disabled={googleLinking}
                  onClick={async () => {
                    setGoogleError(null);
                    clearCloudAuthError();
                    setGoogleLinking(true);
                    try {
                      const res = await loginWithGoogle(activeMember.id);
                      if (!res.ok) {
                        setGoogleError(res.error ?? 'تعذر ربط Google الآن.');
                      }
                    } finally {
                      setGoogleLinking(false);
                    }
                  }}
                  className="min-h-[38px] px-3.5 rounded-lg bg-[#E5A93C] hover:bg-[#d6992d] disabled:opacity-60 text-[#0B0E14] text-xs font-bold shrink-0 transition-colors"
                >
                  {googleLinking ? 'جاري الربط...' : 'ربط Google الآن'}
                </button>
              </div>
              {(googleError || cloudAuthError) && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-lg bg-rose-500/10 border border-rose-500/35 px-3 py-2 text-[11px] leading-relaxed text-rose-300"
                >
                  <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>{googleError || cloudAuthError}</span>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="pt-3 border-t border-[#242D3F] flex items-center justify-between gap-3">
          <span className="text-[11px] text-[#64748B]">
            تبديل العضو أو إنهاء الجلسة على هذا الجهاز
          </span>
          <button
            type="button"
            disabled={loggingOut}
            onClick={handleLogout}
            className="min-h-[36px] px-3 rounded-lg border border-rose-500/35 text-xs font-medium text-rose-300 hover:bg-rose-500/10 flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>تسجيل الخروج</span>
          </button>
        </div>
      </div>
    </ActionModal>
  );
}
