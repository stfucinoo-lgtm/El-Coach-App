import type { NavSection, NotificationPrefs } from '../types/club';

const PREFS_STORAGE_KEY = 'el_coach_notification_prefs_v1';

export const DEFAULT_NOTIFICATION_PREFS: NotificationPrefs = {
  enabled: false,
  notifyChat: true,
  notifyUn: true,
  notifySnaps: true,
  notifyCalls: true,
};

export interface ClubToastNotification {
  id: string;
  title: string;
  body: string;
  section: NavSection;
  createdAtMs: number;
}

export type BrowserPermissionState = NotificationPermission | 'unsupported';

export function getNotificationPermissionState(): BrowserPermissionState {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export function loadNotificationPrefs(): NotificationPrefs {
  if (typeof window === 'undefined') return DEFAULT_NOTIFICATION_PREFS;
  try {
    const raw = window.localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) return DEFAULT_NOTIFICATION_PREFS;
    const parsed = JSON.parse(raw) as Partial<NotificationPrefs>;
    return {
      enabled: Boolean(parsed.enabled),
      notifyChat: parsed.notifyChat ?? true,
      notifyUn: parsed.notifyUn ?? true,
      notifySnaps: parsed.notifySnaps ?? true,
      notifyCalls: parsed.notifyCalls ?? true,
    };
  } catch {
    return DEFAULT_NOTIFICATION_PREFS;
  }
}

export function saveNotificationPrefs(prefs: NotificationPrefs): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // ignore quota errors
  }
}

export async function requestBrowserNotificationPermission(): Promise<BrowserPermissionState> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  try {
    const result = await Notification.requestPermission();
    return result;
  } catch {
    return Notification.permission;
  }
}

export async function triggerSystemNotification(params: {
  title: string;
  body: string;
  tag: string;
  section: NavSection;
}): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return false;
  }
  if (Notification.permission !== 'granted') {
    return false;
  }

  const options: NotificationOptions = {
    body: params.body,
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    tag: params.tag,
    dir: 'rtl',
    lang: 'ar',
    data: { url: '/', section: params.section },
  };

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && 'showNotification' in reg) {
        await reg.showNotification(params.title, options);
        return true;
      }
    }
    const n = new Notification(params.title, options);
    n.onclick = () => {
      window.focus();
      n.close();
    };
    return true;
  } catch {
    return false;
  }
}
