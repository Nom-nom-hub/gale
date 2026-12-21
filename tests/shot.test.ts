import test from 'node:test';
import assert from 'node:assert/strict';
import { describeShot, fitShotSize, MAX_SHOT_WIDTH } from '../electron/lib/shot.ts';

test('a large screen is scaled down to at most 1280 px wide', () => {
  assert.equal(MAX_SHOT_WIDTH, 1280);
  assert.deepEqual(fitShotSize(3840, 2160), { width: 1280, height: 720 });
  assert.deepEqual(fitShotSize(2560, 1600), { width: 1280, height: 800 });
  assert.deepEqual(fitShotSize(1920, 1080), { width: 1280, height: 720 });
  assert.deepEqual(fitShotSize(1366, 768), { width: 1280, height: 720 });
});

test('a small screen keeps its size', () => {
  assert.deepEqual(fitShotSize(1280, 720), { width: 1280, height: 720 });
  assert.deepEqual(fitShotSize(1024, 768), { width: 1024, height: 768 });
  assert.deepEqual(fitShotSize(800, 600), { width: 800, height: 600 });
});

test('odd sizes still give a whole, valid image size', () => {
  assert.deepEqual(fitShotSize(4000, 2251), { width: 1280, height: 720 });
  assert.deepEqual(fitShotSize(2561, 1), { width: 1280, height: 1 });
  assert.deepEqual(fitShotSize(Number.NaN, 0), { width: 1, height: 1 });
  const tall = fitShotSize(5000, 9000);
  assert.equal(tall.width, 1280);
  assert.ok(tall.height >= 1);
});

test('describeShot reports the image size in whole kilobytes', () => {
  const tiny = describeShot({ dataUrl: 'data:image/jpeg;base64,AAAA', width: 1280, height: 720 });
  assert.deepEqual(tiny, { width: 1280, height: 720, kb: 1 });

  const body = 'A'.repeat(136_532); // 102399 bytes -> 100 KB when rounded up
  const big = describeShot({ dataUrl: `data:image/jpeg;base64,${body}`, width: 1280, height: 800 });
  assert.deepEqual(big, { width: 1280, height: 800, kb: 100 });

  const empty = describeShot({ dataUrl: 'data:image/jpeg;base64,', width: 1280, height: 720 });
  assert.equal(empty.kb, 0);
});
