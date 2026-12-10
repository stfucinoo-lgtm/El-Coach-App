import { useState } from 'react';
import {
  AlertCircle,
  Check,
  Cloud,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Moon,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import type { AppTheme } from '../../hooks/useTheme';
import { useClub } from '../../store/ClubContext';
import type { MemberId } from '../../types/club';
import { MemberAvatar } from '../common/MemberAvatar';
import { PWAInstallButton } from '../common/PWAInstallButton';

const COACH_LOGO_URL = '/src/assets/images/el_coach_sunglasses_1796474667002.jpg';

interface LoginGateProps {
  theme: AppTheme;
  onToggleTheme: () => void;
}

export function LoginGate({ theme, onToggleTheme }: LoginGateProps) {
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
    <div className="relative min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex items-center justify-center p-4 sm:p-6 overflow-hidden">
      {/* Subtle Clean Ambient Halo */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 h-[340px] opacity-20 dark:opacity-15 blur-3xl"
        style={{
          background: `radial-gradient(ellipse 70% 55% at 50% -10%, ${
            theme === 'dark' ? '#10B98133' : '#0478571E'
          }, transparent 70%)`,
        }}
      />

      {/* Corner Liquid Glass Theme Toggle */}
      <button
        type="button"
        onClick={onToggleTheme}
        aria-label={theme === 'light' ? 'التبديل للوضع الداكن' : 'التبديل للوضع الفاتح'}
        className="fixed top-4 left-4 z-20 w-11 h-11 rounded-full liquid-glass flex items-center justify-center text-[var(--text-primary)]"
      >
        {theme === 'light' ? (
          <Moon className="w-4 h-4 text-[var(--accent-primary)]" />
        ) : (
          <Sun className="w-4 h-4 text-[var(--gold)]" />
        )}
      </button>

      <main className="relative z-10 w-full max-w-md clean-card rounded-[24px] p-6 sm:p-7 space-y-6 animate-section-in">
        {/* Brand Lockup */}
        <header className="flex flex-col items-center text-center gap-3">
          <img
            src={COACH_LOGO_URL}
            alt="شعار El Coach App"
            width={64}
            height={64}
            decoding="async"
            referrerPolicy="no-referrer"
            className="w-16 h-16 rounded-[18px] object-cover border border-[var(--border-subtle)] shadow-sm"
          />
          <div className="space-y-1">
            <h1 dir="ltr" className="text-2xl font-bold font-display text-[var(--text-primary)]">
              El Coach
            </h1>
            <p className="text-sm font-bold text-[var(--accent-primary)]">
              {needsFirstSetup
                ? `الدخول الأول · ${selectedMember.name}`
                : `مرحباً ${selectedMember.name}`}
            </p>
            <p className="text-xs text-[var(--text-muted)] leading-relaxed max-w-sm">
              {needsFirstSetup
                ? 'اختر حسابك وسجل بحساب Google للمزامنة السحابية أو أنشئ كلمة سر خاصة بك.'
                : 'سجل بحساب Google للمزامنة الفورية أو استخدم كلمة سر حسابك.'}
            </p>
          </div>
        </header>

        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Step 1: Choose one of the 3 members */}
          <fieldset className="space-y-2.5">
            <legend className="text-xs font-semibold text-[var(--text-secondary)]">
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
                    className={`relative min-h-[104px] p-2.5 rounded-[16px] border flex flex-col items-center justify-center gap-2 text-center transition-all ${
                      isSelected
                        ? 'bg-[var(--accent-primary-soft)] border-[var(--accent-primary)] ring-2 ring-[var(--accent-primary)] text-[var(--text-primary)]'
                        : 'bg-[var(--bg-surface-soft)] border-[var(--border-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)]'
                    }`}
                  >
                    {isSelected && (
                      <span
                        aria-hidden="true"
                        className="absolute top-1.5 left-1.5 w-5 h-5 rounded-full bg-[var(--accent-primary)] text-[var(--accent-ink)] flex items-center justify-center"
                      >
                        <Check className="w-3 h-3" strokeWidth={2.5} />
                      </span>
                    )}
                    <MemberAvatar
                      name={member.name}
                      avatarUrl={member.avatarUrl}
                      accentColor={member.accentColor}
                      size="md"
                    />
                    <div className="min-w-0 w-full">
                      <div className="text-xs font-bold truncate">{member.name}</div>
                      <div className="text-xs text-[var(--text-faint)] truncate mt-0.5">
                        {isFirstRun ? 'أول دخول' : member.deviceLabel.split('·')[0].trim()}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </fieldset>

          {/* Primary Cloud Login (Google) */}
          <button
            type="button"
            onClick={handleGoogleLogin}
            disabled={googleLoading || submitting}
            className="w-full min-h-[46px] rounded-[14px] btn-cta-emerald disabled:opacity-60 text-sm font-bold flex items-center justify-center gap-2"
          >
            <Cloud className="w-4 h-4 shrink-0" />
            <span>
              {googleLoading
                ? 'جاري الاتصال بالسحابة...'
                : 'المتابعة بحساب Google'}
            </span>
          </button>

          <div className="flex items-center gap-3 text-xs text-[var(--text-faint)]">
            <span className="h-px flex-1 bg-[var(--border-subtle)]" />
            <span>أو بكلمة السر</span>
            <span className="h-px flex-1 bg-[var(--border-subtle)]" />
          </div>

          {/* Step 2: Passcode Input */}
          <div className="space-y-1.5">
            <label
              htmlFor="club-passcode-input"
              className="flex items-center justify-between text-xs font-semibold text-[var(--text-secondary)]"
            >
              <span>
                {needsFirstSetup
                  ? `أنشئ كلمة سر (${selectedMember.name})`
                  : 'كلمة السر'}
              </span>
              <span className="text-xs font-normal text-[var(--text-muted)]">
                {needsFirstSetup ? 'للدخول الأول فقط' : selectedMember.deviceLabel.split('·')[0].trim()}
              </span>
            </label>

            <div className="relative flex items-center">
              <KeyRound className="w-4 h-4 text-[var(--text-faint)] absolute right-3.5 pointer-events-none" />
              <input
                id="club-passcode-input"
                type={showPass ? 'text' : 'password'}
                inputMode="text"
                required
                minLength={4}
                maxLength={128}
                autoComplete={needsFirstSetup ? 'new-password' : 'current-password'}
                aria-describedby={visibleError ? 'login-error-alert' : undefined}
                value={passcode}
                onChange={(e) => {
                  setPasscode(e.target.value);
                  if (errorMsg) setErrorMsg(null);
                }}
                placeholder={
                  needsFirstSetup
                    ? 'اكتب كلمة سر من 4 أحرف أو أكثر...'
                    : 'اكتب كلمة سر حسابك للدخول...'
                }
                className="w-full min-h-[46px] bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-[12px] pr-10 pl-12 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-faint)] focus:outline-none focus:border-[var(--accent-primary)] transition-colors"
              />
              <button
                type="button"
                onClick={() => setShowPass((v) => !v)}
                aria-label={showPass ? 'إخفاء كلمة السر' : 'إظهار كلمة السر'}
                className="w-11 h-11 rounded-[12px] text-[var(--text-muted)] hover:text-[var(--text-primary)] flex items-center justify-center absolute left-0.5"
              >
                {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {visibleError && (
            <div
              id="login-error-alert"
              role="alert"
              className="flex items-start gap-2 rounded-[12px] bg-[var(--danger-soft)] border border-[var(--danger-border)] px-3.5 py-2.5 text-xs leading-relaxed text-[var(--danger)]"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{visibleError}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || googleLoading}
            className="w-full min-h-[46px] rounded-[14px] btn-surface-pill disabled:opacity-60 text-sm font-bold text-[var(--text-primary)] flex items-center justify-center gap-2"
          >
            {needsFirstSetup ? (
              <ShieldCheck className="w-4 h-4 text-[var(--accent-primary)]" />
            ) : (
              <Lock className="w-4 h-4 text-[var(--accent-primary)]" />
            )}
            <span>
              {submitting
                ? 'جاري التحقق...'
                : needsFirstSetup
                  ? 'تعيين كلمة السر والدخول'
                  : 'تسجيل الدخول بكلمة السر'}
            </span>
          </button>
        </form>

        <div className="border-t border-[var(--border-subtle)] pt-4 flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-[var(--text-muted)]">
            مساحة مغلقة لياسين وياسر وسيفو
          </p>
          <PWAInstallButton />
        </div>
      </main>
    </div>
  );
}
