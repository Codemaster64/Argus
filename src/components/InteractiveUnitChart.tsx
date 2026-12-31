import { useRef, useState } from 'react';
import type { UnitSampleFrame } from '../engine/seed';

interface InteractiveUnitChartProps {
  title: string;
  subtitle?: string;
  topRightLabel?: string;
  frames: UnitSampleFrame[];
  accentColor: string;
  secondaryColor?: string;
  secondaryLabel?: string;
  maxY?: number;
  height?: number;
  pinnedIndex: number | null;
  onPinIndex: (index: number | null) => void;
  formatValue: (v: number) => string;
  isSelectedUnit?: boolean;
  onSelectUnit?: () => void;
  compact?: boolean;
  testId?: string;
}

export function InteractiveUnitChart({
  title,
  subtitle,
  topRightLabel,
  frames,
  accentColor,
  secondaryColor,
  secondaryLabel,
  maxY,
  height = 200,
  pinnedIndex,
  onPinIndex,
  formatValue,
  isSelectedUnit = true,
  onSelectUnit,
  compact = false,
  testId,
}: InteractiveUnitChartProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const count = frames.length;
  const viewWidth = 640;
  const viewHeight = height;
  const padTop = 10;
  const padBottom = 10;
  const plotH = Math.max(24, viewHeight - padTop - padBottom);

  const computedMax =
    maxY ??
    Math.max(
      10,
      ...frames.map((f) => Math.max(f.value, f.secondaryValue ?? 0)),
    ) * 1.15;

  const indexToX = (i: number) => (count <= 1 ? 0 : (i / (count - 1)) * viewWidth);
  const valToY = (v: number) => {
    const clamped = Math.max(0, Math.min(computedMax, v));
    return padTop + plotH - (clamped / computedMax) * plotH;
  };

  const mainPoints = frames.map((f, i) => `${indexToX(i).toFixed(1)},${valToY(f.value).toFixed(1)}`);
  const mainLine = mainPoints.length ? `M ${mainPoints.join(' L ')}` : '';
  const mainArea = mainPoints.length
    ? `${mainLine} L ${viewWidth},${padTop + plotH} L 0,${padTop + plotH} Z`
    : '';

  const secLine =
    secondaryColor && frames.some((f) => f.secondaryValue !== undefined)
      ? `M ${frames
          .map((f, i) => `${indexToX(i).toFixed(1)},${valToY(f.secondaryValue ?? 0).toFixed(1)}`)
          .join(' L ')}`
      : null;

  const activeIdx = hoverIdx ?? pinnedIndex;
  const activeFrame = activeIdx !== null ? frames[activeIdx] : frames[count - 1];

  const getIndexFromClientX = (clientX: number): number => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || count <= 1) return count - 1;
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    return Math.round(ratio * (count - 1));
  };

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    setHoverIdx(getIndexFromClientX(e.clientX));
  };

  const handleClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (onSelectUnit) onSelectUnit();
    const idx = getIndexFromClientX(e.clientX);
    onPinIndex(idx);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Escape') {
      onPinIndex(null);
      return;
    }
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      const cur = pinnedIndex ?? count - 1;
      onPinIndex(Math.max(0, cur - 1));
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      const cur = pinnedIndex ?? count - 1;
      onPinIndex(Math.min(count - 1, cur + 1));
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (onSelectUnit) onSelectUnit();
      onPinIndex(pinnedIndex ?? Math.floor(count * 0.65));
    }
  };

  return (
    <div
      data-testid={testId}
      tabIndex={0}
      role="region"
      aria-label={`${title} interactive graph — click any point to inspect processes using this unit`}
      onKeyDown={handleKeyDown}
      className={`rounded-lg border transition-colors focus-visible:outline-2 focus-visible:outline-[#4cc2ff] ${
        isSelectedUnit
          ? 'border-[#0067c0]/50 bg-white dark:border-[#4cc2ff]/45 dark:bg-white/[0.035]'
          : 'border-black/10 bg-white/75 hover:border-black/20 dark:border-white/[0.08] dark:bg-white/[0.02] dark:hover:border-white/20'
      }`}
    >
      {/* Chart Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-black/[0.06] px-3.5 py-2 dark:border-white/[0.07]">
        <div className="flex min-w-0 items-center gap-2.5">
          <span
            className="h-2.5 w-2.5 shrink-0 rounded-[2px]"
            style={{ backgroundColor: accentColor }}
            aria-hidden="true"
          />
          <span className="truncate text-xs font-semibold text-[#17191f] dark:text-[#f1f2f6]">
            {title}
          </span>
          {subtitle && !compact && (
            <span className="truncate text-xs text-[#646978] dark:text-[#8f95a6]">
              {subtitle}
            </span>
          )}
        </div>

        <div className="flex items-center gap-3 text-xs">
          {activeFrame && (
            <span className="font-mono-num text-[#17191f] dark:text-[#f1f2f6]">
              {hoverIdx !== null ? (
                <span className="text-[#646978] dark:text-[#a9adbb]">
                  {activeFrame.timestamp} ·{' '}
                </span>
              ) : pinnedIndex !== null ? (
                <span className="font-medium text-[#0067c0] dark:text-[#4cc2ff]">
                  Pinned {activeFrame.timestamp} ·{' '}
                </span>
              ) : null}
              <span className="font-semibold">{formatValue(activeFrame.value)}</span>
              {secondaryLabel && activeFrame.secondaryValue !== undefined && (
                <span className="ml-2 text-[#646978] dark:text-[#a9adbb]">
                  {secondaryLabel}: {formatValue(activeFrame.secondaryValue)}
                </span>
              )}
            </span>
          )}
          {topRightLabel && !compact && (
            <span className="font-mono-num text-[11px] text-[#646978] dark:text-[#6f7384]">
              {topRightLabel}
            </span>
          )}
          {pinnedIndex !== null && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onPinIndex(null);
              }}
              className="whitespace-nowrap rounded px-2 py-0.5 text-[11px] font-medium text-[#0067c0] hover:bg-[#0067c0]/10 dark:text-[#4cc2ff] dark:hover:bg-[#4cc2ff]/15"
            >
              Back to live
            </button>
          )}
        </div>
      </div>

      {/* SVG Plot */}
      <div className="relative px-2 py-1.5">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${viewWidth} ${viewHeight}`}
          preserveAspectRatio="none"
          className="w-full cursor-crosshair select-none"
          style={{ height: `${height}px` }}
          onMouseMove={handleMouseMove}
          onMouseLeave={() => setHoverIdx(null)}
          onClick={handleClick}
        >
          {/* Horizontal grid lines */}
          {[0.25, 0.5, 0.75].map((frac) => {
            const y = padTop + plotH * frac;
            return (
              <line
                key={frac}
                x1={0}
                y1={y}
                x2={viewWidth}
                y2={y}
                stroke="currentColor"
                className="text-black/[0.06] dark:text-white/[0.06]"
                strokeWidth="1"
              />
            );
          })}
          {/* Vertical time grid lines */}
          {[0.2, 0.4, 0.6, 0.8].map((frac) => {
            const x = viewWidth * frac;
            return (
              <line
                key={frac}
                x1={x}
                y1={padTop}
                x2={x}
                y2={padTop + plotH}
                stroke="currentColor"
                className="text-black/[0.05] dark:text-white/[0.05]"
                strokeWidth="1"
              />
            );
          })}

          {/* Area & Line */}
          {mainArea && <path d={mainArea} fill={accentColor} fillOpacity="0.16" />}
          {mainLine && (
            <path
              d={mainLine}
              fill="none"
              stroke={accentColor}
              strokeWidth="1.8"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
          )}

          {/* Secondary dashed overlay (Kernel time or Send rate) */}
          {secLine && secondaryColor && (
            <path
              d={secLine}
              fill="none"
              stroke={secondaryColor}
              strokeWidth="1.4"
              strokeDasharray="4 3"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
          )}

          {/* Hover guide */}
          {hoverIdx !== null && frames[hoverIdx] && (
            <g>
              <line
                x1={indexToX(hoverIdx)}
                y1={padTop}
                x2={indexToX(hoverIdx)}
                y2={padTop + plotH}
                stroke="currentColor"
                className="text-black/30 dark:text-white/35"
                strokeWidth="1"
                vectorEffect="non-scaling-stroke"
              />
              <circle
                cx={indexToX(hoverIdx)}
                cy={valToY(frames[hoverIdx].value)}
                r="3.5"
                fill={accentColor}
                stroke="#1c1d21"
                strokeWidth="1.2"
              />
            </g>
          )}

          {/* Pinned cursor */}
          {pinnedIndex !== null && frames[pinnedIndex] && (
            <g>
              <rect
                x={Math.max(0, indexToX(pinnedIndex) - 5)}
                y={padTop}
                width="10"
                height={plotH}
                fill="#4cc2ff"
                fillOpacity="0.14"
              />
              <line
                x1={indexToX(pinnedIndex)}
                y1={padTop}
                x2={indexToX(pinnedIndex)}
                y2={padTop + plotH}
                stroke="#4cc2ff"
                strokeWidth="1.6"
                vectorEffect="non-scaling-stroke"
              />
              <circle
                cx={indexToX(pinnedIndex)}
                cy={valToY(frames[pinnedIndex].value)}
                r="4.5"
                fill="#4cc2ff"
                stroke="#ffffff"
                strokeWidth="1.5"
              />
            </g>
          )}
        </svg>

        {/* Bottom axis caption */}
        <div className="mt-1 flex items-center justify-between px-1.5 text-[11px] text-[#646978] dark:text-[#6f7384]">
          <span className="font-mono-num">{frames[0]?.timestamp ?? '60s ago'}</span>
          <span>
            {pinnedIndex !== null
              ? `Inspecting sample at ${frames[pinnedIndex]?.timestamp ?? ''} — click another point or press Esc`
              : 'Click anywhere on graph to inspect & stop processes at that time'}
          </span>
          <span className="font-mono-num">
            {pinnedIndex !== null ? frames[count - 1]?.timestamp : 'Now'}
          </span>
        </div>
      </div>
    </div>
  );
}
