import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_AVATAR_MAX_DIM,
  DEFAULT_PHOTO_MAX_DIM,
  MAX_AVATAR_DATA_LENGTH,
  MAX_PHOTO_DATA_LENGTH,
  buildEdgeLadder,
  computeScaledDimensions,
  isSupportedImageDataUrl,
  shouldPassthroughRawImage,
} from './imageResize';

test('image resize defaults allow crisp high-res photos and avatars under Firestore cap', () => {
  assert.equal(DEFAULT_PHOTO_MAX_DIM, 2400);
  assert.equal(DEFAULT_AVATAR_MAX_DIM, 512);
  assert.equal(MAX_PHOTO_DATA_LENGTH, 860_000);
  assert.equal(MAX_AVATAR_DATA_LENGTH, 240_000);
});

test('shouldPassthroughRawImage keeps lossless PNG/WebP/JPEG untouched when under budget', () => {
  const pngUrl = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
  const webpUrl = 'data:image/webp;base64,UklGRh4AAABXRUJQVlA4TBEAAAAvAAAAAAfQ//73v/+BiOh/AAA=';
  const jpgUrl = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/';

  assert.equal(shouldPassthroughRawImage(pngUrl, 'image/png', MAX_PHOTO_DATA_LENGTH), true);
  assert.equal(shouldPassthroughRawImage(webpUrl, 'image/webp', MAX_PHOTO_DATA_LENGTH), true);
  assert.equal(shouldPassthroughRawImage(jpgUrl, 'image/jpeg', MAX_PHOTO_DATA_LENGTH), true);

  // Oversized image should not passthrough
  assert.equal(shouldPassthroughRawImage(pngUrl, 'image/png', 20), false);
  // Unsupported format (svg/gif) should re-encode to safe raster format
  assert.equal(shouldPassthroughRawImage('data:image/gif;base64,R0lGODlh', 'image/gif', MAX_PHOTO_DATA_LENGTH), false);
  assert.equal(isSupportedImageDataUrl('data:text/html;base64,PGgxPkZha2U8L2gxPg=='), false);
});

test('buildEdgeLadder never upscales beyond natural dimensions and steps down cleanly', () => {
  assert.deepEqual(buildEdgeLadder(2400, 4032), [2400, 2048, 1600, 1280, 1024, 800, 640]);
  assert.deepEqual(buildEdgeLadder(2400, 1920), [1920, 1600, 1280, 1024, 800, 640]);
  assert.deepEqual(buildEdgeLadder(512, 1024, [512, 384, 256, 192, 144]), [512, 384, 256, 192, 144]);
  assert.deepEqual(buildEdgeLadder(512, 300, [512, 384, 256, 192, 144]), [300, 256, 192, 144]);
});

test('computeScaledDimensions preserves aspect ratio without upscaling', () => {
  assert.deepEqual(computeScaledDimensions(4000, 3000, 2400), { width: 2400, height: 1800 });
  assert.deepEqual(computeScaledDimensions(1080, 1920, 2400), { width: 1080, height: 1920 });
  assert.deepEqual(computeScaledDimensions(1080, 1920, 1600), { width: 900, height: 1600 });
});
