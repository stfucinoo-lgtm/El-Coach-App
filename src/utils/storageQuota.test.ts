import test from 'node:test';
import assert from 'node:assert/strict';
import { serializeStateForStorage } from './storageQuota';

test('serializeStateForStorage returns full state when under budget', () => {
  const sample = {
    snaps: [{ id: 's1', imageUrl: 'data:image/png;base64,AAAA' }],
    posts: [{ id: 'p1', imageUrl: 'data:image/webp;base64,BBBB' }],
    postComments: [{ id: 'c1', imageUrl: 'data:image/jpeg;base64,CCCC' }],
    messages: [{ id: 'm1', text: 'hello', audioUrl: undefined as string | undefined }],
  };
  const out = serializeStateForStorage(sample, 10_000);
  const parsed = JSON.parse(out);
  assert.equal(parsed.posts[0].imageUrl, 'data:image/webp;base64,BBBB');
  assert.equal(parsed.snaps[0].imageUrl, 'data:image/png;base64,AAAA');
  assert.equal(parsed.postComments[0].imageUrl, 'data:image/jpeg;base64,CCCC');
});

test('serializeStateForStorage strips oldest inline media first while keeping newest photos intact', () => {
  const big = 'data:image/webp;base64,' + 'A'.repeat(400);
  const sample = {
    snaps: [
      { id: 'snap_new', imageUrl: big },
      { id: 'snap_old', imageUrl: big },
    ],
    posts: [
      { id: 'post_new', imageUrl: big },
      { id: 'post_old', imageUrl: big },
    ],
    postComments: [
      { id: 'comment_old', imageUrl: big },
    ],
    messages: [{ id: 'm1', text: 'hi', audioUrl: undefined as string | undefined }],
  };

  // Budget fits ~2-3 images cleanly, forcing oldest comment/snap/post images to trim first
  const out = serializeStateForStorage(sample, 1100);
  assert.ok(out.length <= 1100);
  const parsed = JSON.parse(out);
  assert.equal(parsed.postComments[0].imageUrl, undefined);
  assert.equal(parsed.snaps[1].imageUrl, '');
  assert.equal(parsed.posts[0].imageUrl, big);
});
