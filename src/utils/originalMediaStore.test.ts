import test from 'node:test';
import assert from 'node:assert/strict';
import {
  chunkStringPayload,
  createMediaId,
  extractDataUrlMimeType,
  reassembleStringChunks,
} from './originalMediaStore';

test('chunkStringPayload splits and reassembleStringChunks restores exact original payload out of order', () => {
  const sample = 'data:image/jpeg;base64,' + 'ABCD1234'.repeat(400);
  const chunks = chunkStringPayload(sample, 1024);
  assert.ok(chunks.length >= 3);
  for (const ch of chunks) {
    assert.ok(ch.length <= 1024);
  }

  const shuffled = chunks
    .map((data, chunkIndex) => ({ chunkIndex, data }))
    .reverse();

  const restored = reassembleStringChunks(shuffled);
  assert.equal(restored, sample);
});

test('createMediaId creates valid Firestore IDs and extractDataUrlMimeType parses image mime', () => {
  const id = createMediaId('img');
  assert.match(id, /^img_[0-9]+_[a-z0-9]+$/);
  assert.equal(extractDataUrlMimeType('data:image/png;base64,AAA'), 'image/png');
  assert.equal(extractDataUrlMimeType('data:image/webp;base64,AAA'), 'image/webp');
});
