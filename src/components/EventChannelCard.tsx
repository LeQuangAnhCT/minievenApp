import React from 'react';
import {
  ArrowDown,
  ArrowUp,
  Headphones,
  Pause,
  Play,
  Plus,
  Repeat,
  RotateCcw,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type { TrackItem } from '../types/dj';
import { formatTime } from '../audio/audioControlLogic';

interface EventChannelCardProps {
  channelNumber: number;
  track: TrackItem | null;
  isActive: boolean;
  isPlaying: boolean;
  isPreviewing: boolean;
  isFadingOut: boolean;
  currentTime: number;
  canMoveUp: boolean;
  canMoveDown: boolean;
  onPlayToggle: (track: TrackItem) => void;
  onRewind: (track: TrackItem) => void;
  onPreview: (track: TrackItem) => void;
  onVolumeChange: (trackId: string, volume: number) => void;
  onToggleMute: (trackId: string) => void;
  onToggleRepeat: (trackId: string) => void;
  onToggleFade: (trackId: string, kind: 'in' | 'out') => void;
  onSeekOrCue: (track: TrackItem, percent: number) => void;
  onRemoveFromQueue: (trackId: string) => void;
  onMoveChannel: (delta: -1 | 1) => void;
  onAddMusicToSlot: (slotIndex: number) => void;
}

export const EventChannelCard: React.FC<EventChannelCardProps> = ({
  channelNumber,
  track,
  isActive,
  isPlaying,
  isPreviewing,
  isFadingOut,
  currentTime,
  canMoveUp,
  canMoveDown,
  onPlayToggle,
  onRewind,
  onPreview,
  onVolumeChange,
  onToggleMute,
  onToggleRepeat,
  onToggleFade,
  onSeekOrCue,
  onRemoveFromQueue,
  onMoveChannel,
  onAddMusicToSlot,
}) => {
  const numLabel = String(channelNumber).padStart(2, '0');

  if (!track) {
    return (
      <article className="flex flex-col justify-between rounded-xl border border-dashed border-[#cfcfcf] bg-[#f7f7f8] p-3 min-h-[156px]">
        <div className="flex items-center justify-between">
          <span className="font-mono text-xs font-semibold tabular-nums text-[#6c6c6c]">
            Kênh {numLabel}
          </span>
          <span className="text-[11px] text-[#8f8f8f]">Trống</span>
        </div>
        <button
          type="button"
          onClick={() => onAddMusicToSlot(channelNumber - 1)}
          aria-label={`Thêm nhạc vào Kênh ${channelNumber}`}
          className="mt-3 flex flex-col items-center justify-center gap-1.5 min-h-[76px] rounded-lg border border-[#dbdbdb] bg-white text-[#3f3f46] hover:bg-[#090909] hover:text-white active:scale-[0.98] transition-all"
        >
          <Plus className="w-5 h-5" />
          <span className="text-xs font-semibold">Thêm nhạc</span>
        </button>
      </article>
    );
  }

  const elapsed = isActive ? currentTime : track.manualCue ? track.cuePosition : 0;
  const remaining = Math.max(0, track.duration - elapsed);
  const progressPct = track.duration > 0 ? Math.min(100, (elapsed / track.duration) * 100) : 0;

  return (
    <article
      data-testid={`channel-card-${channelNumber}`}
      className={`min-w-0 overflow-hidden flex flex-col justify-between gap-2 rounded-xl border p-2.5 sm:p-3 transition-colors ${
        isPlaying
          ? 'bg-[#0c0c0c] text-white border-[#0c0c0c] shadow-sm'
          : isActive
            ? 'bg-white text-[#090909] border-[#090909]'
            : isFadingOut
              ? 'bg-[#fef2f2] text-[#090909] border-[#fca5a5]'
              : 'bg-white text-[#090909] border-[#d6d6d8]'
      }`}
    >
      {/* Channel Header Row */}
      <div className="flex items-center justify-between gap-1">
        <div className="flex items-center gap-1.5 min-w-0">
          <span
            className={`font-mono text-xs font-bold tabular-nums shrink-0 ${
              isPlaying ? 'text-white' : 'text-[#090909]'
            }`}
          >
            CH {numLabel}
          </span>
          {(isPlaying || isActive || isFadingOut) && (
            <span
              className={`text-[10px] font-semibold truncate ${
                isPlaying ? 'text-red-400' : isFadingOut ? 'text-[#dc2626]' : 'text-[#52525b]'
              }`}
            >
              {isPlaying ? 'LIVE' : isFadingOut ? 'FADE' : 'PAUSE'}
            </span>
          )}
        </div>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            disabled={!canMoveUp}
            onClick={() => onMoveChannel(-1)}
            aria-label={`Đưa Kênh ${channelNumber} lên trước`}
            className={`w-6 h-6 sm:w-7 sm:h-7 flex items-center justify-center rounded-md transition-colors disabled:opacity-25 ${
              isPlaying ? 'hover:bg-white/15 text-neutral-300' : 'hover:bg-[#efefef] text-[#52525b]'
            }`}
          >
            <ArrowUp className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            disabled={!canMoveDown}
            onClick={() => onMoveChannel(1)}
            aria-label={`Đưa Kênh ${channelNumber} xuống sau`}
            className={`w-6 h-6 sm:w-7 sm:h-7 flex items-center justify-center rounded-md transition-colors disabled:opacity-25 ${
              isPlaying ? 'hover:bg-white/15 text-neutral-300' : 'hover:bg-[#efefef] text-[#52525b]'
            }`}
          >
            <ArrowDown className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onRemoveFromQueue(track.id)}
            aria-label={`Xóa ${track.name} khỏi hàng chờ`}
            className={`w-6 h-6 sm:w-7 sm:h-7 flex items-center justify-center rounded-md transition-colors ${
              isPlaying
                ? 'hover:bg-red-500/30 text-neutral-300 hover:text-white'
                : 'hover:bg-red-50 text-[#71717a] hover:text-[#dc2626]'
            }`}
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Track Name + Timecodes */}
      <div className="min-w-0">
        <h3
          title={track.name}
          className={`text-[13px] font-semibold leading-snug line-clamp-2 min-h-[2.25rem] ${
            isPlaying ? 'text-white' : 'text-[#090909]'
          }`}
        >
          {track.name}
        </h3>
        <div
          className={`mt-1 flex items-center justify-between font-mono text-[11px] tabular-nums ${
            isPlaying ? 'text-neutral-300' : 'text-[#6c6c6c]'
          }`}
        >
          <span>{formatTime(elapsed)}</span>
          <span>
            {isActive ? '−' : ''}
            {formatTime(remaining)}
          </span>
        </div>
      </div>

      {/* Seek / Manual Cue Bar */}
      <input
        type="range"
        min={0}
        max={100}
        step={0.5}
        value={progressPct}
        onChange={(e) => onSeekOrCue(track, Number(e.target.value))}
        aria-label={`Tua hoặc đặt điểm bắt đầu Kênh ${channelNumber}`}
        className="dj-slider w-full h-5"
      />

      {/* Primary Play / Rewind / Cue Buttons */}
      <div className="flex items-center gap-1 min-w-0">
        <button
          type="button"
          onClick={() => onPlayToggle(track)}
          aria-label={`${isPlaying ? 'Tạm dừng' : 'Phát'} Kênh ${channelNumber}: ${track.name}`}
          className={`flex-1 min-w-0 min-h-[44px] px-2 rounded-lg font-semibold text-xs flex items-center justify-center gap-1 transition-all active:scale-[0.98] whitespace-nowrap ${
            isPlaying
              ? 'bg-white text-[#090909] hover:bg-neutral-200'
              : 'bg-[#090909] text-white hover:bg-[#27272a]'
          }`}
        >
          {isPlaying ? <Pause className="w-3.5 h-3.5 fill-current shrink-0" /> : <Play className="w-3.5 h-3.5 fill-current shrink-0" />}
          <span className="truncate">{isPlaying ? 'Dừng' : isActive ? 'Tiếp' : 'Phát'}</span>
        </button>

        <button
          type="button"
          disabled={!isActive}
          onClick={() => onRewind(track)}
          aria-label={`Về đầu bài Kênh ${channelNumber}`}
          title="Về đầu bài"
          className={`min-h-[44px] w-9 sm:w-11 shrink-0 rounded-lg border flex items-center justify-center transition-colors disabled:opacity-35 ${
            isPlaying
              ? 'border-white/25 text-white hover:bg-white/15'
              : 'border-[#d6d6d8] text-[#090909] hover:bg-[#efefef]'
          }`}
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={() => onPreview(track)}
          aria-label={`Nghe thử Kênh ${channelNumber}`}
          aria-pressed={isPreviewing}
          title="Nghe thử Cue"
          className={`min-h-[44px] w-9 sm:w-11 shrink-0 rounded-lg border flex items-center justify-center transition-colors ${
            isPreviewing
              ? 'bg-[#dc2626] border-[#dc2626] text-white'
              : isPlaying
                ? 'border-white/25 text-white hover:bg-white/15'
                : 'border-[#d6d6d8] text-[#090909] hover:bg-[#efefef]'
          }`}
        >
          <Headphones className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Volume Fader */}
      <div className="flex items-center gap-1.5 min-w-0">
        <button
          type="button"
          onClick={() => onToggleMute(track.id)}
          aria-label={`${track.volume === 0 ? 'Bật tiếng' : 'Tắt tiếng'} Kênh ${channelNumber}`}
          className={`w-7 h-7 sm:w-8 sm:h-8 rounded-md flex items-center justify-center shrink-0 transition-colors ${
            track.volume === 0
              ? 'bg-[#dc2626] text-white'
              : isPlaying
                ? 'bg-white/10 text-white'
                : 'bg-[#f4f4f5] text-[#090909]'
          }`}
        >
          {track.volume === 0 ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
        </button>
        <input
          type="range"
          min={0}
          max={100}
          step={1}
          value={track.volume}
          onChange={(e) => onVolumeChange(track.id, Number(e.target.value))}
          aria-label={`Âm lượng Kênh ${channelNumber}`}
          className="dj-slider flex-1 min-w-0 h-5"
        />
        <span
          className={`font-mono text-[10px] sm:text-[11px] tabular-nums w-7 text-right shrink-0 ${
            isPlaying ? 'text-neutral-300' : 'text-[#52525b]'
          }`}
        >
          {track.volume}%
        </span>
      </div>

      {/* Channel Flags: Loop / Fade In / Fade Out */}
      <div className="grid grid-cols-3 gap-1 pt-0.5">
        <button
          type="button"
          onClick={() => onToggleRepeat(track.id)}
          aria-pressed={track.repeat}
          className={`h-8 rounded-md text-[10px] sm:text-[11px] font-semibold flex items-center justify-center gap-0.5 border transition-colors whitespace-nowrap ${
            track.repeat
              ? isPlaying
                ? 'bg-white text-[#090909] border-white'
                : 'bg-[#090909] text-white border-[#090909]'
              : isPlaying
                ? 'border-white/20 text-neutral-300 hover:bg-white/10'
                : 'border-[#e4e4e7] text-[#52525b] hover:bg-[#f4f4f5]'
          }`}
        >
          <Repeat className="w-3 h-3 shrink-0" />
          <span>Lặp</span>
        </button>

        <button
          type="button"
          onClick={() => onToggleFade(track.id, 'in')}
          aria-pressed={track.fadeIn}
          className={`h-8 rounded-md text-[10px] sm:text-[11px] font-semibold flex items-center justify-center border transition-colors whitespace-nowrap ${
            track.fadeIn
              ? isPlaying
                ? 'bg-white text-[#090909] border-white'
                : 'bg-[#090909] text-white border-[#090909]'
              : isPlaying
                ? 'border-white/20 text-neutral-300 hover:bg-white/10'
                : 'border-[#e4e4e7] text-[#52525b] hover:bg-[#f4f4f5]'
          }`}
        >
          <span className="sm:hidden">F.In</span>
          <span className="hidden sm:inline">Fade In</span>
        </button>

        <button
          type="button"
          onClick={() => onToggleFade(track.id, 'out')}
          aria-pressed={track.fadeOut}
          className={`h-8 rounded-md text-[10px] sm:text-[11px] font-semibold flex items-center justify-center border transition-colors whitespace-nowrap ${
            track.fadeOut
              ? isPlaying
                ? 'bg-white text-[#090909] border-white'
                : 'bg-[#090909] text-white border-[#090909]'
              : isPlaying
                ? 'border-white/20 text-neutral-300 hover:bg-white/10'
                : 'border-[#e4e4e7] text-[#52525b] hover:bg-[#f4f4f5]'
          }`}
        >
          <span className="sm:hidden">F.Out</span>
          <span className="hidden sm:inline">Fade Out</span>
        </button>
      </div>
    </article>
  );
};
