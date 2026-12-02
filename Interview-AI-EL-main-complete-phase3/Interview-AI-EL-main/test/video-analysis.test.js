import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeVideoFrame, NOT_MEASURED_TIP } from '../src/services/videoAnalysisService.js';

function frame(fill, readyState = 4) {
  const w = 240, h = 180;
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < data.length; i += 4) {
    const px = i / 4;
    const [r, g, b] = fill(px % w, Math.floor(px / w));
    data[i] = r; data[i + 1] = g; data[i + 2] = b; data[i + 3] = 255;
  }
  return {
    canvas: { width: w, height: h, getContext: () => ({ drawImage() {}, getImageData: () => ({ data }) }) },
    video: { readyState }
  };
}

test('no video yet: every score is null, never a default number', () => {
  const r = analyzeVideoFrame(null, null);
  for (const k of ['lightingScore', 'framingScore', 'eyeContactScore', 'composureScore']) assert.equal(r[k], null, k);
  assert.equal(r.measured, false);
  const notReady = frame(() => [120, 120, 120], 0);
  assert.equal(analyzeVideoFrame(notReady.canvas, notReady.video).eyeContactScore, null);
});

test('no face-like region: only lighting is measured', () => {
  const f = frame(() => [120, 120, 120]);
  const r = analyzeVideoFrame(f.canvas, f.video);
  assert.equal(typeof r.lightingScore, 'number');
  assert.equal(r.framingScore, null);
  assert.equal(r.eyeContactScore, null);
  assert.equal(r.composureScore, null);
  assert.match(r.tips[0], /No face detected/);
});

test('centred vs off-centre face give different, real scores', () => {
  const face = (cx) => (x, y) => (Math.abs(x - cx) < 40 && Math.abs(y - 75) < 40 ? [200, 140, 110] : [120, 120, 120]);
  const a = frame(face(120));
  const b = frame((x, y) => (x < 60 && Math.abs(y - 75) < 40 ? [200, 140, 110] : [120, 120, 120]));
  const centred = analyzeVideoFrame(a.canvas, a.video);
  const off = analyzeVideoFrame(b.canvas, b.video);
  assert.equal(centred.measured, true);
  assert.ok(centred.framingScore > off.framingScore);
  assert.ok(centred.eyeContactScore > off.eyeContactScore);
  assert.ok(NOT_MEASURED_TIP.length > 10);
});
