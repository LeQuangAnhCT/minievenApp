import type { DjSettings, EqBand, MeterLevels, TrackAnalysis, TrackItem } from '../types/dj';
import {
  PlaybackTransitionGuard,
  analyzePcmSamples,
  cuePosition,
  encodeWavBuffer,
  eqHeadroomScale,
  toneProfile,
  trimAudioSamples,
  trimEnd,
} from './audioControlLogic';

interface DeckGraph {
  audio: HTMLAudioElement;
  source: MediaElementAudioSourceNode;
  gain: GainNode;
  headroom: GainNode;
  eqFilters: BiquadFilterNode[];
  toneLow: BiquadFilterNode;
  tonePresence: BiquadFilterNode;
  toneHigh: BiquadFilterNode;
  currentTrackId: string | null;
}

export interface EngineCallbacks {
  onPlaybackChange: (state: {
    playbackState: 'stopped' | 'playing' | 'paused' | 'loading';
    activeTrackId: string | null;
    currentTime: number;
    duration: number;
    fadingOutTrackId: string | null;
  }) => void;
  onPreviewChange: (playing: boolean, trackId: string | null) => void;
  onTrackEnded: (trackId: string) => void;
  onToast: (message: string) => void;
}

export class DjAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private splitter: ChannelSplitterNode | null = null;
  private analyserL: AnalyserNode | null = null;
  private analyserR: AnalyserNode | null = null;
  private spectrumAnalyser: AnalyserNode | null = null;

  private deckA: DeckGraph | null = null;
  private deckB: DeckGraph | null = null;
  private activeDeckKey: 'A' | 'B' = 'A';

  private previewAudio: HTMLAudioElement | null = null;
  private previewTrackId: string | null = null;
  private previewPlaying = false;

  private blobCache = new Map<string, Blob>();
  private objectUrlCache = new Map<string, string>();
  private guard = new PlaybackTransitionGuard();
  private callbacks: EngineCallbacks;
  private settings: DjSettings;

  private activeTrack: TrackItem | null = null;
  private fadingOutTrackId: string | null = null;
  private playbackState: 'stopped' | 'playing' | 'paused' | 'loading' = 'stopped';
  private timeDataL = new Uint8Array(256);
  private timeDataR = new Uint8Array(256);
  private freqData = new Uint8Array(256);
  private peakL = 0;
  private peakR = 0;
  private rafId = 0;
  private lastUiSync = 0;

  constructor(settings: DjSettings, callbacks: EngineCallbacks) {
    this.settings = settings;
    this.callbacks = callbacks;
  }

  registerBlob(trackId: string, blob: Blob): void {
    this.blobCache.set(trackId, blob);
    const oldUrl = this.objectUrlCache.get(trackId);
    if (oldUrl) URL.revokeObjectURL(oldUrl);
    this.objectUrlCache.set(trackId, URL.createObjectURL(blob));
  }

  getBlob(trackId: string): Blob | null {
    return this.blobCache.get(trackId) ?? null;
  }

  removeBlob(trackId: string): void {
    const oldUrl = this.objectUrlCache.get(trackId);
    if (oldUrl) URL.revokeObjectURL(oldUrl);
    this.objectUrlCache.delete(trackId);
    this.blobCache.delete(trackId);
  }

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.settings.masterVolume / 100;

      this.splitter = this.ctx.createChannelSplitter(2);
      this.analyserL = this.ctx.createAnalyser();
      this.analyserR = this.ctx.createAnalyser();
      this.spectrumAnalyser = this.ctx.createAnalyser();
      this.analyserL.fftSize = 256;
      this.analyserR.fftSize = 256;
      this.spectrumAnalyser.fftSize = 512;
      this.spectrumAnalyser.smoothingTimeConstant = 0.78;

      this.masterGain.connect(this.spectrumAnalyser);
      this.spectrumAnalyser.connect(this.ctx.destination);
      this.masterGain.connect(this.splitter);
      this.splitter.connect(this.analyserL, 0);
      this.splitter.connect(this.analyserR, 1);

      this.deckA = this.createDeckGraph(this.ctx, this.masterGain);
      this.deckB = this.createDeckGraph(this.ctx, this.masterGain);
      this.applySettings(this.settings);
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private createDeckGraph(ctx: AudioContext, destination: AudioNode): DeckGraph {
    const audio = new Audio();
    audio.preload = 'auto';
    audio.crossOrigin = 'anonymous';
    const source = ctx.createMediaElementSource(audio);
    const gain = ctx.createGain();
    gain.gain.value = 0;

    const headroom = ctx.createGain();
    headroom.gain.value = 1;

    const eqFilters = this.settings.eqBands.map((band) => {
      const f = ctx.createBiquadFilter();
      f.type = band.type;
      f.frequency.value = band.frequency;
      f.gain.value = band.gain;
      f.Q.value = band.q;
      return f;
    });

    const toneLow = ctx.createBiquadFilter();
    toneLow.type = 'lowshelf';
    toneLow.frequency.value = 110;

    const tonePresence = ctx.createBiquadFilter();
    tonePresence.type = 'peaking';
    tonePresence.frequency.value = 2800;
    tonePresence.Q.value = 0.9;

    const toneHigh = ctx.createBiquadFilter();
    toneHigh.type = 'highshelf';
    toneHigh.frequency.value = 9500;

    let cursor: AudioNode = source;
    cursor.connect(gain);
    cursor = gain;
    cursor.connect(headroom);
    cursor = headroom;
    for (const f of eqFilters) {
      cursor.connect(f);
      cursor = f;
    }
    cursor.connect(toneLow);
    toneLow.connect(tonePresence);
    tonePresence.connect(toneHigh);
    toneHigh.connect(destination);

    const deck: DeckGraph = {
      audio,
      source,
      gain,
      headroom,
      eqFilters,
      toneLow,
      tonePresence,
      toneHigh,
      currentTrackId: null,
    };

    audio.addEventListener('ended', () => {
      if (this.getActiveDeck() === deck && deck.currentTrackId && !audio.loop) {
        const finishedId = deck.currentTrackId;
        this.playbackState = 'stopped';
        this.callbacks.onTrackEnded(finishedId);
      }
    });

    return deck;
  }

  private getActiveDeck(): DeckGraph | null {
    return this.activeDeckKey === 'A' ? this.deckA : this.deckB;
  }

  private getStandbyDeck(): DeckGraph | null {
    return this.activeDeckKey === 'A' ? this.deckB : this.deckA;
  }

  applySettings(next: DjSettings): void {
    this.settings = next;
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    this.masterGain.gain.setTargetAtTime(Math.max(0, Math.min(1, next.masterVolume / 100)), now, 0.025);

    const tone = toneProfile(next.toneBoost);
    const headroomGain = eqHeadroomScale(next.eqBands, next.eqEnabled);
    const rate = Math.max(0.8, Math.min(1.2, next.tempo / 100));

    for (const deck of [this.deckA, this.deckB]) {
      if (!deck) continue;
      deck.audio.playbackRate = rate;
      deck.headroom.gain.setTargetAtTime(headroomGain, now, 0.03);
      deck.toneLow.gain.setTargetAtTime(tone.low, now, 0.03);
      deck.tonePresence.gain.setTargetAtTime(tone.presence, now, 0.03);
      deck.toneHigh.gain.setTargetAtTime(tone.high, now, 0.03);

      next.eqBands.forEach((band: EqBand, idx: number) => {
        const node = deck.eqFilters[idx];
        if (!node) return;
        node.type = band.type;
        node.frequency.setTargetAtTime(Math.max(20, Math.min(20000, band.frequency)), now, 0.02);
        node.Q.setTargetAtTime(Math.max(0.1, Math.min(10, band.q)), now, 0.02);
        const targetGain =
          !next.eqEnabled || band.type === 'highpass' || band.type === 'lowpass'
            ? 0
            : Math.max(-12, Math.min(12, band.gain));
        node.gain.setTargetAtTime(targetGain, now, 0.02);
      });
    }
  }

  updateActiveTrackParams(track: TrackItem): void {
    if (this.activeTrack?.id !== track.id) return;
    this.activeTrack = track;
    const deck = this.getActiveDeck();
    if (!deck || !this.ctx) return;
    deck.audio.loop = track.repeat;
    if (this.playbackState === 'playing') {
      const targetVol = Math.max(0, Math.min(1, track.volume / 100));
      deck.gain.gain.setTargetAtTime(targetVol, this.ctx.currentTime, 0.03);
    }
  }

  private getOrCreateUrl(trackId: string): string | null {
    const existing = this.objectUrlCache.get(trackId);
    if (existing) return existing;
    const blob = this.blobCache.get(trackId);
    if (!blob) return null;
    const url = URL.createObjectURL(blob);
    this.objectUrlCache.set(trackId, url);
    return url;
  }

  async playTrack(track: TrackItem): Promise<void> {
    const url = this.getOrCreateUrl(track.id);
    if (!url) {
      this.callbacks.onToast('Không tìm thấy dữ liệu âm thanh cho bài này.');
      return;
    }

    this.stopPreview();
    const ctx = this.ensureContext();
    const token = this.guard.begin();
    const prevDeck = this.getActiveDeck();
    const nextDeck = this.getStandbyDeck();
    if (!prevDeck || !nextDeck) return;

    this.playbackState = 'loading';
    this.emitPlaybackSnapshot(track.id, 0, track.duration);

    const startAt = cuePosition(track, track.analysis, this.settings.autoTrim);
    nextDeck.currentTrackId = track.id;
    nextDeck.audio.src = url;
    nextDeck.audio.loop = track.repeat;
    nextDeck.audio.playbackRate = Math.max(0.8, Math.min(1.2, this.settings.tempo / 100));

    await new Promise<void>((resolve) => {
      const done = () => {
        nextDeck.audio.removeEventListener('loadedmetadata', done);
        nextDeck.audio.removeEventListener('error', done);
        resolve();
      };
      if (nextDeck.audio.readyState >= 1) {
        resolve();
        return;
      }
      nextDeck.audio.addEventListener('loadedmetadata', done, { once: true });
      nextDeck.audio.addEventListener('error', done, { once: true });
      nextDeck.audio.load();
    });

    if (!this.guard.isCurrent(token)) return;

    const safeStart = Math.min(
      Math.max(0, startAt),
      Math.max(0, (Number.isFinite(nextDeck.audio.duration) ? nextDeck.audio.duration : track.duration) - 0.1),
    );
    try {
      nextDeck.audio.currentTime = safeStart;
    } catch {
      // ignore initial seek error
    }

    const now = ctx.currentTime;
    const fadeInDur = track.fadeIn ? Math.max(0.12, this.settings.fadeDuration) : 0.03;
    const fadeOutDur = this.activeTrack?.fadeOut ? Math.max(0.12, this.settings.fadeDuration) : 0.04;
    const targetGain = Math.max(0, Math.min(1, track.volume / 100));

    nextDeck.gain.gain.cancelScheduledValues(now);
    nextDeck.gain.gain.setValueAtTime(0.0001, now);
    nextDeck.gain.gain.linearRampToValueAtTime(targetGain, now + fadeInDur);

    if (!prevDeck.audio.paused && prevDeck.currentTrackId) {
      this.fadingOutTrackId = prevDeck.currentTrackId;
      prevDeck.gain.gain.cancelScheduledValues(now);
      prevDeck.gain.gain.setValueAtTime(prevDeck.gain.gain.value, now);
      prevDeck.gain.gain.linearRampToValueAtTime(0, now + fadeOutDur);
      this.guard.schedule(
        token,
        () => {
          prevDeck.audio.pause();
          this.fadingOutTrackId = null;
        },
        Math.round(fadeOutDur * 1000) + 40,
      );
    }

    this.activeDeckKey = this.activeDeckKey === 'A' ? 'B' : 'A';
    this.activeTrack = track;

    try {
      await nextDeck.audio.play();
      if (!this.guard.isCurrent(token)) return;
      this.playbackState = 'playing';
      this.updateMediaSession(track);
      this.startLoop();
      this.emitPlaybackSnapshot(
        track.id,
        nextDeck.audio.currentTime,
        Number.isFinite(nextDeck.audio.duration) ? nextDeck.audio.duration : track.duration,
      );
    } catch {
      this.playbackState = 'paused';
      this.callbacks.onToast('Trình duyệt cần bạn chạm lần nữa để bắt đầu phát âm thanh.');
      this.emitPlaybackSnapshot(track.id, safeStart, track.duration);
    }
  }

  async resume(): Promise<void> {
    const deck = this.getActiveDeck();
    if (!deck || !this.activeTrack) return;
    const ctx = this.ensureContext();
    const token = this.guard.begin();
    const now = ctx.currentTime;
    const fadeDur = this.activeTrack.fadeIn ? Math.max(0.12, this.settings.fadeDuration) : 0.03;
    const targetGain = Math.max(0, Math.min(1, this.activeTrack.volume / 100));
    deck.gain.gain.cancelScheduledValues(now);
    deck.gain.gain.setValueAtTime(0.0001, now);
    deck.gain.gain.linearRampToValueAtTime(targetGain, now + fadeDur);

    try {
      await deck.audio.play();
      if (!this.guard.isCurrent(token)) return;
      this.playbackState = 'playing';
      this.startLoop();
      this.emitPlaybackSnapshot(
        this.activeTrack.id,
        deck.audio.currentTime,
        Number.isFinite(deck.audio.duration) ? deck.audio.duration : this.activeTrack.duration,
      );
    } catch {
      this.callbacks.onToast('Không thể tiếp tục phát âm thanh.');
    }
  }

  pause(): void {
    const deck = this.getActiveDeck();
    if (!deck || !this.ctx || !this.activeTrack) return;
    const token = this.guard.begin();
    const now = this.ctx.currentTime;
    const fadeDur = this.activeTrack.fadeOut ? Math.max(0.12, this.settings.fadeDuration) : 0.04;
    deck.gain.gain.cancelScheduledValues(now);
    deck.gain.gain.setValueAtTime(deck.gain.gain.value, now);
    deck.gain.gain.linearRampToValueAtTime(0, now + fadeDur);

    this.playbackState = 'paused';
    this.emitPlaybackSnapshot(
      this.activeTrack.id,
      deck.audio.currentTime,
      Number.isFinite(deck.audio.duration) ? deck.audio.duration : this.activeTrack.duration,
    );

    this.guard.schedule(
      token,
      () => {
        deck.audio.pause();
      },
      Math.round(fadeDur * 1000) + 30,
    );
  }

  stopAll(): void {
    this.guard.begin();
    this.stopPreview();
    if (this.ctx) {
      const now = this.ctx.currentTime;
      for (const deck of [this.deckA, this.deckB]) {
        if (!deck) continue;
        deck.gain.gain.cancelScheduledValues(now);
        deck.gain.gain.setValueAtTime(0, now);
        deck.audio.pause();
        try {
          deck.audio.currentTime = 0;
        } catch {
          // ignore
        }
      }
    }
    this.fadingOutTrackId = null;
    this.playbackState = 'stopped';
    this.stopLoop();
    this.emitPlaybackSnapshot(this.activeTrack?.id ?? null, 0, this.activeTrack?.duration ?? 0);
  }

  rewindActive(): void {
    const deck = this.getActiveDeck();
    if (!deck || !this.activeTrack) return;
    const startAt = cuePosition(this.activeTrack, this.activeTrack.analysis, this.settings.autoTrim);
    try {
      deck.audio.currentTime = startAt;
    } catch {
      // ignore
    }
    this.emitPlaybackSnapshot(
      this.activeTrack.id,
      startAt,
      Number.isFinite(deck.audio.duration) ? deck.audio.duration : this.activeTrack.duration,
    );
  }

  seekTo(seconds: number): void {
    const deck = this.getActiveDeck();
    if (!deck || !this.activeTrack) return;
    const dur = Number.isFinite(deck.audio.duration) ? deck.audio.duration : this.activeTrack.duration;
    const clamped = Math.max(0, Math.min(dur, seconds));
    try {
      deck.audio.currentTime = clamped;
    } catch {
      // ignore
    }
    this.emitPlaybackSnapshot(this.activeTrack.id, clamped, dur);
  }

  async togglePreview(track: TrackItem): Promise<void> {
    if (this.previewPlaying && this.previewTrackId === track.id) {
      this.stopPreview();
      return;
    }
    this.stopPreview();
    const url = this.getOrCreateUrl(track.id);
    if (!url) return;

    const audio = new Audio(url);
    audio.volume = 0.72;
    this.previewAudio = audio;
    this.previewTrackId = track.id;
    const startAt = cuePosition(track, track.analysis, this.settings.autoTrim);
    audio.addEventListener(
      'loadedmetadata',
      () => {
        try {
          audio.currentTime = Math.min(startAt, Math.max(0, audio.duration - 0.1));
        } catch {
          // ignore
        }
      },
      { once: true },
    );
    audio.addEventListener('ended', () => {
      this.stopPreview();
    });
    try {
      await audio.play();
      this.previewPlaying = true;
      this.callbacks.onPreviewChange(true, track.id);
    } catch {
      this.stopPreview();
    }
  }

  stopPreview(): void {
    if (this.previewAudio) {
      this.previewAudio.pause();
      this.previewAudio.src = '';
      this.previewAudio = null;
    }
    this.previewPlaying = false;
    const id = this.previewTrackId;
    this.previewTrackId = null;
    this.callbacks.onPreviewChange(false, id);
  }

  readMeterLevels(): MeterLevels {
    if (!this.analyserL || !this.analyserR || this.playbackState !== 'playing') {
      this.peakL = Math.max(0, this.peakL - 0.03);
      this.peakR = Math.max(0, this.peakR - 0.03);
      return { left: 0, right: 0, peakLeft: this.peakL, peakRight: this.peakR };
    }
    this.analyserL.getByteTimeDomainData(this.timeDataL);
    this.analyserR.getByteTimeDomainData(this.timeDataR);

    const calcRms = (arr: Uint8Array) => {
      let sum = 0;
      for (let i = 0; i < arr.length; i += 1) {
        const n = (arr[i] - 128) / 128;
        sum += n * n;
      }
      return Math.min(1, Math.sqrt(sum / arr.length) * 2.1);
    };

    const left = calcRms(this.timeDataL);
    const right = calcRms(this.timeDataR);
    this.peakL = Math.max(left, this.peakL - 0.015);
    this.peakR = Math.max(right, this.peakR - 0.015);
    return { left, right, peakLeft: this.peakL, peakRight: this.peakR };
  }

  readSpectrum(): Uint8Array {
    if (!this.spectrumAnalyser || this.playbackState !== 'playing') {
      this.freqData.fill(0);
      return this.freqData;
    }
    this.spectrumAnalyser.getByteFrequencyData(this.freqData);
    return this.freqData;
  }

  async decodeAndAnalyzeBlob(blob: Blob): Promise<{ duration: number; analysis: TrackAnalysis }> {
    const arrayBuffer = await blob.arrayBuffer();
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const tempCtx = new AudioCtx();
    try {
      const decoded = await tempCtx.decodeAudioData(arrayBuffer.slice(0));
      const ch0 = decoded.getChannelData(0);
      const analysis = analyzePcmSamples(ch0, decoded.sampleRate);
      return { duration: decoded.duration, analysis };
    } finally {
      await tempCtx.close().catch(() => undefined);
    }
  }

  async trimTrackToWavBlob(
    trackId: string,
    startSec: number,
    endSec: number,
  ): Promise<{ blob: Blob; duration: number; analysis: TrackAnalysis }> {
    const sourceBlob = this.blobCache.get(trackId);
    if (!sourceBlob) throw new Error('Không tìm thấy file nguồn để cắt');

    const arrayBuffer = await sourceBlob.arrayBuffer();
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const tempCtx = new AudioCtx();
    try {
      const decoded = await tempCtx.decodeAudioData(arrayBuffer.slice(0));
      const channels: Float32Array[] = [];
      for (let c = 0; c < Math.min(2, decoded.numberOfChannels); c += 1) {
        channels.push(decoded.getChannelData(c));
      }
      const trimmed = trimAudioSamples(channels, decoded.sampleRate, startSec, endSec);
      if (!trimmed.length || !trimmed[0].length) {
        throw new Error('Khoảng cắt quá ngắn hoặc không hợp lệ');
      }
      const wavBuffer = encodeWavBuffer(trimmed, decoded.sampleRate);
      const blob = new Blob([wavBuffer], { type: 'audio/wav' });
      const analysis = analyzePcmSamples(trimmed[0], decoded.sampleRate);
      const duration = trimmed[0].length / decoded.sampleRate;
      return { blob, duration, analysis };
    } finally {
      await tempCtx.close().catch(() => undefined);
    }
  }

  private startLoop(): void {
    if (this.rafId) return;
    const tick = (ts: number) => {
      const deck = this.getActiveDeck();
      if (this.playbackState === 'playing' && deck && this.activeTrack) {
        const cur = deck.audio.currentTime;
        const dur = Number.isFinite(deck.audio.duration) ? deck.audio.duration : this.activeTrack.duration;

        // Auto-Trim: skip mid-track silence gaps >= 2.5s and trim silent tail
        if (this.settings.autoTrim && this.activeTrack.analysis) {
          for (const [gapStart, gapEnd] of this.activeTrack.analysis.silences) {
            if (cur >= gapStart && cur < gapEnd - 0.12) {
              deck.audio.currentTime = gapEnd;
              break;
            }
          }
          const cutEnd = trimEnd(this.activeTrack.analysis, dur, true);
          if (cutEnd < dur - 0.2 && cur >= cutEnd) {
            if (this.activeTrack.repeat) {
              deck.audio.currentTime = cuePosition(this.activeTrack, this.activeTrack.analysis, true);
            } else {
              const finishedId = this.activeTrack.id;
              deck.audio.pause();
              this.playbackState = 'stopped';
              this.callbacks.onTrackEnded(finishedId);
            }
          }
        }

        if (ts - this.lastUiSync >= 120) {
          this.lastUiSync = ts;
          this.emitPlaybackSnapshot(this.activeTrack.id, deck.audio.currentTime, dur);
        }
        this.rafId = requestAnimationFrame(tick);
      } else {
        this.rafId = 0;
      }
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private stopLoop(): void {
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
  }

  private emitPlaybackSnapshot(activeTrackId: string | null, currentTime: number, duration: number): void {
    this.callbacks.onPlaybackChange({
      playbackState: this.playbackState,
      activeTrackId,
      currentTime,
      duration,
      fadingOutTrackId: this.fadingOutTrackId,
    });
  }

  private updateMediaSession(track: TrackItem): void {
    if (typeof navigator === 'undefined' || !('mediaSession' in navigator)) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: track.name,
        artist: 'MiniEventDJ Mobile',
        album: 'Điều khiển nhạc sự kiện',
      });
      navigator.mediaSession.setActionHandler('play', () => void this.resume());
      navigator.mediaSession.setActionHandler('pause', () => this.pause());
      navigator.mediaSession.setActionHandler('stop', () => this.stopAll());
    } catch {
      // Unsupported media session handler
    }
  }

  dispose(): void {
    this.stopAll();
    for (const url of this.objectUrlCache.values()) {
      URL.revokeObjectURL(url);
    }
    this.objectUrlCache.clear();
    if (this.ctx) {
      void this.ctx.close().catch(() => undefined);
      this.ctx = null;
    }
  }
}
