import test from 'node:test';
import assert from 'node:assert/strict';
import {
  COVER_MAX_SOURCE_BYTES,
  mapCoverUploadError,
  validateCoverFile,
} from './coverMedia';

test('validateCoverFile accepts jpeg, png, webp within 8MB', () => {
  const validJpg = new File(['abc'], 'cover.jpg', { type: 'image/jpeg' });
  const validPng = new File(['abc'], 'cover.png', { type: 'image/png' });
  const validWebp = new File(['abc'], 'cover.webp', { type: 'image/webp' });
  assert.equal(validateCoverFile(validJpg), null);
  assert.equal(validateCoverFile(validPng), null);
  assert.equal(validateCoverFile(validWebp), null);
});

test('validateCoverFile rejects unsupported mime types and oversized files', () => {
  const gif = new File(['abc'], 'anim.gif', { type: 'image/gif' });
  assert.ok(validateCoverFile(gif)?.includes('JPG'));

  const huge = new File([new Uint8Array(COVER_MAX_SOURCE_BYTES + 1)], 'big.png', {
    type: 'image/png',
  });
  assert.ok(validateCoverFile(huge)?.includes('8'));
});

test('mapCoverUploadError maps permission and quota codes to Arabic messages', () => {
  assert.ok(
    mapCoverUploadError({ code: 'permission-denied' }).includes('صلاحية')
  );
  assert.ok(
    mapCoverUploadError({ code: 'resource-exhausted' }).includes('حصة')
  );
});
