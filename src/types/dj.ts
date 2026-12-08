export type EqFilterType = 'peaking' | 'lowshelf' | 'highshelf' | 'highpass' | 'lowpass';

export interface EqBand {
  id: number;
  label: string;
  type: EqFilterType;
  frequency: number;
  gain: number;
  q: number;
}

export interface TrackAnalysis {
  peaks: number[];
  audibleStart: number;
  audibleEnd: number;
  bpm: number | null;
  silences: [number, number][];
}

export interface TrackItem {
  id: string;
  name: string;
  duration: number;
  addedAt: number;
  pinned: boolean;
  volume: number; // 0..100
  mutedFrom?: number;
  repeat: boolean;
  fadeIn: boolean;
  fadeOut: boolean;
  manualCue: boolean;
  cuePosition: number;
  isDemo?: boolean;
  mimeType: string;
  size: number;
  analysis?: TrackAnalysis;
}

export type PlaybackState = 'stopped' | 'playing' | 'paused' | 'loading';

export type AppTab = 'event' | 'library' | 'equalizer' | 'cutter' | 'settings';

export type LibrarySort = 'date' | 'duration';
export type SortDirection = 'asc' | 'desc';

export interface DjSettings {
  autoTrim: boolean;
  fadeDuration: number; // 0.15 .. 2.0 seconds
  tempo: number; // 80 .. 120 %
  masterVolume: number; // 0 .. 100
  toneBoost: boolean;
  eqEnabled: boolean;
  eqBands: EqBand[];
  librarySort: LibrarySort;
  librarySortDirection: SortDirection;
}

export interface MeterLevels {
  left: number; // 0..1
  right: number; // 0..1
  peakLeft: number; // 0..1
  peakRight: number; // 0..1
}
