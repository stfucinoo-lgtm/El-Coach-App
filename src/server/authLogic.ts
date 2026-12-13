import crypto from 'node:crypto';
import type { MemberId } from '../types/club';

export const ALLOWED_MEMBER_IDS: readonly MemberId[] = ['rashid', 'sultan', 'fahad'];

export interface MemberProfilePatch {
  name: string;
  avatarUrl: string;
  loreTitle?: string;
  deviceLabel?: string;
  bio?: string;
}

export type MemberProfilesMap = Record<MemberId, MemberProfilePatch>;

export interface SessionPayload {
  memberId: MemberId;
  iat: number;
  exp: number;
}

export function isValidMemberId(value: unknown): value is MemberId {
  return typeof value === 'string' && (ALLOWED_MEMBER_IDS as readonly string[]).includes(value);
}

export function hashPasscode(passcode: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(passcode, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPasscodeHash(passcode: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, hexKey] = parts;
  if (!salt || !hexKey) return false;

  try {
    const derived = crypto.scryptSync(passcode, salt, 64);
    const expected = Buffer.from(hexKey, 'hex');
    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

export function verifyEnvPasscode(candidate: string, configuredPasscode: string): boolean {
  if (!configuredPasscode) return false;
  const a = crypto.createHash('sha256').update(candidate, 'utf8').digest();
  const b = crypto.createHash('sha256').update(configuredPasscode, 'utf8').digest();
  return crypto.timingSafeEqual(a, b);
}

export function validatePasscodeFormat(passcode: unknown): { ok: true; value: string } | { ok: false; error: string } {
  if (typeof passcode !== 'string') {
    return { ok: false, error: 'يرجى إدخال كلمة السر.' };
  }
  const trimmed = passcode.trim();
  if (trimmed.length < 4) {
    return { ok: false, error: 'يجب أن تتكون كلمة السر من 4 أحرف أو أرقام على الأقل.' };
  }
  if (trimmed.length > 128) {
    return { ok: false, error: 'كلمة السر طويلة جداً (الحد الأقصى 128 حرفاً).' };
  }
  return { ok: true, value: trimmed };
}

export function signSessionToken(
  memberId: MemberId,
  secret: Buffer,
  ttlSeconds = 60 * 60 * 24 * 90
): string {
  const nowSec = Math.floor(Date.now() / 1000);
  const payload: SessionPayload = {
    memberId,
    iat: nowSec,
    exp: nowSec + ttlSeconds,
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(token: string, secret: Buffer): SessionPayload | null {
  if (!token || typeof token !== 'string') return null;
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return null;

  const encoded = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  if (!encoded || !sig) return null;

  const expectedSig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  const a = Buffer.from(sig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as Partial<SessionPayload>;
    if (!isValidMemberId(parsed.memberId)) return null;
    if (typeof parsed.exp !== 'number' || typeof parsed.iat !== 'number') return null;
    const nowSec = Math.floor(Date.now() / 1000);
    if (parsed.exp <= nowSec) return null;
    return {
      memberId: parsed.memberId,
      iat: parsed.iat,
      exp: parsed.exp,
    };
  } catch {
    return null;
  }
}

export function parseCookieHeader(cookieHeader: string | undefined, name: string): string | null {
  if (!cookieHeader) return null;
  const pairs = cookieHeader.split(';');
  for (const pair of pairs) {
    const idx = pair.indexOf('=');
    if (idx === -1) continue;
    const key = pair.slice(0, idx).trim();
    if (key === name) {
      return decodeURIComponent(pair.slice(idx + 1).trim());
    }
  }
  return null;
}

export function sanitizeMemberName(raw: unknown): { ok: true; value: string } | { ok: false; error: string } {
  if (typeof raw !== 'string') {
    return { ok: false, error: 'الاسم غير صالح.' };
  }
  const cleaned = raw.replace(/[\u0000-\u001F\u007F]/g, '').trim();
  if (cleaned.length < 2) {
    return { ok: false, error: 'يجب أن يكون الاسم من حرفين على الأقل.' };
  }
  if (cleaned.length > 32) {
    return { ok: false, error: 'الاسم طويل جداً (الحد الأقصى 32 حرفاً).' };
  }
  return { ok: true, value: cleaned };
}

export function resolveOwnedProfileTarget(
  sessionMemberId: MemberId,
  requestedTargetId: unknown
): { ok: true; memberId: MemberId } | { ok: false; status: 400 | 403; error: string } {
  if (requestedTargetId === undefined || requestedTargetId === null || requestedTargetId === '') {
    return { ok: true, memberId: sessionMemberId };
  }
  if (!isValidMemberId(requestedTargetId)) {
    return { ok: false, status: 400, error: 'معرّف العضو غير صالح.' };
  }
  if (requestedTargetId !== sessionMemberId) {
    return { ok: false, status: 403, error: 'لا يمكنك تعديل الملف الشخصي لحساب عضو آخر.' };
  }
  return { ok: true, memberId: sessionMemberId };
}

export function sanitizeOptionalProfileText(raw: unknown, maxLength: number): string {
  if (typeof raw !== 'string') return '';
  const cleaned = raw.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim();
  return cleaned.length > maxLength ? cleaned.slice(0, maxLength) : cleaned;
}

const SAFE_IMAGE_DATA_URL_RE =
  /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/;
const SAFE_LOCAL_ASSET_RE = /^\/src\/assets\/images\/[A-Za-z0-9_.-]+\.(jpg|jpeg|png|webp)$/;

export function validateAvatarUrl(raw: unknown): { ok: true; value: string } | { ok: false; error: string } {
  if (typeof raw !== 'string') {
    return { ok: false, error: 'رابط الصورة غير صالح.' };
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: true, value: '' };
  }
  if (SAFE_LOCAL_ASSET_RE.test(trimmed)) {
    return { ok: true, value: trimmed };
  }
  if (trimmed.startsWith('data:')) {
    if (trimmed.length > 1_800_000) {
      return { ok: false, error: 'حجم الصورة كبير جداً، اختر صورة أصغر.' };
    }
    if (!SAFE_IMAGE_DATA_URL_RE.test(trimmed)) {
      return { ok: false, error: 'صيغة الصورة غير مدعومة (استخدم PNG أو JPG أو WebP).' };
    }
    return { ok: true, value: trimmed };
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return { ok: false, error: 'يجب أن يبدأ رابط الصورة بـ https:// أو http://.' };
    }
    if (trimmed.length > 1000) {
      return { ok: false, error: 'رابط الصورة طويل جداً.' };
    }
    return { ok: true, value: parsed.toString() };
  } catch {
    return { ok: false, error: 'رابط الصورة غير صالح.' };
  }
}
