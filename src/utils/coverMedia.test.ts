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

test('validateCoverFile rejects unsupported non-image files and oversized files', () => {
  const txt = new File(['abc'], 'notes.txt', { type: 'text/plain' });
  assert.ok(validateCoverFile(txt)?.includes('JPG'));

  const noMimeJpg = new File(['abc'], 'photo.JPG', { type: '' });
  assert.equal(validateCoverFile(noMimeJpg), null);

  const huge = new File([new Uint8Array(COVER_MAX_SOURCE_BYTES + 1)], 'big.png', {
    type: 'image/png',
  });
  assert.ok(validateCoverFile(huge)?.includes('15'));
});

test('mapCoverUploadError maps permission and quota codes to Arabic messages', () => {
  assert.ok(
    mapCoverUploadError({ code: 'permission-denied' }).includes('صلاحية')
  );
  assert.ok(
    mapCoverUploadError({ code: 'resource-exhausted' }).includes('حصة')
  );
});
