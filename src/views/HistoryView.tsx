import { useMemo, useState } from 'react';
import { ArrowUpRight, Square } from 'lucide-react';
import { ProcessIcon } from '../components/ProcessIcon';
import {
  computeHeatAlpha,
  formatDiskRate,
  formatMemoryMB,
  formatNetRate,
  formatPercent,
} from '../engine/format';
import { createHistorySeries } from '../engine/seed';
import type {
  HistoryMetricKey,
  HistoryRangeKey,
  HistoryTopProcess,
  ProcessRecord,
} from '../types/argus';

interface HistoryViewProps {
  processes: ProcessRecord[];
  onGoToProcess: (pid: number) => void;
  onStopProcess: (pid: number) => void;
}

const METRICS: {
  id: HistoryMetricKey;
  label: string;
  color: string;
  unitLabel: string;
}[] = [
  { id: 'cpu', label: 'CPU', color: '#46cff4', unitLabel: '%' },
  { id: 'memory', label: 'Memory', color: '#9b8cff', unitLabel: '%' },
  { id: 'disk', label: 'Disk', color: '#f4b446', unitLabel: 'MB/s' },
  { id: 'network', label: 'Network', color: '#4fd18b', unitLabel: 'Mbps' },
  { id: 'gpu', label: 'GPU', color: '#ff7aa8', unitLabel: '%' },
];

const RANGES: { id: HistoryRangeKey; label: string }[] = [
  { id: '5m', label: '5 minutes' },
  { id: '3h', label: '3 hours' },
  { id: '1d', label: '1 day' },
  { id: '3d', label: '3 days' },
];

export function HistoryView({ processes, onGoToProcess, onStopProcess }: HistoryViewProps) {
  const [metric, setMetric] = useState<HistoryMetricKey>('cpu');
  const [range, setRange] = useState<HistoryRangeKey>('3h');
  const [tableScope, setTableScope] = useState<'moment' | 'range'>('moment');
  const [pinnedIdx, setPinnedIdx] = useState<number>(20); // Default pinned to compile spike so user immediately sees rich attribution
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const series = useMemo(() => createHistorySeries(range), [range]);
  const metricMeta = METRICS.find((m) => m.id === metric) ?? METRICS[0];

  const getValue = (pt: (typeof series)[number]) => {
    switch (metric) {
      case 'cpu':
        return pt.cpu;
      case 'memory':
        return pt.memoryPct;
      case 'disk':
        return pt.diskMBps;
      case 'network':
        return pt.networkMbps;
      case 'gpu':
        return pt.gpu;
    }
  };

  const formatMetricVal = (v: number) => {
    if (metric === 'disk') return formatDiskRate(v);
    if (metric === 'network') return formatNetRate(v);
    return formatPercent(v, 1);
  };

  const values = useMemo(() => series.map(getValue), [series, metric]);
  const maxVal = useMemo(() => {
    if (metric === 'cpu' || metric === 'memory' || metric === 'gpu') return 100;
    return Math.max(20, ...values) * 1.15;
  }, [metric, values]);

  const peakVal = Math.max(...values);
  const avgVal = values.reduce((a, b) => a + b, 0) / Math.max(1, values.length);
  const activeIdx = Math.min(series.length - 1, Math.max(0, hoverIdx ?? pinnedIdx));
  const activePoint = series[activeIdx];
  const pinnedPoint = series[Math.min(series.length - 1, Math.max(0, pinnedIdx))];

  // Aggregate busiest processes across entire range when tableScope === 'range'
  const displayedProcesses = useMemo<HistoryTopProcess[]>(() => {
    if (tableScope === 'moment') {
      return [...pinnedPoint.topProcesses].sort((a, b) => {
        if (metric === 'cpu') return b.cpuPercent - a.cpuPercent;
        if (metric === 'memory') return b.memoryMB - a.memoryMB;
        if (metric === 'disk') return b.diskMBps - a.diskMBps;
        if (metric === 'network') return b.networkMbps - a.networkMbps;
        return b.gpuPercent - a.gpuPercent;
      });
    }

    const byImage = new Map<
      string,
      { item: HistoryTopProcess; count: number; cpuSum: number; memMax: number; diskSum: number; netSum: number; gpuSum: number }
    >();
    for (const pt of series) {
      for (const proc of pt.topProcesses) {
        const cur = byImage.get(proc.imageName);
        if (!cur) {
          byImage.set(proc.imageName, {
            item: proc,
            count: 1,
            cpuSum: proc.cpuPercent,
            memMax: proc.memoryMB,
            diskSum: proc.diskMBps,
            netSum: proc.networkMbps,
            gpuSum: proc.gpuPercent,
          });
        } else {
          cur.count += 1;
          cur.cpuSum += proc.cpuPercent;
          cur.memMax = Math.max(cur.memMax, proc.memoryMB);
          cur.diskSum += proc.diskMBps;
          cur.netSum += proc.networkMbps;
          cur.gpuSum += proc.gpuPercent;
        }
      }
    }

    return Array.from(byImage.values())
      .map((entry) => ({
        ...entry.item,
        cpuPercent: Number((entry.cpuSum / entry.count).toFixed(1)),
        memoryMB: entry.memMax,
        diskMBps: Number((entry.diskSum / entry.count).toFixed(1)),
        networkMbps: Number((entry.netSum / entry.count).toFixed(1)),
        gpuPercent: Number((entry.gpuSum / entry.count).toFixed(1)),
      }))
      .sort((a, b) => {
        if (metric === 'cpu') return b.cpuPercent - a.cpuPercent;
        if (metric === 'memory') return b.memoryMB - a.memoryMB;
        if (metric === 'disk') return b.diskMBps - a.diskMBps;
        if (metric === 'network') return b.networkMbps - a.networkMbps;
        return b.gpuPercent - a.gpuPercent;
      });
  }, [tableScope, pinnedPoint, series, metric]);

  // Build SVG step-curve coordinates
  const width = 920;
  const height = 220;
  const padX = 12;
  const padY = 14;
  const innerW = width - padX * 2;
  const innerH = height - padY * 2;

  const pointsXY = useMemo(() => {
    const step = innerW / Math.max(1, series.length - 1);
    return values.map((v, i) => ({
      x: padX + i * step,
      y: padY + innerH - (Math.min(maxVal, Math.max(0, v)) / maxVal) * innerH,
    }));
  }, [values, series.length, innerW, innerH, maxVal]);

  const stepLinePath = useMemo(() => {
    if (pointsXY.length === 0) return '';
    let d = `M ${pointsXY[0].x.toFixed(1)} ${pointsXY[0].y.toFixed(1)}`;
    for (let i = 1; i < pointsXY.length; i++) {
      d += ` H ${pointsXY[i].x.toFixed(1)} V ${pointsXY[i].y.toFixed(1)}`;
    }
    return d;
  }, [pointsXY]);

  const stepAreaPath = useMemo(() => {
    if (!stepLinePath || pointsXY.length === 0) return '';
    const last = pointsXY[pointsXY.length - 1];
    const first = pointsXY[0];
    return `${stepLinePath} L ${last.x.toFixed(1)} ${(padY + innerH).toFixed(1)} L ${first.x.toFixed(1)} ${(padY + innerH).toFixed(1)} Z`;
  }, [stepLinePath, pointsXY, innerH]);

  const handlePointer = (clientX: number, rect: DOMRect, pin: boolean) => {
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left - padX) / Math.max(1, rect.width - padX * 2)));
    const idx = Math.round(ratio * (series.length - 1));
    setHoverIdx(idx);
    if (pin) {
      setPinnedIdx(idx);
      setTableScope('moment');
    }
  };

  const liveByImage = useMemo(() => {
    const map = new Map<string, ProcessRecord>();
    for (const p of processes) {
      const existing = map.get(p.imageName);
      if (!existing || p.cpuPercent > existing.cpuPercent) {
        map.set(p.imageName, p);
      }
    }
    return map;
  }, [processes]);

  const heatStyle = (val: number, maxRef: number) => {
    const alpha = computeHeatAlpha(val, maxRef);
    return alpha > 0 ? { backgroundColor: `rgba(244, 170, 60, ${alpha.toFixed(3)})` } : undefined;
  };

  return (
    <div className="flex h-full min-h-0 flex-col overflow-y-auto bg-[#f3f4f7] p-4 text-[#17191f] dark:bg-[#1c1d21] dark:text-[#f1f2f6]">
      <div className="mx-auto flex w-full max-w-[1360px] flex-col gap-4">
        {/* Header controls */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1 rounded-md border border-black/[0.08] bg-white p-0.5 dark:border-white/[0.08] dark:bg-white/[0.03]">
            {METRICS.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setMetric(m.id)}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded px-3 py-1.5 text-xs font-medium transition-colors ${
                  metric === m.id
                    ? 'bg-[#17191f] text-white dark:bg-white/[0.12] dark:text-[#f1f2f6]'
                    : 'text-[#646978] hover:text-[#17191f] dark:text-[#a9adbb] dark:hover:text-[#f1f2f6]'
                }`}
              >
                <span className="h-2 w-2 rounded-xs" style={{ backgroundColor: m.color }} />
                {m.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 rounded-md border border-black/[0.08] bg-white p-0.5 dark:border-white/[0.08] dark:bg-white/[0.03]">
            {RANGES.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => setRange(r.id)}
                className={`whitespace-nowrap rounded px-2.5 py-1.5 text-xs font-medium transition-colors ${
                  range === r.id
                    ? 'bg-[#0067c0]/12 text-[#0067c0] dark:bg-[#4cc2ff]/16 dark:text-[#4cc2ff]'
                    : 'text-[#646978] hover:text-[#17191f] dark:text-[#a9adbb] dark:hover:text-[#f1f2f6]'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>

        {/* Step-curve chart card */}
        <section className="rounded-lg border border-black/[0.08] bg-white p-4 dark:border-white/[0.08] dark:bg-white/[0.035]">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-[#17191f] dark:text-[#f1f2f6]">
                {metricMeta.label} timeline · {RANGES.find((r) => r.id === range)?.label}
              </h2>
              <p className="mt-0.5 text-xs text-[#646978] dark:text-[#8f95a6]">
                Click any point or spike on the curve to inspect which processes drove the load at that moment.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-4 font-mono-num text-xs">
              <div>
                <span className="text-[#646978] dark:text-[#8f95a6]">Selected </span>
                <span className="font-semibold text-[#0067c0] dark:text-[#4cc2ff]">
                  {formatMetricVal(getValue(activePoint))}
                </span>
                <span className="ml-1.5 text-[11px] text-[#646978] dark:text-[#8f95a6]">
                  ({activePoint.fullTimestamp})
                </span>
              </div>
              <div>
                <span className="text-[#646978] dark:text-[#8f95a6]">Peak </span>
                <span className="font-semibold">{formatMetricVal(peakVal)}</span>
              </div>
              <div>
                <span className="text-[#646978] dark:text-[#8f95a6]">Avg </span>
                <span className="font-semibold">{formatMetricVal(avgVal)}</span>
              </div>
            </div>
          </div>

          <div
            data-testid="history-timeline-chart"
            role="slider"
            aria-label="History timeline scrubber"
            aria-valuemin={0}
            aria-valuemax={series.length - 1}
            aria-valuenow={pinnedIdx}
            tabIndex={0}
            onMouseMove={(e) => handlePointer(e.clientX, e.currentTarget.getBoundingClientRect(), false)}
            onMouseLeave={() => setHoverIdx(null)}
            onClick={(e) => handlePointer(e.clientX, e.currentTarget.getBoundingClientRect(), true)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowLeft') setPinnedIdx((p) => Math.max(0, p - 1));
              if (e.key === 'ArrowRight') setPinnedIdx((p) => Math.min(series.length - 1, p + 1));
            }}
            className="relative cursor-crosshair select-none overflow-hidden rounded-md border border-black/[0.07] bg-[#f8f9fb] dark:border-white/[0.07] dark:bg-[#16171b]"
          >
            <div className="relative h-[210px] w-full">
              <svg
                viewBox={`0 0 ${width} ${height}`}
                preserveAspectRatio="none"
                className="block h-full w-full"
              >
                <defs>
                  <linearGradient id={`hist-grad-${metric}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={metricMeta.color} stopOpacity="0.32" />
                    <stop offset="100%" stopColor={metricMeta.color} stopOpacity="0.02" />
                  </linearGradient>
                </defs>

                {[0.25, 0.5, 0.75].map((r) => {
                  const y = padY + innerH * r;
                  return (
                    <line
                      key={r}
                      x1={padX}
                      y1={y}
                      x2={width - padX}
                      y2={y}
                      stroke="currentColor"
                      strokeOpacity="0.08"
                      strokeDasharray="3 3"
                      vectorEffect="non-scaling-stroke"
                    />
                  );
                })}

                <path d={stepAreaPath} fill={`url(#hist-grad-${metric})`} />
                <path
                  d={stepLinePath}
                  fill="none"
                  stroke={metricMeta.color}
                  strokeWidth="2"
                  strokeLinejoin="round"
                  vectorEffect="non-scaling-stroke"
                />
              </svg>

              {/* Crisp pinned cursor overlay */}
              {pointsXY[pinnedIdx] && (
                <div
                  className="pointer-events-none absolute top-0 bottom-0"
                  style={{ left: `${(pointsXY[pinnedIdx].x / width) * 100}%` }}
                >
                  <div className="h-full w-[1.5px] -translate-x-1/2 bg-[#0067c0] dark:bg-[#4cc2ff]" />
                  <div
                    className="absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#f8f9fb] bg-[#0067c0] dark:border-[#16171b] dark:bg-[#4cc2ff]"
                    style={{ top: `${(pointsXY[pinnedIdx].y / height) * 100}%` }}
                  />
                </div>
              )}

              {/* Crisp hover cursor overlay */}
              {hoverIdx !== null && hoverIdx !== pinnedIdx && pointsXY[hoverIdx] && (
                <div
                  className="pointer-events-none absolute top-0 bottom-0"
                  style={{ left: `${(pointsXY[hoverIdx].x / width) * 100}%` }}
                >
                  <div className="h-full w-px -translate-x-1/2 border-l border-dashed border-black/35 dark:border-white/35" />
                  <div
                    className="absolute h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full"
                    style={{
                      top: `${(pointsXY[hoverIdx].y / height) * 100}%`,
                      backgroundColor: metricMeta.color,
                    }}
                  />
                </div>
              )}
            </div>

            <div className="flex items-center justify-between border-t border-black/[0.06] px-3 py-1 font-mono-num text-[10px] text-[#646978] dark:border-white/[0.06] dark:text-[#8f95a6]">
              <span>{series[0]?.label}</span>
              <span>{series[Math.floor(series.length * 0.25)]?.label}</span>
              <span>{series[Math.floor(series.length * 0.5)]?.label}</span>
              <span>{series[Math.floor(series.length * 0.75)]?.label}</span>
              <span>{series[series.length - 1]?.label}</span>
            </div>
          </div>
        </section>

        {/* Busiest processes table */}
        <section className="overflow-hidden rounded-lg border border-black/[0.08] bg-white dark:border-white/[0.08] dark:bg-white/[0.035]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-black/[0.07] px-4 py-3 dark:border-white/[0.07]">
            <div>
              <h3 className="text-sm font-semibold text-[#17191f] dark:text-[#f1f2f6]">
                {tableScope === 'moment'
                  ? `Busiest processes at ${pinnedPoint.fullTimestamp}`
                  : `Busiest processes across ${RANGES.find((r) => r.id === range)?.label}`}
              </h3>
              <p className="text-[11px] text-[#646978] dark:text-[#8f95a6]">
                CPU {formatPercent(pinnedPoint.cpu, 1)} · Temp {pinnedPoint.cpuTemp} °C · Memory {formatPercent(pinnedPoint.memoryPct, 1)} · GPU {formatPercent(pinnedPoint.gpu, 1)}
              </p>
            </div>

            <div className="flex items-center rounded-md border border-black/[0.08] bg-[#f3f4f7] p-0.5 text-xs dark:border-white/[0.08] dark:bg-white/[0.03]">
              <button
                type="button"
                onClick={() => setTableScope('moment')}
                className={`whitespace-nowrap rounded px-2.5 py-1 font-medium transition-colors ${
                  tableScope === 'moment'
                    ? 'bg-white text-[#17191f] shadow-xs dark:bg-white/[0.1] dark:text-[#f1f2f6]'
                    : 'text-[#646978] hover:text-[#17191f] dark:text-[#a9adbb] dark:hover:text-[#f1f2f6]'
                }`}
              >
                Moment
              </button>
              <button
                type="button"
                onClick={() => setTableScope('range')}
                className={`whitespace-nowrap rounded px-2.5 py-1 font-medium transition-colors ${
                  tableScope === 'range'
                    ? 'bg-white text-[#17191f] shadow-xs dark:bg-white/[0.1] dark:text-[#f1f2f6]'
                    : 'text-[#646978] hover:text-[#17191f] dark:text-[#a9adbb] dark:hover:text-[#f1f2f6]'
                }`}
              >
                Full range
              </button>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[740px] border-collapse text-left text-xs">
              <thead className="border-b border-black/[0.07] bg-[#f8f9fb] text-[11px] text-[#646978] dark:border-white/[0.07] dark:bg-white/[0.02] dark:text-[#a9adbb]">
                <tr>
                  <th className="px-4 py-2 font-medium">Process</th>
                  <th className="px-3 py-2 text-right font-medium">CPU</th>
                  <th className="px-3 py-2 text-right font-medium">Memory</th>
                  <th className="px-3 py-2 text-right font-medium">Disk</th>
                  <th className="px-3 py-2 text-right font-medium">Network</th>
                  <th className="px-3 py-2 text-right font-medium">GPU</th>
                  <th className="px-4 py-2 text-right font-medium">Live status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/[0.05] dark:divide-white/[0.05]">
                {displayedProcesses.map((proc) => {
                  const live = liveByImage.get(proc.imageName);
                  return (
                    <tr key={proc.imageName} className="hover:bg-black/[0.02] dark:hover:bg-white/[0.025]">
                      <td className="px-4 py-2">
                        <div className="flex items-center gap-2">
                          <ProcessIcon iconKey={proc.iconKey} hasWindow={Boolean(live?.windowTitle)} size={16} />
                          <span className="font-medium text-[#17191f] dark:text-[#f1f2f6]">{proc.name}</span>
                          <span className="text-[11px] text-[#646978] dark:text-[#8f95a6]">{proc.imageName}</span>
                        </div>
                      </td>
                      <td className="px-3 py-2 text-right font-mono-num" style={heatStyle(proc.cpuPercent, 45)}>
                        {formatPercent(proc.cpuPercent, 1)}
                      </td>
                      <td className="px-3 py-2 text-right font-mono-num" style={heatStyle(proc.memoryMB, 3000)}>
                        {formatMemoryMB(proc.memoryMB)}
                      </td>
                      <td className="px-3 py-2 text-right font-mono-num" style={heatStyle(proc.diskMBps, 40)}>
                        {formatDiskRate(proc.diskMBps)}
                      </td>
                      <td className="px-3 py-2 text-right font-mono-num" style={heatStyle(proc.networkMbps, 120)}>
                        {formatNetRate(proc.networkMbps)}
                      </td>
                      <td className="px-3 py-2 text-right font-mono-num" style={heatStyle(proc.gpuPercent, 45)}>
                        {formatPercent(proc.gpuPercent, 1)}
                      </td>
                      <td className="px-4 py-2 text-right">
                        {live ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => onGoToProcess(live.pid)}
                              className="inline-flex items-center gap-1 whitespace-nowrap rounded border border-black/10 bg-white px-2 py-0.5 text-[11px] font-medium hover:bg-black/5 dark:border-white/10 dark:bg-white/[0.04] dark:hover:bg-white/10"
                            >
                              <ArrowUpRight className="h-3 w-3" />
                              PID {live.pid}
                            </button>
                            <button
                              type="button"
                              onClick={() => onStopProcess(live.pid)}
                              className="inline-flex items-center gap-1 whitespace-nowrap rounded border border-red-500/35 bg-red-500/10 px-2 py-0.5 text-[11px] font-semibold text-red-700 hover:bg-red-500/20 dark:border-red-400/30 dark:bg-red-500/15 dark:text-[#ff7a70]"
                            >
                              <Square className="h-2.5 w-2.5 fill-current" />
                              Stop
                            </button>
                          </div>
                        ) : (
                          <span className="text-[11px] text-[#646978] dark:text-[#7b8091]">Finished</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}
