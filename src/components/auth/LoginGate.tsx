import { useState } from 'react';
import { AlertCircle, Cloud, Eye, EyeOff, KeyRound, Lock, ShieldCheck } from 'lucide-react';
import { useClub } from '../../store/ClubContext';
import type { MemberId } from '../../types/club';
import { MemberAvatar } from '../common/MemberAvatar';
import { PWAInstallButton } from '../common/PWAInstallButton';

const COACH_LOGO_URL = '/src/assets/images/el_coach_sunglasses_1796474667002.jpg';

export function LoginGate() {
  const {
    members,
    hasPasscodeByMember,
    setupPasscodeAndLogin,
    loginWithPasscode,
    loginWithGoogle,
    cloudAuthError,
    clearCloudAuthError,
  } = useClub();

  const [selectedId, setSelectedId] = useState<MemberId>('rashid');
  const [passcode, setPasscode] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const selectedMember = members.find((m) => m.id === selectedId) ?? members[0];
  const needsFirstSetup = !hasPasscodeByMember[selectedId];
  const visibleError = errorMsg || cloudAuthError;

  const handleGoogleLogin = async () => {
    setErrorMsg(null);
    clearCloudAuthError();
    setGoogleLoading(true);
    try {
      const result = await loginWithGoogle(selectedId);
      if (!result.ok) {
        setErrorMsg(result.error ?? 'تعذر تسجيل الدخول عبر Google.');
      }
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const trimmed = passcode.trim();
    if (trimmed.length < 4) {
      setErrorMsg('يرجى إدخال كلمة سر من 4 أحرف أو أرقام على الأقل.');
      return;
    }

    setSubmitting(true);
    try {
      const result = needsFirstSetup
        ? await setupPasscodeAndLogin(selectedId, trimmed)
        : await loginWithPasscode(selectedId, trimmed);

      if (!result.ok) {
        setErrorMsg(result.error ?? 'تعذر تسجيل الدخول، تحقق من كلمة السر.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0B0E14] text-[#EDF1F7] flex items-center justify-center p-4 sm:p-6">
      <main className="w-full max-w-md bg-[#131822] border border-[#242D3F] rounded-2xl p-6 sm:p-7 space-y-6">
        {/* Brand Lockup */}
        <header className="flex flex-col items-center text-center gap-3">
          <img
            src={COACH_LOGO_URL}
            alt="شعار El Coach App"
            referrerPolicy="no-referrer"
            className="w-16 h-16 rounded-2xl object-cover border border-[#2F3B52]"
          />
          <div className="space-y-1">
            <h1 dir="ltr" className="text-xl font-extrabold font-display tracking-tight text-[#EDF1F7]">
              El Coach App
            </h1>
            <p className="text-sm font-bold text-[#E5A93C]">
              {needsFirstSetup
                ? `الدخول الأول لحساب ${selectedMember.name}`
                : `تسجيل الدخول · ${selectedMember.name}`}
            </p>
            <p className="text-xs text-[#94A3B8] leading-relaxed max-w-sm">
              {needsFirstSetup
                ? `مرحباً ${selectedMember.name}، اختر حسابك وسجل بحساب Google للمزامنة السحابية بين هواتفكم أو أنشئ كلمة سر محلية.`
                : 'سجل بحساب Google للمزامنة السحابية الفورية أو استخدم كلمة سر حسابك.'}
            </p>
          </div>
        </header>

        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Step 1: Choose one of the 3 closed members */}
          <fieldset className="space-y-2.5">
            <legend className="text-xs font-semibold text-[#CBD5E1]">
              اختر حسابك
            </legend>
            <div className="grid grid-cols-3 gap-2.5">
              {members.map((member) => {
                const isSelected = member.id === selectedId;
                const isFirstRun = !hasPasscodeByMember[member.id];
                return (
                  <button
                    key={member.id}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => {
                      setSelectedId(member.id);
                      setPasscode('');
                      setErrorMsg(null);
                    }}
                    className={`min-h-[108px] p-2.5 rounded-xl border flex flex-col items-center justify-center gap-2 text-center transition-colors ${
                      isSelected
                        ? 'bg-[#1A2130] border-[#E5A93C] text-[#EDF1F7]'
                        : 'bg-[#0B0E14] border-[#242D3F] text-[#94A3B8] hover:text-[#EDF1F7] hover:border-[#36435C]'
                    }`}
                  >
                    <MemberAvatar
                      name={member.name}
                      avatarUrl={member.avatarUrl}
                      accentColor={member.accentColor}
                      size="md"
                    />
                    <div className="min-w-0 w-full">
                      <div className="text-xs font-bold truncate">{member.name}</div>
                      <div className="text-[10px] text-[#64748B] truncate mt-0.5">
                        {isFirstRun ? 'أول دخول' : member.deviceLabel.split('·')[0].trim()}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </fieldset>

          {/* Primary Cloud Database Login (Google + Firebase Firestore) */}
          <button
            type="button"
            onClick={handleGoogleLogin}
            disabled={googleLoading || submitting}
            className="w-full min-h-[46px] rounded-xl bg-[#E5A93C] hover:bg-[#d6992d] disabled:opacity-60 text-[#0B0E14] text-sm font-bold flex items-center justify-center gap-2 transition-colors"
          >
            <Cloud className="w-4 h-4" />
            <span>
              {googleLoading
                ? 'جاري الاتصال بالسحابة...'
                : `دخول ومزامنة سحابية بحساب Google (${selectedMember.name})`}
            </span>
          </button>

          <div className="flex items-center gap-3 text-[11px] text-[#64748B]">
            <span className="h-px flex-1 bg-[#242D3F]" />
            <span>أو الدخول السريع بكلمة السر</span>
            <span className="h-px flex-1 bg-[#242D3F]" />
          </div>

          {/* Step 2: Single Password Input */}
          <div className="space-y-1.5">
            <label
              htmlFor="club-passcode-input"
              className="flex items-center justify-between text-xs font-semibold text-[#CBD5E1]"
            >
              <span>
                {needsFirstSetup
                  ? `أنشئ كلمة سر لحساب ${selectedMember.name}`
                  : 'كلمة السر'}
              </span>
              <span className="text-[11px] font-normal text-[#94A3B8]">
                {needsFirstSetup ? 'تُطلب عند الدخول الأول فقط' : selectedMember.deviceLabel.split('·')[0].trim()}
              </span>
            </label>

            <div className="relative flex items-center">
              <KeyRound className="w-4 h-4 text-[#64748B] absolute right-3.5 pointer-events-none" />
              <input
                id="club-passcode-input"
                type={showPass ? 'text' : 'password'}
                required
                minLength={4}
                maxLength={128}
                autoComplete={needsFirstSetup ? 'new-password' : 'current-password'}
                value={passcode}
                onChange={(e) => {
                  setPasscode(e.target.value);
                  if (errorMsg) setErrorMsg(null);
                }}
                placeholder={
                  needsFirstSetup
                    ? 'اكتب كلمة سر جديدة من 4 أحرف أو أكثر...'
                    : 'اكتب كلمة سر حسابك للدخول...'
                }
                className="w-full min-h-[46px] bg-[#0B0E14] border border-[#242D3F] rounded-xl pr-10 pl-11 text-sm text-[#EDF1F7] placeholder:text-[#64748B] focus:outline-none focus:border-[#E5A93C]"
              />
              <button
                type="button"
                onClick={() => setShowPass((v) => !v)}
                aria-label={showPass ? 'إخفاء كلمة السر' : 'إظهار كلمة السر'}
                className="w-9 h-9 rounded-lg text-[#94A3B8] hover:text-[#EDF1F7] flex items-center justify-center absolute left-1.5"
              >
                {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {visibleError && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-xl bg-rose-500/10 border border-rose-500/35 px-3.5 py-2.5 text-xs leading-relaxed text-rose-300"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{visibleError}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || googleLoading}
            className="w-full min-h-[44px] rounded-xl bg-[#1A2130] hover:bg-[#232D42] border border-[#2F3B52] disabled:opacity-60 text-[#EDF1F7] text-sm font-bold flex items-center justify-center gap-2 transition-colors"
          >
            {needsFirstSetup ? <ShieldCheck className="w-4 h-4 text-[#E5A93C]" /> : <Lock className="w-4 h-4 text-[#E5A93C]" />}
            <span>
              {submitting
                ? 'جاري التحقق...'
                : needsFirstSetup
                  ? 'تعيين كلمة السر والدخول'
                  : 'تسجيل الدخول بكلمة السر'}
            </span>
          </button>
        </form>

        <div className="border-t border-[#242D3F] pt-4 flex flex-wrap items-center justify-between gap-2">
          <p className="text-[11px] text-[#64748B]">
            مساحة مغلقة لياسين وياسر وسيفو · مزامنة سحابية مجانية عبر Firebase
          </p>
          <PWAInstallButton />
        </div>
      </main>
    </div>
  );
}
