import React, { useState } from 'react';
import { Download, Smartphone, WifiOff } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC<{ variant?: 'compact' | 'full' }> = ({
  variant = 'full',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    if (variant === 'compact') return null;
    return (
      <div className="rounded-xl border border-[#dbdbdb] bg-[#f6f6f7] p-3 text-xs text-[#3f3f46]">
        Ứng dụng đang chạy ở chế độ cài đặt độc lập (Standalone) trên thiết bị.
      </div>
    );
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className={`rounded-xl bg-[#090909] text-white font-semibold text-xs flex items-center justify-center gap-2 hover:bg-[#27272a] transition-colors whitespace-nowrap ${
          variant === 'compact' ? 'min-h-[40px] px-3.5' : 'min-h-[46px] px-4 w-full'
        }`}
      >
        <Download className="w-4 h-4" />
        <span>Cài ra màn hình chính</span>
      </button>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setShowGuide(true)}
        className={`rounded-xl border border-[#cfcfcf] bg-white text-[#090909] font-semibold text-xs flex items-center justify-center gap-2 hover:bg-[#f4f4f5] transition-colors whitespace-nowrap ${
          variant === 'compact' ? 'min-h-[40px] px-3' : 'min-h-[46px] px-4 w-full'
        }`}
      >
        <Smartphone className="w-4 h-4" />
        <span>{isIOS ? 'Hướng dẫn cài trên iPhone' : 'Cài đặt ứng dụng (PWA)'}</span>
      </button>

      {showGuide && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-guide-title"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-xs p-4"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-white border border-[#cfcfcf] p-5 space-y-3 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 id="pwa-guide-title" className="text-base font-bold text-[#090909]">
              Cài MiniEventDJ lên điện thoại
            </h3>
            {isIOS ? (
              <ol className="text-sm text-[#3f3f46] space-y-2 list-decimal pl-5">
                <li>Chạm nút <strong>Chia sẻ (Share)</strong> ở thanh dưới của Safari.</li>
                <li>Cuộn xuống và chọn <strong>Thêm vào Màn hình chính</strong>.</li>
                <li>Nhấn <strong>Thêm</strong> để mở toàn màn hình và dùng offline.</li>
              </ol>
            ) : (
              <ol className="text-sm text-[#3f3f46] space-y-2 list-decimal pl-5">
                <li>Mở trình duyệt Chrome trên Android hoặc Edge/Chrome trên máy tính.</li>
                <li>Chạm biểu tượng <strong>Menu (⋮)</strong> và chọn <strong>Cài đặt ứng dụng</strong>.</li>
                <li>Hoặc dùng file <strong>APK Android</strong> từ GitHub Actions trong repo.</li>
              </ol>
            )}
            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full min-h-[44px] rounded-xl bg-[#090909] text-white text-xs font-semibold"
            >
              Đã hiểu
            </button>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-18 left-4 z-40 flex items-center gap-2 rounded-xl bg-[#090909] px-3.5 py-2 text-xs font-medium text-white shadow-lg"
    >
      <WifiOff className="w-3.5 h-3.5 text-[#ef4444]" />
      <span>Chế độ Offline — Đang phát từ kho nhạc cục bộ</span>
    </div>
  );
};
