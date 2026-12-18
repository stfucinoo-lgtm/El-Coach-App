import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bell,
  ChevronDown,
  Compass,
  Moon,
  Sun,
  UserCog,
  UserRound,
} from 'lucide-react';
import type { AppTheme } from '../../hooks/useTheme';
import type { Member, NavSection } from '../../types/club';
import { StatusDot } from '../ui/StudioPrimitives';
import { MemberAvatar } from './MemberAvatar';
import { PWAInstallButton } from './PWAInstallButton';

const COACH_LOGO_URL = '/src/assets/images/el_coach_sunglasses_1796474667002.jpg';
const MENU_PANEL_ID = 'el-coach-brand-menu-panel';
const EXIT_DURATION_MS = 150;

export interface BrandHeaderMenuProps {
  activeSection: NavSection;
  currentPageLabel: string;
  currentPageIcon?: typeof Compass;
  activeMember: Member;
  isOnline: boolean;
  theme: AppTheme;
  onToggleTheme: () => void;
  pushSubscribed: boolean;
  unreadNotificationsCount: number;
  onOpenProfile: () => void;
  onOpenSettings: () => void;
  onOpenNotifications: () => void;
  hideOnMobile?: boolean;
}

export function BrandHeaderMenu({
  activeSection,
  currentPageLabel,
  currentPageIcon: PageIcon = Compass,
  activeMember,
  isOnline,
  theme,
  onToggleTheme,
  pushSubscribed,
  unreadNotificationsCount,
  onOpenProfile,
  onOpenSettings,
  onOpenNotifications,
  hideOnMobile = false,
}: BrandHeaderMenuProps) {
  const [rendered, setRendered] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [pillHidden, setPillHidden] = useState(false);

  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const exitTimerRef = useRef<number | null>(null);
  const touchStartYRef = useRef<number | null>(null);
  const lastScrollYRef = useRef<number>(0);

  const hasUnreadDot = !pushSubscribed || unreadNotificationsCount > 0;
  const totalUnreadBadge =
    unreadNotificationsCount > 0
      ? unreadNotificationsCount
      : !pushSubscribed
        ? 1
        : 0;

  const clearExitTimer = () => {
    if (exitTimerRef.current !== null) {
      window.clearTimeout(exitTimerRef.current);
      exitTimerRef.current = null;
    }
  };

  const openMenu = useCallback(() => {
    clearExitTimer();
    setPillHidden(false);
    setRendered(true);
    // Double rAF guarantees the browser paints the closed frame before transitioning open
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        setIsOpen(true);
      });
    });
  }, []);

  const closeMenu = useCallback((returnFocus = true) => {
    setIsOpen(false);
    clearExitTimer();
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    exitTimerRef.current = window.setTimeout(
      () => {
        setRendered(false);
        exitTimerRef.current = null;
        if (returnFocus) {
          buttonRef.current?.focus();
        }
      },
      prefersReduced ? 10 : EXIT_DURATION_MS
    );
  }, []);

  const toggleMenu = () => {
    if (isOpen) {
      closeMenu(true);
    } else {
      openMenu();
    }
  };

  // Close when the active route/section changes
  const prevSectionRef = useRef(activeSection);
  useEffect(() => {
    if (prevSectionRef.current !== activeSection) {
      prevSectionRef.current = activeSection;
      if (rendered) {
        closeMenu(false);
      }
      setPillHidden(false);
    }
  }, [activeSection, rendered, closeMenu]);

  // Clean up exit timer on unmount
  useEffect(() => () => clearExitTimer(), []);

  // Lock body scroll while menu is open
  useEffect(() => {
    if (!rendered) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [rendered]);

  // Move focus into panel on open
  useEffect(() => {
    if (!isOpen) return;
    const firstFocusable = panelRef.current?.querySelector<HTMLElement>(
      'button:not(:disabled), [href], [tabindex]:not([tabindex="-1"])'
    );
    firstFocusable?.focus();
  }, [isOpen]);

  // Keyboard handling (Escape closes, Tab stays inside menu)
  useEffect(() => {
    if (!rendered) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        closeMenu(true);
        return;
      }
      if (e.key === 'Tab' && panelRef.current) {
        const focusables = Array.from(
          panelRef.current.querySelectorAll<HTMLElement>(
            'button:not(:disabled), [href], [tabindex]:not([tabindex="-1"])'
          )
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [rendered, closeMenu]);

  // Hide-on-scroll: slides up on scroll-down, returns on scroll-up, always visible at top
  useEffect(() => {
    lastScrollYRef.current = window.scrollY;
    let ticking = false;
    const onScroll = () => {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(() => {
        const currentY = window.scrollY;
        const delta = currentY - lastScrollYRef.current;
        if (isOpen || currentY <= 40) {
          setPillHidden(false);
        } else if (delta > 8) {
          setPillHidden(true);
        } else if (delta < -6) {
          setPillHidden(false);
        }
        lastScrollYRef.current = currentY;
        ticking = false;
      });
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [isOpen]);

  // Swipe up inside panel closes the menu
  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    touchStartYRef.current = e.touches[0]?.clientY ?? null;
  };
  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    const startY = touchStartYRef.current;
    const endY = e.changedTouches[0]?.clientY;
    touchStartYRef.current = null;
    if (startY !== null && endY !== undefined && startY - endY > 48) {
      closeMenu(true);
    }
  };

  const handleRowAction = (action: () => void) => {
    closeMenu(false);
    action();
  };

  const statusText = activeMember.customStatus || (isOnline ? 'متصل الآن' : 'غير متصل');

  return (
    <>
      {/* Fixed Compact Floating Brand Pill */}
      <button
        ref={buttonRef}
        type="button"
        onClick={toggleMenu}
        aria-expanded={isOpen}
        aria-haspopup="menu"
        aria-controls={MENU_PANEL_ID}
        aria-label={isOpen ? 'إغلاق قائمة El Coach' : 'فتح قائمة El Coach'}
        style={{
          insetInlineStart: '12px',
          top: 'calc(env(safe-area-inset-top) + 8px)',
        }}
        className={`${
          hideOnMobile ? 'hidden lg:inline-flex' : 'inline-flex'
        } brand-pill-trigger fixed z-50 h-11 min-h-[44px] px-2.5 pe-3 rounded-full items-center gap-2 border border-[var(--border-subtle)] bg-[var(--bg-surface)]/85 backdrop-blur-md text-[var(--text-primary)] shadow-[var(--e-1)] hover:bg-[var(--bg-surface)] hover:border-[var(--border-strong)] ${
          pillHidden ? 'brand-pill-hidden' : 'brand-pill-visible'
        }`}
      >
        <img
          src={COACH_LOGO_URL}
          alt=""
          width={28}
          height={28}
          decoding="async"
          referrerPolicy="no-referrer"
          className="w-7 h-7 rounded-full object-cover border border-[var(--border-subtle)] shrink-0"
        />
        <span
          dir="ltr"
          className="text-sm font-bold font-display leading-none whitespace-nowrap"
        >
          El Coach
        </span>
        <ChevronDown
          aria-hidden="true"
          strokeWidth={2}
          className={`w-4 h-4 text-[var(--text-muted)] shrink-0 transition-transform duration-200 ease-out ${
            isOpen ? 'rotate-180' : 'rotate-0'
          }`}
        />
        {hasUnreadDot && !isOpen && (
          <span
            className="absolute top-0.5 end-0.5 flex pointer-events-none"
            aria-hidden="true"
          >
            <StatusDot variant="unread" size="xs" label="إشعارات غير مقروءة" />
          </span>
        )}
      </button>

      {/* Dropdown Backdrop & Menu Panel */}
      {rendered && (
        <div
          className="fixed inset-0 z-[70]"
          aria-hidden={!isOpen}
        >
          {/* Dimmed ~50% Backdrop */}
          <div
            onClick={() => closeMenu(true)}
            className={`brand-menu-backdrop absolute inset-0 bg-black/50 ${
              isOpen ? 'is-open' : ''
            }`}
          />

          {/* Floating Menu Panel anchored below pill */}
          <div
            ref={panelRef}
            id={MENU_PANEL_ID}
            role="menu"
            aria-label="قائمة El Coach"
            onTouchStart={handleTouchStart}
            onTouchEnd={handleTouchEnd}
            style={{
              insetInlineStart: '12px',
              top: 'calc(env(safe-area-inset-top) + 60px)',
              width: 'min(92vw, 360px)',
              transformOrigin: 'top right',
            }}
            className={`brand-menu-panel fixed max-h-[calc(100dvh-env(safe-area-inset-top)-84px)] overflow-y-auto rounded-[24px] bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--e-3)] divide-y divide-[var(--border-subtle)] ${
              isOpen ? 'is-open' : ''
            }`}
          >
            {/* a. User Row */}
            <div className="px-4 py-3 flex items-center gap-3 min-h-[64px]">
              <MemberAvatar
                name={activeMember.name}
                avatarUrl={activeMember.avatarUrl}
                accentColor={activeMember.accentColor}
                size="md"
                rounded="full"
                presence={activeMember.presence}
                online={isOnline}
              />
              <div className="min-w-0 flex-1">
                <div className="text-[15px] font-semibold text-[var(--text-primary)] truncate">
                  {activeMember.name}
                </div>
                <div className="text-xs text-[var(--text-muted)] truncate">
                  {statusText}
                </div>
              </div>
              <button
                type="button"
                role="menuitem"
                onClick={() => handleRowAction(onOpenProfile)}
                className="min-h-[44px] px-3.5 rounded-full btn-surface-pill text-xs font-semibold flex items-center gap-1.5 shrink-0"
              >
                <UserRound className="w-4 h-4 shrink-0" strokeWidth={1.85} />
                <span>ملفي</span>
              </button>
            </div>

            {/* b. Current Page Indicator + c. Notifications + d. Theme */}
            <div className="divide-y divide-[var(--border-subtle)]">
              <div
                aria-current="page"
                className="px-4 min-h-[48px] flex items-center gap-3 text-sm text-[var(--text-muted)]"
              >
                <PageIcon
                  className="w-[18px] h-[18px] text-[var(--accent-primary)] shrink-0"
                  strokeWidth={1.85}
                />
                <span className="flex-1 truncate">الصفحة الحالية</span>
                <span className="font-semibold text-[var(--text-primary)]">
                  {currentPageLabel}
                </span>
              </div>

              <button
                type="button"
                role="menuitem"
                onClick={() => handleRowAction(onOpenNotifications)}
                className="w-full px-4 min-h-[52px] flex items-center gap-3 text-start text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
              >
                <Bell
                  className="w-[18px] h-[18px] text-[var(--text-secondary)] shrink-0"
                  strokeWidth={1.85}
                />
                <span className="flex-1">الإشعارات</span>
                {totalUnreadBadge > 0 ? (
                  <span className="min-w-[22px] h-[22px] px-1.5 rounded-full bg-[var(--danger)] text-white text-xs font-bold font-mono-nums tabular-nums inline-flex items-center justify-center">
                    {totalUnreadBadge}
                  </span>
                ) : (
                  <span className="text-xs text-[var(--text-muted)]">مفعّلة</span>
                )}
              </button>

              <button
                type="button"
                role="menuitem"
                onClick={onToggleTheme}
                aria-pressed={theme === 'dark'}
                className="w-full px-4 min-h-[52px] flex items-center gap-3 text-start text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
              >
                {theme === 'light' ? (
                  <Moon
                    className="w-[18px] h-[18px] text-[var(--text-secondary)] shrink-0"
                    strokeWidth={1.85}
                  />
                ) : (
                  <Sun
                    className="w-[18px] h-[18px] text-[var(--gold)] shrink-0"
                    strokeWidth={1.85}
                  />
                )}
                <span className="flex-1">المظهر</span>
                <span className="inline-flex items-center gap-2 shrink-0">
                  <span className="text-xs text-[var(--text-muted)]">
                    {theme === 'light' ? 'فاتح' : 'داكن'}
                  </span>
                  <span
                    aria-hidden="true"
                    className={`relative inline-flex w-10 h-6 rounded-full border transition-colors duration-200 ease-out ${
                      theme === 'dark'
                        ? 'bg-[var(--accent-primary)] border-[var(--accent-primary)]'
                        : 'bg-[var(--bg-chip)] border-[var(--border-strong)]'
                    }`}
                  >
                    <span
                      className={`absolute top-0.5 w-4.5 h-4.5 rounded-full bg-[var(--bg-surface)] shadow-xs transition-[inset-inline-start] duration-200 ease-out ${
                        theme === 'dark'
                          ? 'start-[18px]'
                          : 'start-0.5'
                      }`}
                    />
                  </span>
                </span>
              </button>
            </div>

            {/* e. Remaining Existing Header Actions (Account Settings + PWA Install) */}
            <div className="divide-y divide-[var(--border-subtle)]">
              <button
                type="button"
                role="menuitem"
                onClick={() => handleRowAction(onOpenSettings)}
                className="w-full px-4 min-h-[52px] flex items-center gap-3 text-start text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
              >
                <UserCog
                  className="w-[18px] h-[18px] text-[var(--accent-primary)] shrink-0"
                  strokeWidth={1.85}
                />
                <span className="flex-1">إعدادات الحساب</span>
              </button>

              <div className="px-4 py-2.5 flex items-center justify-start gap-2 empty:hidden">
                <PWAInstallButton />
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
