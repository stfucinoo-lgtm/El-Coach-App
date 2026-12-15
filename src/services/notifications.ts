import { auth } from '../firebase';
import type { MemberId, NavSection, NotificationPrefs } from '../types/club';
import type { PushCategory } from '../server/pushLogic';

const PREFS_STORAGE_KEY = 'el_coach_notification_prefs_v1';

export const DEFAULT_NOTIFICATION_PREFS: NotificationPrefs = {
  enabled: false,
  notifyChat: true,
  notifyPosts: true,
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

export interface PushSyncResult {
  ok: boolean;
  subscribed: boolean;
  endpoint?: string | null;
  requiresCloudAuth?: boolean;
  error?: string;
}

let sharedAudioCtx: AudioContext | null = null;

function getNotificationAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!sharedAudioCtx) {
    try {
      sharedAudioCtx = new Ctor();
    } catch {
      return null;
    }
  }
  return sharedAudioCtx;
}

export function unlockNotificationAudio(): void {
  const ctx = getNotificationAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') {
    void ctx.resume().catch(() => undefined);
  }
}

export function playNotificationChime(urgent = false): void {
  if (typeof window === 'undefined') return;
  if ('vibrate' in navigator) {
    try {
      navigator.vibrate(urgent ? [220, 90, 220, 90, 280] : [160, 70, 160]);
    } catch {
      // ignore vibration block
    }
  }
  const ctx = getNotificationAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') {
    void ctx.resume().catch(() => undefined);
  }
  try {
    const now = ctx.currentTime;
    const notes = urgent ? [660, 880, 1046.5] : [659.25, 880];
    notes.forEach((freq, idx) => {
      const start = now + idx * 0.11;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.18, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.24);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.26);
    });
  } catch {
    // ignore Web Audio autoplay/device restrictions
  }
}

export function getNotificationPermissionState(): BrowserPermissionState {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission;
}

export function isAppleMobileDevice(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent.toLowerCase();
  return /iphone|ipad|ipod/.test(ua);
}

export function isStandalonePwa(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

export function isWebPushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'Notification' in window &&
    'serviceWorker' in navigator &&
    'PushManager' in window
  );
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
      notifyPosts: parsed.notifyPosts ?? true,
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

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputBuffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(outputBuffer);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

async function getReadyServiceWorkerRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }
  try {
    const existing = await navigator.serviceWorker.getRegistration();
    if (existing?.active) return existing;
    const readyOrTimeout = await Promise.race<ServiceWorkerRegistration | null>([
      navigator.serviceWorker.ready,
      new Promise<ServiceWorkerRegistration | null>((resolve) => {
        window.setTimeout(() => resolve(existing ?? null), 4000);
      }),
    ]);
    return readyOrTimeout;
  } catch {
    return null;
  }
}

async function buildPushAuthHeaders(memberId: MemberId): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Requested-With': 'TheCoachApp',
    'X-Member-Id': memberId,
  };
  if (auth.currentUser) {
    try {
      const token = await auth.currentUser.getIdToken();
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }
    } catch {
      // ignore token failure and rely on session cookie
    }
  }
  return headers;
}

export async function getActivePushEndpoint(): Promise<string | null> {
  if (!isWebPushSupported()) return null;
  try {
    const reg = await getReadyServiceWorkerRegistration();
    if (!reg || !reg.pushManager) return null;
    const sub = await reg.pushManager.getSubscription();
    return sub?.endpoint ?? null;
  } catch {
    return null;
  }
}

export async function subscribeDeviceToWebPush(params: {
  memberId: MemberId;
  prefs: NotificationPrefs;
  deviceLabel?: string;
}): Promise<PushSyncResult> {
  if (isAppleMobileDevice() && !isStandalonePwa()) {
    return {
      ok: false,
      subscribed: false,
      error:
        'على iPhone/iPad يجب أولاً تثبيت التطبيق عبر زر المشاركة (Share) ← «إضافة إلى الشاشة الرئيسية» ثم فتحه لتفعيل إشعارات الخلفية.',
    };
  }

  if (!isWebPushSupported()) {
    return {
      ok: false,
      subscribed: false,
      error: 'هذا المتصفح لا يدعم إشعارات الخلفية (Web Push).',
    };
  }

  if (Notification.permission !== 'granted') {
    return {
      ok: false,
      subscribed: false,
      error: 'يرجى السماح بالإشعارات في متصفح الهاتف أولاً.',
    };
  }

  try {
    const authHeaders = await buildPushAuthHeaders(params.memberId);
    const cfgRes = await fetch('/api/push/config', {
      credentials: 'same-origin',
      headers: authHeaders,
    });
    const ct = cfgRes.headers.get('content-type') || '';
    if (!cfgRes.ok || !ct.includes('application/json')) {
      return {
        ok: false,
        subscribed: false,
        error: 'خادم الإشعارات غير متاح في هذه النسخة الساكنة. يرجى تحديث/إعادة نشر النسخة.',
      };
    }

    const cfg = (await cfgRes.json()) as {
      configured?: boolean;
      requiresCloudAuth?: boolean;
      publicKey?: string | null;
      error?: string;
    };
    if (cfg.requiresCloudAuth) {
      return {
        ok: false,
        subscribed: false,
        requiresCloudAuth: true,
        error:
          'لتفعيل إشعارات الخلفية خارج التطبيق، اربط حساب Google (المزامنة السحابية) أولاً.',
      };
    }
    if (!cfg.publicKey) {
      return {
        ok: false,
        subscribed: false,
        error: cfg.error || 'تعذر الحصول على مفتاح الإشعارات العام من الخادم.',
      };
    }

    const reg = await getReadyServiceWorkerRegistration();
    if (!reg || !reg.pushManager) {
      return {
        ok: false,
        subscribed: false,
        error: 'خدمة الخلفية (Service Worker) لم تجهز بعد، أعد المحاولة بعد ثوانٍ.',
      };
    }

    const applicationServerKey = urlBase64ToUint8Array(cfg.publicKey);
    let subscription = await reg.pushManager.getSubscription();

    if (!subscription) {
      try {
        subscription = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey,
        });
      } catch (subErr) {
        const existing = await reg.pushManager.getSubscription();
        if (existing) {
          await existing.unsubscribe().catch(() => false);
          subscription = await reg.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey,
          });
        } else {
          throw subErr;
        }
      }
    }

    const headers = await buildPushAuthHeaders(params.memberId);
    const saveRes = await fetch('/api/push/subscribe', {
      method: 'POST',
      credentials: 'same-origin',
      headers,
      body: JSON.stringify({
        memberId: params.memberId,
        subscription: subscription.toJSON(),
        prefs: params.prefs,
        deviceLabel: params.deviceLabel || (isAppleMobileDevice() ? 'iPhone PWA' : 'هاتف / متصفح'),
      }),
    });

    if (!saveRes.ok) {
      const errData = (await saveRes.json().catch(() => ({}))) as { error?: string };
      return {
        ok: false,
        subscribed: false,
        error: errData.error || 'تعذر تسجيل الجهاز في خادم الإشعارات.',
      };
    }

    return {
      ok: true,
      subscribed: true,
      endpoint: subscription.endpoint,
    };
  } catch (err) {
    return {
      ok: false,
      subscribed: false,
      error:
        err instanceof Error
          ? err.message
          : 'تعذر ربط إشعارات الخلفية، تأكد من السماح بالإشعارات في إعدادات الجهاز.',
    };
  }
}

export async function syncNotificationPrefsToServer(params: {
  memberId: MemberId;
  prefs: NotificationPrefs;
}): Promise<void> {
  if (typeof window === 'undefined') return;
  try {
    const endpoint = await getActivePushEndpoint();
    const headers = await buildPushAuthHeaders(params.memberId);
    await fetch('/api/push/prefs', {
      method: 'PATCH',
      credentials: 'same-origin',
      headers,
      body: JSON.stringify({
        memberId: params.memberId,
        endpoint,
        prefs: params.prefs,
      }),
    });
  } catch {
    // Non-blocking sync failure
  }
}

export async function dispatchBackgroundPush(params: {
  memberId: MemberId;
  category: PushCategory;
  title: string;
  body: string;
  section: NavSection;
  tag: string;
  urgent?: boolean;
  targetMemberIds?: MemberId[];
}): Promise<void> {
  if (typeof window === 'undefined') return;
  try {
    const senderEndpoint = await getActivePushEndpoint();
    const headers = await buildPushAuthHeaders(params.memberId);
    await fetch('/api/push/send', {
      method: 'POST',
      credentials: 'same-origin',
      headers,
      body: JSON.stringify({
        memberId: params.memberId,
        senderEndpoint,
        category: params.category,
        title: params.title,
        body: params.body,
        section: params.section,
        tag: params.tag,
        urgent: Boolean(params.urgent),
        ...(Array.isArray(params.targetMemberIds) && params.targetMemberIds.length > 0
          ? { targetMemberIds: params.targetMemberIds }
          : {}),
      }),
    });
  } catch {
    // Silent fallback when offline
  }
}

export async function requestServerTestPush(params: {
  memberId: MemberId;
  memberName: string;
  delaySec?: number;
}): Promise<{ ok: boolean; scheduled?: boolean; delaySec?: number; sent?: number; error?: string }> {
  try {
    const endpoint = await getActivePushEndpoint();
    const headers = await buildPushAuthHeaders(params.memberId);
    const res = await fetch('/api/push/test', {
      method: 'POST',
      credentials: 'same-origin',
      keepalive: true,
      headers,
      body: JSON.stringify({
        memberId: params.memberId,
        memberName: params.memberName,
        endpoint,
        delaySec: params.delaySec ?? 0,
      }),
    });
    const ct = res.headers.get('content-type') || '';
    if (!ct.includes('application/json')) {
      return {
        ok: false,
        error: 'خادم الإشعارات غير متاح في هذه النسخة — أعد نشر/تحديث التطبيق لتفعيل إشعارات الخلفية.',
      };
    }
    const data = (await res.json()) as {
      ok?: boolean;
      scheduled?: boolean;
      delaySec?: number;
      sent?: number;
      error?: string;
    };
    if (!res.ok || !data.ok) {
      return { ok: false, error: data.error || 'فشل إرسال إشعار الخلفية.' };
    }
    return {
      ok: true,
      scheduled: data.scheduled,
      delaySec: data.delaySec,
      sent: data.sent,
    };
  } catch {
    return { ok: false, error: 'تعذر الاتصال بخادم الإشعارات.' };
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
    silent: false,
    dir: 'rtl',
    lang: 'ar',
    data: { url: `/?section=${encodeURIComponent(params.section)}`, section: params.section },
  };

  try {
    if ('serviceWorker' in navigator) {
      const reg = await getReadyServiceWorkerRegistration();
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
