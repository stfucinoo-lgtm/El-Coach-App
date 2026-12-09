import { useEffect, useState } from 'react';
import {
  Bell,
  BookOpen,
  Compass,
  LayoutDashboard,
  Menu,
  MessageSquare,
  Scale,
  Trophy,
  UserCog,
  Wallet,
  X,
} from 'lucide-react';
import { LoginGate } from './components/auth/LoginGate';
import { ActionModal } from './components/common/ActionModal';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { MemberAvatar } from './components/common/MemberAvatar';
import { OfflineIndicator } from './components/common/OfflineIndicator';
import { PWAInstallButton } from './components/common/PWAInstallButton';
import { CommsSection } from './components/comms/CommsSection';
import { LeagueGoalsSection } from './components/league/LeagueGoalsSection';
import { LexiconSection } from './components/lexicon/LexiconSection';
import { LoreMapSection } from './components/map/LoreMapSection';
import { OverviewSection } from './components/overview/OverviewSection';
import { ProfileModal } from './components/profile/ProfileModal';
import { UnitedNationsSection } from './components/un/UnitedNationsSection';
import { VaultTradingSection } from './components/vault/VaultTradingSection';
import { ClubProvider, useClub } from './store/ClubContext';
import type { NavSection } from './types/club';

const COACH_LOGO_URL = '/src/assets/images/el_coach_sunglasses_1796474667002.jpg';

const NAV_ITEMS: {
  id: NavSection;
  shortLabel: string;
  fullLabel: string;
  subtitle: string;
  icon: typeof LayoutDashboard;
}[] = [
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
];

function WorkspaceShell() {
  const {
    activeSection,
    setActiveSection,
    members,
    activeMember,
    activeToasts,
    dismissToast,
  } = useClub();
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [showNavModal, setShowNavModal] = useState(false);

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
  const CurrentNavIcon = currentMeta.icon;

  return (
    <div className="min-h-screen bg-[#0B0E14] text-[#EDF1F7] flex flex-col overflow-x-clip">
      {/* Top Bar: Non-sticky on mobile so phone notch/status bar never obscures it; sticky on desktop */}
      <header className="relative lg:sticky lg:top-0 z-40 min-h-14 pt-[env(safe-area-inset-top)] bg-[#0D1119]/95 backdrop-blur-md border-b border-[#242D3F] px-3 sm:px-4 lg:px-6 flex items-center justify-between gap-2 sm:gap-4">
        {/* Zone 1: El Coach App Brand + Water Droplet Coach Logo */}
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            setActiveSection('overview');
          }}
          className="flex items-center gap-2.5 whitespace-nowrap shrink-0"
        >
          <img
            src={COACH_LOGO_URL}
            alt="شعار El Coach App"
            referrerPolicy="no-referrer"
            className="w-8 h-8 rounded-lg object-cover border border-[#2F3B52] shrink-0"
          />
          <span
            dir="ltr"
            className="text-sm sm:text-base font-extrabold font-display tracking-tight text-[#EDF1F7]"
          >
            El Coach App
          </span>
        </a>

        {/* Zone 2: Desktop concise single-line section links */}
        <nav
          aria-label="التنقل الرئيسي"
          className="hidden lg:flex items-center gap-6 text-sm font-medium text-[#94A3B8]"
        >
          {NAV_ITEMS.map((item) => {
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveSection(item.id)}
                className={`py-1 whitespace-nowrap shrink-0 transition-colors border-b-2 ${
                  active
                    ? 'text-[#E5A93C] border-[#E5A93C]'
                    : 'border-transparent hover:text-[#EDF1F7]'
                }`}
              >
                {item.shortLabel}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Install PWA + Signed-in Member Profile Button */}
        <div className="flex items-center gap-2 shrink-0 min-w-0">
          <PWAInstallButton compact />
          <button
            type="button"
            onClick={() => setShowProfileModal(true)}
            aria-label="الملف الشخصي"
            className="min-h-[40px] max-w-[180px] sm:max-w-[240px] bg-[#131822] border border-[#2F3B52] hover:border-[#E5A93C]/60 rounded-xl px-2.5 py-1 flex items-center gap-2 text-xs font-semibold text-[#EDF1F7] transition-colors"
          >
            <MemberAvatar
              name={activeMember.name}
              avatarUrl={activeMember.avatarUrl}
              accentColor={activeMember.accentColor}
              size="sm"
            />
            <span className="truncate">{activeMember.name}</span>
            <UserCog className="w-3.5 h-3.5 text-[#E5A93C] shrink-0" />
          </button>
        </div>
      </header>

      {/* Main Content Workspace */}
      <div className="flex-1 flex max-w-[1440px] w-full mx-auto">
        {/* Desktop Tactical Sidebar */}
        <aside className="hidden lg:flex lg:w-64 shrink-0 flex-col border-l border-[#242D3F] bg-[#0D1119] p-4 gap-2">
          <div className="px-2 py-1.5 text-xs font-medium text-[#94A3B8]">
            أقسام القطاع المغلق
          </div>
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveSection(item.id)}
                className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-xl text-sm font-medium flex items-center gap-3 transition-colors text-right ${
                  active
                    ? 'bg-[#1A2130] text-[#E5A93C] border border-[#E5A93C]/35'
                    : 'text-[#94A3B8] hover:text-[#EDF1F7] hover:bg-[#131822] border border-transparent'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.fullLabel}</span>
              </button>
            );
          })}

          <div className="mt-auto pt-4 border-t border-[#242D3F] px-2 space-y-1.5 text-xs text-[#94A3B8]">
            <div className="font-semibold text-[#CBD5E1]">الأجهزة المرتبطة</div>
            {members.map((m) => (
              <div key={m.id} className="flex items-center justify-between gap-2">
                <span className="truncate">{m.name.split(' ')[0]}</span>
                <span className="text-[11px] text-[#64748B] truncate">{m.deviceLabel.split('·')[0]}</span>
              </div>
            ))}
          </div>
        </aside>

        {/* Active Page Viewport */}
        <main className="flex-1 min-w-0 p-4 sm:p-6 pb-24 lg:pb-8 space-y-5">
          <div className="border-b border-[#242D3F] pb-4">
            <h1 className="text-2xl sm:text-3xl font-extrabold font-display text-[#EDF1F7]">
              {currentMeta.fullLabel}
            </h1>
            <p className="text-xs sm:text-sm text-[#94A3B8] mt-1">
              {currentMeta.subtitle}
            </p>
          </div>

          {activeSection === 'overview' && <OverviewSection />}
          {activeSection === 'map' && <LoreMapSection />}
          {activeSection === 'league' && <LeagueGoalsSection />}
          {activeSection === 'vault' && <VaultTradingSection />}
          {activeSection === 'un' && <UnitedNationsSection />}
          {activeSection === 'lexicon' && <LexiconSection />}
          {activeSection === 'comms' && <CommsSection />}
        </main>
      </div>

      {/* Mobile Floating Navigation Pop-up Trigger (bottom-left to avoid Netlify badge on bottom-right) */}
      <button
        type="button"
        onClick={() => setShowNavModal(true)}
        aria-label="فتح قائمة الأقسام"
        className="lg:hidden fixed bottom-[max(1rem,env(safe-area-inset-bottom))] left-4 z-40 min-h-[46px] px-3.5 py-2 rounded-full bg-[#131822]/95 backdrop-blur-md border border-[#E5A93C]/55 shadow-[0_8px_24px_rgba(0,0,0,0.65)] text-[#EDF1F7] flex items-center gap-2 active:scale-95 transition-transform"
      >
        <Menu className="w-4 h-4 text-[#E5A93C] shrink-0" />
        <CurrentNavIcon className="w-4 h-4 text-[#94A3B8] shrink-0" />
        <span className="text-xs font-bold whitespace-nowrap">{currentMeta.shortLabel}</span>
      </button>

      {/* Mobile Navigation Pop-up Modal */}
      <ActionModal
        open={showNavModal}
        onClose={() => setShowNavModal(false)}
        title="التنقل السريع"
        subtitle="اختر القسم الذي تريد الانتقال إليه"
      >
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-2.5">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveSection(item.id);
                    setShowNavModal(false);
                  }}
                  className={`min-h-[54px] px-3 py-2.5 rounded-xl border text-right flex items-center gap-2.5 transition-colors ${
                    active
                      ? 'bg-[#E5A93C]/15 border-[#E5A93C] text-[#E5A93C]'
                      : 'bg-[#0B0E14] border-[#242D3F] text-[#CBD5E1] hover:border-[#3A4761]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="text-xs font-bold truncate">{item.shortLabel}</span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => {
              setShowNavModal(false);
              setShowProfileModal(true);
            }}
            className="w-full min-h-[48px] px-3.5 py-2 rounded-xl bg-[#0B0E14] border border-[#2F3B52] hover:border-[#E5A93C]/60 flex items-center justify-between gap-3 text-right transition-colors"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <MemberAvatar
                name={activeMember.name}
                avatarUrl={activeMember.avatarUrl}
                accentColor={activeMember.accentColor}
                size="sm"
              />
              <div className="min-w-0">
                <div className="text-xs font-bold text-[#EDF1F7] truncate">
                  الملف الشخصي والمزامنة ({activeMember.name})
                </div>
                <div className="text-[11px] text-[#94A3B8]">
                  الأوسمة، التنبيهات، كلمة السر، وربط Google
                </div>
              </div>
            </div>
            <UserCog className="w-4 h-4 text-[#E5A93C] shrink-0" />
          </button>
        </div>
      </ActionModal>

      {/* Live Notification Toast Stack */}
      {activeToasts.length > 0 && (
        <div
          aria-live="polite"
          className="fixed bottom-20 lg:bottom-6 left-4 right-4 sm:right-auto sm:w-80 z-50 space-y-2 pointer-events-none"
        >
          {activeToasts.map((toast) => (
            <div
              key={toast.id}
              className="pointer-events-auto bg-[#131822]/95 backdrop-blur-md border border-[#E5A93C]/55 rounded-xl p-3 shadow-[0_12px_32px_rgba(0,0,0,0.6)] flex items-start gap-2.5"
            >
              <button
                type="button"
                onClick={() => {
                  setActiveSection(toast.section);
                  dismissToast(toast.id);
                }}
                className="flex-1 min-w-0 text-right flex items-start gap-2.5"
              >
                <div className="w-8 h-8 rounded-lg bg-[#E5A93C]/15 flex items-center justify-center shrink-0 mt-0.5">
                  <Bell className="w-4 h-4 text-[#E5A93C]" />
                </div>
                <div className="min-w-0 flex-1 space-y-0.5">
                  <div className="text-xs font-bold text-[#EDF1F7] truncate">
                    {toast.title}
                  </div>
                  <p className="text-[11px] text-[#CBD5E1] line-clamp-2 leading-snug">
                    {toast.body}
                  </p>
                </div>
              </button>
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                aria-label="إغلاق التنبيه"
                className="w-7 h-7 rounded-lg text-[#94A3B8] hover:text-[#EDF1F7] hover:bg-[#1A2130] flex items-center justify-center shrink-0"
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
      />
      <OfflineIndicator />
    </div>
  );
}

function AppGate() {
  const { authLoading, authenticated } = useClub();

  if (authLoading) {
    return (
      <div className="min-h-screen bg-[#0B0E14] text-[#EDF1F7] flex flex-col items-center justify-center gap-3 p-4">
        <img
          src={COACH_LOGO_URL}
          alt="شعار El Coach App"
          referrerPolicy="no-referrer"
          className="w-14 h-14 rounded-2xl object-cover border border-[#2F3B52]"
        />
        <p className="text-xs text-[#94A3B8]">جاري التحقق من الجلسة...</p>
      </div>
    );
  }

  if (!authenticated) {
    return <LoginGate />;
  }

  return <WorkspaceShell />;
}

export default function App() {
  return (
    <ErrorBoundary>
      <ClubProvider>
        <AppGate />
      </ClubProvider>
    </ErrorBoundary>
  );
}
