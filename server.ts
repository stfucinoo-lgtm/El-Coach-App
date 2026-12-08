import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import type { MemberId } from './src/types/club.ts';
import {
  hashPasscode,
  isValidMemberId,
  parseCookieHeader,
  sanitizeMemberName,
  sanitizeOptionalProfileText,
  signSessionToken,
  validateAvatarUrl,
  validatePasscodeFormat,
  verifyEnvPasscode,
  verifyPasscodeHash,
  verifySessionToken,
  type MemberProfilesMap,
  type SessionPayload,
} from './src/server/authLogic.ts';

dotenv.config();

const PORT = Number(process.env.PORT) || 3000;
const SESSION_COOKIE_NAME = 'coach_session';
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 90; // 90 days for "sign in once" persistence
const SESSION_SECRET = process.env.SESSION_SECRET
  ? Buffer.from(process.env.SESSION_SECRET, 'utf8')
  : crypto.randomBytes(32);

const BASE_DIR = path.resolve(process.cwd());
const STORE_PATH = path.resolve(BASE_DIR, '.coach-server-data.json');
if (!STORE_PATH.startsWith(BASE_DIR + path.sep)) {
  throw new Error('Invalid server store path');
}

const DEFAULT_PROFILES: MemberProfilesMap = {
  rashid: {
    name: 'ياسين',
    avatarUrl: '/src/assets/images/avatar_member_rashid_1796428451314.jpg',
  },
  sultan: {
    name: 'ياسر',
    avatarUrl: '/src/assets/images/avatar_member_sultan_1796428450131.jpg',
  },
  fahad: {
    name: 'سيفو',
    avatarUrl: '/src/assets/images/avatar_member_fahad_1796428450717.jpg',
  },
};

type MemberPasscodeHashes = Partial<Record<MemberId, string>>;

interface ServerAuthStore {
  passcodeHashes: MemberPasscodeHashes;
  profiles: MemberProfilesMap;
}

function loadStore(): ServerAuthStore {
  try {
    if (!fs.existsSync(STORE_PATH)) {
      return {
        passcodeHashes: {},
        profiles: {
          rashid: { ...DEFAULT_PROFILES.rashid },
          sultan: { ...DEFAULT_PROFILES.sultan },
          fahad: { ...DEFAULT_PROFILES.fahad },
        },
      };
    }
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<ServerAuthStore>;
    const rawHashes = parsed.passcodeHashes ?? {};
    const passcodeHashes: MemberPasscodeHashes = {};
    if (typeof rawHashes.rashid === 'string') passcodeHashes.rashid = rawHashes.rashid;
    if (typeof rawHashes.sultan === 'string') passcodeHashes.sultan = rawHashes.sultan;
    if (typeof rawHashes.fahad === 'string') passcodeHashes.fahad = rawHashes.fahad;

    return {
      passcodeHashes,
      profiles: {
        rashid: {
          name: parsed.profiles?.rashid?.name || DEFAULT_PROFILES.rashid.name,
          avatarUrl: parsed.profiles?.rashid?.avatarUrl ?? DEFAULT_PROFILES.rashid.avatarUrl,
          loreTitle: parsed.profiles?.rashid?.loreTitle,
          deviceLabel: parsed.profiles?.rashid?.deviceLabel,
          bio: parsed.profiles?.rashid?.bio,
        },
        sultan: {
          name: parsed.profiles?.sultan?.name || DEFAULT_PROFILES.sultan.name,
          avatarUrl: parsed.profiles?.sultan?.avatarUrl ?? DEFAULT_PROFILES.sultan.avatarUrl,
          loreTitle: parsed.profiles?.sultan?.loreTitle,
          deviceLabel: parsed.profiles?.sultan?.deviceLabel,
          bio: parsed.profiles?.sultan?.bio,
        },
        fahad: {
          name: parsed.profiles?.fahad?.name || DEFAULT_PROFILES.fahad.name,
          avatarUrl: parsed.profiles?.fahad?.avatarUrl ?? DEFAULT_PROFILES.fahad.avatarUrl,
          loreTitle: parsed.profiles?.fahad?.loreTitle,
          deviceLabel: parsed.profiles?.fahad?.deviceLabel,
          bio: parsed.profiles?.fahad?.bio,
        },
      },
    };
  } catch {
    return {
      passcodeHashes: {},
      profiles: {
        rashid: { ...DEFAULT_PROFILES.rashid },
        sultan: { ...DEFAULT_PROFILES.sultan },
        fahad: { ...DEFAULT_PROFILES.fahad },
      },
    };
  }
}

function saveStore(store: ServerAuthStore): void {
  fs.writeFileSync(STORE_PATH, JSON.stringify(store, null, 2), { mode: 0o600 });
}

function getConfiguredEnvPasscode(): string {
  return (process.env.COACH_CLUB_PASSCODE || '').trim();
}

function memberHasPasscode(store: ServerAuthStore, memberId: MemberId): boolean {
  return Boolean(store.passcodeHashes[memberId] || getConfiguredEnvPasscode());
}

function getHasPasscodeByMember(store: ServerAuthStore): Record<MemberId, boolean> {
  return {
    rashid: memberHasPasscode(store, 'rashid'),
    sultan: memberHasPasscode(store, 'sultan'),
    fahad: memberHasPasscode(store, 'fahad'),
  };
}

function verifyMemberPasscode(
  store: ServerAuthStore,
  memberId: MemberId,
  candidate: string
): boolean {
  const personalHash = store.passcodeHashes[memberId];
  if (personalHash) {
    return verifyPasscodeHash(candidate, personalHash);
  }
  const envPasscode = getConfiguredEnvPasscode();
  if (envPasscode) {
    return verifyEnvPasscode(candidate, envPasscode);
  }
  return false;
}

function setSessionCookie(res: Response, token: string): void {
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; Max-Age=${SESSION_TTL_SECONDS}; HttpOnly; Secure; SameSite=None; Partitioned`
  );
}

function clearSessionCookie(res: Response): void {
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=None; Partitioned`
  );
}

function getAuthenticatedSession(req: Request): SessionPayload | null {
  const token = parseCookieHeader(req.headers.cookie, SESSION_COOKIE_NAME);
  if (!token) return null;
  return verifySessionToken(token, SESSION_SECRET);
}

function verifyMutationCsrf(req: Request, res: Response, next: NextFunction): void {
  const requestedWith = req.get('X-Requested-With');
  if (requestedWith === 'TheCoachApp') {
    next();
    return;
  }
  const origin = req.get('Origin');
  const host = req.get('X-Forwarded-Host') || req.get('Host');
  if (origin && host) {
    try {
      const originHost = new URL(origin).host;
      if (originHost === host) {
        next();
        return;
      }
    } catch {
      // fall through
    }
  }
  res.status(403).json({ error: 'طلب غير مصرح به.' });
}

async function startServer(): Promise<void> {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/auth/session', (req, res) => {
    const store = loadStore();
    const session = getAuthenticatedSession(req);
    res.json({
      authenticated: Boolean(session),
      memberId: session?.memberId ?? null,
      profiles: store.profiles,
      hasPasscodeByMember: getHasPasscodeByMember(store),
    });
  });

  // First-run per-member password creation when entering their account for the first time
  app.post('/api/auth/setup', verifyMutationCsrf, (req, res) => {
    const store = loadStore();
    const { memberId, passcode } = req.body ?? {};
    if (!isValidMemberId(memberId)) {
      res.status(400).json({ error: 'يرجى اختيار أحد الأعضاء الثلاثة.' });
      return;
    }

    if (memberHasPasscode(store, memberId)) {
      res.status(409).json({ error: 'تم تعيين كلمة السر لهذا الحساب مسبقاً، استخدم شاشة الدخول.' });
      return;
    }

    const passcodeCheck = validatePasscodeFormat(passcode);
    if (!passcodeCheck.ok) {
      res.status(400).json({ error: passcodeCheck.error });
      return;
    }

    const nextStore: ServerAuthStore = {
      ...store,
      passcodeHashes: {
        ...store.passcodeHashes,
        [memberId]: hashPasscode(passcodeCheck.value),
      },
    };
    saveStore(nextStore);

    const token = signSessionToken(memberId, SESSION_SECRET, SESSION_TTL_SECONDS);
    setSessionCookie(res, token);

    res.status(201).json({
      authenticated: true,
      memberId,
      profiles: nextStore.profiles,
      hasPasscodeByMember: getHasPasscodeByMember(nextStore),
    });
  });

  app.post('/api/auth/login', verifyMutationCsrf, (req, res) => {
    const store = loadStore();
    const { memberId, passcode } = req.body ?? {};
    if (!isValidMemberId(memberId)) {
      res.status(400).json({ error: 'يرجى اختيار حساب العضو.' });
      return;
    }
    if (!memberHasPasscode(store, memberId)) {
      res.status(400).json({ error: 'يرجى إنشاء كلمة سر لحسابك عند الدخول الأول.' });
      return;
    }
    if (typeof passcode !== 'string' || !passcode.trim()) {
      res.status(400).json({ error: 'يرجى كتابة كلمة السر.' });
      return;
    }

    const candidate = passcode.trim();
    if (!verifyMemberPasscode(store, memberId, candidate)) {
      res.status(401).json({ error: 'كلمة السر غير صحيحة.' });
      return;
    }

    const token = signSessionToken(memberId, SESSION_SECRET, SESSION_TTL_SECONDS);
    setSessionCookie(res, token);

    res.json({
      authenticated: true,
      memberId,
      profiles: store.profiles,
      hasPasscodeByMember: getHasPasscodeByMember(store),
    });
  });

  // Update own password from Profile Settings
  app.patch('/api/auth/password', verifyMutationCsrf, (req, res) => {
    const session = getAuthenticatedSession(req);
    if (!session) {
      res.status(401).json({ error: 'يرجى تسجيل الدخول أولاً.' });
      return;
    }

    const store = loadStore();
    const { currentPasscode, newPasscode } = req.body ?? {};
    if (typeof currentPasscode !== 'string' || !currentPasscode.trim()) {
      res.status(400).json({ error: 'يرجى إدخال كلمة السر الحالية.' });
      return;
    }

    if (!verifyMemberPasscode(store, session.memberId, currentPasscode.trim())) {
      res.status(401).json({ error: 'كلمة السر الحالية غير صحيحة.' });
      return;
    }

    const newCheck = validatePasscodeFormat(newPasscode);
    if (!newCheck.ok) {
      res.status(400).json({ error: newCheck.error });
      return;
    }

    const nextStore: ServerAuthStore = {
      ...store,
      passcodeHashes: {
        ...store.passcodeHashes,
        [session.memberId]: hashPasscode(newCheck.value),
      },
    };
    saveStore(nextStore);

    res.json({
      ok: true,
      hasPasscodeByMember: getHasPasscodeByMember(nextStore),
    });
  });

  app.post('/api/auth/logout', verifyMutationCsrf, (_req, res) => {
    clearSessionCookie(res);
    res.json({ ok: true });
  });

  app.patch('/api/profile', verifyMutationCsrf, (req, res) => {
    const session = getAuthenticatedSession(req);
    if (!session) {
      res.status(401).json({ error: 'يرجى تسجيل الدخول أولاً.' });
      return;
    }

    const { targetMemberId, name, avatarUrl, loreTitle, deviceLabel, bio } = req.body ?? {};
    const targetId: MemberId = isValidMemberId(targetMemberId)
      ? targetMemberId
      : session.memberId;

    const nameCheck = sanitizeMemberName(name);
    if (!nameCheck.ok) {
      res.status(400).json({ error: nameCheck.error });
      return;
    }

    const avatarCheck = validateAvatarUrl(avatarUrl);
    if (!avatarCheck.ok) {
      res.status(400).json({ error: avatarCheck.error });
      return;
    }

    const store = loadStore();
    const prevProfile = store.profiles[targetId];
    const nextStore: ServerAuthStore = {
      ...store,
      profiles: {
        ...store.profiles,
        [targetId]: {
          name: nameCheck.value,
          avatarUrl: avatarCheck.value,
          loreTitle:
            typeof loreTitle === 'string'
              ? sanitizeOptionalProfileText(loreTitle, 60)
              : prevProfile.loreTitle,
          deviceLabel:
            typeof deviceLabel === 'string'
              ? sanitizeOptionalProfileText(deviceLabel, 60)
              : prevProfile.deviceLabel,
          bio:
            typeof bio === 'string'
              ? sanitizeOptionalProfileText(bio, 240)
              : prevProfile.bio,
        },
      },
    };
    saveStore(nextStore);

    res.json({
      memberId: targetId,
      profiles: nextStore.profiles,
    });
  });

  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR === 'true' ? false : { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(BASE_DIR, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`El Coach App server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
