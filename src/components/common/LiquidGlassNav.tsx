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
      className="hidden lg:flex items-center gap-1 rounded-full bg-[var(--bg-glass)] backdrop-blur-2xl backdrop-saturate-150 border border-[var(--border-subtle)] shadow-[var(--glass-shadow)] p-1"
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
            className={`min-h-[36px] px-3 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
              active
                ? 'btn-cta-solid shadow-sm'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
            }`}
          >
            <Icon
              className={`w-3.5 h-3.5 shrink-0 transition-transform duration-150 ${
                active ? 'text-[var(--accent-primary)] dark:text-[#04130D] scale-105' : 'text-current'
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
          className="lg:hidden fixed inset-0 z-30 bg-black/30 backdrop-blur-[2px]"
        />
      )}

      <div className="lg:hidden fixed bottom-[max(0.85rem,env(safe-area-inset-bottom))] left-1/2 -translate-x-1/2 w-[calc(100%-1.5rem)] max-w-[390px] z-40">
        {moreOpen && (
          <div
            role="dialog"
            aria-label="الأقسام الإضافية"
            className="animate-sheet-up mb-3 rounded-[26px] bg-[var(--bg-glass-strong)] backdrop-blur-2xl backdrop-saturate-150 border border-[var(--border-strong)] shadow-[var(--glass-shadow)] p-3.5 space-y-3"
          >
            <div className="flex items-center justify-between px-1">
              <span className="text-xs font-bold font-display text-[var(--text-primary)]">
                باقي الأقسام
              </span>
              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                aria-label="إغلاق قائمة الأقسام"
                className="w-8 h-8 rounded-full btn-surface-pill flex items-center justify-center"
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
                    className={`min-h-[48px] px-3 py-2 rounded-2xl border text-right flex items-center gap-2.5 ${
                      active
                        ? 'btn-cta-solid border-transparent'
                        : 'bg-[var(--bg-surface-soft)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-chip)]'
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        active ? 'text-[var(--accent-primary)] dark:text-[#04130D]' : 'text-[var(--text-muted)]'
                      }`}
                    />
                    <span className="text-xs font-bold truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2 pt-1 border-t border-[var(--border-subtle)]">
              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  onOpenSettings();
                }}
                className="flex-1 min-h-[44px] px-3 rounded-2xl btn-surface-pill text-xs font-semibold text-[var(--text-primary)] flex items-center justify-center gap-2"
              >
                <Settings2 className="w-4 h-4 text-[var(--accent-primary)] shrink-0" />
                <span className="truncate">الإعدادات والمزامنة</span>
              </button>

              {!isInstalled && (
                <button
                  type="button"
                  onClick={handleInstallClick}
                  className="min-h-[44px] px-3.5 rounded-2xl btn-cta-emerald text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <Download className="w-4 h-4 shrink-0" />
                  <span>تثبيت</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Floating Liquid Glass Capsule Dock */}
        <nav
          aria-label="شريط التنقل السريع"
          className="relative h-[58px] rounded-full bg-[var(--bg-glass)] backdrop-blur-2xl backdrop-saturate-150 border border-[var(--border-strong)] shadow-[var(--glass-shadow)] p-1 grid grid-cols-5 items-center gap-1 overflow-hidden"
        >
          {/* Slot 1: Home / Overview */}
          <button
            type="button"
            onClick={() => handleSelectSection('overview')}
            aria-label="الرئيسية"
            aria-current={activeSection === 'overview' ? 'page' : undefined}
            className={`relative z-10 h-full rounded-full flex items-center justify-center ${
              activeSection === 'overview' && !moreOpen
                ? 'btn-cta-solid shadow-sm'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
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
            className={`relative z-10 h-full rounded-full flex items-center justify-center ${
              activeSection === 'map' && !moreOpen
                ? 'btn-cta-solid shadow-sm'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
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
            className={`relative z-10 h-full rounded-full flex items-center justify-center ${
              moreOpen || isMoreSectionActive
                ? 'btn-cta-solid shadow-sm'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
            }`}
          >
            <span className="w-8 h-8 rounded-full border-[1.75px] border-current flex items-center justify-center">
              <Plus
                className={`w-[18px] h-[18px] transition-transform duration-200 ${
                  moreOpen ? 'rotate-45' : ''
                }`}
                strokeWidth={2.3}
              />
            </span>
          </button>

          {/* Slot 4: Comms */}
          <button
            type="button"
            onClick={() => handleSelectSection('comms')}
            aria-label="التواصل والدردشة"
            aria-current={activeSection === 'comms' ? 'page' : undefined}
            className={`relative z-10 h-full rounded-full flex items-center justify-center ${
              activeSection === 'comms' && !moreOpen
                ? 'btn-cta-solid shadow-sm'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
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
            className={`relative z-10 h-full rounded-full flex items-center justify-center ${
              activeSection === 'profile' && !moreOpen
                ? 'bg-[var(--accent-primary-soft)] border border-[var(--accent-primary-border)]'
                : 'hover:bg-[var(--bg-hover)]'
            }`}
          >
            <MemberAvatar
              name={activeMember.name}
              avatarUrl={activeMember.avatarUrl}
              accentColor={activeMember.accentColor}
              size="sm"
              rounded="full"
              presence={activeMember.presence}
            />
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
            <div className="bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-2xl p-4 space-y-2 text-xs text-[var(--text-secondary)] leading-relaxed">
              <div className="font-bold text-[var(--accent-primary)] flex items-center gap-1.5">
                <Share className="w-4 h-4" />
                <span>لأجهزة الآيفون (Safari)</span>
              </div>
              <p>1. افتح رابط التطبيق في متصفح <strong>Safari</strong>.</p>
              <p>2. اضغط على زر <strong>المشاركة (Share)</strong> ثم <strong>إضافة إلى الشاشة الرئيسية</strong>.</p>
            </div>
          ) : (
            <div className="bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-2xl p-4 space-y-2 text-xs text-[var(--text-secondary)] leading-relaxed">
              <div className="font-bold text-[var(--accent-primary)] flex items-center gap-1.5">
                <Smartphone className="w-4 h-4" />
                <span>لأجهزة الأندرويد والكمبيوتر</span>
              </div>
              <p>من قائمة المتصفح (⋮) اختر <strong>إضافة إلى الشاشة الرئيسية / Install App</strong>.</p>
            </div>
          )}

          <button
            type="button"
            onClick={() => setShowInstallModal(false)}
            className="w-full min-h-[44px] rounded-xl btn-cta-emerald text-xs font-bold"
          >
            فهمت
          </button>
        </div>
      </ActionModal>
    </>
  );
}
