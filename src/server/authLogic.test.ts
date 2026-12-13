import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import test from 'node:test';
import {
  hashPasscode,
  parseCookieHeader,
  resolveOwnedProfileTarget,
  sanitizeMemberName,
  signSessionToken,
  validateAvatarUrl,
  validatePasscodeFormat,
  verifyEnvPasscode,
  verifyPasscodeHash,
  verifySessionToken,
} from './authLogic.ts';

test('hashPasscode and verifyPasscodeHash verify valid passcodes and reject wrong ones', () => {
  const hash = hashPasscode('oran-2026');
  assert.equal(verifyPasscodeHash('oran-2026', hash), true);
  assert.equal(verifyPasscodeHash('wrong-pass', hash), false);
  assert.equal(verifyPasscodeHash('oran-2026', 'invalid-format'), false);
});

test('verifyEnvPasscode performs constant-time check accurately', () => {
  assert.equal(verifyEnvPasscode('coach777', 'coach777'), true);
  assert.equal(verifyEnvPasscode('coach778', 'coach777'), false);
  assert.equal(verifyEnvPasscode('anything', ''), false);
});

test('signSessionToken and verifySessionToken issue and validate member sessions', () => {
  const secret = crypto.randomBytes(32);
  const token = signSessionToken('sultan', secret, 3600);
  const verified = verifySessionToken(token, secret);
  assert.ok(verified);
  assert.equal(verified.memberId, 'sultan');

  // Tampered signature fails
  const tampered = token.slice(0, -3) + 'xxx';
  assert.equal(verifySessionToken(tampered, secret), null);

  // Wrong secret fails
  assert.equal(verifySessionToken(token, crypto.randomBytes(32)), null);
});

test('parseCookieHeader extracts exact cookie value cleanly', () => {
  const raw = 'foo=bar; coach_session=abc.def; theme=dark';
  assert.equal(parseCookieHeader(raw, 'coach_session'), 'abc.def');
  assert.equal(parseCookieHeader(raw, 'missing'), null);
});

test('sanitizeMemberName trims control characters and enforces bounds', () => {
  assert.deepEqual(sanitizeMemberName('  ياسين\u0007  '), { ok: true, value: 'ياسين' });
  assert.equal(sanitizeMemberName('أ').ok, false);
  assert.equal(sanitizeMemberName('x'.repeat(40)).ok, false);
});

test('validateAvatarUrl permits local assets, https URLs, and safe raster data URIs while blocking scripts', () => {
  assert.equal(validateAvatarUrl('/src/assets/images/avatar_member_rashid_1796428451314.jpg').ok, true);
  assert.equal(validateAvatarUrl('https://example.com/pic.png').ok, true);
  assert.equal(validateAvatarUrl('data:image/jpeg;base64,/9j/4AAQSkZJRg==').ok, true);

  assert.equal(validateAvatarUrl('javascript:alert(1)').ok, false);
  assert.equal(validateAvatarUrl('data:image/svg+xml;base64,PHN2Zz4=').ok, false);
  assert.equal(validateAvatarUrl('/src/assets/images/../../etc/passwd').ok, false);
});

test('validatePasscodeFormat enforces minimum length', () => {
  assert.equal(validatePasscodeFormat('123').ok, false);
  assert.deepEqual(validatePasscodeFormat(' 4321 '), { ok: true, value: '4321' });
});

test('resolveOwnedProfileTarget locks profile edits to the authenticated member only', () => {
  assert.deepEqual(resolveOwnedProfileTarget('rashid', undefined), { ok: true, memberId: 'rashid' });
  assert.deepEqual(resolveOwnedProfileTarget('rashid', 'rashid'), { ok: true, memberId: 'rashid' });
  assert.deepEqual(resolveOwnedProfileTarget('rashid', 'sultan'), {
    ok: false,
    status: 403,
    error: 'لا يمكنك تعديل الملف الشخصي لحساب عضو آخر.',
  });
  assert.deepEqual(resolveOwnedProfileTarget('sultan', 'fahad'), {
    ok: false,
    status: 403,
    error: 'لا يمكنك تعديل الملف الشخصي لحساب عضو آخر.',
  });
  assert.deepEqual(resolveOwnedProfileTarget('rashid', 'unknown_user'), {
    ok: false,
    status: 400,
    error: 'معرّف العضو غير صالح.',
  });
});
