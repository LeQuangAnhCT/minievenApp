import type { EqBand, TrackAnalysis, TrackItem } from '../types/dj';

export const DEFAULT_EQ_BANDS: EqBand[] = [
  { id: 0, label: 'Low', type: 'lowshelf', frequency: 80, gain: 0, q: 0.7 },
  { id: 1, label: 'Low-Mid', type: 'peaking', frequency: 250, gain: 0, q: 1.0 },
  { id: 2, label: 'Mid', type: 'peaking', frequency: 1000, gain: 0, q: 1.0 },
  { id: 3, label: 'High-Mid', type: 'peaking', frequency: 4000, gain: 0, q: 1.2 },
  { id: 4, label: 'High', type: 'highshelf', frequency: 10000, gain: 0, q: 0.7 },
];

export const VU_SEGMENT_COUNT = 20;
export const VU_RED_THRESHOLD = 0.7; // 14 neutral + 6 red warning segments

export class PlaybackTransitionGuard {
  generation = 0;

  begin(): number {
    this.generation += 1;
    return this.generation;
  }

  isCurrent(token: number): boolean {
    return token === this.generation;
  }

  schedule(
    token: number,
    callback: () => void,
    delay: number,
    scheduler: (fn: () => void, ms: number) => ReturnType<typeof setTimeout> = setTimeout,
  ): ReturnType<typeof setTimeout> {
    return scheduler(() => {
      if (this.isCurrent(token)) callback();
    }, delay);
  }
}

export function cuePosition(
  item: Pick<TrackItem, 'manualCue' | 'cuePosition'> | null | undefined,
  analysis: Pick<TrackAnalysis, 'audibleStart'> | null | undefined,
  autoTrim: boolean,
): number {
  if (item?.manualCue && Number.isFinite(item.cuePosition)) {
    return Math.max(0, item.cuePosition);
  }
  return autoTrim ? Math.max(0, Number(analysis?.audibleStart) || 0) : 0;
}

export function trimEnd(
  analysis: Pick<TrackAnalysis, 'audibleEnd'> | null | undefined,
  duration: number,
  autoTrim: boolean,
): number {
  const fullDuration = Math.max(0, Number(duration) || 0);
  if (!autoTrim || !fullDuration) return fullDuration;
  const detectedEnd = Number(analysis?.audibleEnd);
  return Number.isFinite(detectedEnd) && detectedEnd > 0 && detectedEnd < fullDuration
    ? detectedEnd
    : fullDuration;
}

export function detectSilenceBounds(
  samples: Float32Array | number[],
  sampleRate: number,
): { audibleStart: number; audibleEnd: number } {
  const source = samples || new Float32Array();
  const rate = Number(sampleRate) || 0;
  const duration = rate > 0 ? source.length / rate : 0;
  if (!source.length || !rate) return { audibleStart: 0, audibleEnd: duration };

  let maxPeak = 0;
  for (let i = 0; i < source.length; i += 1) {
    const abs = Math.abs(source[i] || 0);
    if (abs > maxPeak) maxPeak = abs;
  }

  const threshold = Math.max(0.035, Math.min(0.08, maxPeak * 0.06));
  const windowSize = Math.max(1, Math.floor(rate * 0.08));
  const requiredWindows = 3;

  const rmsAt = (start: number): number => {
    let sum = 0;
    const end = Math.min(source.length, start + windowSize);
    for (let i = start; i < end; i += 1) {
      const v = source[i] || 0;
      sum += v * v;
    }
    return Math.sqrt(sum / Math.max(1, end - start));
  };

  let consecutiveAudible = 0;
  let audibleStart = 0;
  for (let at = 0; at + windowSize <= source.length; at += windowSize) {
    if (rmsAt(at) >= threshold) {
      consecutiveAudible += 1;
      if (consecutiveAudible >= requiredWindows) {
        audibleStart = Math.max(0, (at - (requiredWindows - 1) * windowSize) / rate);
        break;
      }
    } else {
      consecutiveAudible = 0;
    }
  }

  let silentWindows = 0;
  let audibleEnd = duration;
  for (let at = source.length - windowSize; at >= 0; at -= windowSize) {
    if (rmsAt(at) < threshold) {
      silentWindows += 1;
      continue;
    }
    if (silentWindows >= requiredWindows) {
      audibleEnd = Math.min(duration, (at + windowSize) / rate);
    }
    break;
  }

  return {
    audibleStart: Number(audibleStart.toFixed(2)),
    audibleEnd: Number(Math.max(audibleStart, audibleEnd).toFixed(2)),
  };
}

export function detectSilenceGaps(
  samples: Float32Array | number[],
  sampleRate: number,
  audibleStart: number,
  audibleEnd: number,
  minSeconds = 2.5,
): [number, number][] {
  const source = samples || new Float32Array();
  const rate = Number(sampleRate) || 0;
  if (!source.length || !rate) return [];

  let maxPeak = 0;
  for (let i = 0; i < source.length; i += 1) {
    const abs = Math.abs(source[i] || 0);
    if (abs > maxPeak) maxPeak = abs;
  }

  const threshold = Math.max(0.005, Math.min(0.015, maxPeak * 0.012));
  const windowSize = Math.max(1, Math.floor(rate * 0.08));
  const first = Math.max(0, Math.floor(((Number(audibleStart) || 0) * rate) / windowSize));
  const lastEnd =
    Number.isFinite(Number(audibleEnd)) && Number(audibleEnd) > 0
      ? Number(audibleEnd)
      : source.length / rate;
  const last = Math.min(
    Math.floor(source.length / windowSize),
    Math.floor((lastEnd * rate) / windowSize),
  );

  const gaps: [number, number][] = [];
  let runStart = -1;

  const close = (endWindow: number) => {
    if (runStart < 0) return;
    const start = (runStart * windowSize) / rate;
    const end = (endWindow * windowSize) / rate;
    if (end - start >= minSeconds) {
      gaps.push([Number(start.toFixed(2)), Number(end.toFixed(2))]);
    }
    runStart = -1;
  };

  for (let w = first; w < last; w += 1) {
    const at = w * windowSize;
    const end = Math.min(source.length, at + windowSize);
    let sum = 0;
    for (let i = at; i < end; i += 1) {
      const v = source[i] || 0;
      sum += v * v;
    }
    if (Math.sqrt(sum / Math.max(1, end - at)) < threshold) {
      if (runStart < 0) runStart = w;
    } else {
      close(w);
    }
  }
  close(last);
  return gaps;
}

export function toneProfile(enabled: boolean): { low: number; presence: number; high: number } {
  return enabled ? { low: 1.2, presence: 0.35, high: 0.7 } : { low: 0, presence: 0, high: 0 };
}

export function computeWaveformPeaks(samples: Float32Array | number[], buckets = 240): number[] {
  const count = Math.max(1, buckets);
  if (!samples.length) return new Array(count).fill(0);
  const peaks = new Array<number>(count);
  const hop = Math.max(1, Math.floor(samples.length / count));
  for (let b = 0; b < count; b += 1) {
    let peak = 0;
    const start = b * hop;
    const end = Math.min(samples.length, start + hop);
    for (let i = start; i < end; i += 1) {
      const abs = Math.abs(samples[i] || 0);
      if (abs > peak) peak = abs;
    }
    peaks[b] = Number(peak.toFixed(4));
  }
  return peaks;
}

export function estimateBpm(samples: Float32Array | number[], sampleRate: number): number | null {
  if (!samples.length || sampleRate <= 0) return null;
  const step = Math.max(1, Math.floor(sampleRate * 0.02));
  const limit = Math.min(samples.length, sampleRate * 90);
  const envelope: number[] = [];

  for (let at = 0; at + step < limit; at += step) {
    let energy = 0;
    for (let i = at; i < at + step; i += 1) {
      energy += Math.abs(samples[i] || 0);
    }
    envelope.push(energy / step);
  }
  if (!envelope.length) return null;

  const average = envelope.reduce((acc, v) => acc + v, 0) / envelope.length;
  const hits: number[] = [];
  for (let i = 1; i < envelope.length - 1; i += 1) {
    if (
      envelope[i] > average * 1.6 &&
      envelope[i] > envelope[i - 1] &&
      envelope[i] >= envelope[i + 1] &&
      (!hits.length || i - hits[hits.length - 1] > 8)
    ) {
      hits.push(i);
    }
  }

  const intervals: number[] = [];
  for (let i = 1; i < hits.length; i += 1) {
    const bpm = 60 / ((hits[i] - hits[i - 1]) * 0.02);
    if (bpm >= 70 && bpm <= 190) intervals.push(bpm);
  }
  if (intervals.length < 4) return null;
  intervals.sort((a, b) => a - b);
  return Math.round(intervals[Math.floor(intervals.length / 2)]);
}

export function analyzePcmSamples(samples: Float32Array, sampleRate: number): TrackAnalysis {
  const peaks = computeWaveformPeaks(samples, 240);
  const { audibleStart, audibleEnd } = detectSilenceBounds(samples, sampleRate);
  const silences = detectSilenceGaps(samples, sampleRate, audibleStart, audibleEnd);
  const bpm = estimateBpm(samples, sampleRate);
  return { peaks, audibleStart, audibleEnd, bpm, silences };
}

export interface VuSegmentState {
  index: number;
  active: boolean;
  isHotZone: boolean;
}

export function computeVuSegments(
  level: number,
  segmentCount = VU_SEGMENT_COUNT,
  redThreshold = VU_RED_THRESHOLD,
): VuSegmentState[] {
  const clamped = Math.max(0, Math.min(1, Number.isFinite(level) ? level : 0));
  const litCount = Math.round(clamped * segmentCount);
  const hotStartIndex = Math.round(segmentCount * redThreshold); // 14 for 20 segments
  return Array.from({ length: segmentCount }, (_, index) => ({
    index,
    active: index < litCount,
    isHotZone: index >= hotStartIndex,
  }));
}

export function formatTime(seconds: number | null | undefined): string {
  const safe = Math.max(0, Number.isFinite(Number(seconds)) ? Number(seconds) : 0);
  const totalSec = Math.floor(safe);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatPreciseTime(seconds: number): string {
  const safe = Math.max(0, Number.isFinite(seconds) ? seconds : 0);
  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  const tenths = Math.floor((safe - Math.floor(safe)) * 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

export function reorderList<T>(list: readonly T[], fromIndex: number, toIndex: number): T[] {
  if (
    fromIndex < 0 ||
    toIndex < 0 ||
    fromIndex >= list.length ||
    toIndex >= list.length ||
    fromIndex === toIndex
  ) {
    return [...list];
  }
  const next = [...list];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

export function trimAudioSamples(
  channels: Float32Array[],
  sampleRate: number,
  startSec: number,
  endSec: number,
): Float32Array[] {
  if (!channels.length || sampleRate <= 0) return [];
  const totalFrames = channels[0].length;
  const startFrame = Math.max(0, Math.min(totalFrames, Math.floor(startSec * sampleRate)));
  const endFrame = Math.max(startFrame, Math.min(totalFrames, Math.floor(endSec * sampleRate)));
  return channels.map((channel) => channel.slice(startFrame, endFrame));
}

export function encodeWavBuffer(channels: Float32Array[], sampleRate: number): ArrayBuffer {
  const numChannels = Math.max(1, Math.min(2, channels.length));
  const length = channels[0]?.length ?? 0;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataByteLength = length * blockAlign;
  const buffer = new ArrayBuffer(44 + dataByteLength);
  const view = new DataView(buffer);

  const writeString = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i += 1) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeString(0, 'RIFF');
  view.setUint32(4, 36 + dataByteLength, true);
  writeString(8, 'WAVE');
  writeString(12, 'fmt ');
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true); // 16-bit
  writeString(36, 'data');
  view.setUint32(40, dataByteLength, true);

  let offset = 44;
  for (let i = 0; i < length; i += 1) {
    for (let c = 0; c < numChannels; c += 1) {
      const sample = Math.max(-1, Math.min(1, channels[c]?.[i] ?? 0));
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      offset += 2;
    }
  }
  return buffer;
}

export function eqHeadroomScale(bands: EqBand[], eqEnabled: boolean): number {
  if (!eqEnabled) return 1;
  let maxPositiveGain = 0;
  for (const band of bands) {
    if (band.type !== 'highpass' && band.type !== 'lowpass' && band.gain > maxPositiveGain) {
      maxPositiveGain = band.gain;
    }
  }
  // Gentle headroom attenuation so +12dB EQ boosts do not distort mastered event tracks
  return Math.pow(10, -(maxPositiveGain * 0.45) / 20);
}
