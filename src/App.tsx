import { Suspense, lazy, useEffect, useState } from 'react';
import {
  Bell,
  BookOpen,
  Compass,
  LayoutDashboard,
  MessageSquare,
  Mic,
  MicOff,
  Phone,
  PhoneOff,
  Scale,
  Trophy,
  UserRound,
  Wallet,
  X,
} from 'lucide-react';
import { LoginGate } from './components/auth/LoginGate';
import { BrandHeaderMenu } from './components/common/BrandHeaderMenu';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import {
  LiquidGlassDesktopNav,
  LiquidGlassMobileDock,
  type NavItemDescriptor,
} from './components/common/LiquidGlassNav';
import { OfflineIndicator } from './components/common/OfflineIndicator';
import { OverviewSection } from './components/overview/OverviewSection';
import { ProfileModal, type ProfileTab } from './components/profile/ProfileModal';
import { SectionSkeleton } from './components/ui/StudioPrimitives';
import { useTheme, type AppTheme } from './hooks/useTheme';
import { ClubProvider, useClub } from './store/ClubContext';
import type { NavSection } from './types/club';

const LoreMapSection = lazy(() =>
  import('./components/map/LoreMapSection').then((m) => ({ default: m.LoreMapSection }))
);
const LeagueGoalsSection = lazy(() =>
  import('./components/league/LeagueGoalsSection').then((m) => ({
    default: m.LeagueGoalsSection,
  }))
);
const VaultTradingSection = lazy(() =>
  import('./components/vault/VaultTradingSection').then((m) => ({
    default: m.VaultTradingSection,
  }))
);
const UnitedNationsSection = lazy(() =>
  import('./components/un/UnitedNationsSection').then((m) => ({
    default: m.UnitedNationsSection,
  }))
);
const LexiconSection = lazy(() =>
  import('./components/lexicon/LexiconSection').then((m) => ({
    default: m.LexiconSection,
  }))
);
const CommsSection = lazy(() =>
  import('./components/comms/CommsSection').then((m) => ({
    default: m.CommsSection,
  }))
);
const MemberProfileSection = lazy(() =>
  import('./components/profile/MemberProfileSection').then((m) => ({
    default: m.MemberProfileSection,
  }))
);

const COACH_LOGO_URL = '/src/assets/images/el_coach_sunglasses_1796474667002.jpg';

const NAV_ITEMS: NavItemDescriptor[] = [
  {
    id: 'overview',
    shortLabel: 'الرئيسية',
    fullLabel: 'الرئيسية',
    subtitle: 'نبض الثلاثي والمنشورات السريعة',
    icon: LayoutDashboard,
  },
  {
    id: 'map',
    shortLabel: 'وهران',
    fullLabel: 'خريطة ولاية وهران (GTA)',
    subtitle: 'تكبير حتى الشوارع، رسم المناطق وإضافة المعالم',
    icon: Compass,
  },
  {
    id: 'league',
    shortLabel: 'الدوري',
    fullLabel: 'الدوري والأهداف',
    subtitle: 'تصويت الثلاثة على الإنجازات وترتيب النقاط',
    icon: Trophy,
  },
  {
    id: 'vault',
    shortLabel: 'المحافظ',
    fullLabel: 'المحافظ والتداول',
    subtitle: 'المحافظ الفردية، صندوق النقد وغرفة التداول',
    icon: Wallet,
  },
  {
    id: 'un',
    shortLabel: 'الأمم',
    fullLabel: 'الأمم المتحدة',
    subtitle: 'القرارات والاقتراحات وحق الفيتو الشهري',
    icon: Scale,
  },
  {
    id: 'lexicon',
    shortLabel: 'المعجم',
    fullLabel: 'المعجم والقلم الذهبي',
    subtitle: 'الكلمات المنشأة، التقييم من 100 ومكافأة القلم الذهبي',
    icon: BookOpen,
  },
  {
    id: 'comms',
    shortLabel: 'التواصل',
    fullLabel: 'التواصل واللحظات',
    subtitle: 'الدردشة المشفرة، المكالمات واللحظات الفورية',
    icon: MessageSquare,
  },
  {
    id: 'profile',
    shortLabel: 'الملفات',
    fullLabel: 'الملفات الشخصية',
    subtitle: 'معلومات الأعضاء الثلاثة والأوسمة والمنشورات',
    icon: UserRound,
  },
];

interface ThemeBridgeProps {
  theme: AppTheme;
  onToggleTheme: () => void;
}

function FloatingCallBar({
  startedAtMs,
  peersCount,
  micMuted,
  onToggleMute,
  onReturnToCall,
  onHangUp,
}: {
  startedAtMs: number | null;
  peersCount: number;
  micMuted: boolean;
  onToggleMute: () => void;
  onReturnToCall: () => void;
  onHangUp: () => void;
}) {
  const [elapsedSec, setElapsedSec] = useState(() =>
    startedAtMs ? Math.max(0, Math.floor((Date.now() - startedAtMs) / 1000)) : 0
  );

  useEffect(() => {
    const update = () => {
      setElapsedSec(
        startedAtMs ? Math.max(0, Math.floor((Date.now() - startedAtMs) / 1000)) : 0
      );
    };
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [startedAtMs]);

  const mins = Math.floor(elapsedSec / 60);
  const secs = elapsedSec % 60;
  const formattedTimer = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

  return (
    <div
      role="region"
      aria-label="منصة المكالمة المصغرة"
      className="fixed top-[calc(env(safe-area-inset-top)+64px)] inset-x-3 sm:inset-x-auto sm:left-6 sm:w-[440px] z-[65] max-h-[82px] rounded-2xl bg-[var(--bg-surface)] border border-emerald-400/55 shadow-2xl px-3.5 py-2 flex items-center justify-between gap-2"
    >
      <div className="flex items-center gap-2 min-w-0">
        <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse shrink-0" />
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-xs font-bold text-[var(--text-primary)] truncate">
            <span>مكالمة الثلاثي</span>
            <span
              dir="ltr"
              className="font-mono-nums tabular-nums text-[var(--accent-primary)]"
            >
              {formattedTimer}
            </span>
          </div>
          {peersCount > 0 && (
            <div className="text-[11px] text-[var(--text-muted)] truncate">
              {peersCount} عضو متصل الآن
            </div>
          )}
        </div>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={onToggleMute}
          aria-label={micMuted ? 'إلغاء كتم الميكروفون' : 'كتم الميكروفون'}
          title={micMuted ? 'إلغاء الكتم' : 'كتم'}
          className={`w-10 h-10 rounded-full border flex items-center justify-center transition-colors ${
            micMuted
              ? 'bg-rose-500/20 border-rose-400/60 text-rose-500'
              : 'bg-[var(--bg-surface-soft)] border-[var(--border-subtle)] text-[var(--text-primary)]'
          }`}
        >
          {micMuted ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
        </button>

        <button
          type="button"
          onClick={onReturnToCall}
          className="min-h-[40px] px-3 rounded-full btn-cta-emerald text-xs font-bold flex items-center gap-1"
        >
          <Phone className="w-3.5 h-3.5" />
          <span className="hidden xs:inline">العودة للمكالمة</span>
          <span className="xs:hidden">عودة</span>
        </button>

        <button
          type="button"
          onClick={onHangUp}
          aria-label="إنهاء المكالمة"
          title="إنهاء المكالمة"
          className="w-10 h-10 rounded-full bg-rose-600 hover:bg-rose-500 text-white flex items-center justify-center transition-colors"
        >
          <PhoneOff className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}

function WorkspaceShell({ theme, onToggleTheme }: ThemeBridgeProps) {
  const {
    activeSection,
    setActiveSection,
    activeMember,
    onlineByMember,
    inCall,
    callStartedAtMs,
    micMuted,
    toggleMicMute,
    callPeers,
    hangUpCall,
    openMemberProfile,
    activeToasts,
    dismissToast,
    pushSubscribed,
  } = useClub();
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [profileModalTab, setProfileModalTab] = useState<ProfileTab>('info');

  const openSettingsModal = (tab: ProfileTab = 'info') => {
    setProfileModalTab(tab);
    setShowProfileModal(true);
  };

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    const handleSwMessage = (event: MessageEvent) => {
      const payload = event.data as {
        type?: string;
        section?: NavSection;
        data?: { section?: NavSection };
      } | null;
      const targetSection = payload?.section ?? payload?.data?.section;
      if (payload?.type === 'EL_COACH_NOTIFY_CLICK' && targetSection) {
        setActiveSection(targetSection);
      }
    };
    navigator.serviceWorker.addEventListener('message', handleSwMessage);
    return () => {
      navigator.serviceWorker.removeEventListener('message', handleSwMessage);
    };
  }, [setActiveSection]);

  const currentMeta =
    NAV_ITEMS.find((item) => item.id === activeSection) ?? NAV_ITEMS[0];

  const isMapView = activeSection === 'map';
  const isCommsView = activeSection === 'comms';
  const showCompactHeading = false;

  const commsUnread = activeToasts.filter((t) => t.section === 'comms').length;
  const activeRemotePeersCount = callPeers.filter(
    (p) => p.active && p.id !== activeMember.id
  ).length;

  return (
    <div className="relative min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex flex-col overflow-x-clip">
      {/* Subtle Clean Ambient Aura */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 z-0 h-[340px] opacity-20 dark:opacity-15 blur-3xl transition-colors duration-250"
        style={{
          background:
            'radial-gradient(ellipse 72% 56% at 50% -12%, var(--accent-primary-soft), transparent 72%)',
        }}
      />

      {/* Compact Floating Brand Pill + Dropdown Menu (hidden in Comms room so back button is unobstructed) */}
      {!isCommsView && (
        <BrandHeaderMenu
          activeSection={activeSection}
          currentPageLabel={currentMeta.shortLabel}
          currentPageIcon={currentMeta.icon}
          activeMember={activeMember}
          isOnline={Boolean(onlineByMember[activeMember.id])}
          theme={theme}
          onToggleTheme={onToggleTheme}
          pushSubscribed={pushSubscribed}
          unreadNotificationsCount={commsUnread}
          onOpenProfile={() => openMemberProfile(activeMember.id)}
          onOpenSettings={() => openSettingsModal('info')}
          onOpenNotifications={() => openSettingsModal('badges')}
        />
      )}

      {/* Desktop Floating Liquid Glass Navigation Pill Bar */}
      <div
        style={{ top: 'calc(env(safe-area-inset-top) + 8px)' }}
        className="hidden lg:flex fixed inset-x-0 z-40 justify-center pointer-events-none px-4"
      >
        <div className="pointer-events-auto">
          <LiquidGlassDesktopNav
            items={NAV_ITEMS}
            activeSection={activeSection}
            onSelect={setActiveSection}
          />
        </div>
      </div>

      {inCall && activeSection !== 'comms' && (
        <FloatingCallBar
          startedAtMs={callStartedAtMs}
          peersCount={activeRemotePeersCount}
          micMuted={micMuted}
          onToggleMute={toggleMicMute}
          onReturnToCall={() => setActiveSection('comms')}
          onHangUp={() => void hangUpCall()}
        />
      )}

      {/* Main Content Workspace */}
      <div
        className={`relative z-10 flex-1 w-full mx-auto ${
          isMapView || isCommsView ? 'max-w-[1440px]' : 'max-w-6xl'
        } ${isCommsView ? 'flex flex-col' : ''}`}
      >
        <main
          key={activeSection}
          className={`animate-section-in flex-1 min-w-0 ${
            isCommsView
              ? 'p-0 flex flex-col'
              : isMapView
                ? 'px-0 pt-[calc(env(safe-area-inset-top)+60px)] sm:px-4 sm:pt-[calc(env(safe-area-inset-top)+64px)] pb-[calc(6rem+env(safe-area-inset-bottom))] lg:pb-6'
                : 'px-4 sm:px-6 pt-[calc(env(safe-area-inset-top)+64px)] pb-[calc(7rem+env(safe-area-inset-bottom))] lg:pb-10 space-y-6'
          } ${inCall && activeSection !== 'comms' && !isMapView ? 'pt-[calc(env(safe-area-inset-top)+148px)]' : ''}`}
        >
          {!inCall && activeRemotePeersCount > 0 && activeSection !== 'comms' && (
            <div className="clean-card rounded-[16px] border-[var(--accent-primary-border)] px-4 py-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
                <Phone className="w-4 h-4 text-[var(--accent-primary)] shrink-0" strokeWidth={1.85} />
                <span>مكالمة نشطة الآن في غرفة الاتصال ({activeRemotePeersCount})</span>
              </div>
              <button
                type="button"
                onClick={() => setActiveSection('comms')}
                className="min-h-[44px] lg:min-h-[36px] px-4 rounded-full btn-cta-emerald text-xs font-bold flex items-center gap-1.5"
              >
                <span>دخول الغرفة</span>
              </button>
            </div>
          )}

          {showCompactHeading && (
            <div className="space-y-1">
              <h1 className="text-[28px] sm:text-[34px] font-bold font-display leading-[1.3] text-[var(--text-primary)]">
                {currentMeta.fullLabel}
              </h1>
              <p className="text-sm text-[var(--text-muted)] leading-[1.6]">
                {currentMeta.subtitle}
              </p>
            </div>
          )}

          {activeSection === 'overview' && (
            <OverviewSection theme={theme} onToggleTheme={onToggleTheme} />
          )}

          <Suspense fallback={<SectionSkeleton />}>
            {activeSection === 'map' && <LoreMapSection />}
            {activeSection === 'league' && <LeagueGoalsSection />}
            {activeSection === 'vault' && <VaultTradingSection />}
            {activeSection === 'un' && <UnitedNationsSection />}
            {activeSection === 'lexicon' && <LexiconSection />}
            {activeSection === 'comms' && <CommsSection />}
            {activeSection === 'profile' && (
              <MemberProfileSection
                onOpenSettings={() => openSettingsModal('info')}
              />
            )}
          </Suspense>
        </main>
      </div>

      {/* Mobile Floating Interactive Liquid Glass Navigation Dock (hidden in full-screen chat app) */}
      {!isCommsView && (
        <LiquidGlassMobileDock
          activeSection={activeSection}
          activeMember={activeMember}
          unreadCommsCount={commsUnread}
          onSelect={setActiveSection}
          onOpenOwnProfile={() => openMemberProfile(activeMember.id)}
          onOpenSettings={() => openSettingsModal('info')}
        />
      )}

      {/* Live Notification Toast Stack */}
      {activeToasts.length > 0 && (
        <div
          aria-live="polite"
          className="fixed bottom-24 lg:bottom-6 left-4 right-4 sm:right-auto sm:w-80 z-50 space-y-2 pointer-events-none"
        >
          {activeToasts.map((toast) => (
            <div
              key={toast.id}
              className="pointer-events-auto liquid-glass rounded-[16px] p-3 border-[var(--accent-primary-border)] flex items-start gap-2.5 animate-sheet-up"
            >
              <button
                type="button"
                onClick={() => {
                  setActiveSection(toast.section);
                  dismissToast(toast.id);
                }}
                className="flex-1 min-w-0 text-right flex items-start gap-2.5"
              >
                <div className="w-8 h-8 rounded-[12px] bg-[var(--accent-primary-soft)] flex items-center justify-center shrink-0 mt-0.5">
                  <Bell className="w-4 h-4 text-[var(--accent-primary)]" />
                </div>
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="text-xs font-bold text-[var(--text-primary)] truncate">
                    {toast.title}
                  </div>
                  <p className="text-xs text-[var(--text-secondary)] line-clamp-2 leading-snug">
                    {toast.body}
                  </p>
                </div>
              </button>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                aria-label="إغلاق التنبيه"
                className="w-9 h-9 rounded-full text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] flex items-center justify-center shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}

      <ProfileModal
        open={showProfileModal}
        onClose={() => setShowProfileModal(false)}
        initialTab={profileModalTab}
        theme={theme}
        onToggleTheme={onToggleTheme}
      />
      <OfflineIndicator />
    </div>
  );
}

function AppGate({ theme, onToggleTheme }: ThemeBridgeProps) {
  const { authLoading, authenticated } = useClub();

  if (authLoading) {
    return (
      <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] p-6 max-w-4xl mx-auto flex flex-col justify-center gap-6">
        <div className="flex items-center gap-3">
          <img
            src={COACH_LOGO_URL}
            alt="شعار El Coach"
            width={48}
            height={48}
            decoding="async"
            referrerPolicy="no-referrer"
            className="w-12 h-12 rounded-full object-cover border border-[var(--border-subtle)] shadow-xs"
          />
          <div className="space-y-1">
            <div dir="ltr" className="text-base font-bold font-display">
              El Coach
            </div>
            <p className="text-xs text-[var(--text-muted)]">جاري التحقق من الجلسة...</p>
          </div>
        </div>
        <SectionSkeleton />
      </div>
    );
  }

  if (!authenticated) {
    return <LoginGate theme={theme} onToggleTheme={onToggleTheme} />;
  }

  return <WorkspaceShell theme={theme} onToggleTheme={onToggleTheme} />;
}

export default function App() {
  const { theme, toggleTheme } = useTheme();
  return (
    <ErrorBoundary>
      <ClubProvider>
        <AppGate theme={theme} onToggleTheme={toggleTheme} />
      </ClubProvider>
    </ErrorBoundary>
  );
}
