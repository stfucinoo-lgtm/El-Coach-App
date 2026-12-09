import { useState } from 'react';
import {
  BookOpen,
  Compass,
  Download,
  Home,
  MessageSquare,
  Plus,
  Scale,
  Settings2,
  Share,
  Smartphone,
  Trophy,
  Wallet,
  X,
} from 'lucide-react';
import { usePWAInstall } from '../../hooks/usePWAInstall';
import type { Member, NavSection } from '../../types/club';
import { ActionModal } from './ActionModal';
import { MemberAvatar } from './MemberAvatar';

export interface NavItemDescriptor {
  id: NavSection;
  shortLabel: string;
  fullLabel: string;
  subtitle: string;
  icon: typeof Home;
}

interface LiquidGlassDesktopNavProps {
  items: NavItemDescriptor[];
  activeSection: NavSection;
  onSelect: (section: NavSection) => void;
}

export function LiquidGlassDesktopNav({
  items,
  activeSection,
  onSelect,
}: LiquidGlassDesktopNavProps) {
  return (
    <nav
      aria-label="التنقل الرئيسي"
      className="hidden lg:flex items-center gap-0.5 rounded-full bg-[#111726]/65 backdrop-blur-2xl backdrop-saturate-150 border border-white/15 shadow-[inset_0_1px_0_rgba(255,255,255,0.22),0_10px_28px_rgba(0,0,0,0.45)] p-1"
    >
      {items.map((item) => {
        const Icon = item.icon;
        const active = activeSection === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => onSelect(item.id)}
            aria-current={active ? 'page' : undefined}
            className={`min-h-[36px] px-3 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-all duration-150 ${
              active
                ? 'bg-white/16 border border-white/20 shadow-[inset_0_1px_0_rgba(255,255,255,0.26)] text-[#EDF1F7]'
                : 'border border-transparent text-[#94A3B8] hover:text-[#EDF1F7] hover:bg-white/[0.06]'
            }`}
          >
            <Icon
              className={`w-3.5 h-3.5 shrink-0 ${
                active ? 'text-[#E5A93C]' : 'text-current'
              }`}
            />
            <span>{item.shortLabel}</span>
          </button>
        );
      })}
    </nav>
  );
}

interface LiquidGlassMobileDockProps {
  activeSection: NavSection;
  activeMember: Member;
  onSelect: (section: NavSection) => void;
  onOpenOwnProfile: () => void;
  onOpenSettings: () => void;
}

const MORE_MENU_ITEMS: {
  id: NavSection;
  label: string;
  icon: typeof Trophy;
}[] = [
  { id: 'league', label: 'الدوري والأهداف', icon: Trophy },
  { id: 'vault', label: 'المحافظ والتداول', icon: Wallet },
  { id: 'un', label: 'الأمم المتحدة', icon: Scale },
  { id: 'lexicon', label: 'المعجم والقلم', icon: BookOpen },
];

export function LiquidGlassMobileDock({
  activeSection,
  activeMember,
  onSelect,
  onOpenOwnProfile,
  onOpenSettings,
}: LiquidGlassMobileDockProps) {
  const [moreOpen, setMoreOpen] = useState(false);
  const [showInstallModal, setShowInstallModal] = useState(false);
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();

  const isMoreSectionActive = MORE_MENU_ITEMS.some((m) => m.id === activeSection);

  const handleSelectSection = (section: NavSection) => {
    setMoreOpen(false);
    onSelect(section);
  };

  const handleInstallClick = async () => {
    setMoreOpen(false);
    if (isInstallable) {
      await install();
      return;
    }
    setShowInstallModal(true);
  };

  return (
    <>
      {moreOpen && (
        <div
          aria-hidden="true"
          onClick={() => setMoreOpen(false)}
          className="lg:hidden fixed inset-0 z-30 bg-black/35 backdrop-blur-[2px]"
        />
      )}

      <div className="lg:hidden fixed bottom-[max(0.85rem,env(safe-area-inset-bottom))] left-1/2 -translate-x-1/2 w-[calc(100%-1.5rem)] max-w-[390px] z-40">
        {moreOpen && (
          <div
            role="dialog"
            aria-label="الأقسام الإضافية"
            className="mb-3 rounded-[26px] bg-[#0F1522]/85 backdrop-blur-2xl backdrop-saturate-150 border border-white/20 shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_20px_50px_rgba(0,0,0,0.75)] p-3.5 space-y-3"
          >
            <div className="flex items-center justify-between px-1">
              <span className="text-xs font-bold text-[#EDF1F7]">
                باقي الأقسام
              </span>
              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                aria-label="إغلاق قائمة الأقسام"
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/15 border border-white/15 text-[#CBD5E1] flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {MORE_MENU_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectSection(item.id)}
                    className={`min-h-[48px] px-3 py-2 rounded-2xl border text-right flex items-center gap-2.5 transition-colors ${
                      active
                        ? 'bg-white/16 border-white/25 text-[#EDF1F7] shadow-[inset_0_1px_0_rgba(255,255,255,0.24)]'
                        : 'bg-white/[0.04] border-white/10 text-[#CBD5E1] hover:bg-white/[0.08]'
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        active ? 'text-[#E5A93C]' : 'text-[#94A3B8]'
                      }`}
                    />
                    <span className="text-xs font-bold truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2 pt-1 border-t border-white/10">
              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  onOpenSettings();
                }}
                className="flex-1 min-h-[44px] px-3 rounded-2xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/12 text-xs font-semibold text-[#EDF1F7] flex items-center justify-center gap-2"
              >
                <Settings2 className="w-4 h-4 text-[#E5A93C] shrink-0" />
                <span className="truncate">الإعدادات والمزامنة</span>
              </button>

              {!isInstalled && (
                <button
                  type="button"
                  onClick={handleInstallClick}
                  className="min-h-[44px] px-3.5 rounded-2xl bg-[#E5A93C]/18 hover:bg-[#E5A93C]/26 border border-[#E5A93C]/45 text-xs font-bold text-[#E5A93C] flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <Download className="w-4 h-4 shrink-0" />
                  <span>تثبيت</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Floating Liquid Glass Capsule Bar */}
        <nav
          aria-label="شريط التنقل السريع"
          className="relative h-[58px] rounded-full bg-[#101624]/60 backdrop-blur-2xl backdrop-saturate-150 border border-white/22 shadow-[inset_0_1px_0.5px_rgba(255,255,255,0.36),inset_0_-1px_1px_rgba(0,0,0,0.35),0_14px_34px_rgba(0,0,0,0.68)] p-1 grid grid-cols-5 items-center gap-1 overflow-hidden"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 rounded-full bg-gradient-to-b from-white/[0.13] via-white/[0.02] to-black/20"
          />

          {/* Slot 1: Home / Overview */}
          <button
            type="button"
            onClick={() => handleSelectSection('overview')}
            aria-label="الرئيسية"
            aria-current={activeSection === 'overview' ? 'page' : undefined}
            className={`relative z-10 h-full rounded-full flex items-center justify-center transition-all duration-200 ${
              activeSection === 'overview' && !moreOpen
                ? 'bg-white/16 border border-white/20 shadow-[inset_0_1px_0_rgba(255,255,255,0.28)] text-white'
                : 'border border-transparent text-[#EDF1F7]/80 hover:text-white hover:bg-white/[0.06]'
            }`}
          >
            <Home className="w-[21px] h-[21px]" strokeWidth={2.1} />
          </button>

          {/* Slot 2: Oran Map */}
          <button
            type="button"
            onClick={() => handleSelectSection('map')}
            aria-label="خريطة وهران"
            aria-current={activeSection === 'map' ? 'page' : undefined}
            className={`relative z-10 h-full rounded-full flex items-center justify-center transition-all duration-200 ${
              activeSection === 'map' && !moreOpen
                ? 'bg-white/16 border border-white/20 shadow-[inset_0_1px_0_rgba(255,255,255,0.28)] text-white'
                : 'border border-transparent text-[#EDF1F7]/80 hover:text-white hover:bg-white/[0.06]'
            }`}
          >
            <Compass className="w-[21px] h-[21px]" strokeWidth={2.1} />
          </button>

          {/* Slot 3: Plus Menu (More Sections) */}
          <button
            type="button"
            onClick={() => setMoreOpen((prev) => !prev)}
            aria-label="باقي الأقسام"
            aria-expanded={moreOpen}
            className={`relative z-10 h-full rounded-full flex items-center justify-center transition-all duration-200 ${
              moreOpen || isMoreSectionActive
                ? 'bg-white/16 border border-white/20 shadow-[inset_0_1px_0_rgba(255,255,255,0.28)] text-white'
                : 'border border-transparent text-[#EDF1F7]/85 hover:text-white hover:bg-white/[0.06]'
            }`}
          >
            <span className="w-8 h-8 rounded-full border-[1.75px] border-current flex items-center justify-center">
              <Plus
                className={`w-[18px] h-[18px] transition-transform duration-200 ${
                  moreOpen ? 'rotate-45 text-[#E5A93C]' : ''
                }`}
                strokeWidth={2.3}
              />
            </span>
            {isMoreSectionActive && !moreOpen && (
              <span
                aria-hidden="true"
                className="absolute top-2 right-4 w-1.5 h-1.5 rounded-full bg-[#E5A93C]"
              />
            )}
          </button>

          {/* Slot 4: Comms */}
          <button
            type="button"
            onClick={() => handleSelectSection('comms')}
            aria-label="التواصل والدردشة"
            aria-current={activeSection === 'comms' ? 'page' : undefined}
            className={`relative z-10 h-full rounded-full flex items-center justify-center transition-all duration-200 ${
              activeSection === 'comms' && !moreOpen
                ? 'bg-white/16 border border-white/20 shadow-[inset_0_1px_0_rgba(255,255,255,0.28)] text-white'
                : 'border border-transparent text-[#EDF1F7]/80 hover:text-white hover:bg-white/[0.06]'
            }`}
          >
            <MessageSquare className="w-[20px] h-[20px]" strokeWidth={2.1} />
          </button>

          {/* Slot 5: Circular Member Avatar -> Full Profile Page */}
          <button
            type="button"
            onClick={() => {
              setMoreOpen(false);
              onOpenOwnProfile();
            }}
            aria-label="الملف الشخصي"
            aria-current={activeSection === 'profile' ? 'page' : undefined}
            className={`relative z-10 h-full rounded-full flex items-center justify-center transition-all duration-200 ${
              activeSection === 'profile' && !moreOpen
                ? 'bg-white/16 border border-white/20 shadow-[inset_0_1px_0_rgba(255,255,255,0.28)]'
                : 'border border-transparent hover:bg-white/[0.06]'
            }`}
          >
            <div
              className={`rounded-full p-[1.5px] transition-colors ${
                activeSection === 'profile'
                  ? 'ring-2 ring-[#E5A93C]'
                  : 'ring-1 ring-white/25'
              }`}
            >
              <MemberAvatar
                name={activeMember.name}
                avatarUrl={activeMember.avatarUrl}
                accentColor={activeMember.accentColor}
                size="sm"
                rounded="full"
              />
            </div>
          </button>
        </nav>
      </div>

      {/* Mobile PWA Install Guide Modal */}
      <ActionModal
        open={showInstallModal}
        onClose={() => setShowInstallModal(false)}
        title="تثبيت El Coach كتطبيق على جهازك"
        subtitle="سيظهر التطبيق على الشاشة الرئيسية كتطبيق مستقل"
      >
        <div className="space-y-4">
          {isIOS ? (
            <div className="bg-[#0B0E14] border border-[#242D3F] rounded-xl p-4 space-y-2 text-xs text-[#CBD5E1] leading-relaxed">
              <div className="font-bold text-[#E5A93C] flex items-center gap-1.5">
                <Share className="w-4 h-4" />
                <span>لأجهزة الآيفون (Safari)</span>
              </div>
              <p>1. افتح رابط التطبيق في متصفح <strong>Safari</strong>.</p>
              <p>2. اضغط على زر <strong>المشاركة (Share)</strong> ثم <strong>إضافة إلى الشاشة الرئيسية</strong>.</p>
            </div>
          ) : (
            <div className="bg-[#0B0E14] border border-[#242D3F] rounded-xl p-4 space-y-2 text-xs text-[#CBD5E1] leading-relaxed">
              <div className="font-bold text-[#E5A93C] flex items-center gap-1.5">
                <Smartphone className="w-4 h-4" />
                <span>لأجهزة الأندرويد والكمبيوتر</span>
              </div>
              <p>من قائمة المتصفح (⋮) اختر <strong>إضافة إلى الشاشة الرئيسية / Install App</strong>.</p>
            </div>
          )}

          <button
            type="button"
            onClick={() => setShowInstallModal(false)}
            className="w-full min-h-[42px] rounded-lg bg-[#E5A93C] hover:bg-[#d6992d] text-[#0B0E14] text-xs font-bold"
          >
            فهمت
          </button>
        </div>
      </ActionModal>
    </>
  );
}
