import React from 'react';
import { Minus, Plus, RotateCcw, Smartphone } from 'lucide-react';
import type { DjSettings } from '../types/dj';
import { PWAInstallButton } from './PWAInstallButton';

interface SettingsViewProps {
  settings: DjSettings;
  onToggleAutoTrim: () => void;
  onFadeDurationChange: (seconds: number) => void;
  onTempoChange: (tempo: number) => void;
  onRestoreDemoPack: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  onToggleAutoTrim,
  onFadeDurationChange,
  onTempoChange,
  onRestoreDemoPack,
}) => {
  return (
    <section aria-label="Cài đặt hệ thống" className="space-y-4">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#090909]">
          Cài đặt & Ứng dụng
        </h1>
        <p className="text-xs sm:text-sm text-[#6c6c6c] mt-0.5">
          Điều chỉnh xử lý âm thanh, chuyển bài và cài đặt lên điện thoại
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Audio Processing Card */}
        <article className="rounded-2xl border border-[#cfcfcf] bg-white p-4 space-y-5">
          <h2 className="text-sm font-bold text-[#090909]">Xử lý âm thanh</h2>

          {/* Auto Trim */}
          <div className="flex items-center justify-between gap-4 pb-4 border-b border-[#ececee]">
            <div>
              <h3 className="text-sm font-semibold text-[#090909]">Tự bỏ khoảng lặng</h3>
              <p className="text-xs text-[#6c6c6c] mt-0.5">
                Tự bỏ phần im lặng đầu, cuối bài và khoảng lặng giữa bài từ 2,5 giây trở lên.
              </p>
            </div>
            <button
              type="button"
              onClick={onToggleAutoTrim}
              aria-pressed={settings.autoTrim}
              className={`min-h-[42px] px-4 rounded-xl text-xs font-semibold shrink-0 transition-colors ${
                settings.autoTrim
                  ? 'bg-[#090909] text-white'
                  : 'bg-[#f4f4f5] text-[#52525b] border border-[#d6d6d8]'
              }`}
            >
              {settings.autoTrim ? 'Đang bật' : 'Đang tắt'}
            </button>
          </div>

          {/* Crossfade Duration */}
          <div className="space-y-2 pb-4 border-b border-[#ececee]">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-[#090909]">Thời gian chuyển bài (Crossfade)</h3>
                <p className="text-xs text-[#6c6c6c]">Áp dụng cho fade in, fade out và nút GO.</p>
              </div>
              <strong className="font-mono text-sm tabular-nums text-[#090909]">
                {settings.fadeDuration.toFixed(2)}s
              </strong>
            </div>
            <input
              type="range"
              min={150}
              max={2000}
              step={50}
              value={Math.round(settings.fadeDuration * 1000)}
              onChange={(e) => onFadeDurationChange(Number(e.target.value) / 1000)}
              aria-label="Thời gian chuyển bài"
              className="dj-slider w-full h-8"
            />
            <div className="flex justify-between font-mono text-[11px] text-[#6c6c6c]">
              <span>0.15 giây</span>
              <span>2.0 giây</span>
            </div>
          </div>

          {/* Tempo Control */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-[#090909]">Tốc độ phát (Tempo)</h3>
                <p className="text-xs text-[#6c6c6c]">Điều chỉnh từ 80% đến 120% tốc độ gốc.</p>
              </div>
              <strong className="font-mono text-sm tabular-nums text-[#090909]">
                {settings.tempo}%
              </strong>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onTempoChange(Math.max(80, settings.tempo - 1))}
                aria-label="Giảm tốc độ 1%"
                className="min-h-[42px] min-w-[42px] rounded-xl border border-[#cfcfcf] flex items-center justify-center hover:bg-[#f4f4f5]"
              >
                <Minus className="w-4 h-4" />
              </button>
              <input
                type="range"
                min={80}
                max={120}
                step={1}
                value={settings.tempo}
                onChange={(e) => onTempoChange(Number(e.target.value))}
                aria-label="Tốc độ phát Tempo"
                className="dj-slider flex-1 h-8"
              />
              <button
                type="button"
                onClick={() => onTempoChange(Math.min(120, settings.tempo + 1))}
                aria-label="Tăng tốc độ 1%"
                className="min-h-[42px] min-w-[42px] rounded-xl border border-[#cfcfcf] flex items-center justify-center hover:bg-[#f4f4f5]"
              >
                <Plus className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onTempoChange(100)}
                aria-label="Đưa tốc độ về 100%"
                className="min-h-[42px] px-3 rounded-xl border border-[#cfcfcf] text-xs font-semibold hover:bg-[#f4f4f5] flex items-center gap-1"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>100%</span>
              </button>
            </div>
          </div>
        </article>

        {/* Mobile Install, APK Info & Keyboard Shortcuts */}
        <div className="space-y-4">
          <article className="rounded-2xl border border-[#cfcfcf] bg-white p-4 space-y-3">
            <div className="flex items-center gap-2">
              <Smartphone className="w-4 h-4 text-[#090909]" />
              <h2 className="text-sm font-bold text-[#090909]">Cài đặt trên điện thoại & Android APK</h2>
            </div>
            <p className="text-xs text-[#6c6c6c] leading-relaxed">
              Cài trực tiếp phiên bản PWA để chạy toàn màn hình và lưu nhạc offline ngay trên điện thoại.
              Mã nguồn cũng đã tích hợp sẵn cấu hình <strong>Capacitor Android</strong> và workflow tự động build file <strong>.APK</strong> trên GitHub Actions.
            </p>
            <PWAInstallButton variant="full" />
            <a
              href="/MiniEventDJ-Mobile-source.zip"
              download="MiniEventDJ-Mobile-source.zip"
              className="w-full min-h-[44px] px-4 rounded-xl bg-[#090909] text-white text-xs font-semibold hover:bg-[#27272a] transition-colors flex items-center justify-center gap-2"
            >
              Tải gói mã nguồn (.zip) để đẩy GitHub & Build APK
            </a>
            <button
              type="button"
              onClick={onRestoreDemoPack}
              className="w-full min-h-[44px] px-4 rounded-xl border border-[#cfcfcf] bg-[#f6f6f7] text-xs font-semibold text-[#090909] hover:bg-[#ececee] transition-colors"
            >
              Khôi phục 6 bài nhạc mẫu sự kiện
            </button>
          </article>

          <article className="rounded-2xl border border-[#cfcfcf] bg-white p-4 space-y-2.5">
            <h2 className="text-sm font-bold text-[#090909]">Phím tắt nhanh (khi dùng máy tính / bàn phím rời)</h2>
            <div className="divide-y divide-[#ececee] text-xs">
              {[
                ['Phát / Tạm dừng', 'SPACE'],
                ['Chuyển bài kế tiếp (GO)', 'N'],
                ['Về đầu bài đang phát', 'R'],
                ['Bật / Tắt lặp lại bài', 'L'],
              ].map(([label, key]) => (
                <div key={key} className="py-2 flex items-center justify-between">
                  <span className="text-[#52525b]">{label}</span>
                  <kbd className="font-mono font-semibold text-[#090909] px-2 py-0.5 rounded bg-[#f4f4f5] border border-[#dbdbdb]">
                    {key}
                  </kbd>
                </div>
              ))}
            </div>
          </article>
        </div>
      </div>
    </section>
  );
};
