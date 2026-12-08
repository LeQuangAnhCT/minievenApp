import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Heart,
  ListMusic,
  Play,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { LibrarySort, SortDirection, TrackItem } from '../types/dj';
import { formatTime } from '../audio/audioControlLogic';

interface LibraryQueueViewProps {
  library: TrackItem[];
  queueTracks: TrackItem[];
  activeTrackId: string | null;
  librarySort: LibrarySort;
  librarySortDirection: SortDirection;
  importing: boolean;
  onImportFiles: (files: FileList) => void;
  onSortChange: (sort: LibrarySort) => void;
  onTogglePin: (trackId: string) => void;
  onAddToQueue: (trackId: string) => void;
  onRemoveFromLibrary: (trackId: string) => void;
  onClearLibrary: () => void;
  onPlayTrack: (track: TrackItem) => void;
  onRemoveFromQueue: (trackId: string) => void;
  onMoveQueueItem: (index: number, delta: -1 | 1) => void;
  onQueueVolumeChange: (trackId: string, volume: number) => void;
  onClearQueue: () => void;
}

export const LibraryQueueView: React.FC<LibraryQueueViewProps> = ({
  library,
  queueTracks,
  activeTrackId,
  librarySort,
  librarySortDirection,
  importing,
  onImportFiles,
  onSortChange,
  onTogglePin,
  onAddToQueue,
  onRemoveFromLibrary,
  onClearLibrary,
  onPlayTrack,
  onRemoveFromQueue,
  onMoveQueueItem,
  onQueueVolumeChange,
  onClearQueue,
}) => {
  const [libQuery, setLibQuery] = useState('');
  const [queueQuery, setQueueQuery] = useState('');
  const [mobilePanel, setMobilePanel] = useState<'library' | 'queue'>('library');
  const [confirmClearLib, setConfirmClearLib] = useState(false);
  const [confirmClearQueue, setConfirmClearQueue] = useState(false);

  const queueSet = useMemo(() => new Set(queueTracks.map((t) => t.id)), [queueTracks]);

  const filteredLibrary = useMemo(() => {
    const q = libQuery.trim().toLowerCase();
    const list = q ? library.filter((t) => t.name.toLowerCase().includes(q)) : [...library];
    list.sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
      const dir = librarySortDirection === 'asc' ? 1 : -1;
      if (librarySort === 'duration') {
        return (a.duration - b.duration) * dir;
      }
      return (a.addedAt - b.addedAt) * dir;
    });
    return list;
  }, [library, libQuery, librarySort, librarySortDirection]);

  const filteredQueue = useMemo(() => {
    const q = queueQuery.trim().toLowerCase();
    return queueTracks
      .map((track, index) => ({ track, index }))
      .filter(({ track }) => (!q ? true : track.name.toLowerCase().includes(q)));
  }, [queueTracks, queueQuery]);

  return (
    <section aria-label="Thư viện và hàng chờ phát" className="space-y-4">
      {/* Page Heading + Import Action */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#090909]">
            Thư viện & Hàng chờ
          </h1>
          <p className="text-xs sm:text-sm text-[#6c6c6c] mt-0.5">
            {library.length} bài trong thư viện · {queueTracks.length} bài trong hàng chờ phát
          </p>
        </div>

        <label className="min-h-[44px] px-4 rounded-xl bg-[#090909] text-white text-xs font-semibold flex items-center gap-2 cursor-pointer hover:bg-[#27272a] active:scale-[0.98] transition-all whitespace-nowrap shrink-0">
          <Upload className="w-4 h-4" />
          <span>{importing ? 'Đang nhập nhạc...' : 'Thêm nhạc từ máy'}</span>
          <input
            type="file"
            accept="audio/*,.mp3,.wav,.m4a,.aac,.ogg,.flac"
            multiple
            disabled={importing}
            className="sr-only"
            onChange={(e) => {
              if (e.target.files && e.target.files.length > 0) {
                onImportFiles(e.target.files);
                e.target.value = '';
              }
            }}
          />
        </label>
      </div>

      {/* Mobile Sub-switcher: Library vs Queue */}
      <div className="grid grid-cols-2 gap-1 p-1 bg-[#e3e3e6] rounded-xl lg:hidden">
        <button
          type="button"
          onClick={() => setMobilePanel('library')}
          className={`min-h-[42px] rounded-lg text-xs font-semibold transition-colors ${
            mobilePanel === 'library' ? 'bg-white text-[#090909] shadow-xs' : 'text-[#52525b]'
          }`}
        >
          Thư viện ({library.length})
        </button>
        <button
          type="button"
          onClick={() => setMobilePanel('queue')}
          className={`min-h-[42px] rounded-lg text-xs font-semibold transition-colors ${
            mobilePanel === 'queue' ? 'bg-white text-[#090909] shadow-xs' : 'text-[#52525b]'
          }`}
        >
          Hàng chờ ({queueTracks.length})
        </button>
      </div>

      {/* 2-Column Split on Desktop, Tabbed on Mobile */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
        {/* Library Panel */}
        <article
          className={`rounded-2xl border border-[#cfcfcf] bg-white p-4 space-y-3 ${
            mobilePanel === 'queue' ? 'hidden lg:block' : 'block'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-[#090909]">Thư viện nhạc</h2>
              <p className="text-xs text-[#6c6c6c]">Lưu offline ngay trên thiết bị (IndexedDB)</p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onSortChange('date')}
                className={`h-9 px-2.5 rounded-lg border text-xs font-semibold whitespace-nowrap transition-colors ${
                  librarySort === 'date'
                    ? 'bg-[#090909] text-white border-[#090909]'
                    : 'bg-white text-[#52525b] border-[#d6d6d8] hover:bg-[#f4f4f5]'
                }`}
              >
                Ngày {librarySort === 'date' ? (librarySortDirection === 'asc' ? '↑' : '↓') : ''}
              </button>
              <button
                type="button"
                onClick={() => onSortChange('duration')}
                className={`h-9 px-2.5 rounded-lg border text-xs font-semibold whitespace-nowrap transition-colors ${
                  librarySort === 'duration'
                    ? 'bg-[#090909] text-white border-[#090909]'
                    : 'bg-white text-[#52525b] border-[#d6d6d8] hover:bg-[#f4f4f5]'
                }`}
              >
                Độ dài{' '}
                {librarySort === 'duration' ? (librarySortDirection === 'asc' ? '↑' : '↓') : ''}
              </button>
              {library.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    if (confirmClearLib) {
                      onClearLibrary();
                      setConfirmClearLib(false);
                    } else {
                      setConfirmClearLib(true);
                      setTimeout(() => setConfirmClearLib(false), 3500);
                    }
                  }}
                  className={`h-9 px-2.5 rounded-lg border text-xs font-semibold whitespace-nowrap transition-colors ${
                    confirmClearLib
                      ? 'bg-[#dc2626] text-white border-[#dc2626]'
                      : 'border-[#d6d6d8] text-[#6c6c6c] hover:text-[#dc2626]'
                  }`}
                >
                  {confirmClearLib ? 'Xác nhận xóa?' : 'Xóa hết'}
                </button>
              )}
            </div>
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-[#71717a] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={libQuery}
              onChange={(e) => setLibQuery(e.target.value)}
              placeholder="Tìm tên bài hát trong thư viện..."
              aria-label="Tìm tên bài hát trong thư viện"
              className="w-full min-h-[44px] pl-9 pr-3 rounded-xl bg-[#f4f4f5] border border-[#dbdbdb] text-sm text-[#090909] placeholder:text-[#71717a]"
            />
          </div>

          <div className="divide-y divide-[#ececee] max-h-[520px] overflow-y-auto">
            {filteredLibrary.length === 0 ? (
              <div className="py-10 text-center text-sm text-[#6c6c6c]">
                Chưa có bài hát phù hợp. Nhấn &ldquo;Thêm nhạc từ máy&rdquo; để nạp file âm thanh.
              </div>
            ) : (
              filteredLibrary.map((track, idx) => {
                const inQueue = queueSet.has(track.id);
                return (
                  <div
                    key={track.id}
                    className="py-2.5 flex items-center gap-2.5 hover:bg-[#fafafa] transition-colors"
                  >
                    <span className="w-6 font-mono text-xs tabular-nums text-[#71717a] shrink-0">
                      {String(idx + 1).padStart(2, '0')}
                    </span>

                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-semibold text-[#090909] truncate" title={track.name}>
                        {track.name}
                      </p>
                      <p className="text-xs text-[#6c6c6c] font-mono tabular-nums">
                        {formatTime(track.duration)}
                        {track.analysis?.bpm ? ` · ${track.analysis.bpm} BPM` : ''}
                        {track.isDemo ? ' · Mẫu sự kiện' : ''}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => onTogglePin(track.id)}
                      aria-label={track.pinned ? `Bỏ ghim ${track.name}` : `Ghim ${track.name}`}
                      aria-pressed={track.pinned}
                      className={`min-h-[40px] min-w-[40px] rounded-lg flex items-center justify-center transition-colors ${
                        track.pinned
                          ? 'text-[#dc2626] bg-red-50'
                          : 'text-[#71717a] hover:bg-[#f4f4f5]'
                      }`}
                    >
                      <Heart className={`w-4 h-4 ${track.pinned ? 'fill-current' : ''}`} />
                    </button>

                    <button
                      type="button"
                      onClick={() => onAddToQueue(track.id)}
                      disabled={inQueue}
                      aria-label={`Thêm ${track.name} vào hàng chờ`}
                      className={`min-h-[40px] px-3 rounded-lg text-xs font-semibold flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors ${
                        inQueue
                          ? 'bg-[#f4f4f5] text-[#71717a] cursor-default'
                          : 'bg-[#090909] text-white hover:bg-[#27272a]'
                      }`}
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{inQueue ? 'Đã thêm' : 'Hàng chờ'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onRemoveFromLibrary(track.id)}
                      aria-label={`Xóa ${track.name} khỏi thư viện`}
                      className="min-h-[40px] min-w-[40px] rounded-lg flex items-center justify-center text-[#71717a] hover:text-[#dc2626] hover:bg-red-50 transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </article>

        {/* Queue Panel */}
        <article
          className={`rounded-2xl border border-[#cfcfcf] bg-white p-4 space-y-3 ${
            mobilePanel === 'library' ? 'hidden lg:block' : 'block'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-[#090909]">Hàng chờ phát (Kênh sự kiện)</h2>
              <p className="text-xs text-[#6c6c6c]">
                Thứ tự bài tại đây tương ứng trực tiếp với Kênh 01, 02… trên bảng Sự kiện
              </p>
            </div>
            {queueTracks.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  if (confirmClearQueue) {
                    onClearQueue();
                    setConfirmClearQueue(false);
                  } else {
                    setConfirmClearQueue(true);
                    setTimeout(() => setConfirmClearQueue(false), 3500);
                  }
                }}
                className={`h-9 px-2.5 rounded-lg border text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  confirmClearQueue
                    ? 'bg-[#dc2626] text-white border-[#dc2626]'
                    : 'border-[#d6d6d8] text-[#6c6c6c] hover:text-[#dc2626]'
                }`}
              >
                {confirmClearQueue ? 'Xác nhận xóa?' : 'Xóa hàng chờ'}
              </button>
            )}
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-[#71717a] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={queueQuery}
              onChange={(e) => setQueueQuery(e.target.value)}
              placeholder="Tìm trong hàng chờ..."
              aria-label="Tìm trong hàng chờ"
              className="w-full min-h-[44px] pl-9 pr-3 rounded-xl bg-[#f4f4f5] border border-[#dbdbdb] text-sm text-[#090909] placeholder:text-[#71717a]"
            />
          </div>

          <div className="divide-y divide-[#ececee] max-h-[520px] overflow-y-auto">
            {filteredQueue.length === 0 ? (
              <div className="py-10 text-center text-sm text-[#6c6c6c] flex flex-col items-center gap-2">
                <ListMusic className="w-6 h-6 text-[#a1a1aa]" />
                <span>Hàng chờ chưa có bài hát nào.</span>
              </div>
            ) : (
              filteredQueue.map(({ track, index }) => {
                const isActive = activeTrackId === track.id;
                return (
                  <div
                    key={track.id}
                    className={`py-2.5 px-2 rounded-lg space-y-2 ${
                      isActive ? 'bg-[#f4f4f5]' : ''
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold tabular-nums text-[#090909] w-7 shrink-0">
                        {String(index + 1).padStart(2, '0')}
                      </span>

                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-semibold text-[#090909] truncate">
                          {track.name}
                        </p>
                        <p className="text-xs font-mono tabular-nums text-[#6c6c6c]">
                          {formatTime(track.duration)} · Âm lượng {track.volume}%
                        </p>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => onPlayTrack(track)}
                          aria-label={`Phát ${track.name}`}
                          className="min-h-[40px] min-w-[40px] rounded-lg bg-[#090909] text-white flex items-center justify-center hover:bg-[#27272a]"
                        >
                          <Play className="w-3.5 h-3.5 fill-current" />
                        </button>
                        <button
                          type="button"
                          disabled={index === 0}
                          onClick={() => onMoveQueueItem(index, -1)}
                          aria-label={`Di chuyển ${track.name} lên`}
                          className="min-h-[40px] min-w-[36px] rounded-lg border border-[#dbdbdb] flex items-center justify-center text-[#090909] disabled:opacity-30"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={index === queueTracks.length - 1}
                          onClick={() => onMoveQueueItem(index, 1)}
                          aria-label={`Di chuyển ${track.name} xuống`}
                          className="min-h-[40px] min-w-[36px] rounded-lg border border-[#dbdbdb] flex items-center justify-center text-[#090909] disabled:opacity-30"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onRemoveFromQueue(track.id)}
                          aria-label={`Xóa ${track.name} khỏi hàng chờ`}
                          className="min-h-[40px] min-w-[36px] rounded-lg flex items-center justify-center text-[#71717a] hover:text-[#dc2626] hover:bg-red-50"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 pl-7">
                      <span className="text-[11px] text-[#6c6c6c] shrink-0">Vol</span>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={track.volume}
                        onChange={(e) => onQueueVolumeChange(track.id, Number(e.target.value))}
                        aria-label={`Âm lượng riêng của ${track.name}`}
                        className="dj-slider flex-1 h-4"
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </article>
      </div>
    </section>
  );
};
