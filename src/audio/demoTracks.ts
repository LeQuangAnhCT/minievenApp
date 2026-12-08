import type { TrackItem } from '../types/dj';
import { analyzePcmSamples, encodeWavBuffer } from './audioControlLogic';

interface DemoTrackBlueprint {
  id: string;
  name: string;
  duration: number;
  leadSilence: number;
  tailSilence: number;
  midGap?: [number, number];
  bpm: number;
  chords: number[][];
  style: 'fanfare' | 'gala' | 'award' | 'pad' | 'applause' | 'outro';
}

const DEMO_BLUEPRINTS: DemoTrackBlueprint[] = [
  {
    id: 'demo-khai-mac-fanfare',
    name: '01. Khai mạc Sự kiện (Fanfare)',
    duration: 18,
    leadSilence: 1.2,
    tailSilence: 1.0,
    bpm: 120,
    chords: [
      [261.63, 329.63, 392.0, 523.25],
      [293.66, 369.99, 440.0, 587.33],
      [329.63, 415.3, 493.88, 659.25],
      [261.63, 392.0, 523.25, 659.25],
    ],
    style: 'fanfare',
  },
  {
    id: 'demo-nhac-nen-gala',
    name: '02. Nhạc nền Đón khách Gala',
    duration: 24,
    leadSilence: 0.4,
    tailSilence: 0.8,
    bpm: 96,
    chords: [
      [220.0, 261.63, 329.63, 392.0],
      [174.61, 220.0, 261.63, 329.63],
      [196.0, 246.94, 293.66, 392.0],
      [261.63, 329.63, 392.0, 493.88],
    ],
    style: 'gala',
  },
  {
    id: 'demo-trao-giai-triumph',
    name: '03. Nhạc Trao giải Vinh danh',
    duration: 20,
    leadSilence: 1.5,
    tailSilence: 1.2,
    bpm: 128,
    chords: [
      [293.66, 369.99, 440.0, 587.33],
      [246.94, 329.63, 392.0, 493.88],
      [220.0, 277.18, 329.63, 440.0],
      [293.66, 440.0, 587.33, 739.99],
    ],
    style: 'award',
  },
  {
    id: 'demo-chuyen-canh-soft',
    name: '04. Chuyển cảnh MC Phát biểu',
    duration: 22,
    leadSilence: 0.3,
    tailSilence: 0.6,
    midGap: [9.0, 12.2],
    bpm: 86,
    chords: [
      [196.0, 246.94, 293.66, 369.99],
      [164.81, 246.94, 293.66, 329.63],
      [174.61, 220.0, 261.63, 329.63],
      [196.0, 246.94, 293.66, 392.0],
    ],
    style: 'pad',
  },
  {
    id: 'demo-vo-tay-chuc-mung',
    name: '05. Hiệu ứng Vỗ tay & Chúc mừng',
    duration: 14,
    leadSilence: 0.6,
    tailSilence: 0.8,
    bpm: 124,
    chords: [
      [261.63, 329.63, 392.0, 523.25],
      [349.23, 440.0, 523.25, 698.46],
    ],
    style: 'applause',
  },
  {
    id: 'demo-be-mac-outro',
    name: '06. Bế mạc & Chụp ảnh lưu niệm',
    duration: 22,
    leadSilence: 0.5,
    tailSilence: 1.5,
    bpm: 112,
    chords: [
      [261.63, 329.63, 392.0, 493.88],
      [220.0, 261.63, 329.63, 440.0],
      [174.61, 220.0, 261.63, 349.23],
      [196.0, 246.94, 293.66, 392.0],
    ],
    style: 'outro',
  },
];

function synthesizeCuePcm(bp: DemoTrackBlueprint, sampleRate = 22050): {
  left: Float32Array;
  right: Float32Array;
  mono: Float32Array;
} {
  const totalSamples = Math.floor(bp.duration * sampleRate);
  const left = new Float32Array(totalSamples);
  const right = new Float32Array(totalSamples);
  const mono = new Float32Array(totalSamples);
  const beatDur = 60 / bp.bpm;
  const activeStart = bp.leadSilence;
  const activeEnd = bp.duration - bp.tailSilence;

  // Deterministic pseudo-random generator for crisp hi-hat / applause shimmer
  let seed = bp.id.split('').reduce((acc, c) => acc + c.charCodeAt(0) * 31, 1337);
  const nextRand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return (seed / 0xffffffff) * 2 - 1;
  };

  for (let i = 0; i < totalSamples; i += 1) {
    const t = i / sampleRate;
    if (t < activeStart || t > activeEnd) continue;
    if (bp.midGap && t >= bp.midGap[0] && t <= bp.midGap[1]) continue;

    const relT = t - activeStart;
    const activeLen = Math.max(0.5, activeEnd - activeStart);
    const fadeInEnv = Math.min(1, relT / 0.25);
    const fadeOutEnv = Math.min(1, (activeEnd - t) / 0.35);
    const masterEnv = fadeInEnv * fadeOutEnv;

    const beatIndex = Math.floor(relT / beatDur);
    const beatFrac = (relT % beatDur) / beatDur;
    const chord = bp.chords[Math.floor(beatIndex / 4) % bp.chords.length];

    // Warm harmonic chord layer
    let padL = 0;
    let padR = 0;
    for (let n = 0; n < chord.length; n += 1) {
      const freq = chord[n];
      const detune = n % 2 === 0 ? 1.002 : 0.998;
      const harmonic =
        Math.sin(2 * Math.PI * freq * t) * 0.55 +
        Math.sin(2 * Math.PI * freq * 2 * t) * 0.16;
      const stereoBias = n % 2 === 0 ? 0.65 : 0.35;
      padL += harmonic * stereoBias;
      padR += Math.sin(2 * Math.PI * freq * detune * t) * 0.55 * (1 - stereoBias);
    }
    padL /= chord.length;
    padR /= chord.length;

    // Rhythm pulse / kick / arpeggio by style
    let rhythm = 0;
    if (bp.style === 'fanfare' || bp.style === 'award' || bp.style === 'outro') {
      const kickEnv = Math.exp(-beatFrac * 12);
      const kickFreq = 52 + 88 * Math.exp(-beatFrac * 24);
      const kick = Math.sin(2 * Math.PI * kickFreq * beatFrac * beatDur) * kickEnv * 0.42;
      const arpNote = chord[beatIndex % chord.length] * 2;
      const arpEnv = Math.exp(-beatFrac * 5.5);
      const arp = Math.sin(2 * Math.PI * arpNote * t) * arpEnv * 0.2;
      rhythm = kick + arp;
    } else if (bp.style === 'gala') {
      const pulse = Math.exp(-beatFrac * 6.5) * 0.24;
      rhythm = Math.sin(2 * Math.PI * (chord[0] * 0.5) * t) * pulse;
    } else if (bp.style === 'applause') {
      const clapWave = 0.6 + 0.4 * Math.sin(2 * Math.PI * 3.5 * t);
      rhythm = nextRand() * 0.34 * clapWave;
    }

    const swell = 0.78 + 0.22 * Math.sin((Math.PI * relT) / activeLen);
    const outL = Math.max(-0.92, Math.min(0.92, (padL * 0.65 + rhythm) * masterEnv * swell));
    const outR = Math.max(-0.92, Math.min(0.92, (padR * 0.65 + rhythm) * masterEnv * swell));

    left[i] = outL;
    right[i] = outR;
    mono[i] = (outL + outR) * 0.5;
  }

  return { left, right, mono };
}

export function createDemoTrackPack(): { tracks: TrackItem[]; blobs: Map<string, Blob> } {
  const sampleRate = 22050;
  const now = Date.now();
  const tracks: TrackItem[] = [];
  const blobs = new Map<string, Blob>();

  DEMO_BLUEPRINTS.forEach((bp, idx) => {
    const { left, right, mono } = synthesizeCuePcm(bp, sampleRate);
    const wavBuffer = encodeWavBuffer([left, right], sampleRate);
    const blob = new Blob([wavBuffer], { type: 'audio/wav' });
    const analysis = analyzePcmSamples(mono, sampleRate);
    if (!analysis.bpm) analysis.bpm = bp.bpm;

    blobs.set(bp.id, blob);
    tracks.push({
      id: bp.id,
      name: bp.name,
      duration: bp.duration,
      addedAt: now - (DEMO_BLUEPRINTS.length - idx) * 60_000,
      pinned: idx === 0,
      volume: 100,
      repeat: false,
      fadeIn: true,
      fadeOut: true,
      manualCue: false,
      cuePosition: 0,
      isDemo: true,
      mimeType: 'audio/wav',
      size: blob.size,
      analysis,
    });
  });

  return { tracks, blobs };
}
