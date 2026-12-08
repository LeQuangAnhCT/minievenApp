import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PlaybackTransitionGuard,
  computeVuSegments,
  computeWaveformPeaks,
  cuePosition,
  detectSilenceBounds,
  detectSilenceGaps,
  encodeWavBuffer,
  eqHeadroomScale,
  formatTime,
  reorderList,
  toneProfile,
  trimAudioSamples,
  trimEnd,
  DEFAULT_EQ_BANDS,
} from './audioControlLogic';

test('detectSilenceBounds trims silent lead-in and silent tail accurately', () => {
  const sampleRate = 1000;
  const samples = new Float32Array(sampleRate * 6); // 6 seconds
  // 1.5s silence -> 3s audible tone -> 1.5s silence
  for (let i = 1500; i < 4500; i += 1) {
    samples[i] = Math.sin((2 * Math.PI * 440 * i) / sampleRate) * 0.6;
  }
  const { audibleStart, audibleEnd } = detectSilenceBounds(samples, sampleRate);
  assert.ok(audibleStart >= 1.3 && audibleStart <= 1.7, `expected ~1.5, got ${audibleStart}`);
  assert.ok(audibleEnd >= 4.3 && audibleEnd <= 4.7, `expected ~4.5, got ${audibleEnd}`);
});

test('detectSilenceGaps finds mid-track silence >= 2.5s', () => {
  const sampleRate = 1000;
  const samples = new Float32Array(sampleRate * 8);
  for (let i = 0; i < 2000; i += 1) samples[i] = 0.5;
  // 2.0s..5.0s is silent (3.0 seconds >= 2.5s)
  for (let i = 5000; i < 8000; i += 1) samples[i] = 0.5;

  const gaps = detectSilenceGaps(samples, sampleRate, 0, 8, 2.5);
  assert.equal(gaps.length, 1);
  assert.ok(gaps[0][0] >= 1.9 && gaps[0][0] <= 2.2);
  assert.ok(gaps[0][1] >= 4.8 && gaps[0][1] <= 5.2);
});

test('cuePosition prioritizes manualCue over autoTrim audibleStart', () => {
  assert.equal(
    cuePosition({ manualCue: true, cuePosition: 12.5 }, { audibleStart: 2.1 }, true),
    12.5,
  );
  assert.equal(
    cuePosition({ manualCue: false, cuePosition: 12.5 }, { audibleStart: 2.1 }, true),
    2.1,
  );
  assert.equal(
    cuePosition({ manualCue: false, cuePosition: 0 }, { audibleStart: 2.1 }, false),
    0,
  );
});

test('trimEnd respects autoTrim toggle', () => {
  assert.equal(trimEnd({ audibleEnd: 42.3 }, 50, true), 42.3);
  assert.equal(trimEnd({ audibleEnd: 42.3 }, 50, false), 50);
});

test('computeVuSegments enforces 20 segments with 14 neutral + 6 red warning segments', () => {
  const segments = computeVuSegments(0.85, 20, 0.7);
  assert.equal(segments.length, 20);
  const neutralCount = segments.filter((s) => !s.isHotZone).length;
  const hotCount = segments.filter((s) => s.isHotZone).length;
  assert.equal(neutralCount, 14);
  assert.equal(hotCount, 6);
  const activeCount = segments.filter((s) => s.active).length;
  assert.equal(activeCount, 17);
});

test('PlaybackTransitionGuard invalidates stale scheduled transitions', () => {
  const guard = new PlaybackTransitionGuard();
  const t1 = guard.begin();
  const t2 = guard.begin();
  assert.equal(guard.isCurrent(t1), false);
  assert.equal(guard.isCurrent(t2), true);

  let ranStale = false;
  let ranCurrent = false;
  const runSync = (fn: () => void) => {
    fn();
    return 0 as unknown as ReturnType<typeof setTimeout>;
  };
  guard.schedule(t1, () => { ranStale = true; }, 0, runSync);
  guard.schedule(t2, () => { ranCurrent = true; }, 0, runSync);
  assert.equal(ranStale, false);
  assert.equal(ranCurrent, true);
});

test('toneProfile, eqHeadroomScale, formatTime, reorderList, and waveform peaks', () => {
  assert.deepEqual(toneProfile(true), { low: 1.2, presence: 0.35, high: 0.7 });
  assert.deepEqual(toneProfile(false), { low: 0, presence: 0, high: 0 });
  assert.equal(formatTime(125.9), '02:05');
  assert.deepEqual(reorderList(['a', 'b', 'c', 'd'], 0, 2), ['b', 'c', 'a', 'd']);

  const boostedBands = DEFAULT_EQ_BANDS.map((b, i) => (i === 0 ? { ...b, gain: 10 } : b));
  assert.ok(eqHeadroomScale(boostedBands, true) < 1);
  assert.equal(eqHeadroomScale(boostedBands, false), 1);

  const peaks = computeWaveformPeaks(new Float32Array([0.2, 0.8, 0.1, 0.5]), 2);
  assert.deepEqual(peaks, [0.8, 0.5]);
});

test('trimAudioSamples and encodeWavBuffer create valid RIFF/WAVE binary', () => {
  const sr = 8000;
  const ch = new Float32Array(sr * 2);
  ch.fill(0.25);
  const trimmed = trimAudioSamples([ch], sr, 0.5, 1.5);
  assert.equal(trimmed.length, 1);
  assert.equal(trimmed[0].length, sr);

  const wav = encodeWavBuffer(trimmed, sr);
  const view = new DataView(wav);
  const header = String.fromCharCode(
    view.getUint8(0),
    view.getUint8(1),
    view.getUint8(2),
    view.getUint8(3),
  );
  assert.equal(header, 'RIFF');
  assert.equal(wav.byteLength, 44 + sr * 2);
});
