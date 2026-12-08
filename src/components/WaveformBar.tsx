import React, { useEffect, useRef } from 'react';
import type { TrackAnalysis } from '../types/dj';

interface WaveformBarProps {
  peaks: number[];
  duration: number;
  currentTime: number;
  analysis?: TrackAnalysis;
  autoTrim: boolean;
  onSeek: (seconds: number) => void;
  height?: number;
}

export const WaveformBar: React.FC<WaveformBarProps> = ({
  peaks,
  duration,
  currentTime,
  analysis,
  autoTrim,
  onSeek,
  height = 54,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const draggingRef = useRef(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(120, Math.round(rect.width));
    const h = height;
    canvas.width = w * dpr;
    canvas.height = h * dpr;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(dpr, dpr);

    ctx.fillStyle = '#f6f6f7';
    ctx.fillRect(0, 0, w, h);

    const safeDur = Math.max(0.01, duration);
    const progressRatio = Math.max(0, Math.min(1, currentTime / safeDur));

    // Shade trimmed silence regions when Auto Trim is enabled
    if (autoTrim && analysis) {
      ctx.fillStyle = 'rgba(220, 38, 38, 0.08)';
      if (analysis.audibleStart > 0.05) {
        ctx.fillRect(0, 0, (analysis.audibleStart / safeDur) * w, h);
      }
      if (analysis.audibleEnd > 0 && analysis.audibleEnd < safeDur - 0.05) {
        const startX = (analysis.audibleEnd / safeDur) * w;
        ctx.fillRect(startX, 0, w - startX, h);
      }
      for (const [gStart, gEnd] of analysis.silences) {
        const x1 = (gStart / safeDur) * w;
        const x2 = (gEnd / safeDur) * w;
        ctx.fillRect(x1, 0, Math.max(2, x2 - x1), h);
      }
    }

    // Center hairline
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.08)';
    ctx.beginPath();
    ctx.moveTo(0, h / 2);
    ctx.lineTo(w, h / 2);
    ctx.stroke();

    const barCount = Math.min(peaks.length || 80, Math.floor(w / 3));
    const step = w / Math.max(1, barCount);
    const midY = h / 2;

    for (let i = 0; i < barCount; i += 1) {
      const srcIdx = Math.floor((i / Math.max(1, barCount)) * peaks.length);
      const peak = peaks.length ? peaks[srcIdx] ?? 0.1 : 0.12;
      const barH = Math.max(3, peak * (h - 10));
      const x = i * step;
      const ratio = i / Math.max(1, barCount);
      ctx.fillStyle = ratio <= progressRatio ? '#090909' : '#b7b7bc';
      ctx.fillRect(x, midY - barH / 2, Math.max(1.5, step - 1.2), barH);
    }

    // Playhead cursor
    const playX = progressRatio * w;
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(Math.max(0, Math.min(w - 2, playX - 1)), 0, 2, h);
  }, [peaks, duration, currentTime, analysis, autoTrim, height]);

  const seekFromClientX = (clientX: number) => {
    const canvas = canvasRef.current;
    if (!canvas || duration <= 0) return;
    const rect = canvas.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    onSeek(ratio * duration);
  };

  return (
    <canvas
      ref={canvasRef}
      data-testid="waveform-canvas"
      style={{ height }}
      className="w-full block rounded-lg border border-[#dbdbdb] cursor-pointer touch-none"
      onPointerDown={(e) => {
        draggingRef.current = true;
        e.currentTarget.setPointerCapture(e.pointerId);
        seekFromClientX(e.clientX);
      }}
      onPointerMove={(e) => {
        if (draggingRef.current) seekFromClientX(e.clientX);
      }}
      onPointerUp={(e) => {
        if (draggingRef.current) {
          draggingRef.current = false;
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      }}
    />
  );
};
