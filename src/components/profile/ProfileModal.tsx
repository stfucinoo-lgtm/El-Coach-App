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
import type { AppTheme } from '../../hooks/useTheme';
import { useClub } from '../../store/ClubContext';
import type { MemberId } from '../../types/club';
import { compressAvatarFile } from '../../utils/imageResize';
import { ActionModal } from '../common/ActionModal';
import { BadgesGrid } from '../common/BadgesGrid';
import { MemberAvatar } from '../common/MemberAvatar';
import { SegmentedControl } from '../ui/StudioPrimitives';

export type ProfileTab = 'info' | 'badges' | 'security_sync';

interface ProfileModalProps {
  open: boolean;
  onClose: () => void;
  initialMemberId?: MemberId;
  initialTab?: ProfileTab;
  theme?: AppTheme;
  onToggleTheme?: () => void;
}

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

export function ProfileModal({
  open,
  onClose,
  initialMemberId,
  initialTab = 'info',
}: ProfileModalProps) {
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
    pushSubscribed,
    pushSupported,
    pushNeedsIosInstall,
    pushStatusError,
    enableBrowserNotifications,
    updateNotificationPrefs,
    sendTestNotification,
  } = useClub();

  const [tab, setTab] = useState<ProfileTab>(initialTab);
  const [editingMemberId, setEditingMemberId] = useState<MemberId>(
    initialMemberId ?? activeMember.id
  );
  const editingMember =
    members.find((m) => m.id === editingMemberId) ?? activeMember;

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
  const [enablingNotify, setEnablingNotify] = useState(false);
  const [notifyFeedback, setNotifyFeedback] = useState<string | null>(null);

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
      setTab(initialTab);
      setEditingMemberId(targetId);
      syncDraftsFromMember(targetId);
      setCurrentPasscode('');
      setNewPasscode('');
      setShowCurrentPass(false);
      setShowNewPass(false);
      setPassError(null);
      setPassSaved(false);
      setGoogleError(null);
      setNotifyFeedback(null);
      clearCloudAuthError();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, activeMember.id, initialMemberId, initialTab]);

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
      title="إعدادات الحساب"
      subtitle={`${activeMember.loreTitle} · ${activeMember.deviceLabel}`}
    >
      <div className="space-y-4">
        <SegmentedControl
          ariaLabel="أقسام إعدادات الحساب"
          value={tab}
          onChange={setTab}
          options={[
            { id: 'info', label: 'المعلومات', icon: User },
            { id: 'badges', label: 'التنبيهات', icon: Bell },
            { id: 'security_sync', label: 'الأمان', icon: KeyRound },
          ]}
        />

        {tab === 'info' && (
          <form onSubmit={handleSubmitProfile} className="space-y-4">
            {/* Member selector */}
            <div className="space-y-1.5">
              <span className="block text-xs font-semibold text-[var(--text-muted)]">
                تعديل بيانات العضو
              </span>
              <div className="grid grid-cols-3 gap-2">
                {members.map((m) => {
                  const selected = m.id === editingMemberId;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => handleSelectEditingMember(m.id)}
                      className={`min-h-[44px] px-2.5 py-1.5 rounded-[12px] border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                        selected
                          ? 'bg-[var(--accent-primary-soft)] border-[var(--accent-primary-border)] text-[var(--accent-primary)]'
                          : 'bg-[var(--bg-surface-soft)] border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      <MemberAvatar
                        name={m.name}
                        avatarUrl={m.avatarUrl}
                        accentColor={m.accentColor}
                        size="xs"
                      />
                      <span className="truncate">{m.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Live Preview */}
            <div className="bg-[var(--bg-surface-soft)] border border-[var(--border-subtle)] rounded-[16px] p-3.5 flex items-center gap-3.5">
              <MemberAvatar
                name={draftName || editingMember.name}
                avatarUrl={draftAvatar}
                accentColor={editingMember.accentColor}
                size="lg"
              />
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="text-base font-bold font-display text-[var(--text-primary)] truncate">
                  {draftName.trim() || editingMember.name}
                </div>
                <div className="text-xs text-[var(--accent-primary)] font-semibold truncate">
                  {draftLoreTitle.trim() || 'بدون لقب'} ·{' '}
                  <span className="text-[var(--text-muted)] font-normal">
                    {draftDeviceLabel.trim() || 'حساب عضو'}
                  </span>
                </div>
                {draftBio.trim() && (
                  <p className="text-xs text-[var(--text-secondary)] line-clamp-2 pt-0.5">
                    {draftBio.trim()}
                  </p>
                )}
              </div>
            </div>

            {/* Name & Codename */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label
                  htmlFor="profile-name-input"
                  className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)]"
                >
                  <User className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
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
                  placeholder="الاسم الظاهر للأعضاء..."
                  className="w-full min-h-[44px] bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-[12px] px-3.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-faint)] focus:outline-none focus:border-[var(--accent-primary)]"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="profile-codename-input"
                  className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)]"
                >
                  <Shield className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                  <span>اللقب</span>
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
                  className="w-full min-h-[44px] bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-[12px] px-3.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-faint)] focus:outline-none focus:border-[var(--accent-primary)]"
                />
              </div>
            </div>

            {/* Device label */}
            <div className="space-y-1.5">
              <label
                htmlFor="profile-device-input"
                className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)]"
              >
                <Smartphone className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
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
                className="w-full min-h-[44px] bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-[12px] px-3.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-faint)] focus:outline-none focus:border-[var(--accent-primary)]"
              />
            </div>

            {/* Bio */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="profile-bio-input"
                  className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)]"
                >
                  <FileText className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                  <span>النبذة الشخصية</span>
                </label>
                <span className="text-xs text-[var(--text-faint)] font-mono-nums">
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
                placeholder="نبذة قصيرة تظهر في ملفك الشخصي..."
                className="w-full bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-[12px] px-3.5 py-2.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-faint)] focus:outline-none focus:border-[var(--accent-primary)]"
              />
            </div>

            {/* Avatar Picker */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[var(--text-secondary)]">
                  الصورة الشخصية
                </span>
                <div className="flex items-center gap-2">
                  <label className="btn-surface-pill min-h-[38px] px-3 rounded-[12px] text-xs font-medium flex items-center gap-1.5 cursor-pointer">
                    <ImagePlus className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                    <span>{uploadingAvatar ? 'جاري المعالجة...' : 'رفع صورة'}</span>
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
                    className="btn-surface-pill min-h-[38px] px-3 rounded-[12px] text-xs flex items-center gap-1"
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
                    className="flex-1 min-h-[42px] bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-[12px] px-3 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-faint)] focus:outline-none focus:border-[var(--accent-primary)]"
                  />
                  <button
                    type="button"
                    onClick={handleApplyUrl}
                    className="btn-surface-pill min-h-[42px] px-3.5 rounded-[12px] text-xs font-medium"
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
                      className={`p-1 rounded-[12px] border transition-colors ${
                        selected
                          ? 'border-[var(--accent-primary)] bg-[var(--accent-primary-soft)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-surface-soft)] hover:border-[var(--border-strong)]'
                      }`}
                    >
                      <img
                        src={preset.url}
                        alt={preset.label}
                        decoding="async"
                        referrerPolicy="no-referrer"
                        className="w-10 h-10 rounded-[8px] object-cover"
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
                  className="btn-surface-pill min-h-[44px] px-3 rounded-[12px] text-xs flex items-center gap-1"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>بدون صورة</span>
                </button>
              </div>
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="flex items-center gap-2 rounded-[12px] bg-[var(--danger-soft)] border border-[var(--danger-border)] px-3 py-2 text-xs text-[var(--danger)]"
              >
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            {savedNotice && (
              <div
                role="status"
                className="flex items-center gap-2 rounded-[12px] bg-[var(--success-soft)] border border-[var(--success-border)] px-3 py-2 text-xs text-[var(--success)]"
              >
                <Check className="w-4 h-4 shrink-0" />
                <span>تم حفظ بيانات الملف الشخصي بنجاح.</span>
              </div>
            )}

            {/* Sticky Bottom Action Bar */}
            <div className="sticky bottom-0 -mx-5 px-5 pt-3 pb-1 bg-[var(--bg-glass-strong)] backdrop-blur-md border-t border-[var(--border-subtle)] flex items-center gap-2">
              <button
                type="submit"
                disabled={saving || uploadingAvatar}
                className="btn-cta-emerald flex-1 min-h-[44px] px-4 rounded-[12px] disabled:opacity-60 text-sm font-bold flex items-center justify-center gap-1.5"
              >
                <Check className="w-4 h-4" />
                <span>{saving ? 'جاري الحفظ...' : 'حفظ التعديلات'}</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="btn-surface-pill min-h-[44px] px-4 rounded-[12px] text-xs font-semibold"
              >
                إغلاق
              </button>
            </div>
          </form>
        )}

        {tab === 'badges' && (
          <div className="space-y-4">
            {/* Background Push Notifications Panel */}
            <div className="bg-[var(--bg-surface-soft)] border border-[var(--border-subtle)] rounded-[16px] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-[var(--text-primary)]">
                  <Bell className="w-4 h-4 text-[var(--accent-primary)]" />
                  <span>تنبيهات الهاتف (خارج التطبيق)</span>
                </div>
                <span
                  className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${
                    pushSubscribed && notificationPermission === 'granted'
                      ? 'bg-[var(--success-soft)] text-[var(--success)]'
                      : notificationPermission === 'denied'
                        ? 'bg-[var(--danger-soft)] text-[var(--danger)]'
                        : pushNeedsIosInstall
                          ? 'bg-[var(--gold-soft)] text-[var(--gold)]'
                          : 'bg-[var(--bg-chip)] text-[var(--text-muted)]'
                  }`}
                >
                  {pushSubscribed && notificationPermission === 'granted'
                    ? 'متصل خارج التطبيق'
                    : pushNeedsIosInstall
                      ? 'يتطلب تثبيت التطبيق'
                      : notificationPermission === 'denied'
                        ? 'مرفوض من المتصفح'
                        : notificationPermission === 'granted'
                          ? 'مفعّل محلياً'
                          : 'بانتظار التفعيل'}
                </span>
              </div>

              <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                تصلك إشعارات الرسائل، المنشورات، الصور الفورية والمكالمات على شاشة الهاتف حتى عند الخروج من التطبيق أو قفل الشاشة.
              </p>

              {notificationPermission === 'denied' && (
                <div className="rounded-[12px] bg-[var(--danger-soft)] border border-[var(--danger-border)] p-3 text-xs text-[var(--danger)] space-y-1 leading-relaxed">
                  <div className="font-bold flex items-center gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>الإشعارات محظورة من المتصفح</span>
                  </div>
                  <p className="text-[var(--text-secondary)]">
                    لتفعيل إشعارات الخلفية، افتح إعدادات الموقع من شريط العنوان (أيقونة القفل/الإعدادات) أو إعدادات الهاتف ← الإشعارات ← السماح، ثم حدّث التطبيق.
                  </p>
                </div>
              )}

              {pushNeedsIosInstall && (
                <div className="rounded-[12px] bg-[var(--gold-soft)] border border-[var(--gold-border)] p-3 text-xs text-[var(--text-primary)] space-y-1 leading-relaxed">
                  <div className="font-bold flex items-center gap-1.5 text-[var(--gold)]">
                    <Smartphone className="w-3.5 h-3.5 shrink-0" />
                    <span>مطلوب لأجهزة iPhone / iPad</span>
                  </div>
                  <p className="text-[var(--text-secondary)]">
                    اضغط زر <strong>المشاركة (Share)</strong> في Safari ثم اختر <strong>إضافة إلى الشاشة الرئيسية (Add to Home Screen)</strong>، وبعدها افتح التطبيق من أيقونته لتفعيل إشعارات الخلفية.
                  </p>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                {[
                  { key: 'notifyChat' as const, label: 'الرسائل والصوتيات' },
                  { key: 'notifyPosts' as const, label: 'المنشورات والتعليقات' },
                  { key: 'notifySnaps' as const, label: 'اللحظات الفورية' },
                  { key: 'notifyUn' as const, label: 'قرارات الأمم المتحدة' },
                  { key: 'notifyCalls' as const, label: 'المكالمات الصوتية والمرئية' },
                ].map((item) => {
                  const checked =
                    item.key === 'notifyPosts'
                      ? (notificationPrefs.notifyPosts ?? true)
                      : notificationPrefs[item.key];
                  return (
                    <label
                      key={item.key}
                      className="min-h-[44px] px-3 py-2 rounded-[12px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <span className="text-xs text-[var(--text-secondary)]">
                        {item.label}
                      </span>
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) =>
                          updateNotificationPrefs({ [item.key]: e.target.checked })
                        }
                        className="accent-[var(--accent-primary)] w-4 h-4 shrink-0"
                      />
                    </label>
                  );
                })}
              </div>

              {(pushStatusError || notifyFeedback) && (
                <div
                  role={pushStatusError ? 'alert' : 'status'}
                  className={`rounded-[12px] border px-3 py-2 text-xs flex flex-col gap-2 leading-relaxed ${
                    pushStatusError
                      ? 'bg-[var(--danger-soft)] border-[var(--danger-border)] text-[var(--danger)]'
                      : 'bg-[var(--success-soft)] border-[var(--success-border)] text-[var(--success)]'
                  }`}
                >
                  <div className="flex items-start gap-2">
                    {pushStatusError ? (
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    ) : (
                      <Check className="w-4 h-4 shrink-0 mt-0.5" />
                    )}
                    <span>{pushStatusError ?? notifyFeedback}</span>
                  </div>
                  {pushStatusError && !cloudConnected && pushStatusError.includes('Google') && (
                    <button
                      type="button"
                      disabled={googleLinking}
                      onClick={async () => {
                        setGoogleLinking(true);
                        try {
                          const gRes = await loginWithGoogle(activeMember.id);
                          if (gRes.ok) {
                            await enableBrowserNotifications();
                          }
                        } finally {
                          setGoogleLinking(false);
                        }
                      }}
                      className="self-start btn-surface-pill min-h-[36px] px-3 rounded-[10px] text-xs font-bold text-[var(--text-primary)]"
                    >
                      {googleLinking ? 'جاري ربط Google...' : 'ربط Google الآن'}
                    </button>
                  )}
                </div>
              )}

              <p className="text-[11px] text-[var(--text-faint)] leading-relaxed">
                لظهور الصوت على iPhone: أوقف وضع التركيز / عدم الإزعاج (🌙) والوضع الصامت الجانبي؛ تنبيهات الخلفية تصلك بصوت عند الخروج من التطبيق.
              </p>

              <div className="flex flex-wrap items-center gap-2">
                {(!pushSubscribed || notificationPermission !== 'granted') &&
                  notificationPermission !== 'denied' &&
                  (pushSupported || pushNeedsIosInstall) && (
                    <button
                      type="button"
                      disabled={enablingNotify}
                      onClick={async () => {
                        setEnablingNotify(true);
                        setNotifyFeedback(null);
                        try {
                          const perm = await enableBrowserNotifications();
                          if (perm === 'granted') {
                            setNotifyFeedback('تم ربط الجهاز بإشعارات الخلفية بنجاح.');
                          }
                        } finally {
                          setEnablingNotify(false);
                        }
                      }}
                      className="btn-cta-emerald min-h-[44px] px-3.5 rounded-[12px] text-xs font-bold flex items-center gap-1.5"
                    >
                      <BellRing className="w-4 h-4" />
                      <span>
                        {enablingNotify ? 'جاري التفعيل...' : 'تفعيل إشعارات الخلفية'}
                      </span>
                    </button>
                  )}

                <button
                  type="button"
                  disabled={testingNotify}
                  onClick={async () => {
                    setTestingNotify(true);
                    setNotifyFeedback(null);
                    try {
                      const res = await sendTestNotification({ delaySec: 0 });
                      if (res.ok) {
                        setNotifyFeedback('تم إرسال الإشعار التجريبي الآن.');
                      } else if (res.error) {
                        setNotifyFeedback(null);
                      }
                    } finally {
                      setTestingNotify(false);
                    }
                  }}
                  className="btn-surface-pill min-h-[44px] px-3.5 rounded-[12px] text-xs font-semibold flex items-center gap-1.5"
                >
                  <Bell className="w-4 h-4 text-[var(--accent-primary)]" />
                  <span>{testingNotify ? 'جاري الإرسال...' : 'تنبيه فوري'}</span>
                </button>

                <button
                  type="button"
                  disabled={testingNotify}
                  onClick={async () => {
                    setTestingNotify(true);
                    setNotifyFeedback(
                      'بدء العد التنازلي (5 ثوانٍ)... اخرج من التطبيق أو اقفل الشاشة الآن ليصلك الإشعار!'
                    );
                    try {
                      const res = await sendTestNotification({ delaySec: 5 });
                      if (res.ok) {
                        setNotifyFeedback(
                          res.scheduled
                            ? 'مجدول! اخرج من التطبيق أو اقفل الشاشة الآن — سيصلك الإشعار خلال 5 ثوانٍ.'
                            : 'تم إرسال إشعار الخلفية بنجاح!'
                        );
                      } else {
                        setNotifyFeedback(null);
                      }
                    } finally {
                      setTestingNotify(false);
                    }
                  }}
                  className="btn-surface-pill min-h-[44px] px-3.5 rounded-[12px] text-xs font-semibold flex items-center gap-1.5"
                >
                  <Smartphone className="w-4 h-4 text-[var(--accent-primary)]" />
                  <span>اختبار خارج التطبيق (5 ثوانٍ)</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {members.map((m) => {
                const selected = m.id === editingMemberId;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => handleSelectEditingMember(m.id)}
                    className={`min-h-[44px] px-2 py-1 rounded-[12px] border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                      selected
                        ? 'bg-[var(--accent-primary-soft)] border-[var(--accent-primary-border)] text-[var(--accent-primary)]'
                        : 'bg-[var(--bg-surface-soft)] border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <MemberAvatar
                      name={m.name}
                      avatarUrl={m.avatarUrl}
                      accentColor={m.accentColor}
                      size="xs"
                    />
                    <span className="truncate">{m.name}</span>
                  </button>
                );
              })}
            </div>

            <BadgesGrid badges={badgesByMember[editingMemberId] ?? []} />
          </div>
        )}

        {tab === 'security_sync' && (
          <div className="space-y-5">
            {/* Password form */}
            <form onSubmit={handleSubmitPassword} className="space-y-3.5">
              <p className="text-xs text-[var(--text-muted)] leading-relaxed">
                تعديل كلمة سر حساب{' '}
                <strong className="text-[var(--text-primary)]">{activeMember.name}</strong>
              </p>

              <div className="space-y-1.5">
                <label
                  htmlFor="current-password-input"
                  className="block text-xs font-semibold text-[var(--text-secondary)]"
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
                    className="w-full min-h-[44px] bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-[12px] px-3.5 pl-12 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-faint)] focus:outline-none focus:border-[var(--accent-primary)]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowCurrentPass((v) => !v)}
                    aria-label={
                      showCurrentPass ? 'إخفاء كلمة السر الحالية' : 'إظهار كلمة السر الحالية'
                    }
                    className="w-11 h-11 rounded-[12px] text-[var(--text-muted)] hover:text-[var(--text-primary)] flex items-center justify-center absolute left-0.5"
                  >
                    {showCurrentPass ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="new-password-input"
                  className="block text-xs font-semibold text-[var(--text-secondary)]"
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
                    placeholder="4 أحرف أو أكثر..."
                    className="w-full min-h-[44px] bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-[12px] px-3.5 pl-12 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-faint)] focus:outline-none focus:border-[var(--accent-primary)]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowNewPass((v) => !v)}
                    aria-label={
                      showNewPass ? 'إخفاء كلمة السر الجديدة' : 'إظهار كلمة السر الجديدة'
                    }
                    className="w-11 h-11 rounded-[12px] text-[var(--text-muted)] hover:text-[var(--text-primary)] flex items-center justify-center absolute left-0.5"
                  >
                    {showNewPass ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              {passError && (
                <div
                  role="alert"
                  className="flex items-center gap-2 rounded-[12px] bg-[var(--danger-soft)] border border-[var(--danger-border)] px-3 py-2 text-xs text-[var(--danger)]"
                >
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{passError}</span>
                </div>
              )}

              {passSaved && (
                <div
                  role="status"
                  className="flex items-center gap-2 rounded-[12px] bg-[var(--success-soft)] border border-[var(--success-border)] px-3 py-2 text-xs text-[var(--success)]"
                >
                  <Check className="w-4 h-4 shrink-0" />
                  <span>تم تحديث كلمة السر بنجاح.</span>
                </div>
              )}

              <button
                type="submit"
                disabled={savingPass}
                className="btn-cta-emerald w-full min-h-[44px] px-4 rounded-[12px] disabled:opacity-60 text-sm font-bold flex items-center justify-center gap-1.5"
              >
                <KeyRound className="w-4 h-4" />
                <span>{savingPass ? 'جاري التحديث...' : 'تحديث كلمة السر'}</span>
              </button>
            </form>

            {/* Cloud Sync Panel (Secondary CTA, clean separation) */}
            <div className="bg-[var(--bg-surface-soft)] border border-[var(--border-subtle)] rounded-[16px] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-[var(--text-primary)]">
                  <Cloud className="w-4 h-4 text-[var(--accent-primary)]" />
                  <span>المزامنة السحابية</span>
                </div>
                <span
                  className={`text-xs font-semibold px-2.5 py-0.5 rounded-full ${
                    cloudConnected
                      ? 'bg-[var(--success-soft)] text-[var(--success)]'
                      : 'bg-[var(--bg-chip)] text-[var(--text-muted)]'
                  }`}
                >
                  {cloudConnected ? 'متصل' : 'محلي فقط'}
                </span>
              </div>

              {cloudConnected ? (
                <div className="space-y-2.5">
                  <p className="text-xs text-[var(--text-muted)]">
                    حساب المزامنة:{' '}
                    <span dir="ltr" className="text-[var(--text-primary)] font-medium">
                      {cloudEmail}
                    </span>
                  </p>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {members.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setActiveMemberId(m.id)}
                        className={`min-h-[36px] px-3 rounded-[10px] border text-xs font-semibold transition-colors ${
                          m.id === activeMember.id
                            ? 'bg-[var(--accent-primary-soft)] border-[var(--accent-primary-border)] text-[var(--accent-primary)]'
                            : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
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
                      className="w-full min-h-[42px] px-3 rounded-[12px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--accent-primary-border)] text-xs text-[var(--text-secondary)] flex items-center justify-between gap-2"
                    >
                      <span className="flex items-center gap-1.5">
                        <Lock className="w-3.5 h-3.5 text-[var(--accent-primary)]" />
                        <span>
                          {cloudInviteOpen ? 'الانضمام السحابي مفتوح' : 'الانضمام السحابي مقفل'}
                        </span>
                      </span>
                      <span className="text-[var(--accent-primary)] font-semibold">
                        {cloudInviteOpen ? 'قفل الآن' : 'فتح'}
                      </span>
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-2.5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <p className="text-xs text-[var(--text-muted)]">
                      اربط حسابك بـ Google للمزامنة اللحظية بين الأجهزة.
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
                      className="btn-surface-pill min-h-[44px] px-4 rounded-[12px] disabled:opacity-60 text-xs font-bold text-[var(--text-primary)] shrink-0"
                    >
                      {googleLinking ? 'جاري الربط...' : 'ربط Google'}
                    </button>
                  </div>
                  {(googleError || cloudAuthError) && (
                    <div
                      role="alert"
                      className="flex items-start gap-2 rounded-[12px] bg-[var(--danger-soft)] border border-[var(--danger-border)] px-3 py-2 text-xs leading-relaxed text-[var(--danger)]"
                    >
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{googleError || cloudAuthError}</span>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Session Logout */}
            <div className="pt-3 border-t border-[var(--border-subtle)] flex items-center justify-between gap-3">
              <span className="text-xs text-[var(--text-faint)]">
                إنهاء الجلسة على هذا الجهاز
              </span>
              <button
                type="button"
                disabled={loggingOut}
                onClick={handleLogout}
                className="min-h-[44px] px-4 rounded-[12px] border border-[var(--danger-border)] text-xs font-semibold text-[var(--danger)] hover:bg-[var(--danger-soft)] flex items-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <LogOut className="w-4 h-4" />
                <span>تسجيل الخروج</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </ActionModal>
  );
}
