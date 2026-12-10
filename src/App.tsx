import { useEffect, useState } from 'react';
import {
  Bell,
  BookOpen,
  Compass,
  LayoutDashboard,
  MessageSquare,
  Scale,
  Trophy,
  UserCog,
  UserRound,
  Wallet,
  X,
} from 'lucide-react';
import { LoginGate } from './components/auth/LoginGate';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import {
  LiquidGlassDesktopNav,
  LiquidGlassMobileDock,
  type NavItemDescriptor,
} from './components/common/LiquidGlassNav';
import { MemberAvatar } from './components/common/MemberAvatar';
import { OfflineIndicator } from './components/common/OfflineIndicator';
import { PWAInstallButton } from './components/common/PWAInstallButton';
import { CommsSection } from './components/comms/CommsSection';
import { LeagueGoalsSection } from './components/league/LeagueGoalsSection';
import { LexiconSection } from './components/lexicon/LexiconSection';
import { LoreMapSection } from './components/map/LoreMapSection';
import { OverviewSection } from './components/overview/OverviewSection';
import { MemberProfileSection } from './components/profile/MemberProfileSection';
import { ProfileModal } from './components/profile/ProfileModal';
import { UnitedNationsSection } from './components/un/UnitedNationsSection';
import { VaultTradingSection } from './components/vault/VaultTradingSection';
import { useTheme, type AppTheme } from './hooks/useTheme';
import { ClubProvider, useClub } from './store/ClubContext';
import type { MemberId, NavSection } from './types/club';

const COACH_LOGO_URL = '/src/assets/images/el_coach_sunglasses_1796474667002.jpg';

const NAV_ITEMS: NavItemDescriptor[] = [
  {
    id: 'overview',
    shortLabel: 'الرئيسية',
    fullLabel: 'الرئيسية',
    subtitle: 'نظرة سريعة وبسيطة على حالة الأعضاء الثلاثة ومواقعهم',
    icon: LayoutDashboard,
  },
  {
    id: 'map',
    shortLabel: 'وهران',
    fullLabel: 'خريطة ولاية وهران الكاملة (GTA)',
    subtitle: 'تكبير حتى مستوى الشوارع، رسم وتعديل ومسح المناطق، وإضافة محلات وفعاليات بحجم مرن',
    icon: Compass,
  },
  {
    id: 'league',
    shortLabel: 'الدوري',
    fullLabel: 'الدوري والأهداف',
    subtitle: 'تصويت الثلاثة على الإنجازات، ترتيب النقاط، والأهداف المشتركة',
    icon: Trophy,
  },
  {
    id: 'vault',
    shortLabel: 'المحافظ',
    fullLabel: 'المحافظ والتداول',
    subtitle: 'المحافظ الفردية الثلاث، صندوق النقد الدولي، وغرفة التداول',
    icon: Wallet,
  },
  {
    id: 'un',
    shortLabel: 'الأمم',
    fullLabel: 'الأمم المتحدة',
    subtitle: 'طرح القرارات والاقتراحات، التصويت بـ نعم أو لا، وحق النقض الشهري (1 فيتو/شهر)',
    icon: Scale,
  },
  {
    id: 'lexicon',
    shortLabel: 'المعجم',
    fullLabel: 'المعجم والقلم الذهبي',
    subtitle: 'الكلمات المنشأة، التقييم من 100، ومكافأة القلم الذهبي الشهرية',
    icon: BookOpen,
  },
  {
    id: 'comms',
    shortLabel: 'التواصل',
    fullLabel: 'التواصل واللحظات',
    subtitle: 'الدردشة المشفرة، الاتصال الآمن، الصور الفورية، والمنشورات الخاصة',
    icon: MessageSquare,
  },
  {
    id: 'profile',
    shortLabel: 'الملفات',
    fullLabel: 'الملفات الشخصية والمنشورات',
    subtitle: 'معلومات الأعضاء الثلاثة، الأوسمة والإنجازات، والمنشورات الخاصة بكل عضو',
    icon: UserRound,
  },
];

interface ThemeBridgeProps {
  theme: AppTheme;
  onToggleTheme: () => void;
}

function WorkspaceShell({ theme, onToggleTheme }: ThemeBridgeProps) {
  const {
    activeSection,
    setActiveSection,
    activeMember,
    openMemberProfile,
    activeToasts,
    dismissToast,
  } = useClub();
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [profileModalMemberId, setProfileModalMemberId] = useState<MemberId>(
    activeMember.id
  );

  const openSettingsModal = (memberId: MemberId = activeMember.id) => {
    setProfileModalMemberId(memberId);
    setShowProfileModal(true);
  };

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    const handleSwMessage = (event: MessageEvent) => {
      const payload = event.data as { type?: string; section?: NavSection } | null;
      if (payload?.type === 'EL_COACH_NOTIFY_CLICK' && payload.section) {
        setActiveSection(payload.section);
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
  const showCompactHeading =
    activeSection !== 'overview' &&
    activeSection !== 'profile' &&
    activeSection !== 'map';

  return (
    <div className="relative min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex flex-col overflow-x-clip">
      {/* Subtle Clean Ambient Aura */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 z-0 h-[360px] opacity-25 dark:opacity-20 blur-3xl transition-colors duration-500"
        style={{
          background: `radial-gradient(ellipse 72% 56% at 50% -12%, ${
            theme === 'dark' ? '#10B98144' : '#05966926'
          }, transparent 72%)`,
        }}
      />

      {/* Clean 3-Zone Top Header */}
      <header className="relative lg:sticky lg:top-0 z-40 min-h-14 pt-[env(safe-area-inset-top)] bg-[var(--bg-glass-strong)] backdrop-blur-2xl border-b border-[var(--border-subtle)] px-3 sm:px-4 lg:px-6 flex items-center justify-between gap-2 sm:gap-4">
        {/* Zone 1: Clean Brand Wordmark */}
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            setActiveSection('overview');
          }}
          className="group flex items-center gap-2.5 whitespace-nowrap shrink-0"
        >
          <img
            src={COACH_LOGO_URL}
            alt="شعار El Coach"
            referrerPolicy="no-referrer"
            className="w-8 h-8 rounded-xl object-cover border border-[var(--border-subtle)] shadow-sm transition-transform duration-200 group-hover:scale-105 shrink-0"
          />
          <span
            dir="ltr"
            className="text-sm sm:text-base font-bold font-display tracking-tight text-[var(--text-primary)] whitespace-nowrap"
          >
            El Coach
          </span>
        </a>

        {/* Zone 2: Desktop Liquid Glass Navigation Pill Bar */}
        <LiquidGlassDesktopNav
          items={NAV_ITEMS}
          activeSection={activeSection}
          onSelect={setActiveSection}
        />

        {/* Zone 3: Install PWA + Active Account Settings Pill */}
        <div className="flex items-center gap-2 shrink-0 min-w-0">
          <div className="hidden sm:flex items-center">
            <PWAInstallButton compact />
          </div>
          <button
            type="button"
            onClick={() => openSettingsModal(activeMember.id)}
            aria-label="إعدادات الحساب الشخصي"
            className="min-h-[38px] max-w-[170px] sm:max-w-[220px] btn-surface-pill rounded-full px-2.5 py-1 flex items-center gap-2 text-xs font-semibold whitespace-nowrap shrink-0"
          >
            <MemberAvatar
              name={activeMember.name}
              avatarUrl={activeMember.avatarUrl}
              accentColor={activeMember.accentColor}
              size="sm"
              rounded="full"
              presence={activeMember.presence}
            />
            <span className="truncate text-[var(--text-primary)]">{activeMember.name}</span>
            <UserCog className="w-3.5 h-3.5 text-[var(--accent-primary)] shrink-0" />
          </button>
        </div>
      </header>

      {/* Main Content Workspace */}
      <div
        className={`relative z-10 flex-1 w-full mx-auto ${
          isMapView ? 'max-w-[1440px]' : 'max-w-6xl'
        }`}
      >
        <main
          key={activeSection}
          className={`animate-section-in flex-1 min-w-0 ${
            isMapView
              ? 'p-2.5 sm:p-4 pb-24 lg:pb-6'
              : 'p-4 sm:p-6 pb-28 lg:pb-10 space-y-5'
          }`}
        >
          {showCompactHeading && (
            <div className="flex items-center justify-between gap-3">
              <h1 className="text-xl sm:text-2xl font-bold font-display text-[var(--text-primary)]">
                {currentMeta.fullLabel}
              </h1>
            </div>
          )}

          {activeSection === 'overview' && (
            <OverviewSection theme={theme} onToggleTheme={onToggleTheme} />
          )}
          {activeSection === 'map' && <LoreMapSection />}
          {activeSection === 'league' && <LeagueGoalsSection />}
          {activeSection === 'vault' && <VaultTradingSection />}
          {activeSection === 'un' && <UnitedNationsSection />}
          {activeSection === 'lexicon' && <LexiconSection />}
          {activeSection === 'comms' && <CommsSection />}
          {activeSection === 'profile' && (
            <MemberProfileSection
              onOpenSettings={(memberId) => openSettingsModal(memberId)}
            />
          )}
        </main>
      </div>

      {/* Mobile Floating Liquid Glass Navigation Dock */}
      <LiquidGlassMobileDock
        activeSection={activeSection}
        activeMember={activeMember}
        onSelect={setActiveSection}
        onOpenOwnProfile={() => openMemberProfile(activeMember.id)}
        onOpenSettings={() => openSettingsModal(activeMember.id)}
      />

      {/* Live Notification Toast Stack */}
      {activeToasts.length > 0 && (
        <div
          aria-live="polite"
          className="fixed bottom-24 lg:bottom-6 left-4 right-4 sm:right-auto sm:w-80 z-50 space-y-2 pointer-events-none"
        >
          {activeToasts.map((toast) => (
            <div
              key={toast.id}
              className="pointer-events-auto clean-card rounded-2xl p-3 border-[var(--accent-primary-border)] flex items-start gap-2.5 animate-sheet-up"
            >
              <button
                type="button"
                onClick={() => {
                  setActiveSection(toast.section);
                  dismissToast(toast.id);
                }}
                className="flex-1 min-w-0 text-right flex items-start gap-2.5"
              >
                <div className="w-8 h-8 rounded-xl bg-[var(--accent-primary-soft)] flex items-center justify-center shrink-0 mt-0.5">
                  <Bell className="w-4 h-4 text-[var(--accent-primary)]" />
                </div>
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="text-xs font-bold text-[var(--text-primary)] truncate">
                    {toast.title}
                  </div>
                  <p className="text-[11px] text-[var(--text-secondary)] line-clamp-2 leading-snug">
                    {toast.body}
                  </p>
                </div>
              </button>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                aria-label="إغلاق التنبيه"
                className="w-7 h-7 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] flex items-center justify-center shrink-0"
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
        initialMemberId={profileModalMemberId}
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
      <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex flex-col items-center justify-center gap-3 p-4">
        <img
          src={COACH_LOGO_URL}
          alt="شعار El Coach"
          referrerPolicy="no-referrer"
          className="w-14 h-14 rounded-2xl object-cover border border-[var(--border-subtle)] shadow-sm"
        />
        <p className="text-xs text-[var(--text-muted)]">جاري التحقق من الجلسة...</p>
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
