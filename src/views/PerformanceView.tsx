import { useMemo, useState } from 'react';
import { Check, Copy, Cpu, Eye, EyeOff, HardDrive, MemoryStick, Network, Sparkles, Wifi } from 'lucide-react';
import { InteractiveUnitChart } from '../components/InteractiveUnitChart';
import { Sparkline } from '../components/Sparkline';
import { UnitProcessPanel } from '../components/UnitProcessPanel';
import { formatDiskRate, formatHexRaw, formatNetRate, formatPercent, formatUptime } from '../engine/format';
import type { PerformanceUnitKey, UnitHistoryMap } from '../engine/seed';
import type { ProcessRecord, SystemPerformance } from '../types/argus';

export type DeviceTabId =
  | 'cpu'
  | 'memory'
  | 'disk-0'
  | 'disk-1'
  | 'net-eth'
  | 'net-wifi'
  | 'gpu-0'
  | 'npu-0';

interface PerformanceViewProps {
  perf: SystemPerformance;
  unitHistory: UnitHistoryMap;
  processes: ProcessRecord[];
  selectedDevice: DeviceTabId;
  onSelectDevice: (id: DeviceTabId) => void;
  onStopProcess: (pid: number) => void;
  onToggleSuspend: (pid: number) => void;
  onGoToProcess: (pid: number) => void;
}

export function PerformanceView({
  perf,
  unitHistory,
  processes,
  selectedDevice,
  onSelectDevice,
  onStopProcess,
  onToggleSuspend,
  onGoToProcess,
}: PerformanceViewProps) {
  const [cpuChartMode, setCpuChartMode] = useState<'overall' | 'cores'>('overall');
  const [coreFilter, setCoreFilter] = useState<'all' | 'P' | 'E'>('all');
  const [showKernelTimes, setShowKernelTimes] = useState(true);
  const [memorySubtab, setMemorySubtab] = useState<'overview' | 'details'>('overview');
  const [diskSubtab, setDiskSubtab] = useState<'overview' | 'details'>('overview');
  const [gpuSubtab, setGpuSubtab] = useState<'overview' | 'details'>('overview');
  const [gpuActiveUnit, setGpuActiveUnit] = useState<'gpu-0' | 'gpu-0-vram'>('gpu-0');
  const [smartHex, setSmartHex] = useState(false);
  const [showSerial, setShowSerial] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Store pinned sample index per hardware unit independently
  const [pinnedByUnit, setPinnedByUnit] = useState<Partial<Record<PerformanceUnitKey, number | null>>>({});

  const activeUnitKey: PerformanceUnitKey =
    selectedDevice === 'gpu-0' ? gpuActiveUnit : selectedDevice;

  const setPinnedFor = (unit: PerformanceUnitKey, idx: number | null) => {
    setPinnedByUnit((prev) => ({ ...prev, [unit]: idx }));
  };

  const activeFrames = unitHistory[activeUnitKey] ?? [];
  const activePinnedIdx = pinnedByUnit[activeUnitKey] ?? null;
  const inspectedFrame =
    activePinnedIdx !== null && activeFrames[activePinnedIdx]
      ? activeFrames[activePinnedIdx]
      : activeFrames[activeFrames.length - 1];

  const handleCopy = (key: string, text: string) => {
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey(null), 1400);
  };

  const deviceItems: {
    id: DeviceTabId;
    title: string;
    subtitle: string;
    color: string;
    history: number[];
    max?: number;
  }[] = useMemo(
    () => [
      {
        id: 'cpu',
        title: 'CPU',
        subtitle: `${Math.round(perf.cpuUtilization)}%  ${perf.cpuClockGHz.toFixed(2)} GHz`,
        color: '#46cff4',
        history: perf.cpuHistory,
        max: 100,
      },
      {
        id: 'memory',
        title: 'Memory',
        subtitle: `${perf.memoryInUseGB.toFixed(1)} / ${perf.memoryTotalGB.toFixed(0)} GB`,
        color: '#9b8cff',
        history: perf.memoryHistory,
        max: 100,
      },
      {
        id: 'disk-0',
        title: perf.disks[0].label,
        subtitle: `${Math.round(perf.disks[0].activePercent)}% · ${formatDiskRate(perf.disks[0].readMBps + perf.disks[0].writeMBps)}`,
        color: '#f4b446',
        history: perf.disks[0].history,
        max: 100,
      },
      {
        id: 'disk-1',
        title: perf.disks[1].label,
        subtitle: `${Math.round(perf.disks[1].activePercent)}% · ${formatDiskRate(perf.disks[1].readMBps + perf.disks[1].writeMBps)}`,
        color: '#f4b446',
        history: perf.disks[1].history,
        max: 100,
      },
      {
        id: 'net-eth',
        title: perf.networks[0].label,
        subtitle: `↓ ${formatNetRate(perf.networks[0].receiveMbps)}`,
        color: '#4fd18b',
        history: perf.networks[0].historyRx,
        max: Math.max(100, ...perf.networks[0].historyRx),
      },
      {
        id: 'net-wifi',
        title: perf.networks[1].label,
        subtitle: `↓ ${formatNetRate(perf.networks[1].receiveMbps)}`,
        color: '#34d399',
        history: perf.networks[1].historyRx,
        max: Math.max(50, ...perf.networks[1].historyRx),
      },
      {
        id: 'gpu-0',
        title: perf.gpus[0].label,
        subtitle: `${Math.round(perf.gpus[0].utilization)}%  ${perf.gpus[0].tempC} °C · ${perf.gpus[0].dedicatedUsedGB.toFixed(1)} GB`,
        color: '#ff7aa8',
        history: perf.gpus[0].history,
        max: 100,
      },
      {
        id: 'npu-0',
        title: perf.npus[0].label,
        subtitle: `${Math.round(perf.npus[0].utilization)}%  AI Boost`,
        color: '#38bdf8',
        history: perf.npus[0].history,
        max: 100,
      },
    ],
    [perf],
  );

  const unitMeta: Record<PerformanceUnitKey, { label: string; color: string }> = {
    cpu: { label: 'CPU', color: '#46cff4' },
    memory: { label: 'Memory', color: '#9b8cff' },
    'disk-0': { label: perf.disks[0].label, color: '#f4b446' },
    'disk-1': { label: perf.disks[1].label, color: '#f4b446' },
    'net-eth': { label: 'Ethernet (2.5GbE)', color: '#4fd18b' },
    'net-wifi': { label: 'Wi-Fi 6E', color: '#34d399' },
    'gpu-0': { label: 'GPU 0 Compute / 3D', color: '#ff7aa8' },
    'gpu-0-vram': { label: 'GPU 0 Dedicated VRAM', color: '#c084fc' },
    'npu-0': { label: 'NPU 0 (Intel AI Boost)', color: '#38bdf8' },
  };

  const selectedDisk = selectedDevice === 'disk-1' ? perf.disks[1] : perf.disks[0];
  const selectedNet = selectedDevice === 'net-wifi' ? perf.networks[1] : perf.networks[0];
  const gpu = perf.gpus[0];
  const npu = perf.npus[0];

  const visibleCores = perf.cores.filter((c) => coreFilter === 'all' || c.kind === coreFilter);

  return (
    <div className="flex h-full min-h-0 flex-col lg:flex-row">
      {/* Left Device Sidebar */}
      <aside
        aria-label="Hardware devices"
        className="flex shrink-0 gap-1.5 overflow-x-auto border-b border-black/[0.08] bg-[#eef0f4]/60 p-2.5 lg:w-[252px] lg:flex-col lg:overflow-y-auto lg:border-r lg:border-b-0 dark:border-white/[0.07] dark:bg-[#191a1e]/70"
      >
        {deviceItems.map((dev) => {
          const active = selectedDevice === dev.id;
          return (
            <button
              key={dev.id}
              type="button"
              onClick={() => onSelectDevice(dev.id)}
              aria-current={active ? 'page' : undefined}
              className={`group relative flex min-w-[172px] shrink-0 items-center justify-between gap-2.5 rounded-md border px-3 py-2.5 text-left transition-colors lg:min-w-0 ${
                active
                  ? 'border-black/10 bg-white shadow-xs dark:border-white/[0.09] dark:bg-white/[0.07]'
                  : 'border-transparent hover:bg-black/[0.04] dark:hover:bg-white/[0.04]'
              }`}
            >
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute top-2.5 bottom-2.5 left-0 w-[3px] rounded-r-full bg-[#0067c0] dark:bg-[#4cc2ff]"
                />
              )}
              <div className="min-w-0">
                <div className="truncate text-xs font-semibold text-[#17191f] dark:text-[#f1f2f6]">
                  {dev.title}
                </div>
                <div className="mt-0.5 truncate font-mono-num text-[11px] text-[#646978] dark:text-[#a9adbb]">
                  {dev.subtitle}
                </div>
              </div>
              <Sparkline values={dev.history} color={dev.color} width={52} height={22} max={dev.max} />
            </button>
          );
        })}
      </aside>

      {/* Main Device Viewport */}
      <div className="min-h-0 flex-1 overflow-y-auto p-4 lg:p-5">
        <div className="mx-auto flex max-w-[1160px] flex-col gap-4">
          {/* CPU DEVICE */}
          {selectedDevice === 'cpu' && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <Cpu className="h-4 w-4 text-[#46cff4]" />
                    <h2 className="text-lg font-semibold text-[#17191f] dark:text-[#f1f2f6]">CPU</h2>
                  </div>
                  <p className="text-xs text-[#646978] dark:text-[#8f95a6]">{perf.cpuModel}</p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center rounded-md border border-black/10 bg-black/[0.03] p-0.5 dark:border-white/[0.08] dark:bg-white/[0.04]">
                    <button
                      type="button"
                      onClick={() => setCpuChartMode('overall')}
                      className={`whitespace-nowrap rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                        cpuChartMode === 'overall'
                          ? 'bg-white text-[#17191f] shadow-xs dark:bg-white/[0.12] dark:text-[#f1f2f6]'
                          : 'text-[#646978] hover:text-[#17191f] dark:text-[#a9adbb] dark:hover:text-[#f1f2f6]'
                      }`}
                    >
                      Overall
                    </button>
                    <button
                      type="button"
                      onClick={() => setCpuChartMode('cores')}
                      className={`whitespace-nowrap rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                        cpuChartMode === 'cores'
                          ? 'bg-white text-[#17191f] shadow-xs dark:bg-white/[0.12] dark:text-[#f1f2f6]'
                          : 'text-[#646978] hover:text-[#17191f] dark:text-[#a9adbb] dark:hover:text-[#f1f2f6]'
                      }`}
                    >
                      Logical processors
                    </button>
                  </div>

                  {cpuChartMode === 'overall' ? (
                    <button
                      type="button"
                      onClick={() => setShowKernelTimes((v) => !v)}
                      className={`whitespace-nowrap rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
                        showKernelTimes
                          ? 'border-[#0067c0]/40 bg-[#0067c0]/10 text-[#0067c0] dark:border-[#4cc2ff]/40 dark:bg-[#4cc2ff]/12 dark:text-[#4cc2ff]'
                          : 'border-black/10 text-[#646978] dark:border-white/10 dark:text-[#a9adbb]'
                      }`}
                    >
                      Kernel times
                    </button>
                  ) : (
                    <div className="flex items-center rounded-md border border-black/10 bg-black/[0.03] p-0.5 text-xs dark:border-white/[0.08] dark:bg-white/[0.04]">
                      {(['all', 'P', 'E'] as const).map((f) => (
                        <button
                          key={f}
                          type="button"
                          onClick={() => setCoreFilter(f)}
                          className={`whitespace-nowrap rounded px-2 py-1 font-medium transition-colors ${
                            coreFilter === f
                              ? 'bg-white text-[#17191f] shadow-xs dark:bg-white/[0.12] dark:text-[#f1f2f6]'
                              : 'text-[#646978] dark:text-[#a9adbb]'
                          }`}
                        >
                          {f === 'all' ? 'All cores' : f === 'P' ? 'P-cores' : 'E-cores'}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Live metrics row */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                {[
                  { label: 'Utilization', value: formatPercent(perf.cpuUtilization, 1) },
                  { label: 'Speed', value: `${perf.cpuClockGHz.toFixed(2)} GHz` },
                  { label: 'Temperature', value: `${perf.cpuTempC} °C` },
                  { label: 'Package power', value: `${perf.cpuPowerW} W` },
                  { label: 'Processes / Threads', value: `${processes.length} / ${processes.reduce((s, p) => s + p.threads, 0)}` },
                  { label: 'Up time', value: formatUptime(perf.uptimeSeconds) },
                ].map((m) => (
                  <div
                    key={m.label}
                    className="rounded-md border border-black/[0.08] bg-white px-3 py-2 dark:border-white/[0.07] dark:bg-white/[0.03]"
                  >
                    <div className="text-[11px] text-[#646978] dark:text-[#8f95a6]">{m.label}</div>
                    <div className="mt-0.5 font-mono-num text-sm font-semibold text-[#17191f] dark:text-[#f1f2f6]">
                      {m.value}
                    </div>
                  </div>
                ))}
              </div>

              {cpuChartMode === 'overall' ? (
                <InteractiveUnitChart
                  testId="chart-cpu"
                  title="CPU Utilization"
                  subtitle="60 seconds · Click any point to inspect & stop CPU consumers"
                  topRightLabel="100%"
                  frames={unitHistory.cpu}
                  accentColor="#46cff4"
                  secondaryColor={showKernelTimes ? '#ff9d5c' : undefined}
                  secondaryLabel={showKernelTimes ? 'Kernel' : undefined}
                  maxY={100}
                  height={210}
                  pinnedIndex={pinnedByUnit.cpu ?? null}
                  onPinIndex={(idx) => setPinnedFor('cpu', idx)}
                  formatValue={(v) => formatPercent(v, 1)}
                />
              ) : (
                <div className="rounded-lg border border-black/10 bg-white p-3.5 dark:border-white/[0.08] dark:bg-white/[0.03]">
                  <div className="mb-3 flex items-center justify-between text-xs">
                    <div className="flex items-center gap-4">
                      <span className="inline-flex items-center gap-1.5 text-[#646978] dark:text-[#a9adbb]">
                        <span className="h-2.5 w-2.5 rounded-[2px] bg-[#46cff4]" /> P-cores (Performance)
                      </span>
                      <span className="inline-flex items-center gap-1.5 text-[#646978] dark:text-[#a9adbb]">
                        <span className="h-2.5 w-2.5 rounded-[2px] bg-[#8eb2ff]" /> E-cores (Efficiency)
                      </span>
                    </div>
                    <span className="text-[11px] text-[#646978] dark:text-[#6f7384]">
                      Click any core graph to pin sample & inspect CPU processes
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                    {visibleCores.map((core) => {
                      const color = core.kind === 'P' ? '#46cff4' : '#8eb2ff';
                      return (
                        <button
                          key={core.id}
                          type="button"
                          onClick={() => setPinnedFor('cpu', Math.max(0, unitHistory.cpu.length - 1 - (core.index % 12)))}
                          className="rounded-md border border-black/[0.08] bg-black/[0.015] p-2 text-left transition-colors hover:border-[#4cc2ff]/50 dark:border-white/[0.07] dark:bg-white/[0.025]"
                        >
                          <div className="mb-1 flex items-center justify-between text-[11px]">
                            <span className="font-mono-num font-semibold text-[#17191f] dark:text-[#f1f2f6]">
                              {core.id}
                            </span>
                            <span className="font-mono-num text-[#646978] dark:text-[#a9adbb]">
                              {Math.round(core.usage)}% · {core.clockGHz.toFixed(2)} GHz
                            </span>
                          </div>
                          <Sparkline values={core.history} color={color} width={180} height={46} max={100} responsive />
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Process attribution for CPU */}
              <UnitProcessPanel
                unitLabel={unitMeta.cpu.label}
                accentColor={unitMeta.cpu.color}
                frame={inspectedFrame}
                isPinned={activePinnedIdx !== null}
                onClearPin={() => setPinnedFor('cpu', null)}
                liveProcesses={processes}
                onStopProcess={onStopProcess}
                onToggleSuspend={onToggleSuspend}
                onGoToProcess={onGoToProcess}
              />

              {/* Specifications footer */}
              <div className="grid grid-cols-2 gap-x-6 gap-y-2 rounded-lg border border-black/[0.08] bg-white px-4 py-3 text-xs sm:grid-cols-4 dark:border-white/[0.07] dark:bg-white/[0.025]">
                <div>
                  <span className="text-[#646978] dark:text-[#8f95a6]">Base speed</span>
                  <div className="font-mono-num font-medium">{perf.cpuBaseGHz.toFixed(2)} GHz</div>
                </div>
                <div>
                  <span className="text-[#646978] dark:text-[#8f95a6]">Cores / Logical</span>
                  <div className="font-mono-num font-medium">
                    {perf.cpuPhysicalCores} (8P + 8E) / {perf.cpuLogicalProcessors}
                  </div>
                </div>
                <div>
                  <span className="text-[#646978] dark:text-[#8f95a6]">Caches</span>
                  <div className="font-mono-num font-medium">
                    L1 {perf.cpuL1Cache} · L2 {perf.cpuL2Cache} · L3 {perf.cpuL3Cache}
                  </div>
                </div>
                <div>
                  <span className="text-[#646978] dark:text-[#8f95a6]">Core voltage</span>
                  <div className="font-mono-num font-medium">{perf.cpuVoltageV.toFixed(2)} V</div>
                </div>
              </div>
            </>
          )}

          {/* MEMORY DEVICE */}
          {selectedDevice === 'memory' && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <MemoryStick className="h-4 w-4 text-[#9b8cff]" />
                    <h2 className="text-lg font-semibold text-[#17191f] dark:text-[#f1f2f6]">Memory</h2>
                  </div>
                  <p className="text-xs text-[#646978] dark:text-[#8f95a6]">
                    {perf.memoryTotalGB.toFixed(1)} GB DDR5 · {perf.memorySpeedMTs} MT/s · 2 of 4 slots used
                  </p>
                </div>

                <div className="flex items-center rounded-md border border-black/10 bg-black/[0.03] p-0.5 text-xs dark:border-white/[0.08] dark:bg-white/[0.04]">
                  {(['overview', 'details'] as const).map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setMemorySubtab(tab)}
                      className={`whitespace-nowrap rounded px-3 py-1 font-medium capitalize transition-colors ${
                        memorySubtab === tab
                          ? 'bg-white text-[#17191f] shadow-xs dark:bg-white/[0.12] dark:text-[#f1f2f6]'
                          : 'text-[#646978] dark:text-[#a9adbb]'
                      }`}
                    >
                      {tab}
                    </button>
                  ))}
                </div>
              </div>

              {memorySubtab === 'overview' ? (
                <>
                  <InteractiveUnitChart
                    testId="chart-memory"
                    title="Memory Usage"
                    subtitle={`${perf.memoryInUseGB.toFixed(2)} / ${perf.memoryTotalGB.toFixed(1)} GB in use`}
                    topRightLabel={`${perf.memoryTotalGB.toFixed(0)} GB`}
                    frames={unitHistory.memory}
                    accentColor="#9b8cff"
                    maxY={100}
                    height={195}
                    pinnedIndex={pinnedByUnit.memory ?? null}
                    onPinIndex={(idx) => setPinnedFor('memory', idx)}
                    formatValue={(v) => `${((v / 100) * perf.memoryTotalGB).toFixed(2)} GB (${v.toFixed(1)}%)`}
                  />

                  {/* Memory Composition Bar */}
                  <div className="rounded-lg border border-black/[0.08] bg-white p-4 dark:border-white/[0.07] dark:bg-white/[0.03]">
                    <div className="mb-2 flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#17191f] dark:text-[#f1f2f6]">
                        Memory composition
                      </span>
                      <span className="font-mono-num text-[#646978] dark:text-[#a9adbb]">
                        Committed {perf.memoryCommittedGB.toFixed(1)} / {perf.memoryCommitLimitGB.toFixed(1)} GB · Paged {perf.memoryPagedPoolMB} MB · Non-paged {perf.memoryNonPagedPoolMB} MB
                      </span>
                    </div>
                    <div className="flex h-5 w-full overflow-hidden rounded border border-black/10 dark:border-white/10">
                      <div
                        style={{ width: `${((perf.memoryInUseGB - perf.memoryCompressedGB) / perf.memoryTotalGB) * 100}%` }}
                        className="bg-[#9b8cff] transition-all duration-300"
                        title={`In use: ${(perf.memoryInUseGB - perf.memoryCompressedGB).toFixed(2)} GB`}
                      />
                      <div
                        style={{ width: `${(perf.memoryCompressedGB / perf.memoryTotalGB) * 100}%` }}
                        className="bg-compressed-stripe bg-[#9b8cff]/80 transition-all duration-300"
                        title={`Compressed: ${perf.memoryCompressedGB.toFixed(2)} GB`}
                      />
                      <div
                        style={{ width: `${(perf.memoryModifiedGB / perf.memoryTotalGB) * 100}%` }}
                        className="bg-[#f4b446] transition-all duration-300"
                        title={`Modified: ${perf.memoryModifiedGB.toFixed(2)} GB`}
                      />
                      <div
                        style={{ width: `${(perf.memoryStandbyGB / perf.memoryTotalGB) * 100}%` }}
                        className="bg-[#46cff4]/60 transition-all duration-300"
                        title={`Standby: ${perf.memoryStandbyGB.toFixed(2)} GB`}
                      />
                      <div className="flex-1 bg-black/[0.04] dark:bg-white/[0.04]" title={`Free: ${perf.memoryFreeGB.toFixed(2)} GB`} />
                    </div>
                    <div className="mt-2.5 flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-[#646978] dark:text-[#a9adbb]">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-[2px] bg-[#9b8cff]" />
                        In use: <strong className="font-mono-num text-[#17191f] dark:text-[#f1f2f6]">{perf.memoryInUseGB.toFixed(2)} GB</strong> ({perf.memoryCompressedGB.toFixed(1)} GB compressed)
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-[2px] bg-[#f4b446]" />
                        Modified: <strong className="font-mono-num text-[#17191f] dark:text-[#f1f2f6]">{perf.memoryModifiedGB.toFixed(1)} GB</strong>
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-[2px] bg-[#46cff4]/70" />
                        Standby: <strong className="font-mono-num text-[#17191f] dark:text-[#f1f2f6]">{perf.memoryStandbyGB.toFixed(1)} GB</strong>
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="h-2.5 w-2.5 rounded-[2px] border border-black/15 bg-black/[0.06] dark:border-white/20 dark:bg-white/[0.06]" />
                        Free: <strong className="font-mono-num text-[#17191f] dark:text-[#f1f2f6]">{perf.memoryFreeGB.toFixed(1)} GB</strong>
                      </span>
                    </div>
                  </div>
                </>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  {perf.memorySlots.map((slot) => (
                    <div
                      key={slot.slot}
                      className="rounded-lg border border-black/[0.08] bg-white p-4 text-xs dark:border-white/[0.07] dark:bg-white/[0.03]"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-[#17191f] dark:text-[#f1f2f6]">{slot.slot}</span>
                        <span className="font-mono-num text-[#646978] dark:text-[#a9adbb]">
                          {slot.populated ? `${slot.capacityGB} GB DDR5` : 'Empty slot'}
                        </span>
                      </div>
                      {slot.populated && (
                        <div className="mt-2.5 grid grid-cols-2 gap-y-1.5 text-[#646978] dark:text-[#a9adbb]">
                          <span>Manufacturer</span>
                          <span className="text-right text-[#17191f] dark:text-[#f1f2f6]">{slot.manufacturer}</span>
                          <span>Part number</span>
                          <span className="text-right font-mono-num text-[#17191f] dark:text-[#f1f2f6]">{slot.partNumber}</span>
                          <span>Configured speed</span>
                          <span className="text-right font-mono-num text-[#17191f] dark:text-[#f1f2f6]">{slot.configuredMTs} MT/s</span>
                          <span>Voltage / Temp</span>
                          <span className="text-right font-mono-num text-[#17191f] dark:text-[#f1f2f6]">
                            {slot.voltageV.toFixed(2)} V · {slot.tempC.toFixed(1)} °C
                          </span>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              <UnitProcessPanel
                unitLabel={unitMeta.memory.label}
                accentColor={unitMeta.memory.color}
                frame={inspectedFrame}
                isPinned={activePinnedIdx !== null}
                onClearPin={() => setPinnedFor('memory', null)}
                liveProcesses={processes}
                onStopProcess={onStopProcess}
                onToggleSuspend={onToggleSuspend}
                onGoToProcess={onGoToProcess}
              />
            </>
          )}

          {/* DISK DEVICES */}
          {(selectedDevice === 'disk-0' || selectedDevice === 'disk-1') && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <HardDrive className="h-4 w-4 text-[#f4b446]" />
                    <h2 className="text-lg font-semibold text-[#17191f] dark:text-[#f1f2f6]">
                      {selectedDisk.label}
                    </h2>
                  </div>
                  <p className="text-xs text-[#646978] dark:text-[#8f95a6]">
                    {selectedDisk.model} · {selectedDisk.interfaceName} · {selectedDisk.capacityGB} GB
                  </p>
                </div>

                <div className="flex items-center rounded-md border border-black/10 bg-black/[0.03] p-0.5 text-xs dark:border-white/[0.08] dark:bg-white/[0.04]">
                  {(['overview', 'details'] as const).map((tab) => (
                    <button
                      key={tab}
                      type="button"
                      onClick={() => setDiskSubtab(tab)}
                      className={`whitespace-nowrap rounded px-3 py-1 font-medium capitalize transition-colors ${
                        diskSubtab === tab
                          ? 'bg-white text-[#17191f] shadow-xs dark:bg-white/[0.12] dark:text-[#f1f2f6]'
                          : 'text-[#646978] dark:text-[#a9adbb]'
                      }`}
                    >
                      {tab === 'details' ? 'Health & SMART' : 'Overview'}
                    </button>
                  ))}
                </div>
              </div>

              {diskSubtab === 'overview' ? (
                <>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                    {[
                      { label: 'Active time', value: formatPercent(selectedDisk.activePercent, 1) },
                      { label: 'Read speed', value: formatDiskRate(selectedDisk.readMBps) },
                      { label: 'Write speed', value: formatDiskRate(selectedDisk.writeMBps) },
                      { label: 'Avg response', value: `${selectedDisk.avgResponseMs.toFixed(1)} ms` },
                      { label: 'Temperature', value: `${selectedDisk.tempC} °C` },
                    ].map((m) => (
                      <div
                        key={m.label}
                        className="rounded-md border border-black/[0.08] bg-white px-3 py-2 dark:border-white/[0.07] dark:bg-white/[0.03]"
                      >
                        <div className="text-[11px] text-[#646978] dark:text-[#8f95a6]">{m.label}</div>
                        <div className="mt-0.5 font-mono-num text-sm font-semibold">{m.value}</div>
                      </div>
                    ))}
                  </div>

                  <InteractiveUnitChart
                    testId={`chart-${selectedDevice}`}
                    title={`${selectedDisk.label} Active Time`}
                    subtitle={`Read ${formatDiskRate(selectedDisk.readMBps)} · Write ${formatDiskRate(selectedDisk.writeMBps)}`}
                    topRightLabel="100%"
                    frames={unitHistory[selectedDevice]}
                    accentColor="#f4b446"
                    maxY={100}
                    height={195}
                    pinnedIndex={pinnedByUnit[selectedDevice] ?? null}
                    onPinIndex={(idx) => setPinnedFor(selectedDevice, idx)}
                    formatValue={(v) => formatPercent(v, 1)}
                  />
                </>
              ) : (
                <div className="space-y-4">
                  <div className="grid gap-3 md:grid-cols-2">
                    <div className="rounded-lg border border-black/[0.08] bg-white p-4 text-xs dark:border-white/[0.07] dark:bg-white/[0.03]">
                      <div className="mb-3 flex items-center justify-between">
                        <span className="font-semibold text-[#17191f] dark:text-[#f1f2f6]">Health status</span>
                        <span className="font-semibold text-emerald-600 dark:text-[#4fd18b]">
                          {selectedDisk.healthStatus} · {selectedDisk.remainingLifePct}% life remaining
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-y-2 text-[#646978] dark:text-[#a9adbb]">
                        <span>Temperature</span>
                        <span className="text-right font-mono-num text-[#17191f] dark:text-[#f1f2f6]">
                          {selectedDisk.tempC} °C (warn {selectedDisk.warningTempC} °C)
                        </span>
                        <span>Available spare</span>
                        <span className="text-right font-mono-num text-[#17191f] dark:text-[#f1f2f6]">
                          {selectedDisk.availableSparePct}% (threshold {selectedDisk.spareThresholdPct}%)
                        </span>
                        <span>Total host reads / writes</span>
                        <span className="text-right font-mono-num text-[#17191f] dark:text-[#f1f2f6]">
                          {selectedDisk.totalReadTB} TB / {selectedDisk.totalWrittenTB} TB
                        </span>
                        <span>Power-on hours / Cycles</span>
                        <span className="text-right font-mono-num text-[#17191f] dark:text-[#f1f2f6]">
                          {selectedDisk.powerOnHours.toLocaleString()} h · {selectedDisk.powerCycles}
                        </span>
                        <span>Media errors / Unsafe shutdowns</span>
                        <span className="text-right font-mono-num text-[#17191f] dark:text-[#f1f2f6]">
                          {selectedDisk.mediaErrors} · {selectedDisk.unsafeShutdowns}
                        </span>
                      </div>
                    </div>

                    <div className="rounded-lg border border-black/[0.08] bg-white p-4 text-xs dark:border-white/[0.07] dark:bg-white/[0.03]">
                      <div className="mb-3 font-semibold text-[#17191f] dark:text-[#f1f2f6]">
                        Device information
                      </div>
                      <div className="grid grid-cols-2 gap-y-2 text-[#646978] dark:text-[#a9adbb]">
                        <span>Model</span>
                        <span className="text-right text-[#17191f] dark:text-[#f1f2f6]">{selectedDisk.model}</span>
                        <span>Firmware</span>
                        <span className="text-right font-mono-num text-[#17191f] dark:text-[#f1f2f6]">{selectedDisk.firmware}</span>
                        <span>Interface</span>
                        <span className="text-right text-[#17191f] dark:text-[#f1f2f6]">{selectedDisk.interfaceName}</span>
                        <span>Serial number</span>
                        <span className="flex items-center justify-end gap-1.5 font-mono-num text-[#17191f] dark:text-[#f1f2f6]">
                          {showSerial ? selectedDisk.serial : '••••••••••••••'}
                          <button
                            type="button"
                            onClick={() => setShowSerial((s) => !s)}
                            aria-label={showSerial ? 'Hide serial number' : 'Show serial number'}
                            className="rounded p-0.5 text-[#646978] hover:text-[#17191f] dark:text-[#a9adbb] dark:hover:text-[#f1f2f6]"
                          >
                            {showSerial ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                          </button>
                        </span>
                        <span>Features</span>
                        <span className="text-right text-[#17191f] dark:text-[#f1f2f6]">SMART · TRIM · Volatile Write Cache</span>
                      </div>
                    </div>
                  </div>

                  {/* SMART Attributes */}
                  <div className="overflow-hidden rounded-lg border border-black/[0.08] bg-white dark:border-white/[0.07] dark:bg-white/[0.03]">
                    <div className="flex items-center justify-between border-b border-black/[0.06] px-4 py-2.5 text-xs dark:border-white/[0.07]">
                      <span className="font-semibold text-[#17191f] dark:text-[#f1f2f6]">
                        NVMe SMART / Health Log
                      </span>
                      <div className="flex items-center rounded border border-black/10 p-0.5 dark:border-white/10">
                        <button
                          type="button"
                          onClick={() => setSmartHex(false)}
                          className={`rounded px-2 py-0.5 text-[11px] font-medium ${
                            !smartHex ? 'bg-black/10 dark:bg-white/15' : 'text-[#646978] dark:text-[#a9adbb]'
                          }`}
                        >
                          Decimal
                        </button>
                        <button
                          type="button"
                          onClick={() => setSmartHex(true)}
                          className={`rounded px-2 py-0.5 text-[11px] font-medium ${
                            smartHex ? 'bg-black/10 dark:bg-white/15' : 'text-[#646978] dark:text-[#a9adbb]'
                          }`}
                        >
                          Hex
                        </button>
                      </div>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="border-b border-black/[0.06] text-[11px] text-[#646978] dark:border-white/[0.07] dark:text-[#a9adbb]">
                          <tr>
                            <th className="px-4 py-2 font-medium">ID</th>
                            <th className="px-4 py-2 font-medium">Attribute</th>
                            <th className="px-4 py-2 text-right font-medium">Current</th>
                            <th className="px-4 py-2 text-right font-medium">Threshold</th>
                            <th className="px-4 py-2 text-right font-medium">Raw value</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-black/[0.04] dark:divide-white/[0.05]">
                          {selectedDisk.smartAttributes.map((attr) => (
                            <tr key={attr.id}>
                              <td className="px-4 py-1.5 font-mono-num text-[#646978] dark:text-[#a9adbb]">{attr.id}</td>
                              <td className="px-4 py-1.5 text-[#17191f] dark:text-[#f1f2f6]">{attr.name}</td>
                              <td className="px-4 py-1.5 text-right font-mono-num">{attr.current}</td>
                              <td className="px-4 py-1.5 text-right font-mono-num text-[#646978] dark:text-[#a9adbb]">{attr.threshold}</td>
                              <td className="px-4 py-1.5 text-right font-mono-num">
                                {smartHex ? formatHexRaw(attr.rawDec) : attr.rawDec.toLocaleString()}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}

              <UnitProcessPanel
                unitLabel={unitMeta[selectedDevice].label}
                accentColor={unitMeta[selectedDevice].color}
                frame={inspectedFrame}
                isPinned={activePinnedIdx !== null}
                onClearPin={() => setPinnedFor(selectedDevice, null)}
                liveProcesses={processes}
                onStopProcess={onStopProcess}
                onToggleSuspend={onToggleSuspend}
                onGoToProcess={onGoToProcess}
              />
            </>
          )}

          {/* NETWORK DEVICES (ETHERNET & WI-FI) */}
          {(selectedDevice === 'net-eth' || selectedDevice === 'net-wifi') && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    {selectedNet.kind === 'Ethernet' ? (
                      <Network className="h-4 w-4 text-[#4fd18b]" />
                    ) : (
                      <Wifi className="h-4 w-4 text-[#34d399]" />
                    )}
                    <h2 className="text-lg font-semibold text-[#17191f] dark:text-[#f1f2f6]">
                      {selectedNet.label}
                    </h2>
                  </div>
                  <p className="text-xs text-[#646978] dark:text-[#8f95a6]">
                    {selectedNet.adapterName}
                    {selectedNet.ssid ? ` · SSID: ${selectedNet.ssid}` : ''}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {[
                  { label: 'Receive', value: formatNetRate(selectedNet.receiveMbps) },
                  { label: 'Send', value: formatNetRate(selectedNet.sendMbps) },
                  {
                    label: selectedNet.kind === 'Wi-Fi' ? 'Rx / Tx link speed' : 'Link speed',
                    value:
                      selectedNet.linkSpeedRxMbps === selectedNet.linkSpeedTxMbps
                        ? `${(selectedNet.linkSpeedRxMbps / 1000).toFixed(1)} Gbps`
                        : `${selectedNet.linkSpeedRxMbps} / ${selectedNet.linkSpeedTxMbps} Mbps`,
                  },
                  {
                    label: selectedNet.kind === 'Wi-Fi' ? 'Signal strength' : 'Duplex',
                    value: selectedNet.signalStrengthPct ? `${selectedNet.signalStrengthPct}%` : 'Full duplex',
                  },
                ].map((m) => (
                  <div
                    key={m.label}
                    className="rounded-md border border-black/[0.08] bg-white px-3 py-2 dark:border-white/[0.07] dark:bg-white/[0.03]"
                  >
                    <div className="text-[11px] text-[#646978] dark:text-[#8f95a6]">{m.label}</div>
                    <div className="mt-0.5 font-mono-num text-sm font-semibold">{m.value}</div>
                  </div>
                ))}
              </div>

              <InteractiveUnitChart
                testId={`chart-${selectedDevice}`}
                title={`${selectedNet.label} Throughput`}
                subtitle="Solid: Receive · Dashed: Send · Click any point to see which apps used this adapter"
                frames={unitHistory[selectedDevice]}
                accentColor={selectedNet.kind === 'Ethernet' ? '#4fd18b' : '#34d399'}
                secondaryColor="#4cc2ff"
                secondaryLabel="Send"
                height={205}
                pinnedIndex={pinnedByUnit[selectedDevice] ?? null}
                onPinIndex={(idx) => setPinnedFor(selectedDevice, idx)}
                formatValue={(v) => formatNetRate(v)}
              />

              <UnitProcessPanel
                unitLabel={unitMeta[selectedDevice].label}
                accentColor={unitMeta[selectedDevice].color}
                frame={inspectedFrame}
                isPinned={activePinnedIdx !== null}
                onClearPin={() => setPinnedFor(selectedDevice, null)}
                liveProcesses={processes}
                onStopProcess={onStopProcess}
                onToggleSuspend={onToggleSuspend}
                onGoToProcess={onGoToProcess}
              />

              {/* Adapter addresses with copy buttons */}
              <div className="grid gap-2 rounded-lg border border-black/[0.08] bg-white p-4 text-xs sm:grid-cols-3 dark:border-white/[0.07] dark:bg-white/[0.03]">
                {[
                  { key: 'ipv4', label: 'IPv4 address', value: selectedNet.ipv4 },
                  { key: 'ipv6', label: 'IPv6 address', value: selectedNet.ipv6 },
                  { key: 'mac', label: 'Physical (MAC)', value: selectedNet.mac },
                ].map((addr) => (
                  <div key={addr.key} className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-[11px] text-[#646978] dark:text-[#8f95a6]">{addr.label}</div>
                      <div className="truncate font-mono-num font-medium">{addr.value}</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopy(addr.key, addr.value)}
                      aria-label={`Copy ${addr.label}`}
                      className="shrink-0 rounded p-1.5 text-[#646978] hover:bg-black/[0.05] hover:text-[#17191f] dark:text-[#a9adbb] dark:hover:bg-white/[0.08] dark:hover:text-[#f1f2f6]"
                    >
                      {copiedKey === addr.key ? <Check className="h-3.5 w-3.5 text-[#4fd18b]" /> : <Copy className="h-3.5 w-3.5" />}
                    </button>
                  </div>
                ))}
              </div>
            </>
          )}

          {/* GPU 0 (COMPUTE + DEDICATED VRAM — BOTH INDEPENDENTLY CLICKABLE!) */}
          {selectedDevice === 'gpu-0' && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold text-[#17191f] dark:text-[#f1f2f6]">
                    {gpu.label}
                  </h2>
                  <p className="text-xs text-[#646978] dark:text-[#8f95a6]">
                    {gpu.model} · Driver {gpu.driverVersion} · {gpu.pcieLink}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <div className="flex items-center rounded-md border border-black/10 bg-black/[0.03] p-0.5 text-xs dark:border-white/[0.08] dark:bg-white/[0.04]">
                    <button
                      type="button"
                      onClick={() => setGpuActiveUnit('gpu-0')}
                      className={`whitespace-nowrap rounded px-2.5 py-1 font-medium transition-colors ${
                        gpuActiveUnit === 'gpu-0'
                          ? 'bg-white text-[#17191f] shadow-xs dark:bg-white/[0.12] dark:text-[#f1f2f6]'
                          : 'text-[#646978] dark:text-[#a9adbb]'
                      }`}
                    >
                      Inspect GPU Compute
                    </button>
                    <button
                      type="button"
                      onClick={() => setGpuActiveUnit('gpu-0-vram')}
                      className={`whitespace-nowrap rounded px-2.5 py-1 font-medium transition-colors ${
                        gpuActiveUnit === 'gpu-0-vram'
                          ? 'bg-white text-[#17191f] shadow-xs dark:bg-white/[0.12] dark:text-[#f1f2f6]'
                          : 'text-[#646978] dark:text-[#a9adbb]'
                      }`}
                    >
                      Inspect GPU VRAM
                    </button>
                  </div>

                  <div className="flex items-center rounded-md border border-black/10 bg-black/[0.03] p-0.5 text-xs dark:border-white/[0.08] dark:bg-white/[0.04]">
                    {(['overview', 'details'] as const).map((tab) => (
                      <button
                        key={tab}
                        type="button"
                        onClick={() => setGpuSubtab(tab)}
                        className={`whitespace-nowrap rounded px-2.5 py-1 font-medium capitalize transition-colors ${
                          gpuSubtab === tab
                            ? 'bg-white text-[#17191f] shadow-xs dark:bg-white/[0.12] dark:text-[#f1f2f6]'
                            : 'text-[#646978] dark:text-[#a9adbb]'
                        }`}
                      >
                        {tab}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                {[
                  { label: 'GPU Utilization', value: formatPercent(gpu.utilization, 1) },
                  { label: 'Dedicated VRAM', value: `${gpu.dedicatedUsedGB.toFixed(1)} / ${gpu.dedicatedTotalGB.toFixed(0)} GB` },
                  { label: 'Temp / Hotspot', value: `${gpu.tempC} °C / ${gpu.hotspotTempC} °C` },
                  { label: 'Power draw', value: `${gpu.powerW} / ${gpu.powerLimitW} W` },
                  { label: 'Clock / Fan', value: `${gpu.clockMHz} MHz · ${gpu.fanRpm} RPM` },
                ].map((m) => (
                  <div
                    key={m.label}
                    className="rounded-md border border-black/[0.08] bg-white px-3 py-2 dark:border-white/[0.07] dark:bg-white/[0.03]"
                  >
                    <div className="text-[11px] text-[#646978] dark:text-[#8f95a6]">{m.label}</div>
                    <div className="mt-0.5 font-mono-num text-sm font-semibold">{m.value}</div>
                  </div>
                ))}
              </div>

              {gpuSubtab === 'overview' ? (
                <>
                  {/* Dual clickable charts: GPU Utilization AND Dedicated GPU VRAM */}
                  <div className="grid gap-3 xl:grid-cols-2">
                    <InteractiveUnitChart
                      testId="chart-gpu-0"
                      title="GPU 0 Compute / 3D Utilization"
                      subtitle="Click graph to inspect GPU compute processes"
                      topRightLabel="100%"
                      frames={unitHistory['gpu-0']}
                      accentColor="#ff7aa8"
                      maxY={100}
                      height={175}
                      pinnedIndex={pinnedByUnit['gpu-0'] ?? null}
                      onPinIndex={(idx) => setPinnedFor('gpu-0', idx)}
                      isSelectedUnit={gpuActiveUnit === 'gpu-0'}
                      onSelectUnit={() => setGpuActiveUnit('gpu-0')}
                      formatValue={(v) => formatPercent(v, 1)}
                    />
                    <InteractiveUnitChart
                      testId="chart-gpu-0-vram"
                      title="GPU 0 Dedicated VRAM"
                      subtitle="Click graph to inspect VRAM consumers"
                      topRightLabel={`${gpu.dedicatedTotalGB.toFixed(0)} GB`}
                      frames={unitHistory['gpu-0-vram']}
                      accentColor="#c084fc"
                      maxY={100}
                      height={175}
                      pinnedIndex={pinnedByUnit['gpu-0-vram'] ?? null}
                      onPinIndex={(idx) => setPinnedFor('gpu-0-vram', idx)}
                      isSelectedUnit={gpuActiveUnit === 'gpu-0-vram'}
                      onSelectUnit={() => setGpuActiveUnit('gpu-0-vram')}
                      formatValue={(v) =>
                        `${((v / 100) * gpu.dedicatedTotalGB).toFixed(2)} GB (${v.toFixed(0)}%)`
                      }
                    />
                  </div>

                  {/* GPU Engines Strip */}
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                    {gpu.engines.map((eng) => (
                      <button
                        key={eng.name}
                        type="button"
                        onClick={() => {
                          setGpuActiveUnit('gpu-0');
                          setPinnedFor('gpu-0', unitHistory['gpu-0'].length - 1);
                        }}
                        className="rounded-md border border-black/[0.08] bg-white p-2.5 text-left transition-colors hover:border-[#ff7aa8]/50 dark:border-white/[0.07] dark:bg-white/[0.03]"
                      >
                        <div className="mb-1 flex items-center justify-between text-xs">
                          <span className="font-medium text-[#17191f] dark:text-[#f1f2f6]">{eng.name}</span>
                          <span className="font-mono-num text-[#646978] dark:text-[#a9adbb]">
                            {Math.round(eng.usage)}%
                          </span>
                        </div>
                        <Sparkline values={eng.history} color="#ff7aa8" width={180} height={36} max={100} responsive />
                      </button>
                    ))}
                  </div>
                </>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="rounded-lg border border-black/[0.08] bg-white p-4 text-xs dark:border-white/[0.07] dark:bg-white/[0.03]">
                    <div className="mb-2.5 font-semibold">Thermal & Power Sensors</div>
                    <div className="grid grid-cols-2 gap-y-2 text-[#646978] dark:text-[#a9adbb]">
                      <span>GPU Temperature</span>
                      <span className="text-right font-mono-num text-[#17191f] dark:text-[#f1f2f6]">{gpu.tempC} °C</span>
                      <span>Hotspot Temperature</span>
                      <span className="text-right font-mono-num text-[#17191f] dark:text-[#f1f2f6]">{gpu.hotspotTempC} °C</span>
                      <span>Board Power Draw</span>
                      <span className="text-right font-mono-num text-[#17191f] dark:text-[#f1f2f6]">{gpu.powerW} W / {gpu.powerLimitW} W</span>
                      <span>Fan Speed</span>
                      <span className="text-right font-mono-num text-[#17191f] dark:text-[#f1f2f6]">{gpu.fanRpm} RPM</span>
                    </div>
                  </div>
                  <div className="rounded-lg border border-black/[0.08] bg-white p-4 text-xs dark:border-white/[0.07] dark:bg-white/[0.03]">
                    <div className="mb-2.5 font-semibold">Memory & Bus</div>
                    <div className="grid grid-cols-2 gap-y-2 text-[#646978] dark:text-[#a9adbb]">
                      <span>Dedicated GPU Memory</span>
                      <span className="text-right font-mono-num text-[#17191f] dark:text-[#f1f2f6]">
                        {gpu.dedicatedUsedGB.toFixed(2)} / {gpu.dedicatedTotalGB.toFixed(1)} GB GDDR6X
                      </span>
                      <span>Shared GPU Memory</span>
                      <span className="text-right font-mono-num text-[#17191f] dark:text-[#f1f2f6]">
                        {gpu.sharedUsedGB.toFixed(2)} / {gpu.sharedTotalGB.toFixed(1)} GB
                      </span>
                      <span>PCIe Link</span>
                      <span className="text-right font-mono-num text-[#17191f] dark:text-[#f1f2f6]">{gpu.pcieLink}</span>
                      <span>Graphics Clock</span>
                      <span className="text-right font-mono-num text-[#17191f] dark:text-[#f1f2f6]">{gpu.clockMHz} MHz</span>
                    </div>
                  </div>
                </div>
              )}

              <UnitProcessPanel
                unitLabel={unitMeta[gpuActiveUnit].label}
                accentColor={unitMeta[gpuActiveUnit].color}
                frame={inspectedFrame}
                isPinned={activePinnedIdx !== null}
                onClearPin={() => setPinnedFor(gpuActiveUnit, null)}
                liveProcesses={processes}
                onStopProcess={onStopProcess}
                onToggleSuspend={onToggleSuspend}
                onGoToProcess={onGoToProcess}
              />
            </>
          )}

          {/* NPU DEVICE */}
          {selectedDevice === 'npu-0' && (
            <>
              <div>
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-[#38bdf8]" />
                  <h2 className="text-lg font-semibold text-[#17191f] dark:text-[#f1f2f6]">
                    {npu.label}
                  </h2>
                </div>
                <p className="text-xs text-[#646978] dark:text-[#8f95a6]">
                  {npu.model} · Driver {npu.driverVersion} · Shared NPU memory {npu.memoryUsedMB} / {npu.memoryTotalMB} MB
                </p>
              </div>

              <InteractiveUnitChart
                testId="chart-npu-0"
                title="NPU 0 Utilization"
                subtitle="Click anywhere on graph to inspect processes running inference on NPU"
                topRightLabel="100%"
                frames={unitHistory['npu-0']}
                accentColor="#38bdf8"
                maxY={100}
                height={205}
                pinnedIndex={pinnedByUnit['npu-0'] ?? null}
                onPinIndex={(idx) => setPinnedFor('npu-0', idx)}
                formatValue={(v) => formatPercent(v, 1)}
              />

              <UnitProcessPanel
                unitLabel={unitMeta['npu-0'].label}
                accentColor={unitMeta['npu-0'].color}
                frame={inspectedFrame}
                isPinned={activePinnedIdx !== null}
                onClearPin={() => setPinnedFor('npu-0', null)}
                liveProcesses={processes}
                onStopProcess={onStopProcess}
                onToggleSuspend={onToggleSuspend}
                onGoToProcess={onGoToProcess}
              />
            </>
          )}
        </div>
      </div>
    </div>
  );
}
