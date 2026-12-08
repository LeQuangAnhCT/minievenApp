import React from 'react';
import { computeVuSegments } from '../audio/audioControlLogic';

interface StereoVuMeterProps {
  left: number;
  right: number;
  orientation?: 'horizontal' | 'vertical';
  showScale?: boolean;
}

const DB_MARKS = ['0', '-6', '-12', '-24', '-40', '-60'];

export const StereoVuMeter: React.FC<StereoVuMeterProps> = ({
  left,
  right,
  orientation = 'horizontal',
  showScale = true,
}) => {
  const leftSegs = computeVuSegments(left, 20, 0.7);
  const rightSegs = computeVuSegments(right, 20, 0.7);

  if (orientation === 'vertical') {
    const revL = [...leftSegs].reverse();
    const revR = [...rightSegs].reverse();
    return (
      <div
        className="flex items-stretch gap-2 select-none"
        aria-label="Đồng hồ âm lượng Stereo L và R"
        data-testid="stereo-vu-meter"
      >
        <div className="flex flex-col items-center gap-1">
          <div className="flex flex-col gap-[2px] h-40 w-3.5 bg-[#171718] p-[3px] rounded-md">
            {revL.map((seg) => (
              <span
                key={seg.index}
                className={`flex-1 w-full rounded-[1px] transition-colors duration-75 ${
                  seg.active
                    ? seg.isHotZone
                      ? 'bg-[#ef4444]'
                      : 'bg-[#f4f4f5]'
                    : seg.isHotZone
                      ? 'bg-[#4b1a1a]'
                      : 'bg-[#323236]'
                }`}
              />
            ))}
          </div>
          <span className="font-mono text-[10px] font-semibold text-[#6c6c6c]">L</span>
        </div>

        <div className="flex flex-col items-center gap-1">
          <div className="flex flex-col gap-[2px] h-40 w-3.5 bg-[#171718] p-[3px] rounded-md">
            {revR.map((seg) => (
              <span
                key={seg.index}
                className={`flex-1 w-full rounded-[1px] transition-colors duration-75 ${
                  seg.active
                    ? seg.isHotZone
                      ? 'bg-[#ef4444]'
                      : 'bg-[#f4f4f5]'
                    : seg.isHotZone
                      ? 'bg-[#4b1a1a]'
                      : 'bg-[#323236]'
                }`}
              />
            ))}
          </div>
          <span className="font-mono text-[10px] font-semibold text-[#6c6c6c]">R</span>
        </div>

        {showScale && (
          <div className="flex flex-col justify-between h-40 py-0.5 font-mono text-[9px] tabular-nums text-[#6c6c6c]">
            {DB_MARKS.map((mark) => (
              <span key={mark}>{mark}</span>
            ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      className="flex flex-col gap-1.5 select-none"
      aria-label="Đồng hồ âm lượng Stereo L và R"
      data-testid="stereo-vu-meter"
    >
      {[
        { label: 'L', segs: leftSegs },
        { label: 'R', segs: rightSegs },
      ].map((channel) => (
        <div key={channel.label} className="flex items-center gap-2">
          <span className="w-3 font-mono text-[10px] font-semibold text-[#6c6c6c]">
            {channel.label}
          </span>
          <div className="grid grid-cols-20 gap-[2px] flex-1 h-3 bg-[#171718] p-[2px] rounded">
            {channel.segs.map((seg) => (
              <span
                key={seg.index}
                className={`h-full rounded-[1px] transition-colors duration-75 ${
                  seg.active
                    ? seg.isHotZone
                      ? 'bg-[#ef4444]'
                      : 'bg-[#f4f4f5]'
                    : seg.isHotZone
                      ? 'bg-[#4b1a1a]'
                      : 'bg-[#323236]'
                }`}
              />
            ))}
          </div>
        </div>
      ))}
      {showScale && (
        <div className="flex justify-between pl-5 font-mono text-[9px] tabular-nums text-[#6c6c6c]">
          <span>-60</span>
          <span>-30</span>
          <span>-12</span>
          <span className="text-[#dc2626] font-semibold">70% · 0dB</span>
        </div>
      )}
    </div>
  );
};
