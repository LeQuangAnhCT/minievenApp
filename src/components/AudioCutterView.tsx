import React, { useEffect, useRef, useState } from 'react';
import { Download, Pause, Play, PlusCircle, Scissors } from 'lucide-react';
import type { TrackItem } from '../types/dj';
import { formatPreciseTime, formatTime } from '../audio/audioControlLogic';

interface AudioCutterViewProps {
  library: TrackItem[];
  getBlob: (trackId: string) => Blob | null;
  onTrimAndSaveToLibrary: (
    sourceTrack: TrackItem,
    startSec: number,
    endSec: number,
    outputName: string,
    downloadFile: boolean,
  ) => Promise<void>;
}

export const AudioCutterView: React.FC<AudioCutterViewProps> = ({
  library,
  getBlob,
  onTrimAndSaveToLibrary,
}) => {
  const formatCutName = (baseName: string) =>
    `${baseName.replace(/\s*\(Đã cắt\)+$/g, '').trim()} (Đã cắt)`;

  const [selectedId, setSelectedId] = useState<string>(library[0]?.id ?? '');
  const [startSec, setStartSec] = useState(0);
  const [endSec, setEndSec] = useState(library[0]?.duration ?? 0);
  const [outputName, setOutputName] = useState(
    library[0] ? formatCutName(library[0].name) : 'Doan-nhac-cat',
  );
  const [previewPlaying, setPreviewPlaying] = useState(false);
  const [previewPos, setPreviewPos] = useState(0);
  const [busy, setBusy] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const dragHandleRef = useRef<'start' | 'end' | null>(null);
  const previewAudioRef = useRef<HTMLAudioElement | null>(null);
  const previewUrlRef = useRef<string | null>(null);

  const selectedTrack = library.find((t) => t.id === selectedId) ?? library[0] ?? null;

  useEffect(() => {
    if (!selectedTrack) return;
    setSelectedId(selectedTrack.id);
    setStartSec(0);
    setEndSec(Number(selectedTrack.duration.toFixed(1)));
    setOutputName(formatCutName(selectedTrack.name));
    stopSelectionPreview();
  }, [selectedTrack?.id]);

  useEffect(() => {
    return () => {
      stopSelectionPreview();
    };
  }, []);

  const stopSelectionPreview = () => {
    if (previewAudioRef.current) {
      previewAudioRef.current.pause();
      previewAudioRef.current.src = '';
      previewAudioRef.current = null;
    }
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    setPreviewPlaying(false);
  };

  const toggleSelectionPreview = async () => {
    if (previewPlaying) {
      stopSelectionPreview();
      return;
    }
    if (!selectedTrack) return;
    const blob = getBlob(selectedTrack.id);
    if (!blob) return;

    const url = URL.createObjectURL(blob);
    previewUrlRef.current = url;
    const audio = new Audio(url);
    previewAudioRef.current = audio;

    audio.addEventListener(
      'loadedmetadata',
      () => {
        audio.currentTime = Math.max(0, startSec);
      },
      { once: true },
    );
    audio.addEventListener('timeupdate', () => {
      setPreviewPos(audio.currentTime);
      if (audio.currentTime >= endSec) {
        stopSelectionPreview();
      }
    });
    audio.addEventListener('ended', () => stopSelectionPreview());

    try {
      await audio.play();
      setPreviewPlaying(true);
    } catch {
      stopSelectionPreview();
    }
  };

  // Render A/B Waveform canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !selectedTrack) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(240, Math.round(rect.width));
    const h = 156;
    canvas.width = w * dpr;
    canvas.height = h * dpr;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(dpr, dpr);

    ctx.fillStyle = '#f6f6f7';
    ctx.fillRect(0, 0, w, h);

    const dur = Math.max(0.1, selectedTrack.duration);
    const aX = (startSec / dur) * w;
    const bX = (endSec / dur) * w;

    // Selected region highlight
    ctx.fillStyle = 'rgba(9, 9, 9, 0.08)';
    ctx.fillRect(aX, 0, Math.max(2, bX - aX), h);

    const peaks = selectedTrack.analysis?.peaks ?? [];
    const barCount = Math.min(peaks.length || 120, Math.floor(w / 3));
    const step = w / Math.max(1, barCount);
    const midY = h / 2;

    for (let i = 0; i < barCount; i += 1) {
      const srcIdx = Math.floor((i / Math.max(1, barCount)) * peaks.length);
      const val = peaks.length ? peaks[srcIdx] ?? 0.15 : 0.15;
      const barH = Math.max(4, val * (h - 24));
      const x = i * step;
      const inside = x >= aX && x <= bX;
      ctx.fillStyle = inside ? '#090909' : '#c7c7cc';
      ctx.fillRect(x, midY - barH / 2, Math.max(1.5, step - 1.2), barH);
    }

    // Preview playhead
    if (previewPlaying) {
      const pX = (previewPos / dur) * w;
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(pX - 1, 0, 2, h);
    }

    // A / B Handles
    const drawMarker = (x: number, label: string, color: string) => {
      const clampedX = Math.max(10, Math.min(w - 10, x));
      ctx.fillStyle = color;
      ctx.fillRect(x - 1.5, 0, 3, h);
      ctx.beginPath();
      ctx.roundRect(clampedX - 12, 6, 24, 20, 6);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 11px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, clampedX, 16.5);
    };

    drawMarker(aX, 'A', '#090909');
    drawMarker(bX, 'B', '#dc2626');
  }, [selectedTrack, startSec, endSec, previewPlaying, previewPos]);

  const updateMarkerFromClientX = (clientX: number, which: 'start' | 'end') => {
    const canvas = canvasRef.current;
    if (!canvas || !selectedTrack) return;
    const rect = canvas.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    const sec = Number((ratio * selectedTrack.duration).toFixed(1));
    if (which === 'start') {
      setStartSec(Math.max(0, Math.min(endSec - 0.5, sec)));
    } else {
      setEndSec(Math.min(selectedTrack.duration, Math.max(startSec + 0.5, sec)));
    }
  };

  const handleExport = async (downloadFile: boolean) => {
    if (!selectedTrack || endSec <= startSec + 0.2) return;
    setBusy(true);
    try {
      await onTrimAndSaveToLibrary(
        selectedTrack,
        startSec,
        endSec,
        outputName.trim() || `${selectedTrack.name} (Đã cắt)`,
        downloadFile,
      );
    } finally {
      setBusy(false);
    }
  };

  const selectionLen = Math.max(0, endSec - startSec);

  return (
    <section aria-label="Cắt nhạc theo mốc A và B" className="space-y-4">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#090909]">
          Cắt nhạc (Audio Trimmer)
        </h1>
        <p className="text-xs sm:text-sm text-[#6c6c6c] mt-0.5">
          Kéo mốc A / B trên sóng âm để chọn đoạn cần giữ, lưu thẳng vào thư viện hoặc tải file về máy
        </p>
      </div>

      {!selectedTrack ? (
        <div className="rounded-2xl border border-[#cfcfcf] bg-white p-8 text-center text-sm text-[#6c6c6c]">
          Chưa có bài nhạc nào trong thư viện để cắt. Hãy thêm nhạc từ tab Thư viện trước.
        </div>
      ) : (
        <div className="rounded-2xl border border-[#cfcfcf] bg-white p-4 space-y-4">
          {/* Source Track Selector */}
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-[#52525b]">Chọn bài hát nguồn</span>
            <select
              value={selectedTrack.id}
              onChange={(e) => setSelectedId(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-xl border border-[#cfcfcf] bg-[#f4f4f5] text-sm font-semibold text-[#090909]"
            >
              {library.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({formatTime(t.duration)})
                </option>
              ))}
            </select>
          </label>

          {/* Interactive Waveform Canvas */}
          <div className="space-y-2">
            <canvas
              ref={canvasRef}
              data-testid="cutter-waveform-canvas"
              style={{ height: 156 }}
              className="w-full block rounded-xl border border-[#dbdbdb] cursor-ew-resize touch-none"
              onPointerDown={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const x = e.clientX - rect.left;
                const aX = (startSec / Math.max(0.1, selectedTrack.duration)) * rect.width;
                const bX = (endSec / Math.max(0.1, selectedTrack.duration)) * rect.width;
                const which = Math.abs(x - aX) <= Math.abs(x - bX) ? 'start' : 'end';
                dragHandleRef.current = which;
                e.currentTarget.setPointerCapture(e.pointerId);
                updateMarkerFromClientX(e.clientX, which);
              }}
              onPointerMove={(e) => {
                if (dragHandleRef.current) {
                  updateMarkerFromClientX(e.clientX, dragHandleRef.current);
                }
              }}
              onPointerUp={(e) => {
                if (dragHandleRef.current) {
                  dragHandleRef.current = null;
                  e.currentTarget.releasePointerCapture(e.pointerId);
                }
              }}
            />
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums text-[#52525b]">
              <span>Mốc A: {formatPreciseTime(startSec)}</span>
              <span className="font-semibold text-[#090909]">
                Đoạn giữ: {formatPreciseTime(selectionLen)}
              </span>
              <span className="text-[#dc2626]">Mốc B: {formatPreciseTime(endSec)}</span>
            </div>
          </div>

          {/* Numeric Sliders for Precise Mobile Touch Control */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1">
              <div className="flex justify-between text-xs font-semibold">
                <span className="text-[#52525b]">Điểm bắt đầu (Mốc A)</span>
                <span className="font-mono tabular-nums">{formatPreciseTime(startSec)}</span>
              </div>
              <input
                type="range"
                min={0}
                max={Math.max(0, selectedTrack.duration - 0.5)}
                step={0.1}
                value={startSec}
                onChange={(e) => setStartSec(Math.min(endSec - 0.5, Number(e.target.value)))}
                className="dj-slider w-full h-8"
              />
            </label>

            <label className="block space-y-1">
              <div className="flex justify-between text-xs font-semibold">
                <span className="text-[#52525b]">Điểm kết thúc (Mốc B)</span>
                <span className="font-mono tabular-nums text-[#dc2626]">
                  {formatPreciseTime(endSec)}
                </span>
              </div>
              <input
                type="range"
                min={0.5}
                max={selectedTrack.duration}
                step={0.1}
                value={endSec}
                onChange={(e) => setEndSec(Math.max(startSec + 0.5, Number(e.target.value)))}
                className="dj-slider w-full h-8"
              />
            </label>
          </div>

          {/* Output Track Name */}
          <label className="block space-y-1.5">
            <span className="text-xs font-semibold text-[#52525b]">Tên bản cắt mới</span>
            <input
              type="text"
              value={outputName}
              onChange={(e) => setOutputName(e.target.value)}
              placeholder="Nhập tên đoạn nhạc..."
              className="w-full min-h-[44px] px-3 rounded-xl border border-[#cfcfcf] bg-[#f4f4f5] text-sm text-[#090909]"
            />
          </label>

          {/* Action Buttons */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
            <button
              type="button"
              onClick={toggleSelectionPreview}
              className="min-h-[48px] px-4 rounded-xl border border-[#cfcfcf] bg-white text-[#090909] text-xs font-semibold flex items-center justify-center gap-2 hover:bg-[#f4f4f5]"
            >
              {previewPlaying ? (
                <Pause className="w-4 h-4 fill-current" />
              ) : (
                <Play className="w-4 h-4 fill-current" />
              )}
              <span>{previewPlaying ? 'Dừng nghe đoạn cắt' : 'Nghe thử đoạn A → B'}</span>
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={() => handleExport(false)}
              className="min-h-[48px] px-4 rounded-xl bg-[#090909] text-white text-xs font-semibold flex items-center justify-center gap-2 hover:bg-[#27272a] disabled:opacity-45"
            >
              <PlusCircle className="w-4 h-4" />
              <span>{busy ? 'Đang xử lý...' : 'Lưu vào Thư viện'}</span>
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={() => handleExport(true)}
              className="min-h-[48px] px-4 rounded-xl bg-[#dc2626] text-white text-xs font-semibold flex items-center justify-center gap-2 hover:bg-[#b91c1c] disabled:opacity-45"
            >
              {busy ? <Scissors className="w-4 h-4" /> : <Download className="w-4 h-4" />}
              <span>Xuất & Tải file WAV</span>
            </button>
          </div>
        </div>
      )}
    </section>
  );
};
