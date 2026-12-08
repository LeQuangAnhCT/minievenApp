import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Disc3,
  ListMusic,
  Scissors,
  Settings as SettingsIcon,
  Sliders,
  Square,
} from 'lucide-react';
import type {
  AppTab,
  DjSettings,
  EqBand,
  LibrarySort,
  MeterLevels,
  PlaybackState,
  TrackItem,
} from './types/dj';
import { DEFAULT_EQ_BANDS, reorderList } from './audio/audioControlLogic';
import { createDemoTrackPack } from './audio/demoTracks';
import { DjAudioEngine } from './audio/djAudioEngine';
import {
  DEFAULT_SETTINGS,
  clearAudioBlobs,
  deleteAudioBlob,
  getAudioBlob,
  loadPersistedState,
  saveAudioBlob,
  savePersistedState,
} from './storage/audioDb';
import { EventBoardView } from './components/EventBoardView';
import { LibraryQueueView } from './components/LibraryQueueView';
import { EqualizerView } from './components/EqualizerView';
import { AudioCutterView } from './components/AudioCutterView';
import { SettingsView } from './components/SettingsView';
import { OfflineIndicator } from './components/PWAInstallButton';

const NAV_ITEMS: { id: AppTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'event', label: 'Sự kiện', icon: Disc3 },
  { id: 'library', label: 'Thư viện', icon: ListMusic },
  { id: 'equalizer', label: 'Equalizer', icon: Sliders },
  { id: 'cutter', label: 'Cắt nhạc', icon: Scissors },
  { id: 'settings', label: 'Cài đặt', icon: SettingsIcon },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('event');
  const [bankIndex, setBankIndex] = useState(0);
  const [library, setLibrary] = useState<TrackItem[]>([]);
  const [queueIds, setQueueIds] = useState<string[]>([]);
  const [settings, setSettings] = useState<DjSettings>(DEFAULT_SETTINGS);
  const [seededDemo, setSeededDemo] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const [importing, setImporting] = useState(false);

  const [playbackState, setPlaybackState] = useState<PlaybackState>('stopped');
  const [activeTrackId, setActiveTrackId] = useState<string | null>(null);
  const [fadingOutTrackId, setFadingOutTrackId] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [previewTrackId, setPreviewTrackId] = useState<string | null>(null);
  const [previewPlaying, setPreviewPlaying] = useState(false);
  const [meterLevels, setMeterLevels] = useState<MeterLevels>({
    left: 0,
    right: 0,
    peakLeft: 0,
    peakRight: 0,
  });
  const [toast, setToast] = useState<string | null>(null);

  const masterMutedFromRef = useRef<number>(90);
  const hiddenFileInputRef = useRef<HTMLInputElement | null>(null);
  const pendingSlotInsertRef = useRef<number | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 2400);
  }, []);

  // Keep latest refs for audio engine callbacks
  const queueIdsRef = useRef(queueIds);
  const libraryRef = useRef(library);
  queueIdsRef.current = queueIds;
  libraryRef.current = library;

  const engineRef = useRef<DjAudioEngine | null>(null);

  if (!engineRef.current) {
    engineRef.current = new DjAudioEngine(DEFAULT_SETTINGS, {
      onPlaybackChange: (snap) => {
        setPlaybackState(snap.playbackState);
        setActiveTrackId(snap.activeTrackId);
        setCurrentTime(snap.currentTime);
        setDuration(snap.duration);
        setFadingOutTrackId(snap.fadingOutTrackId);
      },
      onPreviewChange: (playing, trackId) => {
        setPreviewPlaying(playing);
        if (trackId) setPreviewTrackId(trackId);
      },
      onTrackEnded: (finishedId) => {
        const ids = queueIdsRef.current;
        const idx = ids.indexOf(finishedId);
        if (idx >= 0 && idx + 1 < ids.length) {
          const nextId = ids[idx + 1];
          const nextItem = libraryRef.current.find((t) => t.id === nextId);
          if (nextItem) {
            void engineRef.current?.playTrack(nextItem);
          }
        }
      },
      onToast: (msg) => showToast(msg),
    });
  }

  // Hydrate persisted state + IndexedDB blobs or seed deterministic offline demo pack
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const persisted = loadPersistedState();
      if (persisted && persisted.seededDemo) {
        if (cancelled) return;
        setSettings(persisted.settings);
        engineRef.current?.applySettings(persisted.settings);

        // Rehydrate blobs from IndexedDB; regenerate demo blobs if cleared by browser
        const demoPack = createDemoTrackPack();
        for (const track of persisted.library) {
          let blob = await getAudioBlob(track.id);
          if (!blob && track.isDemo) {
            blob = demoPack.blobs.get(track.id) ?? null;
            if (blob) await saveAudioBlob(track.id, blob);
          }
          if (blob) {
            engineRef.current?.registerBlob(track.id, blob);
          }
        }
        if (cancelled) return;
        setLibrary(persisted.library);
        setQueueIds(persisted.queueIds);
        setSeededDemo(true);
        setHydrated(true);
      } else {
        const demo = createDemoTrackPack();
        for (const [id, blob] of demo.blobs.entries()) {
          engineRef.current?.registerBlob(id, blob);
          await saveAudioBlob(id, blob);
        }
        if (cancelled) return;
        setLibrary(demo.tracks);
        setQueueIds(demo.tracks.map((t) => t.id));
        setSeededDemo(true);
        setHydrated(true);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  // Persist metadata & settings changes
  useEffect(() => {
    if (!hydrated) return;
    savePersistedState({ library, queueIds, settings, seededDemo });
  }, [library, queueIds, settings, seededDemo, hydrated]);

  // Sync settings to Web Audio Engine
  useEffect(() => {
    engineRef.current?.applySettings(settings);
  }, [settings]);

  // Cleanup audio engine on unmount
  useEffect(() => {
    return () => {
      engineRef.current?.dispose();
    };
  }, []);

  // Smooth VU meter polling while playing (15fps to stay crisp & battery-friendly on mobile)
  useEffect(() => {
    if (playbackState !== 'playing') {
      setMeterLevels({ left: 0, right: 0, peakLeft: 0, peakRight: 0 });
      return;
    }
    const timer = setInterval(() => {
      if (engineRef.current) {
        setMeterLevels(engineRef.current.readMeterLevels());
      }
    }, 65);
    return () => clearInterval(timer);
  }, [playbackState]);

  const trackMap = useMemo(() => {
    const map = new Map<string, TrackItem>();
    for (const item of library) map.set(item.id, item);
    return map;
  }, [library]);

  const queueTracks = useMemo(
    () => queueIds.map((id) => trackMap.get(id)).filter((t): t is TrackItem => Boolean(t)),
    [queueIds, trackMap],
  );

  const activeTrack = activeTrackId ? trackMap.get(activeTrackId) ?? null : null;
  const previewTrack = previewTrackId ? trackMap.get(previewTrackId) ?? null : null;

  const nextTrack = useMemo(() => {
    if (!queueTracks.length) return null;
    if (!activeTrackId) return queueTracks[0];
    const idx = queueTracks.findIndex((t) => t.id === activeTrackId);
    if (idx < 0) return queueTracks[0];
    return queueTracks[(idx + 1) % queueTracks.length] ?? queueTracks[0];
  }, [queueTracks, activeTrackId]);

  const handlePlayToggle = useCallback(
    (track: TrackItem) => {
      if (activeTrackId === track.id && playbackState === 'playing') {
        engineRef.current?.pause();
      } else if (activeTrackId === track.id && playbackState === 'paused') {
        void engineRef.current?.resume();
      } else {
        void engineRef.current?.playTrack(track);
      }
    },
    [activeTrackId, playbackState],
  );

  const handleActivePlayToggle = useCallback(() => {
    if (playbackState === 'playing') {
      engineRef.current?.pause();
    } else if (activeTrack && playbackState === 'paused') {
      void engineRef.current?.resume();
    } else if (activeTrack) {
      void engineRef.current?.playTrack(activeTrack);
    } else if (queueTracks[0]) {
      void engineRef.current?.playTrack(queueTracks[0]);
    }
  }, [playbackState, activeTrack, queueTracks]);

  const handleGoNext = useCallback(() => {
    if (!nextTrack) return;
    void engineRef.current?.playTrack(nextTrack);
  }, [nextTrack]);

  const handleStopAll = useCallback(() => {
    engineRef.current?.stopAll();
    showToast('Đã dừng tất cả âm thanh');
  }, [showToast]);

  const handleRewind = useCallback((track: TrackItem) => {
    if (activeTrackId === track.id) {
      engineRef.current?.rewindActive();
    }
  }, [activeTrackId]);

  const handlePreview = useCallback((track: TrackItem) => {
    setPreviewTrackId(track.id);
    void engineRef.current?.togglePreview(track);
  }, []);

  const updateTrack = useCallback((trackId: string, updater: (t: TrackItem) => TrackItem) => {
    setLibrary((prev) =>
      prev.map((item) => {
        if (item.id !== trackId) return item;
        const updated = updater(item);
        engineRef.current?.updateActiveTrackParams(updated);
        return updated;
      }),
    );
  }, []);

  const handleTrackVolume = useCallback(
    (trackId: string, volume: number) => {
      updateTrack(trackId, (t) => ({ ...t, volume: Math.max(0, Math.min(100, volume)) }));
    },
    [updateTrack],
  );

  const handleToggleTrackMute = useCallback(
    (trackId: string) => {
      updateTrack(trackId, (t) => {
        if (t.volume > 0) return { ...t, mutedFrom: t.volume, volume: 0 };
        return { ...t, volume: t.mutedFrom && t.mutedFrom > 0 ? t.mutedFrom : 100 };
      });
    },
    [updateTrack],
  );

  const handleToggleRepeat = useCallback(
    (trackId: string) => {
      updateTrack(trackId, (t) => ({ ...t, repeat: !t.repeat }));
    },
    [updateTrack],
  );

  const handleToggleFade = useCallback(
    (trackId: string, kind: 'in' | 'out') => {
      updateTrack(trackId, (t) =>
        kind === 'in' ? { ...t, fadeIn: !t.fadeIn } : { ...t, fadeOut: !t.fadeOut },
      );
    },
    [updateTrack],
  );

  const handleSeekOrCue = useCallback(
    (track: TrackItem, percent: number) => {
      const targetSec = (Math.max(0, Math.min(100, percent)) / 100) * Math.max(0, track.duration);
      if (activeTrackId === track.id) {
        engineRef.current?.seekTo(targetSec);
      } else {
        updateTrack(track.id, (t) => ({ ...t, manualCue: true, cuePosition: targetSec }));
      }
    },
    [activeTrackId, updateTrack],
  );

  const handleImportFiles = useCallback(
    async (files: FileList, insertAtSlot?: number | null) => {
      setImporting(true);
      const addedTracks: TrackItem[] = [];
      try {
        for (const file of Array.from(files)) {
          const id = `track-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
          const cleanName = file.name.replace(/\.[^.]+$/, '');
          let trackDuration = 0;
          let analysis = undefined;
          try {
            const decoded = await engineRef.current!.decodeAndAnalyzeBlob(file);
            trackDuration = decoded.duration;
            analysis = decoded.analysis;
          } catch {
            // Fallback metadata duration via Audio element if decodeAudioData fails
            trackDuration = await new Promise<number>((resolve) => {
              const tempUrl = URL.createObjectURL(file);
              const a = new Audio(tempUrl);
              a.addEventListener('loadedmetadata', () => {
                URL.revokeObjectURL(tempUrl);
                resolve(Number.isFinite(a.duration) ? a.duration : 0);
              });
              a.addEventListener('error', () => {
                URL.revokeObjectURL(tempUrl);
                resolve(0);
              });
            });
          }

          engineRef.current?.registerBlob(id, file);
          await saveAudioBlob(id, file);

          addedTracks.push({
            id,
            name: cleanName,
            duration: trackDuration,
            addedAt: Date.now(),
            pinned: false,
            volume: 100,
            repeat: false,
            fadeIn: true,
            fadeOut: true,
            manualCue: false,
            cuePosition: 0,
            mimeType: file.type || 'audio/mpeg',
            size: file.size,
            analysis,
          });
        }

        if (addedTracks.length > 0) {
          setLibrary((prev) => [...addedTracks, ...prev]);
          setQueueIds((prev) => {
            const newIds = addedTracks.map((t) => t.id);
            if (typeof insertAtSlot === 'number' && insertAtSlot >= 0 && insertAtSlot <= prev.length) {
              const copy = [...prev];
              copy.splice(insertAtSlot, 0, ...newIds);
              return copy;
            }
            return [...prev, ...newIds];
          });
          showToast(`Đã thêm ${addedTracks.length} bài nhạc`);
        }
      } finally {
        setImporting(false);
        pendingSlotInsertRef.current = null;
      }
    },
    [showToast],
  );

  const handleAddMusicToSlot = useCallback((slotIndex: number) => {
    pendingSlotInsertRef.current = slotIndex;
    hiddenFileInputRef.current?.click();
  }, []);

  const handleMoveQueue = useCallback((fromIndex: number, delta: -1 | 1) => {
    setQueueIds((prev) => reorderList(prev, fromIndex, fromIndex + delta));
  }, []);

  const handleRemoveFromQueue = useCallback((trackId: string) => {
    setQueueIds((prev) => prev.filter((id) => id !== trackId));
  }, []);

  const handleAddToQueue = useCallback(
    (trackId: string) => {
      setQueueIds((prev) => (prev.includes(trackId) ? prev : [...prev, trackId]));
      showToast('Đã thêm vào hàng chờ phát');
    },
    [showToast],
  );

  const handleRemoveFromLibrary = useCallback(
    (trackId: string) => {
      if (activeTrackId === trackId) engineRef.current?.stopAll();
      setLibrary((prev) => prev.filter((t) => t.id !== trackId));
      setQueueIds((prev) => prev.filter((id) => id !== trackId));
      engineRef.current?.removeBlob(trackId);
      void deleteAudioBlob(trackId);
    },
    [activeTrackId],
  );

  const handleClearLibrary = useCallback(() => {
    engineRef.current?.stopAll();
    setLibrary([]);
    setQueueIds([]);
    void clearAudioBlobs();
    showToast('Đã xóa toàn bộ thư viện');
  }, [showToast]);

  const handleClearQueue = useCallback(() => {
    engineRef.current?.stopAll();
    setQueueIds([]);
    showToast('Đã xóa hàng chờ phát');
  }, [showToast]);

  const handleRestoreDemoPack = useCallback(async () => {
    const demo = createDemoTrackPack();
    for (const [id, blob] of demo.blobs.entries()) {
      engineRef.current?.registerBlob(id, blob);
      await saveAudioBlob(id, blob);
    }
    setLibrary((prev) => {
      const existingIds = new Set(prev.map((t) => t.id));
      const missing = demo.tracks.filter((t) => !existingIds.has(t.id));
      return [...missing, ...prev];
    });
    setQueueIds((prev) => {
      const existing = new Set(prev);
      const missingIds = demo.tracks.map((t) => t.id).filter((id) => !existing.has(id));
      return [...prev, ...missingIds];
    });
    showToast('Đã khôi phục 6 bài nhạc mẫu sự kiện');
  }, [showToast]);

  const handleTrimAndSave = useCallback(
    async (
      sourceTrack: TrackItem,
      startSec: number,
      endSec: number,
      outputName: string,
      downloadFile: boolean,
    ) => {
      if (!engineRef.current) return;
      try {
        const { blob, duration: newDuration, analysis } = await engineRef.current.trimTrackToWavBlob(
          sourceTrack.id,
          startSec,
          endSec,
        );
        const id = `cut-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        engineRef.current.registerBlob(id, blob);
        await saveAudioBlob(id, blob);

        const newTrack: TrackItem = {
          id,
          name: outputName,
          duration: newDuration,
          addedAt: Date.now(),
          pinned: false,
          volume: 100,
          repeat: false,
          fadeIn: true,
          fadeOut: true,
          manualCue: false,
          cuePosition: 0,
          mimeType: 'audio/wav',
          size: blob.size,
          analysis,
        };
        setLibrary((prev) => [newTrack, ...prev]);
        setQueueIds((prev) => [...prev, id]);

        if (downloadFile) {
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `${outputName.replace(/[<>:"/\\|?*]+/g, '_')}.wav`;
          document.body.appendChild(a);
          a.click();
          a.remove();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
          showToast('Đã xuất và tải xuống file WAV');
        } else {
          showToast(`Đã lưu "${outputName}" vào Thư viện & Hàng chờ`);
        }
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Không thể cắt đoạn nhạc này');
      }
    },
    [showToast],
  );

  // Keyboard shortcuts for desktop / Bluetooth keyboard users
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      if (e.code === 'Space') {
        e.preventDefault();
        handleActivePlayToggle();
      } else if (e.key.toLowerCase() === 'n') {
        e.preventDefault();
        handleGoNext();
      } else if (e.key.toLowerCase() === 'r' && activeTrack) {
        e.preventDefault();
        handleRewind(activeTrack);
      } else if (e.key.toLowerCase() === 'l' && activeTrack) {
        e.preventDefault();
        handleToggleRepeat(activeTrack.id);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleActivePlayToggle, handleGoNext, handleRewind, handleToggleRepeat, activeTrack]);

  return (
    <div
      data-playback-state={playbackState}
      className="min-h-screen bg-[#efefef] text-[#090909] flex flex-col"
    >
      {/* Hidden global file input for empty channel quick-add */}
      <input
        ref={hiddenFileInputRef}
        type="file"
        accept="audio/*,.mp3,.wav,.m4a,.aac,.ogg,.flac"
        multiple
        className="sr-only"
        aria-label="Chọn file âm thanh từ thiết bị"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            void handleImportFiles(e.target.files, pendingSlotInsertRef.current);
            e.target.value = '';
          }
        }}
      />

      {/* Top Navigation Bar: Strict 3-Zone Contract on Desktop, Compact 52px on Mobile */}
      <header className="sticky top-0 z-30 h-[52px] lg:h-[60px] bg-white/95 backdrop-blur-md border-b border-[#d6d6d8] px-4 lg:px-6 flex items-center justify-between gap-4 lg:gap-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <a
          href="#event"
          onClick={(e) => {
            e.preventDefault();
            setActiveTab('event');
          }}
          className="text-base lg:text-lg font-extrabold tracking-tight text-[#090909] whitespace-nowrap shrink-0"
        >
          MiniEventDJ
        </a>

        {/* Zone 2: Clean Desktop Single-Line Nav Links */}
        <nav aria-label="Điều hướng chính" className="hidden lg:flex items-center gap-6">
          {NAV_ITEMS.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`py-1.5 text-sm font-semibold whitespace-nowrap shrink-0 border-b-2 transition-colors ${
                  active
                    ? 'text-[#090909] border-[#090909]'
                    : 'text-[#6c6c6c] border-transparent hover:text-[#090909]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single Primary Safety Action */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={handleStopAll}
            data-testid="event-stop-all-btn"
            className="min-h-[38px] lg:min-h-[40px] px-3.5 rounded-lg bg-[#dc2626] text-white text-xs font-bold hover:bg-[#b91c1c] active:scale-[0.98] transition-all flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Square className="w-3.5 h-3.5 fill-current" />
            <span>Dừng hết</span>
          </button>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="flex-1 w-full max-w-[1440px] mx-auto px-3 sm:px-5 lg:px-6 pt-4 pb-24 lg:pb-8">
        {activeTab === 'event' && (
          <EventBoardView
            queueTracks={queueTracks}
            activeTrack={activeTrack}
            nextTrack={nextTrack}
            previewTrack={previewTrack}
            previewPlaying={previewPlaying}
            fadingOutTrackId={fadingOutTrackId}
            playbackState={playbackState}
            currentTime={currentTime}
            duration={duration}
            meterLevels={meterLevels}
            settings={settings}
            bankIndex={bankIndex}
            onBankChange={setBankIndex}
            onGoNext={handleGoNext}
            onPlayToggle={handlePlayToggle}
            onActivePlayToggle={handleActivePlayToggle}
            onRewind={handleRewind}
            onSeekActive={(sec) => engineRef.current?.seekTo(sec)}
            onSeekOrCue={handleSeekOrCue}
            onPreview={handlePreview}
            onVolumeChange={handleTrackVolume}
            onToggleTrackMute={handleToggleTrackMute}
            onToggleRepeat={handleToggleRepeat}
            onToggleFade={handleToggleFade}
            onRemoveFromQueue={handleRemoveFromQueue}
            onMoveChannel={handleMoveQueue}
            onAddMusicToSlot={handleAddMusicToSlot}
            onMasterVolumeChange={(val) =>
              setSettings((s) => ({ ...s, masterVolume: Math.max(0, Math.min(100, val)) }))
            }
            onToggleMasterMute={() => {
              setSettings((s) => {
                if (s.masterVolume > 0) {
                  masterMutedFromRef.current = s.masterVolume;
                  return { ...s, masterVolume: 0 };
                }
                return { ...s, masterVolume: masterMutedFromRef.current || 90 };
              });
            }}
            onToggleAutoTrim={() =>
              setSettings((s) => ({ ...s, autoTrim: !s.autoTrim }))
            }
          />
        )}

        {activeTab === 'library' && (
          <LibraryQueueView
            library={library}
            queueTracks={queueTracks}
            activeTrackId={activeTrackId}
            librarySort={settings.librarySort}
            librarySortDirection={settings.librarySortDirection}
            importing={importing}
            onImportFiles={(files) => void handleImportFiles(files)}
            onSortChange={(sort: LibrarySort) =>
              setSettings((s) => ({
                ...s,
                librarySort: sort,
                librarySortDirection:
                  s.librarySort === sort
                    ? s.librarySortDirection === 'asc'
                      ? 'desc'
                      : 'asc'
                    : sort === 'date'
                      ? 'desc'
                      : 'asc',
              }))
            }
            onTogglePin={(id) => updateTrack(id, (t) => ({ ...t, pinned: !t.pinned }))}
            onAddToQueue={handleAddToQueue}
            onRemoveFromLibrary={handleRemoveFromLibrary}
            onClearLibrary={handleClearLibrary}
            onPlayTrack={(track) => void engineRef.current?.playTrack(track)}
            onRemoveFromQueue={handleRemoveFromQueue}
            onMoveQueueItem={handleMoveQueue}
            onQueueVolumeChange={handleTrackVolume}
            onClearQueue={handleClearQueue}
          />
        )}

        {activeTab === 'equalizer' && (
          <EqualizerView
            bands={settings.eqBands}
            eqEnabled={settings.eqEnabled}
            toneBoost={settings.toneBoost}
            readSpectrum={() => engineRef.current?.readSpectrum() ?? new Uint8Array(256)}
            isPlaying={playbackState === 'playing'}
            onToggleEq={() => setSettings((s) => ({ ...s, eqEnabled: !s.eqEnabled }))}
            onToggleTone={() => setSettings((s) => ({ ...s, toneBoost: !s.toneBoost }))}
            onUpdateBand={(idx: number, patch: Partial<EqBand>) =>
              setSettings((s) => ({
                ...s,
                eqBands: s.eqBands.map((b, i) => (i === idx ? { ...b, ...patch } : b)),
              }))
            }
            onResetFlat={() => {
              setSettings((s) => ({ ...s, eqBands: DEFAULT_EQ_BANDS.map((b) => ({ ...b })) }));
              showToast('Đã đưa Equalizer về phẳng');
            }}
          />
        )}

        {activeTab === 'cutter' && (
          <AudioCutterView
            library={library}
            getBlob={(id) => engineRef.current?.getBlob(id) ?? null}
            onTrimAndSaveToLibrary={handleTrimAndSave}
          />
        )}

        {activeTab === 'settings' && (
          <SettingsView
            settings={settings}
            onToggleAutoTrim={() => setSettings((s) => ({ ...s, autoTrim: !s.autoTrim }))}
            onFadeDurationChange={(sec) =>
              setSettings((s) => ({ ...s, fadeDuration: Math.max(0.15, Math.min(2, sec)) }))
            }
            onTempoChange={(tempo) =>
              setSettings((s) => ({ ...s, tempo: Math.max(80, Math.min(120, tempo)) }))
            }
            onRestoreDemoPack={() => void handleRestoreDemoPack()}
          />
        )}
      </main>

      {/* Mobile Fixed Bottom Thumb-Zone Tab Bar (56px height -> Total sticky = 108px < 15% of 844px) */}
      <nav
        aria-label="Thanh điều hướng di động"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-[56px] pb-safe bg-white/95 backdrop-blur-md border-t border-[#d6d6d8] grid grid-cols-5 items-center"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              aria-current={active ? 'page' : undefined}
              className={`h-full flex flex-col items-center justify-center gap-0.5 transition-colors ${
                active ? 'text-[#090909] font-bold' : 'text-[#6c6c6c] font-medium'
              }`}
            >
              <Icon className="w-[20px] h-[20px]" />
              <span className="text-[10px] leading-none whitespace-nowrap">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Offline Status & Transient Toast */}
      <OfflineIndicator />

      {toast && (
        <div
          role="status"
          className="fixed bottom-18 lg:bottom-6 right-4 z-50 rounded-xl bg-[#090909] text-white px-4 py-2.5 text-xs font-semibold shadow-lg"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
