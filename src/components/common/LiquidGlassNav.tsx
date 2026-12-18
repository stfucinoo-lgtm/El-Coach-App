import { useLayoutEffect, useRef, useState } from 'react';
import {
  BookOpen,
  Compass,
  Download,
  Home,
  LayoutGrid,
  MessageSquare,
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
import { StatusDot } from '../ui/StudioPrimitives';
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
  const navRef = useRef<HTMLElement | null>(null);
  const btnRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const [indicator, setIndicator] = useState<{
    left: number;
    width: number;
    ready: boolean;
  }>({ left: 0, width: 0, ready: false });

  useLayoutEffect(() => {
    const updateIndicator = () => {
      const container = navRef.current;
      const activeEl = btnRefs.current[activeSection];
      if (!container || !activeEl) return;
      const cRect = container.getBoundingClientRect();
      const bRect = activeEl.getBoundingClientRect();
      setIndicator({
        left: bRect.left - cRect.left,
        width: bRect.width,
        ready: true,
      });
    };

    updateIndicator();
    if (typeof ResizeObserver === 'undefined' || !navRef.current) return;
    const ro = new ResizeObserver(updateIndicator);
    ro.observe(navRef.current);
    return () => ro.disconnect();
  }, [activeSection, items]);

  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    const el = navRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    el.style.setProperty('--glass-mx', `${e.clientX - rect.left}px`);
    el.style.setProperty('--glass-my', `${e.clientY - rect.top}px`);
  };

  return (
    <nav
      ref={navRef}
      onPointerMove={handlePointerMove}
      aria-label="التنقل الرئيسي"
      className="hidden lg:flex relative items-center gap-0.5 rounded-full liquid-glass liquid-glass-sheen p-1"
    >
      {/* Interactive Sliding Liquid Pill */}
      {indicator.ready && (
        <span
          aria-hidden="true"
          style={{
            width: `${indicator.width}px`,
            transform: `translate3d(${indicator.left}px, 0, 0)`,
            left: 0,
            transition:
              'transform 260ms cubic-bezier(0.22, 1, 0.36, 1), width 260ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
          className="pointer-events-none absolute top-1 bottom-1 z-0 rounded-full bg-[var(--cta-solid-bg)] shadow-sm"
        />
      )}

      {items.map((item) => {
        const Icon = item.icon;
        const active = activeSection === item.id;
        return (
          <button
            key={item.id}
            ref={(node) => {
              btnRefs.current[item.id] = node;
            }}
            type="button"
            onClick={() => onSelect(item.id)}
            aria-current={active ? 'page' : undefined}
            className={`group relative z-10 min-h-[36px] px-3 py-1.5 rounded-full text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
              active
                ? `${!indicator.ready ? 'bg-[var(--cta-solid-bg)]' : ''} text-[var(--cta-solid-fg)]`
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
            }`}
          >
            <Icon
              strokeWidth={1.85}
              className={`w-4 h-4 shrink-0 transition-transform duration-150 ${
                active
                  ? 'text-[var(--accent-primary)] dark:text-[#04130D] scale-105'
                  : 'text-current group-hover:-translate-y-0.5'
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
  unreadCommsCount?: number;
  onSelect: (section: NavSection) => void;
  onOpenOwnProfile: () => void;
  onOpenSettings: () => void;
}

const MORE_MENU_ITEMS: {
  id: NavSection;
  label: string;
  subtitle: string;
  icon: typeof Trophy;
}[] = [
  {
    id: 'league',
    label: 'الدوري والأهداف',
    subtitle: 'النقاط، الإنجازات وتصويت الثلاثي',
    icon: Trophy,
  },
  {
    id: 'vault',
    label: 'المحافظ والتداول',
    subtitle: 'الأرصدة، الصندوق وحساب التداول',
    icon: Wallet,
  },
  {
    id: 'un',
    label: 'الأمم المتحدة',
    subtitle: 'القرارات المشتركة وحق الفيتو',
    icon: Scale,
  },
  {
    id: 'lexicon',
    label: 'المعجم والقلم',
    subtitle: 'مصطلحات الثلاثي والقلم الذهبي',
    icon: BookOpen,
  },
];

type MobileSlotKey = 'overview' | 'map' | 'more' | 'comms' | 'profile';

export function LiquidGlassMobileDock({
  activeSection,
  activeMember,
  unreadCommsCount = 0,
  onSelect,
  onOpenOwnProfile,
  onOpenSettings,
}: LiquidGlassMobileDockProps) {
  const [moreOpen, setMoreOpen] = useState(false);
  const [showInstallModal, setShowInstallModal] = useState(false);
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();

  const dockRef = useRef<HTMLElement | null>(null);
  const slotRefs = useRef<Record<MobileSlotKey, HTMLButtonElement | null>>({
    overview: null,
    map: null,
    more: null,
    comms: null,
    profile: null,
  });
  const [pillStyle, setPillStyle] = useState<{
    left: number;
    width: number;
    ready: boolean;
  }>({ left: 0, width: 0, ready: false });

  const isMoreSectionActive = MORE_MENU_ITEMS.some((m) => m.id === activeSection);

  const activeSlot: MobileSlotKey = moreOpen || isMoreSectionActive
    ? 'more'
    : activeSection === 'map'
      ? 'map'
      : activeSection === 'comms'
        ? 'comms'
        : activeSection === 'profile'
          ? 'profile'
          : 'overview';

  useLayoutEffect(() => {
    const syncSlot = () => {
      const dock = dockRef.current;
      const el = slotRefs.current[activeSlot];
      if (!dock || !el) return;
      const dRect = dock.getBoundingClientRect();
      const sRect = el.getBoundingClientRect();
      setPillStyle({
        left: sRect.left - dRect.left,
        width: sRect.width,
        ready: true,
      });
    };

    syncSlot();
    const raf = window.requestAnimationFrame(syncSlot);
    if (typeof ResizeObserver === 'undefined' || !dockRef.current) {
      return () => window.cancelAnimationFrame(raf);
    }
    const ro = new ResizeObserver(syncSlot);
    ro.observe(dockRef.current);
    const activeEl = slotRefs.current[activeSlot];
    if (activeEl) ro.observe(activeEl);
    return () => {
      window.cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, [activeSlot]);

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

  const handleDockPointerMove = (e: React.PointerEvent<HTMLElement>) => {
    const el = dockRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    el.style.setProperty('--glass-mx', `${e.clientX - rect.left}px`);
    el.style.setProperty('--glass-my', `${e.clientY - rect.top}px`);
  };

  return (
    <>
      {moreOpen && (
        <div
          aria-hidden="true"
          onClick={() => setMoreOpen(false)}
          className="lg:hidden fixed inset-0 z-30 bg-slate-950/35 backdrop-blur-[3px]"
        />
      )}

      <div className="lg:hidden fixed bottom-[max(0.75rem,env(safe-area-inset-bottom))] left-1/2 -translate-x-1/2 w-[calc(100%-1.25rem)] max-w-[420px] z-40">
        {moreOpen && (
          <div
            role="dialog"
            aria-label="الأقسام الإضافية"
            className="animate-sheet-up mb-3 rounded-[28px] liquid-glass p-4 space-y-3"
          >
            <div
              aria-hidden="true"
              className="w-10 h-1 rounded-full bg-[var(--border-strong)] mx-auto -mt-1"
            />
            <div className="flex items-center justify-between px-1">
              <span className="text-sm font-bold font-display text-[var(--text-primary)]">
                باقي الأقسام
              </span>
              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                aria-label="إغلاق قائمة الأقسام"
                className="w-10 h-10 rounded-full btn-surface-pill flex items-center justify-center"
              >
                <X className="w-4 h-4" strokeWidth={1.85} />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {MORE_MENU_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleSelectSection(item.id)}
                    className={`min-h-[68px] p-3 rounded-[16px] border text-right flex flex-col justify-between gap-1.5 transition-all ${
                      active
                        ? 'bg-[var(--accent-primary-soft)] border-[var(--accent-primary-border)] text-[var(--text-primary)] shadow-xs'
                        : 'bg-[var(--bg-surface-soft)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:bg-[var(--bg-chip)]'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <Icon
                        strokeWidth={1.8}
                        className={`w-4 h-4 shrink-0 ${
                          active ? 'text-[var(--accent-primary)]' : 'text-[var(--text-muted)]'
                        }`}
                      />
                      <span className="text-xs font-bold truncate">{item.label}</span>
                    </div>
                    <span className="text-xs text-[var(--text-muted)] line-clamp-1">
                      {item.subtitle}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2 pt-2 border-t border-[var(--border-subtle)]">
              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  onOpenSettings();
                }}
                className="flex-1 min-h-[44px] px-3 rounded-[12px] btn-surface-pill text-xs font-semibold text-[var(--text-primary)] flex items-center justify-center gap-2"
              >
                <Settings2 className="w-4 h-4 text-[var(--accent-primary)] shrink-0" />
                <span className="truncate">الإعدادات والمزامنة</span>
              </button>

              {!isInstalled && (
                <button
                  type="button"
                  onClick={handleInstallClick}
                  className="min-h-[44px] px-4 rounded-[12px] btn-cta-emerald text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <Download className="w-4 h-4 shrink-0" />
                  <span>تثبيت</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Interactive Floating Liquid Glass Mobile Capsule Dock */}
        <nav
          ref={dockRef}
          onPointerMove={handleDockPointerMove}
          aria-label="شريط التنقل السريع"
          className="relative h-[64px] rounded-full liquid-glass liquid-glass-sheen px-2 flex items-center justify-between gap-2"
        >
          {/* Animated Sliding Soft-Green Pill Highlight */}
          {pillStyle.ready && (
            <span
              aria-hidden="true"
              style={{
                width: `${pillStyle.width}px`,
                transform: `translate3d(${pillStyle.left}px, 0, 0)`,
                left: 0,
                transition:
                  'transform 220ms cubic-bezier(0.16, 1, 0.3, 1), width 220ms cubic-bezier(0.16, 1, 0.3, 1)',
              }}
              className="pointer-events-none absolute top-2 bottom-2 z-0 rounded-full bg-[var(--accent-primary-soft)]"
            />
          )}

          {/* Slot 1: Home */}
          <button
            ref={(el) => {
              slotRefs.current.overview = el;
            }}
            type="button"
            onClick={() => handleSelectSection('overview')}
            aria-label="الرئيسية"
            title="الرئيسية"
            aria-current={activeSlot === 'overview' ? 'page' : undefined}
            className={`relative z-10 h-11 min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center transition-all duration-200 ease-out active:scale-[0.97] ${
              activeSlot === 'overview'
                ? 'px-3.5 gap-1.5 text-[var(--accent-primary)] font-semibold'
                : 'w-11 text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Home className="w-5 h-5 shrink-0" strokeWidth={1.85} />
            {activeSlot === 'overview' && (
              <span className="text-xs leading-none whitespace-nowrap">الرئيسية</span>
            )}
          </button>

          {/* Slot 2: Oran Map */}
          <button
            ref={(el) => {
              slotRefs.current.map = el;
            }}
            type="button"
            onClick={() => handleSelectSection('map')}
            aria-label="وهران"
            title="وهران"
            aria-current={activeSlot === 'map' ? 'page' : undefined}
            className={`relative z-10 h-11 min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center transition-all duration-200 ease-out active:scale-[0.97] ${
              activeSlot === 'map'
                ? 'px-3.5 gap-1.5 text-[var(--accent-primary)] font-semibold'
                : 'w-11 text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Compass className="w-5 h-5 shrink-0" strokeWidth={1.85} />
            {activeSlot === 'map' && (
              <span className="text-xs leading-none whitespace-nowrap">وهران</span>
            )}
          </button>

          {/* Slot 3: More Drawer (Grid icon) */}
          <button
            ref={(el) => {
              slotRefs.current.more = el;
            }}
            type="button"
            onClick={() => setMoreOpen((prev) => !prev)}
            aria-label="المزيد"
            title="المزيد"
            aria-expanded={moreOpen}
            className={`relative z-10 h-11 min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center transition-all duration-200 ease-out active:scale-[0.97] ${
              activeSlot === 'more'
                ? 'px-3.5 gap-1.5 text-[var(--accent-primary)] font-semibold'
                : 'w-11 text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            <LayoutGrid className="w-5 h-5 shrink-0" strokeWidth={1.85} />
            {activeSlot === 'more' && (
              <span className="text-xs leading-none whitespace-nowrap">المزيد</span>
            )}
          </button>

          {/* Slot 4: Comms */}
          <button
            ref={(el) => {
              slotRefs.current.comms = el;
            }}
            type="button"
            onClick={() => handleSelectSection('comms')}
            aria-label="التواصل"
            title="التواصل"
            aria-current={activeSlot === 'comms' ? 'page' : undefined}
            className={`relative z-10 h-11 min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center transition-all duration-200 ease-out active:scale-[0.97] ${
              activeSlot === 'comms'
                ? 'px-3.5 gap-1.5 text-[var(--accent-primary)] font-semibold'
                : 'w-11 text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            <span className="relative inline-flex shrink-0">
              <MessageSquare className="w-5 h-5" strokeWidth={1.85} />
              {unreadCommsCount > 0 && (
                <span className="absolute -top-0.5 -end-1 flex">
                  <StatusDot variant="unread" size="xs" label="رسائل غير مقروءة" />
                </span>
              )}
            </span>
            {activeSlot === 'comms' && (
              <span className="text-xs leading-none whitespace-nowrap">التواصل</span>
            )}
          </button>

          {/* Slot 5: Profile */}
          <button
            ref={(el) => {
              slotRefs.current.profile = el;
            }}
            type="button"
            onClick={() => {
              setMoreOpen(false);
              onOpenOwnProfile();
            }}
            aria-label="الملف الشخصي"
            title="أنا"
            aria-current={activeSlot === 'profile' ? 'page' : undefined}
            className={`relative z-10 h-11 min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center transition-all duration-200 ease-out active:scale-[0.97] ${
              activeSlot === 'profile'
                ? 'px-3 gap-1.5 text-[var(--accent-primary)] font-semibold'
                : 'w-11 text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            <MemberAvatar
              name={activeMember.name}
              avatarUrl={activeMember.avatarUrl}
              accentColor={activeMember.accentColor}
              size="xs"
              rounded="full"
              presence={activeMember.presence}
            />
            {activeSlot === 'profile' && (
              <span className="text-xs leading-none whitespace-nowrap">أنا</span>
            )}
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
            <div className="bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-[16px] p-4 space-y-2 text-xs text-[var(--text-secondary)] leading-relaxed">
              <div className="font-bold text-[var(--accent-primary)] flex items-center gap-1.5">
                <Share className="w-4 h-4" />
                <span>لأجهزة الآيفون (Safari)</span>
              </div>
              <p>1. افتح رابط التطبيق في متصفح <strong>Safari</strong>.</p>
              <p>2. اضغط على زر <strong>المشاركة (Share)</strong> ثم <strong>إضافة إلى الشاشة الرئيسية</strong>.</p>
            </div>
          ) : (
            <div className="bg-[var(--bg-input)] border border-[var(--border-subtle)] rounded-[16px] p-4 space-y-2 text-xs text-[var(--text-secondary)] leading-relaxed">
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
            className="w-full min-h-[44px] rounded-[12px] btn-cta-emerald text-xs font-bold"
          >
            فهمت
          </button>
        </div>
      </ActionModal>
    </>
  );
}
