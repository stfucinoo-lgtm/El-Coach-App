import type { IncomingMessage, ServerResponse } from 'node:http';
import type { MemberId } from '../types/club.ts';
import { isValidMemberId } from './authLogic.ts';
import {
  deleteClubPushDeviceInFirestore,
  deliverWebPushWithKeys,
  ensureClubVapidKeysFromFirestore,
  getEnvVapidKeys,
  listClubPushDevicesFromFirestore,
  updateClubPushDevicePrefsInFirestore,
  upsertClubPushDeviceInFirestore,
  verifyFirebaseBearerToken,
  type VerifiedCallerToken,
} from './firestorePushStore.ts';
import {
  normalizeNotificationPrefs,
  sanitizePushDispatchInput,
  selectTargetSubscriptions,
  validatePushSubscription,
  type PushDispatchPayload,
} from './pushLogic.ts';

export interface ServerlessRequest extends IncomingMessage {
  body?: unknown;
}

export type ServerlessResponse = ServerResponse;

function getHeader(req: ServerlessRequest, name: string): string {
  const target = name.toLowerCase();
  const val = req.headers[target];
  if (Array.isArray(val)) return val[0] ?? '';
  return typeof val === 'string' ? val : '';
}

function sendJson(res: ServerlessResponse, status: number, data: unknown): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(data));
}

function verifyCsrf(req: ServerlessRequest): boolean {
  if (getHeader(req, 'x-requested-with') === 'TheCoachApp') {
    return true;
  }
  const origin = getHeader(req, 'origin');
  const host = getHeader(req, 'x-forwarded-host') || getHeader(req, 'host');
  if (origin && host) {
    try {
      return new URL(origin).host === host;
    } catch {
      return false;
    }
  }
  return false;
}

async function readJsonBody(req: ServerlessRequest): Promise<Record<string, unknown>> {
  if (req.body && typeof req.body === 'object') {
    return req.body as Record<string, unknown>;
  }
  if (typeof req.body === 'string' && req.body.trim()) {
    try {
      return JSON.parse(req.body) as Record<string, unknown>;
    } catch {
      return {};
    }
  }
  const chunks: Buffer[] = [];
  let totalBytes = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    totalBytes += buf.length;
    if (totalBytes > 256 * 1024) {
      throw new Error('Payload too large');
    }
    chunks.push(buf);
  }
  if (chunks.length === 0) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8')) as Record<string, unknown>;
  } catch {
    return {};
  }
}

async function resolveCaller(
  req: ServerlessRequest,
  body: Record<string, unknown>
): Promise<{ token: VerifiedCallerToken; memberId: MemberId } | null> {
  const token = await verifyFirebaseBearerToken(getHeader(req, 'authorization'));
  if (!token) return null;

  const candidateMember = body.memberId ?? getHeader(req, 'x-member-id');
  if (!isValidMemberId(candidateMember)) {
    return null;
  }
  return { token, memberId: candidateMember };
}

export async function handleVercelPushConfig(
  req: ServerlessRequest,
  res: ServerlessResponse
): Promise<void> {
  if (req.method !== 'GET') {
    sendJson(res, 405, { error: 'Method not allowed' });
    return;
  }

  const envKeys = getEnvVapidKeys();
  if (envKeys) {
    sendJson(res, 200, { configured: true, publicKey: envKeys.publicKey });
    return;
  }

  const token = await verifyFirebaseBearerToken(getHeader(req, 'authorization'));
  if (!token) {
    sendJson(res, 200, {
      configured: false,
      requiresCloudAuth: true,
      publicKey: null,
    });
    return;
  }

  try {
    const keys = await ensureClubVapidKeysFromFirestore(token.idToken, token.uid);
    sendJson(res, 200, {
      configured: true,
      publicKey: keys.publicKey,
    });
  } catch (err) {
    sendJson(res, 500, {
      error: err instanceof Error ? err.message : 'تعذر تحميل إعدادات الإشعارات.',
    });
  }
}

export async function handleVercelPushSubscribe(
  req: ServerlessRequest,
  res: ServerlessResponse
): Promise<void> {
  if (req.method !== 'POST' && req.method !== 'DELETE') {
    sendJson(res, 405, { error: 'Method not allowed' });
    return;
  }
  if (!verifyCsrf(req)) {
    sendJson(res, 403, { error: 'طلب غير مصرح به.' });
    return;
  }

  const body = await readJsonBody(req);
  const caller = await resolveCaller(req, body);
  if (!caller) {
    sendJson(res, 401, {
      error: 'يرجى ربط حساب Google (المزامنة السحابية) أولاً لتفعيل إشعارات الخلفية.',
    });
    return;
  }

  if (req.method === 'DELETE') {
    const endpoint = typeof body.endpoint === 'string' ? body.endpoint.trim() : '';
    if (!endpoint) {
      sendJson(res, 400, { error: 'رابط الاشتراك مطلوب.' });
      return;
    }
    await deleteClubPushDeviceInFirestore(caller.token.idToken, endpoint);
    sendJson(res, 200, { ok: true });
    return;
  }

  const subCheck = validatePushSubscription(body.subscription);
  if (!subCheck.ok) {
    sendJson(res, 400, { error: subCheck.error });
    return;
  }

  try {
    const normalizedPrefs = normalizeNotificationPrefs(body.prefs);
    await upsertClubPushDeviceInFirestore(caller.token.idToken, caller.token.uid, {
      memberId: caller.memberId,
      sub: subCheck.value,
      prefs: normalizedPrefs,
      deviceLabel: typeof body.deviceLabel === 'string' ? body.deviceLabel : 'iPhone / PWA',
    });
    const allDevices = await listClubPushDevicesFromFirestore(caller.token.idToken);
    sendJson(res, 200, {
      ok: true,
      memberId: caller.memberId,
      devicesForMember: allDevices.filter((d) => d.memberId === caller.memberId).length,
      totalClubDevices: allDevices.length,
    });
  } catch (err) {
    sendJson(res, 500, {
      error: err instanceof Error ? err.message : 'تعذر تسجيل الجهاز في خادم الإشعارات.',
    });
  }
}

export async function handleVercelPushPrefs(
  req: ServerlessRequest,
  res: ServerlessResponse
): Promise<void> {
  if (req.method !== 'PATCH') {
    sendJson(res, 405, { error: 'Method not allowed' });
    return;
  }
  if (!verifyCsrf(req)) {
    sendJson(res, 403, { error: 'طلب غير مصرح به.' });
    return;
  }

  const body = await readJsonBody(req);
  const caller = await resolveCaller(req, body);
  if (!caller) {
    sendJson(res, 401, { error: 'يرجى تسجيل الدخول السحابي أولاً.' });
    return;
  }

  const normalizedPrefs = normalizeNotificationPrefs(body.prefs);
  const endpoint = typeof body.endpoint === 'string' && body.endpoint ? body.endpoint : undefined;
  const updated = await updateClubPushDevicePrefsInFirestore(caller.token.idToken, {
    memberId: caller.memberId,
    endpoint,
    prefs: normalizedPrefs,
  });
  sendJson(res, 200, { ok: true, updated });
}

export async function handleVercelPushSend(
  req: ServerlessRequest,
  res: ServerlessResponse
): Promise<void> {
  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Method not allowed' });
    return;
  }
  if (!verifyCsrf(req)) {
    sendJson(res, 403, { error: 'طلب غير مصرح به.' });
    return;
  }

  const body = await readJsonBody(req);
  const caller = await resolveCaller(req, body);
  if (!caller) {
    sendJson(res, 401, { error: 'يرجى تسجيل الدخول السحابي أولاً.' });
    return;
  }

  const dispatchCheck = sanitizePushDispatchInput(body);
  if (!dispatchCheck.ok) {
    sendJson(res, 400, { error: dispatchCheck.error });
    return;
  }

  try {
    const keys = await ensureClubVapidKeysFromFirestore(caller.token.idToken, caller.token.uid);
    const allSubs = await listClubPushDevicesFromFirestore(caller.token.idToken);
    const senderEndpoint = typeof body.senderEndpoint === 'string' ? body.senderEndpoint : undefined;
    const targets = selectTargetSubscriptions(allSubs, {
      senderMemberId: caller.memberId,
      senderEndpoint,
      category: dispatchCheck.value.category,
      targetMemberIds: dispatchCheck.value.targetMemberIds,
    });

    const stats = await deliverWebPushWithKeys(
      targets,
      dispatchCheck.value,
      keys,
      async (expired) => {
        await Promise.all(
          Array.from(expired).map((ep) => deleteClubPushDeviceInFirestore(caller.token.idToken, ep))
        );
      }
    );

    sendJson(res, 200, { ok: true, ...stats, targetsCount: targets.length });
  } catch (err) {
    sendJson(res, 500, {
      error: err instanceof Error ? err.message : 'تعذر إرسال إشعارات الخلفية.',
    });
  }
}

export async function handleVercelPushTest(
  req: ServerlessRequest,
  res: ServerlessResponse
): Promise<void> {
  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Method not allowed' });
    return;
  }
  if (!verifyCsrf(req)) {
    sendJson(res, 403, { error: 'طلب غير مصرح به.' });
    return;
  }

  const body = await readJsonBody(req);
  const caller = await resolveCaller(req, body);
  if (!caller) {
    sendJson(res, 401, {
      error: 'يرجى ربط حساب Google (المزامنة السحابية) أولاً لإرسال إشعار الخلفية.',
    });
    return;
  }

  try {
    const keys = await ensureClubVapidKeysFromFirestore(caller.token.idToken, caller.token.uid);
    const allSubs = await listClubPushDevicesFromFirestore(caller.token.idToken);
    const ownSubs = allSubs.filter((s) => s.memberId === caller.memberId);
    const endpoint = typeof body.endpoint === 'string' ? body.endpoint.trim() : '';
    const matching = endpoint ? ownSubs.filter((s) => s.endpoint === endpoint) : [];
    const targets = matching.length > 0 ? matching : ownSubs;

    if (targets.length === 0) {
      sendJson(res, 404, {
        error: 'هذا الجهاز غير مسجل لإشعارات الخلفية بعد. اضغط «تفعيل إشعارات الخلفية» أولاً.',
      });
      return;
    }

    const rawDelay = body.delaySec;
    const cleanDelay =
      typeof rawDelay === 'number' && Number.isFinite(rawDelay)
        ? Math.max(0, Math.min(8, Math.round(rawDelay)))
        : 0;
    const rawName = body.memberName;
    const cleanName =
      typeof rawName === 'string' && rawName.trim() ? rawName.trim().slice(0, 32) : 'عضو الثلاثي';

    // Wait in-flight on serverless so the container does not freeze before delivering the delayed push
    if (cleanDelay > 0) {
      await new Promise((resolve) => setTimeout(resolve, cleanDelay * 1000));
    }

    const payload: PushDispatchPayload = {
      category: 'test',
      title: 'El Coach App — إشعار خارج التطبيق',
      body: `مرحباً ${cleanName}! تصلك هذه الرسالة بنجاح حتى عند إغلاق التطبيق.`,
      section: 'overview',
      tag: `test_push_${Date.now()}`,
      urgent: true,
    };

    const stats = await deliverWebPushWithKeys(targets, payload, keys, async (expired) => {
      await Promise.all(
        Array.from(expired).map((ep) => deleteClubPushDeviceInFirestore(caller.token.idToken, ep))
      );
    });

    sendJson(res, 200, {
      ok: true,
      scheduled: false,
      delaySec: cleanDelay,
      ...stats,
      targetsCount: targets.length,
    });
  } catch (err) {
    sendJson(res, 500, {
      error: err instanceof Error ? err.message : 'تعذر إرسال إشعار الخلفية التجريبي.',
    });
  }
}
