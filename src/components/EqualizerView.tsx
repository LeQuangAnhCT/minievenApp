import React, { useEffect, useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import type { EqBand, EqFilterType } from '../types/dj';
import { DEFAULT_EQ_BANDS } from '../audio/audioControlLogic';

interface EqualizerViewProps {
  bands: EqBand[];
  eqEnabled: boolean;
  toneBoost: boolean;
  readSpectrum: () => Uint8Array;
  isPlaying: boolean;
  onToggleEq: () => void;
  onToggleTone: () => void;
  onUpdateBand: (bandIndex: number, patch: Partial<EqBand>) => void;
  onResetFlat: () => void;
}

const MIN_FREQ = 20;
const MAX_FREQ = 20000;
const MIN_GAIN = -12;
const MAX_GAIN = 12;

function freqToX(freq: number, width: number): number {
  const minLog = Math.log10(MIN_FREQ);
  const maxLog = Math.log10(MAX_FREQ);
  const ratio = (Math.log10(Math.max(MIN_FREQ, Math.min(MAX_FREQ, freq))) - minLog) / (maxLog - minLog);
  return ratio * width;
}

function xToFreq(x: number, width: number): number {
  const minLog = Math.log10(MIN_FREQ);
  const maxLog = Math.log10(MAX_FREQ);
  const ratio = Math.max(0, Math.min(1, x / Math.max(1, width)));
  return Math.round(Math.pow(10, minLog + ratio * (maxLog - minLog)));
}

function gainToY(gain: number, height: number): number {
  const clamped = Math.max(MIN_GAIN, Math.min(MAX_GAIN, gain));
  return ((MAX_GAIN - clamped) / (MAX_GAIN - MIN_GAIN)) * height;
}

function yToGain(y: number, height: number): number {
  const ratio = Math.max(0, Math.min(1, y / Math.max(1, height)));
  return Number((MAX_GAIN - ratio * (MAX_GAIN - MIN_GAIN)).toFixed(1));
}

function approximateBandResponseDb(band: EqBand, freq: number): number {
  const octaves = Math.log2(freq / Math.max(20, band.frequency));
  if (band.type === 'peaking') {
    const width = Math.max(0.25, 1.4 / Math.max(0.1, band.q));
    return band.gain * Math.exp(-(octaves * octaves) / (2 * width * width));
  }
  if (band.type === 'lowshelf') {
    return band.gain / (1 + Math.exp(octaves * 2.4));
  }
  if (band.type === 'highshelf') {
    return band.gain / (1 + Math.exp(-octaves * 2.4));
  }
  if (band.type === 'highpass') {
    return octaves < 0 ? Math.max(-14, octaves * 12) : 0;
  }
  if (band.type === 'lowpass') {
    return octaves > 0 ? Math.max(-14, -octaves * 12) : 0;
  }
  return 0;
}

export const EqualizerView: React.FC<EqualizerViewProps> = ({
  bands,
  eqEnabled,
  toneBoost,
  readSpectrum,
  isPlaying,
  onToggleEq,
  onToggleTone,
  onUpdateBand,
  onResetFlat,
}) => {
  const [selectedBandIdx, setSelectedBandIdx] = useState(0);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const dragBandRef = useRef<number | null>(null);

  const selectedBand = bands[selectedBandIdx] ?? DEFAULT_EQ_BANDS[0];
  const isPassFilter = selectedBand.type === 'highpass' || selectedBand.type === 'lowpass';
  const isShelfFilter = selectedBand.type === 'lowshelf' || selectedBand.type === 'highshelf';

  useEffect(() => {
    let frame = 0;

    const draw = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(260, Math.round(rect.width));
      const h = 220;
      if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
        canvas.width = w * dpr;
        canvas.height = h * dpr;
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.save();
      ctx.scale(dpr, dpr);

      // Background
      ctx.fillStyle = '#141416';
      ctx.fillRect(0, 0, w, h);

      // Frequency grid lines
      const gridFreqs = [50, 100, 250, 500, 1000, 2000, 4000, 10000];
      ctx.strokeStyle = 'rgba(255,255,255,0.08)';
      ctx.lineWidth = 1;
      for (const f of gridFreqs) {
        const x = freqToX(f, w);
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, h);
        ctx.stroke();
      }
      // Gain grid lines
      for (const db of [-12, -6, 0, 6, 12]) {
        const y = gainToY(db, h);
        ctx.strokeStyle = db === 0 ? 'rgba(255,255,255,0.28)' : 'rgba(255,255,255,0.08)';
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(w, y);
        ctx.stroke();
      }

      // Live FFT spectrum bars
      if (isPlaying) {
        const spec = readSpectrum();
        const barCount = 48;
        ctx.fillStyle = 'rgba(255,255,255,0.14)';
        for (let i = 0; i < barCount; i += 1) {
          const idx = Math.floor((i / barCount) * spec.length * 0.7);
          const mag = (spec[idx] ?? 0) / 255;
          const barH = mag * (h * 0.72);
          const x = (i / barCount) * w;
          ctx.fillRect(x, h - barH, Math.max(2, w / barCount - 2), barH);
        }
      }

      // EQ Frequency Response Curve
      ctx.beginPath();
      const samples = 140;
      for (let i = 0; i <= samples; i += 1) {
        const x = (i / samples) * w;
        const freq = xToFreq(x, w);
        let totalDb = 0;
        if (eqEnabled) {
          for (const b of bands) {
            totalDb += approximateBandResponseDb(b, freq);
          }
        }
        const y = gainToY(totalDb, h);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = eqEnabled ? '#ffffff' : 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // Band Control Points
      bands.forEach((b, idx) => {
        const x = freqToX(b.frequency, w);
        const y = gainToY(b.type === 'highpass' || b.type === 'lowpass' ? 0 : b.gain, h);
        const active = idx === selectedBandIdx;

        ctx.beginPath();
        ctx.arc(x, y, active ? 10 : 7, 0, Math.PI * 2);
        ctx.fillStyle = active ? '#dc2626' : '#f4f4f5';
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#090909';
        ctx.stroke();

        ctx.fillStyle = active ? '#ffffff' : '#090909';
        ctx.font = 'bold 10px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(idx + 1), x, y + 0.5);
      });

      ctx.restore();

      if (isPlaying) {
        frame = requestAnimationFrame(draw);
      }
    };

    draw();
    return () => {
      if (frame) cancelAnimationFrame(frame);
    };
  }, [bands, eqEnabled, selectedBandIdx, isPlaying, readSpectrum]);

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    // Select nearest band point
    let nearest = 0;
    let bestDist = Infinity;
    bands.forEach((b, idx) => {
      const bx = freqToX(b.frequency, rect.width);
      const by = gainToY(b.type === 'highpass' || b.type === 'lowpass' ? 0 : b.gain, rect.height);
      const d = Math.hypot(x - bx, y - by);
      if (d < bestDist) {
        bestDist = d;
        nearest = idx;
      }
    });
    setSelectedBandIdx(nearest);
    dragBandRef.current = nearest;
    e.currentTarget.setPointerCapture(e.pointerId);
    const band = bands[nearest];
    const nextFreq = xToFreq(x, rect.width);
    const nextGain = band.type === 'highpass' || band.type === 'lowpass' ? 0 : yToGain(y, rect.height);
    onUpdateBand(nearest, { frequency: nextFreq, gain: nextGain });
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (dragBandRef.current === null || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const idx = dragBandRef.current;
    const band = bands[idx];
    const nextFreq = xToFreq(x, rect.width);
    const nextGain = band.type === 'highpass' || band.type === 'lowpass' ? 0 : yToGain(y, rect.height);
    onUpdateBand(idx, { frequency: nextFreq, gain: nextGain });
  };

  const handleCanvasPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (dragBandRef.current !== null) {
      dragBandRef.current = null;
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  return (
    <section aria-label="Equalizer 5 băng tần" className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#090909]">
            Equalizer 5 băng tần
          </h1>
          <p className="text-xs sm:text-sm text-[#6c6c6c] mt-0.5">
            Chạm và kéo điểm 1–5 trực tiếp trên đồ thị tần số hoặc tinh chỉnh bên dưới
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onToggleEq}
            aria-pressed={eqEnabled}
            className={`min-h-[42px] px-3.5 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap ${
              eqEnabled
                ? 'bg-[#090909] text-white border-[#090909]'
                : 'bg-white text-[#52525b] border-[#cfcfcf]'
            }`}
          >
            EQ: {eqEnabled ? 'Đang bật' : 'Đã tắt'}
          </button>

          <button
            type="button"
            onClick={onToggleTone}
            aria-pressed={toneBoost}
            className={`min-h-[42px] px-3.5 rounded-xl text-xs font-semibold border transition-colors whitespace-nowrap ${
              toneBoost
                ? 'bg-[#090909] text-white border-[#090909]'
                : 'bg-white text-[#52525b] border-[#cfcfcf]'
            }`}
          >
            Tone nhẹ: {toneBoost ? 'Bật' : 'Tắt'}
          </button>

          <button
            type="button"
            onClick={onResetFlat}
            className="min-h-[42px] px-3.5 rounded-xl text-xs font-semibold border border-[#cfcfcf] bg-white text-[#090909] hover:bg-[#f4f4f5] flex items-center gap-1.5 whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Đưa về phẳng</span>
          </button>
        </div>
      </div>

      {/* Interactive EQ Curve Canvas */}
      <div className="rounded-2xl border border-[#cfcfcf] bg-white p-4 space-y-2">
        <canvas
          ref={canvasRef}
          data-testid="eq-canvas"
          style={{ height: 220 }}
          className="w-full block rounded-xl cursor-crosshair touch-none"
          onPointerDown={handleCanvasPointerDown}
          onPointerMove={handleCanvasPointerMove}
          onPointerUp={handleCanvasPointerUp}
        />
        <div className="flex justify-between font-mono text-[11px] tabular-nums text-[#6c6c6c] px-1">
          <span>20 Hz</span>
          <span>100 Hz</span>
          <span>1 kHz</span>
          <span>10 kHz</span>
          <span>20 kHz</span>
        </div>
      </div>

      {/* Band Selector Buttons */}
      <div className="grid grid-cols-5 gap-1.5">
        {bands.map((b, idx) => (
          <button
            key={b.id}
            type="button"
            onClick={() => setSelectedBandIdx(idx)}
            aria-pressed={selectedBandIdx === idx}
            className={`min-h-[54px] p-2 rounded-xl border text-center transition-colors ${
              selectedBandIdx === idx
                ? 'bg-[#090909] text-white border-[#090909]'
                : 'bg-white text-[#090909] border-[#cfcfcf] hover:bg-[#f4f4f5]'
            }`}
          >
            <span className="block text-[11px] font-bold">Band {idx + 1}</span>
            <span
              className={`block font-mono text-[10px] tabular-nums mt-0.5 ${
                selectedBandIdx === idx ? 'text-neutral-300' : 'text-[#6c6c6c]'
              }`}
            >
              {b.gain > 0 ? `+${b.gain}` : b.gain} dB
            </span>
          </button>
        ))}
      </div>

      {/* Selected Band Parameter Editor */}
      <div className="rounded-2xl border border-[#cfcfcf] bg-white p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <label className="block space-y-1.5">
          <span className="text-xs font-semibold text-[#52525b]">Loại bộ lọc</span>
          <select
            value={selectedBand.type}
            onChange={(e) => onUpdateBand(selectedBandIdx, { type: e.target.value as EqFilterType })}
            className="w-full min-h-[44px] px-3 rounded-xl border border-[#cfcfcf] bg-[#f4f4f5] text-sm font-medium text-[#090909]"
          >
            <option value="peaking">PEQ / Bell</option>
            <option value="lowshelf">Low Shelf</option>
            <option value="highshelf">High Shelf</option>
            {(selectedBandIdx === 0 || selectedBandIdx === 4) && (
              <>
                <option value="highpass">Low Cut</option>
                <option value="lowpass">High Cut</option>
              </>
            )}
          </select>
        </label>

        <label className="block space-y-1.5">
          <div className="flex justify-between text-xs font-semibold">
            <span className="text-[#52525b]">Tần số (Hz)</span>
            <span className="font-mono tabular-nums text-[#090909]">{selectedBand.frequency} Hz</span>
          </div>
          <input
            type="range"
            min={20}
            max={20000}
            step={10}
            value={selectedBand.frequency}
            onChange={(e) => onUpdateBand(selectedBandIdx, { frequency: Number(e.target.value) })}
            className="dj-slider w-full h-10"
          />
        </label>

        <label className="block space-y-1.5">
          <div className="flex justify-between text-xs font-semibold">
            <span className="text-[#52525b]">Mức (dB)</span>
            <span className="font-mono tabular-nums text-[#090909]">
              {selectedBand.gain > 0 ? `+${selectedBand.gain}` : selectedBand.gain} dB
            </span>
          </div>
          <input
            type="range"
            min={-12}
            max={12}
            step={0.5}
            disabled={isPassFilter}
            value={selectedBand.gain}
            onChange={(e) => onUpdateBand(selectedBandIdx, { gain: Number(e.target.value) })}
            aria-label="Mức tăng giảm dB"
            className="dj-slider w-full h-10"
          />
        </label>

        <label className="block space-y-1.5">
          <div className="flex justify-between text-xs font-semibold">
            <span className="text-[#52525b]">Độ rộng (Q)</span>
            <span className="font-mono tabular-nums text-[#090909]">{selectedBand.q.toFixed(1)}</span>
          </div>
          <input
            type="range"
            min={0.1}
            max={10}
            step={0.1}
            disabled={isShelfFilter}
            value={selectedBand.q}
            onChange={(e) => onUpdateBand(selectedBandIdx, { q: Number(e.target.value) })}
            className="dj-slider w-full h-10"
          />
        </label>
      </div>
    </section>
  );
};
