import React, { useMemo } from 'react';
import {
  Headphones,
  Pause,
  Play,
  RotateCcw,
  Scissors,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { DjSettings, MeterLevels, PlaybackState, TrackItem } from '../types/dj';
import { formatTime } from '../audio/audioControlLogic';
import { StereoVuMeter } from './StereoVuMeter';
import { WaveformBar } from './WaveformBar';
import { EventChannelCard } from './EventChannelCard';

interface EventBoardViewProps {
  queueTracks: TrackItem[];
  activeTrack: TrackItem | null;
  nextTrack: TrackItem | null;
  previewTrack: TrackItem | null;
  previewPlaying: boolean;
  fadingOutTrackId: string | null;
  playbackState: PlaybackState;
  currentTime: number;
  duration: number;
  meterLevels: MeterLevels;
  settings: DjSettings;
  bankIndex: number;
  onBankChange: (bank: number) => void;
  onGoNext: () => void;
  onPlayToggle: (track: TrackItem) => void;
  onActivePlayToggle: () => void;
  onRewind: (track: TrackItem) => void;
  onSeekActive: (seconds: number) => void;
  onSeekOrCue: (track: TrackItem, percent: number) => void;
  onPreview: (track: TrackItem) => void;
  onVolumeChange: (trackId: string, volume: number) => void;
  onToggleTrackMute: (trackId: string) => void;
  onToggleRepeat: (trackId: string) => void;
  onToggleFade: (trackId: string, kind: 'in' | 'out') => void;
  onRemoveFromQueue: (trackId: string) => void;
  onMoveChannel: (fromIndex: number, delta: -1 | 1) => void;
  onAddMusicToSlot: (slotIndex: number) => void;
  onMasterVolumeChange: (value: number) => void;
  onToggleMasterMute: () => void;
  onToggleAutoTrim: () => void;
}

export const EventBoardView: React.FC<EventBoardViewProps> = ({
  queueTracks,
  activeTrack,
  nextTrack,
  previewTrack,
  previewPlaying,
  fadingOutTrackId,
  playbackState,
  currentTime,
  duration,
  meterLevels,
  settings,
  bankIndex,
  onBankChange,
  onGoNext,
  onPlayToggle,
  onActivePlayToggle,
  onRewind,
  onSeekActive,
  onSeekOrCue,
  onPreview,
  onVolumeChange,
  onToggleTrackMute,
  onToggleRepeat,
  onToggleFade,
  onRemoveFromQueue,
  onMoveChannel,
  onAddMusicToSlot,
  onMasterVolumeChange,
  onToggleMasterMute,
  onToggleAutoTrim,
}) => {
  const bankCount = Math.max(2, Math.ceil((queueTracks.length + 1) / 16));
  const safeBank = Math.min(bankIndex, bankCount - 1);
  const startOffset = safeBank * 16;

  const slots = useMemo(() => {
    return Array.from({ length: 16 }, (_, i) => {
      const globalIndex = startOffset + i;
      return {
        channelNumber: globalIndex + 1,
        globalIndex,
        track: queueTracks[globalIndex] ?? null,
      };
    });
  }, [queueTracks, startOffset]);

  const displayTrack = activeTrack ?? queueTracks[0] ?? null;
  const effectiveDuration = duration > 0 ? duration : displayTrack?.duration ?? 0;

  return (
    <section aria-label="Bảng điều khiển sự kiện" className="space-y-4">
      {/* Bank Switcher + Quick Auto-Trim Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          role="tablist"
          aria-label="Nhóm kênh âm thanh"
          className="flex items-center gap-1 p-1 bg-[#e3e3e6] rounded-xl overflow-x-auto max-w-full"
        >
          {Array.from({ length: bankCount }, (_, idx) => {
            const from = idx * 16 + 1;
            const to = (idx + 1) * 16;
            const selected = idx === safeBank;
            return (
              <button
                key={idx}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => onBankChange(idx)}
                className={`min-h-[38px] px-3.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  selected
                    ? 'bg-[#090909] text-white shadow-xs'
                    : 'text-[#52525b] hover:text-[#090909]'
                }`}
              >
                Audio {from}–{to}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={onToggleAutoTrim}
          aria-pressed={settings.autoTrim}
          className={`min-h-[40px] px-3.5 rounded-xl border text-xs font-semibold flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors ${
            settings.autoTrim
              ? 'bg-[#090909] text-white border-[#090909]'
              : 'bg-white text-[#3f3f46] border-[#cfcfcf] hover:bg-[#f6f6f7]'
          }`}
        >
          <Scissors className="w-3.5 h-3.5" />
          <span>Bỏ khoảng lặng: {settings.autoTrim ? 'Bật' : 'Tắt'}</span>
        </button>
      </div>

      {/* Main Split: 16-Channel Grid + Master Stage Console */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_320px] xl:grid-cols-[minmax(0,1fr)_340px] gap-4 items-start">
        {/* Master Stage Console (Top on Mobile, Right Sticky on Desktop) */}
        <aside
          aria-label="Điều khiển tổng và Đang phát"
          className="order-1 lg:order-2 lg:sticky lg:top-20 space-y-3 min-w-0"
        >
          {/* Primary GO Cue Trigger */}
          <button
            type="button"
            onClick={onGoNext}
            disabled={!queueTracks.length || playbackState === 'loading'}
            data-testid="event-go-btn"
            className="w-full min-w-0 min-h-[68px] px-4 py-3 rounded-2xl bg-[#090909] text-white hover:bg-[#1f1f22] active:scale-[0.98] disabled:opacity-40 transition-all text-left flex items-center justify-between gap-3"
          >
            <div className="min-w-0 flex-1">
              <span className="block text-[11px] font-medium text-neutral-400 truncate">
                Bài kế tiếp · Crossfade {settings.fadeDuration.toFixed(2)}s
              </span>
              <span className="block text-sm font-semibold truncate mt-0.5">
                {nextTrack?.name ?? 'Chưa có bài trong hàng chờ'}
              </span>
            </div>
            <span className="font-mono text-lg font-extrabold tracking-tight px-3.5 py-1.5 rounded-xl bg-white text-[#090909] shrink-0">
              GO
            </span>
          </button>

          {/* Live Deck Card: Đang phát */}
          <div className="rounded-2xl border border-[#cfcfcf] bg-white p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0 flex-1">
                <div className="text-[11px] font-semibold text-[#6c6c6c]">
                  {playbackState === 'playing'
                    ? 'Đang phát'
                    : playbackState === 'paused'
                      ? 'Đang tạm dừng'
                      : playbackState === 'loading'
                        ? 'Đang tải âm thanh'
                        : 'Sẵn sàng phát'}
                </div>
                <h2
                  data-testid="now-playing-title"
                  className="text-base font-bold text-[#090909] truncate mt-0.5"
                >
                  {displayTrack?.name ?? 'Chưa chọn bài hát'}
                </h2>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  disabled={!activeTrack && !queueTracks.length}
                  onClick={onActivePlayToggle}
                  aria-label={playbackState === 'playing' ? 'Tạm dừng bài đang phát' : 'Phát nhạc'}
                  className="min-h-[44px] min-w-[44px] rounded-xl bg-[#090909] text-white flex items-center justify-center hover:bg-[#27272a] disabled:opacity-35 transition-colors"
                >
                  {playbackState === 'playing' ? (
                    <Pause className="w-4 h-4 fill-current" />
                  ) : (
                    <Play className="w-4 h-4 fill-current" />
                  )}
                </button>
                <button
                  type="button"
                  disabled={!activeTrack}
                  onClick={() => activeTrack && onRewind(activeTrack)}
                  aria-label="Về đầu bài đang phát"
                  className="min-h-[44px] min-w-[44px] rounded-xl border border-[#cfcfcf] text-[#090909] flex items-center justify-center hover:bg-[#efefef] disabled:opacity-35 transition-colors"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Waveform Scrub */}
            <WaveformBar
              peaks={displayTrack?.analysis?.peaks ?? []}
              duration={effectiveDuration}
              currentTime={activeTrack ? currentTime : 0}
              analysis={displayTrack?.analysis}
              autoTrim={settings.autoTrim}
              onSeek={onSeekActive}
              height={52}
            />

            <div className="flex items-center justify-between text-xs font-mono tabular-nums text-[#52525b]">
              <span>
                {formatTime(activeTrack ? currentTime : 0)} / {formatTime(effectiveDuration)}
              </span>
              <span>
                {displayTrack?.analysis?.bpm ? `${displayTrack.analysis.bpm} BPM` : '— BPM'} ·{' '}
                {settings.tempo}%
              </span>
            </div>

            {/* Stereo Output VU Meter (70% Red Warning Zone) */}
            <div className="pt-2 border-t border-[#e5e5e7]">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-[#090909]">Stereo Output</span>
                <span className="text-[11px] text-[#6c6c6c]">Cảnh báo đỏ từ 70%</span>
              </div>
              <StereoVuMeter left={meterLevels.left} right={meterLevels.right} orientation="horizontal" />
            </div>

            {/* Master Volume Fader */}
            <div className="pt-2 border-t border-[#e5e5e7] flex items-center gap-2.5">
              <button
                type="button"
                onClick={onToggleMasterMute}
                aria-label={settings.masterVolume === 0 ? 'Bật âm lượng tổng' : 'Tắt tiếng tổng'}
                className={`min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                  settings.masterVolume === 0
                    ? 'bg-[#dc2626] text-white'
                    : 'bg-[#f4f4f5] text-[#090909] hover:bg-[#e4e4e7]'
                }`}
              >
                {settings.masterVolume === 0 ? (
                  <VolumeX className="w-4 h-4" />
                ) : (
                  <Volume2 className="w-4 h-4" />
                )}
              </button>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="font-semibold text-[#090909]">Âm lượng tổng (Master)</span>
                  <span className="font-mono tabular-nums font-semibold text-[#090909]">
                    {settings.masterVolume}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={settings.masterVolume}
                  onChange={(e) => onMasterVolumeChange(Number(e.target.value))}
                  aria-label="Âm lượng tổng Master"
                  className="dj-slider w-full h-5"
                />
              </div>
            </div>
          </div>

          {/* CUE / Preview Box */}
          <div className="rounded-2xl border border-[#cfcfcf] bg-white p-3.5 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <span className="block text-[11px] font-semibold text-[#6c6c6c]">Nghe thử (CUE)</span>
              <span className="block text-xs font-semibold text-[#090909] truncate mt-0.5">
                {previewTrack?.name ?? 'Chạm biểu tượng tai nghe trên kênh'}
              </span>
            </div>
            <button
              type="button"
              disabled={!previewTrack}
              onClick={() => previewTrack && onPreview(previewTrack)}
              className={`min-h-[40px] px-3.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors disabled:opacity-40 ${
                previewPlaying
                  ? 'bg-[#dc2626] text-white'
                  : 'bg-[#f4f4f5] text-[#090909] hover:bg-[#090909] hover:text-white'
              }`}
            >
              <Headphones className="w-3.5 h-3.5" />
              <span>{previewPlaying ? 'Dừng thử' : 'Nghe thử'}</span>
            </button>
          </div>
        </aside>

        {/* 16-Channel Cue Grid */}
        <div className="order-2 lg:order-1">
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-2.5 sm:gap-3">
            {slots.map((slot) => (
              <EventChannelCard
                key={slot.channelNumber}
                channelNumber={slot.channelNumber}
                track={slot.track}
                isActive={Boolean(slot.track && activeTrack?.id === slot.track.id)}
                isPlaying={Boolean(
                  slot.track && activeTrack?.id === slot.track.id && playbackState === 'playing',
                )}
                isPreviewing={Boolean(
                  slot.track && previewPlaying && previewTrack?.id === slot.track.id,
                )}
                isFadingOut={Boolean(slot.track && fadingOutTrackId === slot.track.id)}
                currentTime={slot.track && activeTrack?.id === slot.track.id ? currentTime : 0}
                canMoveUp={slot.globalIndex > 0 && Boolean(slot.track)}
                canMoveDown={slot.globalIndex < queueTracks.length - 1 && Boolean(slot.track)}
                onPlayToggle={onPlayToggle}
                onRewind={onRewind}
                onPreview={onPreview}
                onVolumeChange={onVolumeChange}
                onToggleMute={onToggleTrackMute}
                onToggleRepeat={onToggleRepeat}
                onToggleFade={onToggleFade}
                onSeekOrCue={onSeekOrCue}
                onRemoveFromQueue={onRemoveFromQueue}
                onMoveChannel={(delta) => onMoveChannel(slot.globalIndex, delta)}
                onAddMusicToSlot={onAddMusicToSlot}
              />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
};
