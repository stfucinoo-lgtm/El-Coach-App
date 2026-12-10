import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDownloadFilename,
  clampPanOffset,
  clampZoomScale,
  dataUrlToBlob,
  inferImageExtension,
} from './imageMedia';

test('clampZoomScale keeps zoom within [1, 4] and rounds cleanly', () => {
  assert.equal(clampZoomScale(0.4), 1);
  assert.equal(clampZoomScale(1), 1);
  assert.equal(clampZoomScale(2.345), 2.35);
  assert.equal(clampZoomScale(6), 4);
  assert.equal(clampZoomScale(Number.NaN), 1);
});

test('clampPanOffset resets to origin at 1x and bounds pan to scaled image edges', () => {
  assert.deepEqual(
    clampPanOffset(
      { x: 150, y: -120 },
      1,
      { width: 800, height: 600 },
      { width: 600, height: 400 }
    ),
    { x: 0, y: 0 }
  );

  // At 2x, 600x400 image becomes 1200x800 inside 800x600 viewport -> slack is +/-200 x, +/-100 y
  assert.deepEqual(
    clampPanOffset(
      { x: 500, y: -300 },
      2,
      { width: 800, height: 600 },
      { width: 600, height: 400 }
    ),
    { x: 200, y: -100 }
  );
});

test('inferImageExtension detects data URLs, MIME types, and file paths accurately', () => {
  assert.equal(inferImageExtension('data:image/png;base64,AAAA'), 'png');
  assert.equal(inferImageExtension('data:image/webp;base64,AAAA'), 'webp');
  assert.equal(inferImageExtension('/src/assets/images/photo.jpg?v=1'), 'jpg');
  assert.equal(inferImageExtension('https://example.com/pic', 'image/png'), 'png');
});

test('buildDownloadFilename sanitizes Arabic and Latin titles with proper extension', () => {
  assert.equal(
    buildDownloadFilename('رحلة وهران 2026!!', '/assets/oran.jpg'),
    'رحلة-وهران-2026.jpg'
  );
  assert.equal(
    buildDownloadFilename('///', 'data:image/png;base64,AAAA'),
    'el-coach-photo.png'
  );
});

test('dataUrlToBlob converts valid base64 data URL to Blob and rejects invalid strings', async () => {
  const blob = dataUrlToBlob('data:image/png;base64,SGVsbG8=');
  assert.ok(blob);
  assert.equal(blob.type, 'image/png');
  assert.equal(await blob.text(), 'Hello');
  assert.equal(dataUrlToBlob('not-a-data-url'), null);
});
