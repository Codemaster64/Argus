import { Fragment, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  EyeOff,
  FileSearch,
  Leaf,
  PanelRight,
  Pause,
  Play,
  Search,
  Shield,
  Square,
  Star,
  X,
} from 'lucide-react';
import { ProcessIcon } from '../components/ProcessIcon';
import { Sparkline } from '../components/Sparkline';
import {
  computeHeatAlpha,
  estimatePowerRating,
  formatDiskRate,
  formatMemoryMB,
  formatNetRate,
  formatPercent,
} from '../engine/format';
import {
  aggregateAppGroups,
  buildProcessTree,
  flattenProcessTree,
  sortAppGroups,
  type SortColumn,
  type SortDirection,
} from '../engine/processTree';
import { matchesProcessQuery } from '../engine/search';
import { buildInspectData } from '../engine/seed';
import { computeTreemapLayout, type TreemapInputItem } from '../engine/treemap';
import type {
  ArgusSettings,
  PriorityClass,
  ProcessCategory,
  ProcessRecord,
  ProcessViewMode,
  SystemPerformance,
} from '../types/argus';
import type { DeviceTabId } from './PerformanceView';

interface ProcessesViewProps {
  processes: ProcessRecord[];
  perf: SystemPerformance;
  settings: ArgusSettings;
  selectedPid: number | null;
  onSelectPid: (pid: number | null) => void;
  onStopProcess: (pid: number) => void;
  onStopGroup: (groupId: string) => void;
  onToggleEfficiency: (pid: number) => void;
  onToggleSuspend: (pid: number) => void;
  onChangePriority: (pid: number, priority: PriorityClass) => void;
  onToggleFeaturedImage: (imageName: string) => void;
  onUpdateSettings: (patch: Partial<ArgusSettings>) => void;
  onJumpToDevice: (device: DeviceTabId) => void;
}

const PRIORITIES: PriorityClass[] = [
  'Realtime',
  'High',
  'Above normal',
  'Normal',
  'Below normal',
  'Idle',
];

export function ProcessesView({
  processes,
  perf,
  settings,
  selectedPid,
  onSelectPid,
  onStopProcess,
  onStopGroup,
  onToggleEfficiency,
  onToggleSuspend,
  onChangePriority,
  onToggleFeaturedImage,
  onUpdateSettings,
  onJumpToDevice,
}: ProcessesViewProps) {
  const [viewMode, setViewMode] = useState<ProcessViewMode>('apps');
  const [distMetric, setDistMetric] = useState<'cpu' | 'memory'>('cpu');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortCol, setSortCol] = useState<SortColumn>('cpu');
  const [sortDir, setSortDir] = useState<SortDirection>('desc');
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(() => new Set(['grp-edge', 'grp-vscode']));
  const [expandedTreePids, setExpandedTreePids] = useState<Set<number>>(() => new Set([2048, 5112, 4120]));
  const [collapsedCategories, setCollapsedCategories] = useState<Set<ProcessCategory>>(() => new Set());
  const [showDetailsPane, setShowDetailsPane] = useState(true);
  const [inspectPid, setInspectPid] = useState<number | null>(null);
  const [inspectTab, setInspectTab] = useState<'handles' | 'files' | 'modules' | 'threads'>('handles');

  useEffect(() => {
    if (inspectPid === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setInspectPid(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [inspectPid]);

  const filteredProcesses = useMemo(() => {
    return processes.filter((p) => {
      if (settings.hideSystemProcesses && p.category === 'windows' && p.imageName !== 'explorer.exe') {
        return false;
      }
      if (settings.showOnlyFeatured) {
        const lowerImg = p.imageName.toLowerCase();
        const isFeat = settings.featuredImages.some((f) => lowerImg.includes(f.toLowerCase()));
        if (!isFeat) return false;
      }
      return matchesProcessQuery(p, searchQuery);
    });
  }, [processes, settings.hideSystemProcesses, settings.showOnlyFeatured, settings.featuredImages, searchQuery]);

  const appGroups = useMemo(() => {
    const grouped = aggregateAppGroups(filteredProcesses);
    return sortAppGroups(grouped, sortCol, sortDir);
  }, [filteredProcesses, sortCol, sortDir]);

  const sortedFlatList = useMemo(() => {
    const factor = sortDir === 'asc' ? 1 : -1;
    return [...filteredProcesses].sort((a, b) => {
      switch (sortCol) {
        case 'name':
          return a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }) * factor;
        case 'pid':
          return (a.pid - b.pid) * factor;
        case 'cpu':
          return (a.cpuPercent - b.cpuPercent) * factor;
        case 'memory':
          return (a.memoryMB - b.memoryMB) * factor;
        case 'disk':
          return (a.diskMBps - b.diskMBps) * factor;
        case 'network':
          return (a.networkMbps - b.networkMbps) * factor;
        case 'gpu':
          return (a.gpuPercent - b.gpuPercent) * factor;
        case 'gpuMemory':
          return (a.gpuMemoryMB - b.gpuMemoryMB) * factor;
      }
    });
  }, [filteredProcesses, sortCol, sortDir]);

  const flatTree = useMemo(() => {
    const roots = buildProcessTree(filteredProcesses);
    return flattenProcessTree(roots, expandedTreePids, searchQuery.trim().length > 0);
  }, [filteredProcesses, expandedTreePids, searchQuery]);

  const treemapRects = useMemo(() => {
    const colors = ['#46cff4', '#9b8cff', '#f4b446', '#4fd18b', '#ff7aa8', '#60a5fa', '#fb923c', '#34d399'];
    const items: TreemapInputItem[] = [];

    if (distMetric === 'cpu') {
      let used = 0;
      appGroups.forEach((g, idx) => {
        if (g.cpuPercent >= 0.3) {
          used += g.cpuPercent;
          items.push({
            id: g.groupId,
            label: g.name,
            subtitle: `${g.cpuPercent.toFixed(1)}%`,
            value: g.cpuPercent,
            processCount: g.members.length,
            kind: 'process',
            color: colors[idx % colors.length],
          });
        }
      });
      const idle = Math.max(2, 100 - used);
      items.push({
        id: 'idle',
        label: 'Idle',
        subtitle: `${idle.toFixed(1)}%`,
        value: idle,
        processCount: 0,
        kind: 'idle',
        color: '#343741',
      });
    } else {
      let usedMB = 0;
      appGroups.forEach((g, idx) => {
        if (g.memoryMB >= 30) {
          usedMB += g.memoryMB;
          items.push({
            id: g.groupId,
            label: g.name,
            subtitle: formatMemoryMB(g.memoryMB),
            value: g.memoryMB,
            processCount: g.members.length,
            kind: 'process',
            color: colors[idx % colors.length],
          });
        }
      });
      const totalMB = perf.memoryTotalGB * 1024;
      const freeMB = Math.max(512, totalMB - usedMB);
      items.push({
        id: 'idle',
        label: 'Available',
        subtitle: formatMemoryMB(freeMB),
        value: freeMB,
        processCount: 0,
        kind: 'idle',
        color: '#343741',
      });
    }
    return computeTreemapLayout(items, 1000, 440);
  }, [appGroups, distMetric, perf.memoryTotalGB]);

  const selectedProcess = useMemo(
    () => processes.find((p) => p.pid === selectedPid) ?? null,
    [processes, selectedPid],
  );

  const inspectProcess = useMemo(
    () => processes.find((p) => p.pid === inspectPid) ?? null,
    [processes, inspectPid],
  );

  const inspectData = useMemo(
    () => (inspectProcess ? buildInspectData(inspectProcess) : null),
    [inspectProcess],
  );

  const handleSort = (col: SortColumn) => {
    if (sortCol === col) {
      setSortDir((d) => (d === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortCol(col);
      setSortDir(col === 'name' ? 'asc' : 'desc');
    }
  };

  const toggleGroupExpand = (id: string) => {
    setExpandedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleTreeExpand = (pid: number) => {
    setExpandedTreePids((prev) => {
      const next = new Set(prev);
      if (next.has(pid)) next.delete(pid);
      else next.add(pid);
      return next;
    });
  };

  const toggleCategory = (cat: ProcessCategory) => {
    setCollapsedCategories((prev) => {
      const next = new Set(prev);
      if (next.has(cat)) next.delete(cat);
      else next.add(cat);
      return next;
    });
  };

  const categories: { key: ProcessCategory; title: string }[] = [
    { key: 'app', title: 'Apps' },
    { key: 'background', title: 'Background processes' },
    { key: 'windows', title: 'Windows processes' },
  ];

  const renderMarks = (p: {
    notResponding?: boolean;
    leakSuspected?: boolean;
    efficiencyMode: boolean;
    suspended: boolean;
    elevated: boolean;
    unsigned?: boolean;
    architecture?: '64-bit' | '32-bit';
  }) => (
    <span className="inline-flex shrink-0 items-center gap-1.5 text-[11px]">
      {p.notResponding && (
        <span className="font-medium text-amber-600 dark:text-[#f4b446]">Not responding</span>
      )}
      {p.leakSuspected && (
        <span
          title="Steady memory growth detected"
          className="inline-flex items-center gap-0.5 font-medium text-amber-600 dark:text-[#f4b446]"
        >
          <AlertTriangle className="h-3 w-3" />
          Leak?
        </span>
      )}
      {p.efficiencyMode && (
        <span title="Efficiency mode enabled" className="text-emerald-600 dark:text-[#4fd18b]">
          <Leaf className="h-3 w-3" />
        </span>
      )}
      {p.suspended && (
        <span className="font-medium text-[#0067c0] dark:text-[#4cc2ff]">Suspended</span>
      )}
      {p.elevated && (
        <span title="Running as administrator" className="text-[#646978] dark:text-[#a9adbb]">
          <Shield className="h-3 w-3" />
        </span>
      )}
      {p.architecture === '32-bit' && (
        <span className="text-[#646978] dark:text-[#6f7384]">32-bit</span>
      )}
      {p.unsigned && (
        <span className="text-[#646978] dark:text-[#6f7384]">Unsigned</span>
      )}
    </span>
  );

  const heatCell = (val: number, max: number) => {
    const alpha = computeHeatAlpha(val, max);
    return alpha > 0 ? { backgroundColor: `rgba(244, 170, 60, ${alpha})` } : undefined;
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* Overview Sparkline Band (clickable jump to Performance) */}
      {settings.showOverviewBand && (
        <div className="grid shrink-0 grid-cols-2 gap-2 border-b border-black/[0.07] bg-[#eef0f4]/60 px-4 py-2 sm:grid-cols-5 dark:border-white/[0.07] dark:bg-[#191a1e]/60">
          {[
            {
              id: 'cpu' as DeviceTabId,
              label: 'CPU',
              value: `${Math.round(perf.cpuUtilization)}% · ${perf.cpuClockGHz.toFixed(2)} GHz`,
              color: '#46cff4',
              data: perf.cpuHistory.slice(-24),
              max: 100,
            },
            {
              id: 'memory' as DeviceTabId,
              label: 'Memory',
              value: `${perf.memoryInUseGB.toFixed(1)} / ${perf.memoryTotalGB.toFixed(0)} GB`,
              color: '#9b8cff',
              data: perf.memoryHistory.slice(-24),
              max: 100,
            },
            {
              id: 'disk-0' as DeviceTabId,
              label: 'Disk',
              value: formatDiskRate(
                perf.disks[0].readMBps + perf.disks[0].writeMBps + perf.disks[1].readMBps + perf.disks[1].writeMBps,
              ),
              color: '#f4b446',
              data: perf.disks[1].history.slice(-24),
              max: 100,
            },
            {
              id: 'net-eth' as DeviceTabId,
              label: 'Ethernet',
              value: `↓ ${formatNetRate(perf.networks[0].receiveMbps)}`,
              color: '#4fd18b',
              data: perf.networks[0].historyRx.slice(-24),
              max: Math.max(100, ...perf.networks[0].historyRx),
            },
            {
              id: 'gpu-0' as DeviceTabId,
              label: 'GPU 0',
              value: `${Math.round(perf.gpus[0].utilization)}% · ${perf.gpus[0].dedicatedUsedGB.toFixed(1)} GB`,
              color: '#ff7aa8',
              data: perf.gpus[0].history.slice(-24),
              max: 100,
            },
          ].map((tile) => (
            <button
              key={tile.id}
              type="button"
              onClick={() => onJumpToDevice(tile.id)}
              className="flex items-center justify-between gap-2 rounded-md border border-black/[0.07] bg-white px-2.5 py-1.5 text-left transition-colors hover:border-[#0067c0]/40 dark:border-white/[0.07] dark:bg-white/[0.03] dark:hover:border-[#4cc2ff]/40"
            >
              <div className="min-w-0">
                <div className="text-[11px] font-semibold text-[#17191f] dark:text-[#f1f2f6]">
                  {tile.label}
                </div>
                <div className="truncate font-mono-num text-[11px] text-[#646978] dark:text-[#a9adbb]">
                  {tile.value}
                </div>
              </div>
              <Sparkline values={tile.data} color={tile.color} width={44} height={18} max={tile.max} />
            </button>
          ))}
        </div>
      )}

      {/* Page Toolbar */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-black/[0.07] px-4 py-2 dark:border-white/[0.07]">
        <div className="flex flex-wrap items-center gap-2">
          {/* View mode switcher */}
          <div
            role="tablist"
            aria-label="Process view mode"
            className="flex items-center rounded-md border border-black/10 bg-black/[0.03] p-0.5 text-xs dark:border-white/[0.08] dark:bg-white/[0.05]"
          >
            {(
              [
                { id: 'apps', label: 'Apps' },
                { id: 'tree', label: 'Tree' },
                { id: 'list', label: 'List' },
                { id: 'distribution', label: 'Distribution' },
              ] as const
            ).map((v) => (
              <button
                key={v.id}
                type="button"
                role="tab"
                aria-selected={viewMode === v.id}
                onClick={() => setViewMode(v.id)}
                className={`whitespace-nowrap rounded px-2.5 py-1 font-medium transition-colors ${
                  viewMode === v.id
                    ? 'bg-white text-[#17191f] shadow-xs dark:bg-white/[0.12] dark:text-[#f1f2f6]'
                    : 'text-[#646978] hover:text-[#17191f] dark:text-[#a9adbb] dark:hover:text-[#f1f2f6]'
                }`}
              >
                {v.label}
              </button>
            ))}
          </div>

          {viewMode === 'distribution' && (
            <div className="flex items-center rounded-md border border-black/10 bg-black/[0.03] p-0.5 text-xs dark:border-white/[0.08] dark:bg-white/[0.05]">
              <button
                type="button"
                onClick={() => setDistMetric('cpu')}
                className={`whitespace-nowrap rounded px-2.5 py-1 font-medium ${
                  distMetric === 'cpu'
                    ? 'bg-white text-[#17191f] shadow-xs dark:bg-white/[0.12] dark:text-[#f1f2f6]'
                    : 'text-[#646978] dark:text-[#a9adbb]'
                }`}
              >
                CPU share
              </button>
              <button
                type="button"
                onClick={() => setDistMetric('memory')}
                className={`whitespace-nowrap rounded px-2.5 py-1 font-medium ${
                  distMetric === 'memory'
                    ? 'bg-white text-[#17191f] shadow-xs dark:bg-white/[0.12] dark:text-[#f1f2f6]'
                    : 'text-[#646978] dark:text-[#a9adbb]'
                }`}
              >
                Memory share
              </button>
            </div>
          )}

          {/* Search box */}
          <div className="relative flex-1 sm:w-80 sm:flex-none">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#646978] dark:text-[#a9adbb]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search name, pid:, path:, cmd: or a | b"
              aria-label="Search processes"
              className="w-full rounded-md border border-black/10 bg-white py-1 pr-7 pl-8 text-xs text-[#17191f] placeholder:text-[#646978] focus:border-[#0067c0] focus:outline-none dark:border-white/[0.09] dark:bg-white/[0.06] dark:text-[#f1f2f6] dark:placeholder:text-[#6f7384] dark:focus:border-[#4cc2ff]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear process search"
                className="absolute top-1/2 right-1.5 -translate-y-1/2 rounded p-0.5 text-[#646978] hover:text-[#17191f] dark:text-[#a9adbb] dark:hover:text-[#f1f2f6]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Right utility toggles */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onUpdateSettings({ showOnlyFeatured: !settings.showOnlyFeatured })}
            aria-pressed={settings.showOnlyFeatured}
            title="Show only featured watchlist processes"
            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
              settings.showOnlyFeatured
                ? 'border-[#0067c0]/40 bg-[#0067c0]/10 text-[#0067c0] dark:border-[#4cc2ff]/40 dark:bg-[#4cc2ff]/15 dark:text-[#4cc2ff]'
                : 'border-black/10 text-[#646978] hover:text-[#17191f] dark:border-white/10 dark:text-[#a9adbb] dark:hover:text-[#f1f2f6]'
            }`}
          >
            <Star className="h-3.5 w-3.5" />
            Featured
          </button>

          <button
            type="button"
            onClick={() => onUpdateSettings({ hideSystemProcesses: !settings.hideSystemProcesses })}
            aria-pressed={settings.hideSystemProcesses}
            title="Hide Windows system processes"
            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
              settings.hideSystemProcesses
                ? 'border-[#0067c0]/40 bg-[#0067c0]/10 text-[#0067c0] dark:border-[#4cc2ff]/40 dark:bg-[#4cc2ff]/15 dark:text-[#4cc2ff]'
                : 'border-black/10 text-[#646978] hover:text-[#17191f] dark:border-white/10 dark:text-[#a9adbb] dark:hover:text-[#f1f2f6]'
            }`}
          >
            <EyeOff className="h-3.5 w-3.5" />
            Hide system
          </button>

          <button
            type="button"
            onClick={() => setShowDetailsPane((v) => !v)}
            aria-pressed={showDetailsPane}
            title="Toggle details pane"
            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border px-2.5 py-1 text-xs font-medium transition-colors ${
              showDetailsPane
                ? 'border-[#0067c0]/40 bg-[#0067c0]/10 text-[#0067c0] dark:border-[#4cc2ff]/40 dark:bg-[#4cc2ff]/15 dark:text-[#4cc2ff]'
                : 'border-black/10 text-[#646978] hover:text-[#17191f] dark:border-white/10 dark:text-[#a9adbb] dark:hover:text-[#f1f2f6]'
            }`}
          >
            <PanelRight className="h-3.5 w-3.5" />
            Details
          </button>
        </div>
      </div>

      {/* Main Split: Process Table / Treemap + Docked Details Pane */}
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <div className="min-h-0 flex-1 overflow-auto">
          {viewMode === 'distribution' ? (
            <div className="p-4">
              <div className="mb-2 flex items-center justify-between text-xs text-[#646978] dark:text-[#a9adbb]">
                <span>
                  Click any block to inspect its processes · Showing {distMetric === 'cpu' ? 'CPU' : 'Memory'} distribution
                </span>
                <span className="font-mono-num">
                  {filteredProcesses.length} / {processes.length} processes
                </span>
              </div>
              <div className="relative w-full overflow-hidden rounded-lg border border-black/10 bg-[#1a1c22] dark:border-white/10">
                <svg viewBox="0 0 1000 440" className="h-[440px] w-full">
                  {treemapRects.map((rect) => {
                    const isIdle = rect.kind === 'idle';
                    const targetGroup = appGroups.find((g) => g.groupId === rect.id);
                    const isSelected = Boolean(targetGroup?.members.some((m) => m.pid === selectedPid));
                    const canShowText = rect.width > 82 && rect.height > 36;
                    return (
                      <g
                        key={rect.id}
                        className={isIdle ? '' : 'cursor-pointer'}
                        onClick={() => {
                          if (targetGroup && targetGroup.members[0]) {
                            onSelectPid(targetGroup.members[0].pid);
                          }
                        }}
                      >
                        <rect
                          x={rect.x + 1.5}
                          y={rect.y + 1.5}
                          width={Math.max(0, rect.width - 3)}
                          height={Math.max(0, rect.height - 3)}
                          rx={4}
                          fill={rect.color}
                          fillOpacity={isIdle ? 0.45 : isSelected ? 0.92 : 0.72}
                          stroke={isSelected ? '#ffffff' : 'rgba(255,255,255,0.12)'}
                          strokeWidth={isSelected ? 2 : 1}
                        />
                        {canShowText && (
                          <>
                            <text
                              x={rect.x + 10}
                              y={rect.y + 20}
                              fontSize="12"
                              fontWeight="600"
                              fill="#ffffff"
                            >
                              {rect.label.length > Math.floor(rect.width / 8)
                                ? `${rect.label.slice(0, Math.max(4, Math.floor(rect.width / 8) - 1))}…`
                                : rect.label}
                            </text>
                            <text
                              x={rect.x + 10}
                              y={rect.y + 35}
                              fontSize="11"
                              fill="rgba(255,255,255,0.85)"
                              className="font-mono-num"
                            >
                              {rect.subtitle}
                            </text>
                          </>
                        )}
                      </g>
                    );
                  })}
                </svg>
              </div>
            </div>
          ) : (
            <table className="w-full min-w-[740px] border-collapse text-left text-xs">
              <thead className="sticky top-0 z-10 border-b border-black/[0.08] bg-[#f3f4f7] text-[11px] text-[#646978] dark:border-white/[0.08] dark:bg-[#202126] dark:text-[#a9adbb]">
                <tr>
                  {(
                    [
                      { id: 'name', label: `Name (${filteredProcesses.length})`, align: 'left' },
                      { id: 'pid', label: 'PID', align: 'right' },
                      { id: 'cpu', label: 'CPU', align: 'right' },
                      { id: 'memory', label: 'Memory', align: 'right' },
                      { id: 'disk', label: 'Disk', align: 'right' },
                      { id: 'network', label: 'Network', align: 'right' },
                      { id: 'gpu', label: 'GPU', align: 'right' },
                      { id: 'gpuMemory', label: 'VRAM', align: 'right' },
                    ] as const
                  ).map((col) => (
                    <th key={col.id} className={`px-3 py-2 font-medium ${col.align === 'right' ? 'text-right' : 'text-left'}`}>
                      <button
                        type="button"
                        onClick={() => handleSort(col.id)}
                        className={`inline-flex items-center gap-1 whitespace-nowrap hover:text-[#17191f] dark:hover:text-[#f1f2f6] ${
                          sortCol === col.id ? 'font-semibold text-[#0067c0] dark:text-[#4cc2ff]' : ''
                        }`}
                      >
                        {col.label}
                        {sortCol === col.id && <span>{sortDir === 'desc' ? '↓' : '↑'}</span>}
                      </button>
                    </th>
                  ))}
                </tr>
              </thead>

              <tbody className="divide-y divide-black/[0.04] dark:divide-white/[0.04]">
                {/* APPS VIEW */}
                {viewMode === 'apps' &&
                  categories.map((cat) => {
                    const catGroups = appGroups.filter((g) => g.category === cat.key);
                    if (catGroups.length === 0) return null;
                    const collapsed = collapsedCategories.has(cat.key) && !searchQuery;
                    const catCpu = catGroups.reduce((s, g) => s + g.cpuPercent, 0);
                    const catMem = catGroups.reduce((s, g) => s + g.memoryMB, 0);
                    const catProcCount = catGroups.reduce((s, g) => s + g.members.length, 0);

                    return (
                      <Fragment key={`cat-${cat.key}`}>
                        <tr className="bg-black/[0.025] dark:bg-white/[0.03]">
                          <td colSpan={2} className="px-3 py-1.5">
                            <button
                              type="button"
                              onClick={() => toggleCategory(cat.key)}
                              className="inline-flex items-center gap-1.5 font-semibold text-[#17191f] dark:text-[#f1f2f6]"
                            >
                              {collapsed ? (
                                <ChevronRight className="h-3.5 w-3.5 text-[#646978] dark:text-[#a9adbb]" />
                              ) : (
                                <ChevronDown className="h-3.5 w-3.5 text-[#646978] dark:text-[#a9adbb]" />
                              )}
                              <span>{cat.title}</span>
                              <span className="font-mono-num text-[11px] font-normal text-[#646978] dark:text-[#8f95a6]">
                                · {catGroups.length} ({catProcCount})
                              </span>
                            </button>
                          </td>
                          <td className="px-3 py-1.5 text-right font-mono-num text-[11px] text-[#646978] dark:text-[#8f95a6]">
                            {formatPercent(catCpu, 1)}
                          </td>
                          <td className="px-3 py-1.5 text-right font-mono-num text-[11px] text-[#646978] dark:text-[#8f95a6]">
                            {formatMemoryMB(catMem)}
                          </td>
                          <td colSpan={4} />
                        </tr>

                        {!collapsed &&
                          catGroups.map((group) => {
                            const hasMultiple = group.members.length > 1;
                            const isExpanded = hasMultiple && (expandedGroups.has(group.groupId) || Boolean(searchQuery));
                            const lead = group.members[0];
                            const isGroupSelected = lead.pid === selectedPid;

                            return (
                              <Fragment key={group.groupId}>
                                <tr
                                  onClick={() => onSelectPid(lead.pid === selectedPid ? null : lead.pid)}
                                  className={`cursor-pointer transition-colors ${
                                    isGroupSelected
                                      ? 'bg-[#0067c0]/12 dark:bg-[#4cc2ff]/14'
                                      : 'hover:bg-black/[0.03] dark:hover:bg-white/[0.04]'
                                  }`}
                                >
                                  <td className="px-3 py-2">
                                    <div className="flex items-center gap-2">
                                      {hasMultiple ? (
                                        <button
                                          type="button"
                                          aria-label={`${isExpanded ? 'Collapse' : 'Expand'} ${group.name}`}
                                          onClick={(e) => {
                                            e.stopPropagation();
                                            toggleGroupExpand(group.groupId);
                                          }}
                                          className="rounded p-0.5 text-[#646978] hover:bg-black/10 dark:text-[#a9adbb] dark:hover:bg-white/10"
                                        >
                                          {isExpanded ? (
                                            <ChevronDown className="h-3.5 w-3.5" />
                                          ) : (
                                            <ChevronRight className="h-3.5 w-3.5" />
                                          )}
                                        </button>
                                      ) : (
                                        <span className="inline-block w-4 shrink-0" />
                                      )}
                                      <ProcessIcon iconKey={group.iconKey} hasWindow={group.hasWindow} size={16} />
                                      <span className="truncate font-medium text-[#17191f] dark:text-[#f1f2f6]">
                                        {group.name}
                                      </span>
                                      <span className="truncate text-[11px] text-[#646978] dark:text-[#6f7384]">
                                        {group.imageName}
                                      </span>
                                      {hasMultiple && (
                                        <span className="font-mono-num text-[11px] text-[#646978] dark:text-[#8f95a6]">
                                          ({group.members.length})
                                        </span>
                                      )}
                                      {renderMarks({
                                        ...group,
                                        architecture: lead.architecture,
                                      })}
                                    </div>
                                  </td>
                                  <td className="px-3 py-2 text-right font-mono-num text-[#646978] dark:text-[#8f95a6]">
                                    {hasMultiple ? '—' : lead.pid}
                                  </td>
                                  <td className="px-3 py-2 text-right font-mono-num" style={heatCell(group.cpuPercent, 45)}>
                                    {formatPercent(group.cpuPercent, 1)}
                                  </td>
                                  <td className="px-3 py-2 text-right font-mono-num" style={heatCell(group.memoryMB, 3000)}>
                                    {formatMemoryMB(group.memoryMB)}
                                  </td>
                                  <td className="px-3 py-2 text-right font-mono-num" style={heatCell(group.diskMBps, 40)}>
                                    {formatDiskRate(group.diskMBps)}
                                  </td>
                                  <td className="px-3 py-2 text-right font-mono-num" style={heatCell(group.networkMbps, 120)}>
                                    {formatNetRate(group.networkMbps)}
                                  </td>
                                  <td className="px-3 py-2 text-right font-mono-num" style={heatCell(group.gpuPercent, 45)}>
                                    {formatPercent(group.gpuPercent, 1)}
                                  </td>
                                  <td className="px-3 py-2 text-right font-mono-num" style={heatCell(group.gpuMemoryMB, 4800)}>
                                    {group.gpuMemoryMB > 0 ? formatMemoryMB(group.gpuMemoryMB) : '—'}
                                  </td>
                                </tr>

                                {isExpanded &&
                                  group.members.map((member) => {
                                    const mSelected = member.pid === selectedPid;
                                    return (
                                      <tr
                                        key={member.pid}
                                        onClick={() => onSelectPid(mSelected ? null : member.pid)}
                                        className={`cursor-pointer transition-colors ${
                                          mSelected
                                            ? 'bg-[#0067c0]/12 dark:bg-[#4cc2ff]/14'
                                            : 'hover:bg-black/[0.03] dark:hover:bg-white/[0.04]'
                                        }`}
                                      >
                                        <td className="py-1.5 pr-3 pl-11">
                                          <div className="flex items-center gap-2">
                                            <ProcessIcon iconKey={member.iconKey} hasWindow={Boolean(member.windowTitle)} size={15} />
                                            <span className="truncate text-[#17191f] dark:text-[#e1e3eb]">
                                              {member.name}
                                            </span>
                                            <span className="truncate text-[11px] text-[#646978] dark:text-[#6f7384]">
                                              {member.imageName}
                                            </span>
                                            {renderMarks(member)}
                                          </div>
                                        </td>
                                        <td className="px-3 py-1.5 text-right font-mono-num text-[#646978] dark:text-[#8f95a6]">
                                          {member.pid}
                                        </td>
                                        <td className="px-3 py-1.5 text-right font-mono-num" style={heatCell(member.cpuPercent, 45)}>
                                          {formatPercent(member.cpuPercent, 1)}
                                        </td>
                                        <td className="px-3 py-1.5 text-right font-mono-num" style={heatCell(member.memoryMB, 3000)}>
                                          {formatMemoryMB(member.memoryMB)}
                                        </td>
                                        <td className="px-3 py-1.5 text-right font-mono-num" style={heatCell(member.diskMBps, 40)}>
                                          {formatDiskRate(member.diskMBps)}
                                        </td>
                                        <td className="px-3 py-1.5 text-right font-mono-num" style={heatCell(member.networkMbps, 120)}>
                                          {formatNetRate(member.networkMbps)}
                                        </td>
                                        <td className="px-3 py-1.5 text-right font-mono-num" style={heatCell(member.gpuPercent, 45)}>
                                          {formatPercent(member.gpuPercent, 1)}
                                        </td>
                                        <td className="px-3 py-1.5 text-right font-mono-num" style={heatCell(member.gpuMemoryMB, 4800)}>
                                          {member.gpuMemoryMB > 0 ? formatMemoryMB(member.gpuMemoryMB) : '—'}
                                        </td>
                                      </tr>
                                    );
                                  })}
                              </Fragment>
                            );
                          })}
                      </Fragment>
                    );
                  })}

                {/* TREE VIEW */}
                {viewMode === 'tree' &&
                  flatTree.map((node) => {
                    const p = node.process;
                    const isSelected = p.pid === selectedPid;
                    const isExpanded = expandedTreePids.has(p.pid) || Boolean(searchQuery);
                    return (
                      <tr
                        key={p.pid}
                        onClick={() => onSelectPid(isSelected ? null : p.pid)}
                        className={`cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-[#0067c0]/12 dark:bg-[#4cc2ff]/14'
                            : 'hover:bg-black/[0.03] dark:hover:bg-white/[0.04]'
                        }`}
                      >
                        <td className="py-2 pr-3" style={{ paddingLeft: `${12 + node.depth * 20}px` }}>
                          <div className="flex items-center gap-2">
                            {node.hasChildren ? (
                              <button
                                type="button"
                                aria-label={`${isExpanded ? 'Collapse' : 'Expand'} ${p.name}`}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  toggleTreeExpand(p.pid);
                                }}
                                className="rounded p-0.5 text-[#646978] hover:bg-black/10 dark:text-[#a9adbb] dark:hover:bg-white/10"
                              >
                                {isExpanded ? (
                                  <ChevronDown className="h-3.5 w-3.5" />
                                ) : (
                                  <ChevronRight className="h-3.5 w-3.5" />
                                )}
                              </button>
                            ) : (
                              <span className="inline-block w-4 shrink-0" />
                            )}
                            <ProcessIcon iconKey={p.iconKey} hasWindow={Boolean(p.windowTitle)} size={16} />
                            <span className="truncate font-medium text-[#17191f] dark:text-[#f1f2f6]">
                              {p.name}
                            </span>
                            <span className="truncate text-[11px] text-[#646978] dark:text-[#6f7384]">
                              {p.imageName}
                            </span>
                            {renderMarks(p)}
                          </div>
                        </td>
                        <td className="px-3 py-2 text-right font-mono-num text-[#646978] dark:text-[#8f95a6]">{p.pid}</td>
                        <td className="px-3 py-2 text-right font-mono-num" style={heatCell(p.cpuPercent, 45)}>
                          {formatPercent(p.cpuPercent, 1)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono-num" style={heatCell(p.memoryMB, 3000)}>
                          {formatMemoryMB(p.memoryMB)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono-num" style={heatCell(p.diskMBps, 40)}>
                          {formatDiskRate(p.diskMBps)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono-num" style={heatCell(p.networkMbps, 120)}>
                          {formatNetRate(p.networkMbps)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono-num" style={heatCell(p.gpuPercent, 45)}>
                          {formatPercent(p.gpuPercent, 1)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono-num" style={heatCell(p.gpuMemoryMB, 4800)}>
                          {p.gpuMemoryMB > 0 ? formatMemoryMB(p.gpuMemoryMB) : '—'}
                        </td>
                      </tr>
                    );
                  })}

                {/* LIST VIEW */}
                {viewMode === 'list' &&
                  sortedFlatList.map((p) => {
                    const isSelected = p.pid === selectedPid;
                    return (
                      <tr
                        key={p.pid}
                        onClick={() => onSelectPid(isSelected ? null : p.pid)}
                        className={`cursor-pointer transition-colors ${
                          isSelected
                            ? 'bg-[#0067c0]/12 dark:bg-[#4cc2ff]/14'
                            : 'hover:bg-black/[0.03] dark:hover:bg-white/[0.04]'
                        }`}
                      >
                        <td className="px-3 py-2">
                          <div className="flex items-center gap-2">
                            <ProcessIcon iconKey={p.iconKey} hasWindow={Boolean(p.windowTitle)} size={16} />
                            <span className="truncate font-medium text-[#17191f] dark:text-[#f1f2f6]">{p.name}</span>
                            <span className="truncate text-[11px] text-[#646978] dark:text-[#6f7384]">{p.imageName}</span>
                            {renderMarks(p)}
                          </div>
                        </td>
                        <td className="px-3 py-2 text-right font-mono-num text-[#646978] dark:text-[#8f95a6]">{p.pid}</td>
                        <td className="px-3 py-2 text-right font-mono-num" style={heatCell(p.cpuPercent, 45)}>
                          {formatPercent(p.cpuPercent, 1)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono-num" style={heatCell(p.memoryMB, 3000)}>
                          {formatMemoryMB(p.memoryMB)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono-num" style={heatCell(p.diskMBps, 40)}>
                          {formatDiskRate(p.diskMBps)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono-num" style={heatCell(p.networkMbps, 120)}>
                          {formatNetRate(p.networkMbps)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono-num" style={heatCell(p.gpuPercent, 45)}>
                          {formatPercent(p.gpuPercent, 1)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono-num" style={heatCell(p.gpuMemoryMB, 4800)}>
                          {p.gpuMemoryMB > 0 ? formatMemoryMB(p.gpuMemoryMB) : '—'}
                        </td>
                      </tr>
                    );
                  })}

                {filteredProcesses.length === 0 && (
                  <tr>
                    <td colSpan={8} className="px-4 py-10 text-center text-xs text-[#646978] dark:text-[#8f95a6]">
                      No processes match your current search or filters.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          )}
        </div>

        {/* Right Docked Details Pane */}
        {showDetailsPane && (
          <aside
            aria-label="Process details"
            className="shrink-0 overflow-y-auto border-t border-black/[0.08] bg-[#f8f9fb] p-4 lg:w-[320px] lg:border-t-0 lg:border-l dark:border-white/[0.07] dark:bg-[#191a1e]/80"
          >
            {selectedProcess ? (
              <div className="space-y-4 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <ProcessIcon iconKey={selectedProcess.iconKey} hasWindow={Boolean(selectedProcess.windowTitle)} size={24} />
                    <div className="min-w-0">
                      <h3 className="truncate text-sm font-semibold text-[#17191f] dark:text-[#f1f2f6]">
                        {selectedProcess.name}
                      </h3>
                      <p className="truncate font-mono-num text-[11px] text-[#646978] dark:text-[#8f95a6]">
                        {selectedProcess.imageName} · PID {selectedProcess.pid}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onSelectPid(null)}
                    aria-label="Close details selection"
                    className="rounded p-1 text-[#646978] hover:bg-black/5 dark:text-[#a9adbb] dark:hover:bg-white/10"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>

                {/* Live CPU & Memory curves for selected process */}
                <div className="grid grid-cols-2 gap-2">
                  <div className="rounded-md border border-black/[0.07] bg-white p-2.5 dark:border-white/[0.07] dark:bg-white/[0.03]">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-[#646978] dark:text-[#8f95a6]">CPU</span>
                      <span className="font-mono-num font-semibold">{formatPercent(selectedProcess.cpuPercent, 1)}</span>
                    </div>
                    <div className="mt-1.5">
                      <Sparkline values={selectedProcess.cpuHistory} color="#46cff4" width={120} height={34} max={Math.max(20, ...selectedProcess.cpuHistory)} />
                    </div>
                  </div>
                  <div className="rounded-md border border-black/[0.07] bg-white p-2.5 dark:border-white/[0.07] dark:bg-white/[0.03]">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-[#646978] dark:text-[#8f95a6]">Memory</span>
                      <span className="font-mono-num font-semibold">{formatMemoryMB(selectedProcess.memoryMB)}</span>
                    </div>
                    <div className="mt-1.5">
                      <Sparkline values={selectedProcess.memHistory} color="#9b8cff" width={120} height={34} max={Math.max(100, ...selectedProcess.memHistory) * 1.15} />
                    </div>
                  </div>
                </div>

                {/* Quick Process Controls */}
                <div className="space-y-2">
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      disabled={selectedProcess.pid === 4}
                      onClick={() => onStopProcess(selectedProcess.pid)}
                      className="inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-md border border-red-500/35 bg-red-500/10 px-2.5 py-1.5 font-semibold text-red-700 hover:bg-red-500/20 disabled:opacity-40 dark:border-red-400/30 dark:bg-red-500/15 dark:text-[#ff7a70]"
                    >
                      <Square className="h-3 w-3 fill-current" />
                      End task
                    </button>
                    <button
                      type="button"
                      disabled={selectedProcess.pid === 4}
                      onClick={() => onToggleSuspend(selectedProcess.pid)}
                      className="inline-flex items-center justify-center gap-1 whitespace-nowrap rounded-md border border-black/10 bg-white px-2.5 py-1.5 font-medium hover:bg-black/5 disabled:opacity-40 dark:border-white/10 dark:bg-white/[0.05] dark:hover:bg-white/10"
                    >
                      {selectedProcess.suspended ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
                      {selectedProcess.suspended ? 'Resume' : 'Suspend'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setInspectPid(selectedProcess.pid)}
                      className="inline-flex items-center justify-center gap-1 whitespace-nowrap rounded-md border border-black/10 bg-white px-2.5 py-1.5 font-medium hover:bg-black/5 dark:border-white/10 dark:bg-white/[0.05] dark:hover:bg-white/10"
                    >
                      <FileSearch className="h-3.5 w-3.5" />
                      Inspect
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-2 rounded-md border border-black/[0.07] bg-white px-2.5 py-1.5 dark:border-white/[0.07] dark:bg-white/[0.03]">
                    <label htmlFor="priority-select" className="text-[#646978] dark:text-[#a9adbb]">
                      Priority
                    </label>
                    <select
                      id="priority-select"
                      value={selectedProcess.priority}
                      onChange={(e) => onChangePriority(selectedProcess.pid, e.target.value as PriorityClass)}
                      className="rounded border border-black/10 bg-transparent px-1.5 py-0.5 text-xs font-medium text-[#17191f] focus:outline-none dark:border-white/10 dark:bg-[#23242a] dark:text-[#f1f2f6]"
                    >
                      {PRIORITIES.map((pr) => (
                        <option key={pr} value={pr}>
                          {pr}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => onToggleEfficiency(selectedProcess.pid)}
                      className={`inline-flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-md border px-2 py-1.5 font-medium transition-colors ${
                        selectedProcess.efficiencyMode
                          ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-700 dark:text-[#4fd18b]'
                          : 'border-black/10 bg-white text-[#646978] dark:border-white/10 dark:bg-white/[0.04] dark:text-[#a9adbb]'
                      }`}
                    >
                      <Leaf className="h-3.5 w-3.5" />
                      {selectedProcess.efficiencyMode ? 'Efficiency on' : 'Efficiency mode'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleFeaturedImage(selectedProcess.imageName)}
                      className="inline-flex items-center justify-center gap-1 whitespace-nowrap rounded-md border border-black/10 bg-white px-2.5 py-1.5 font-medium text-[#646978] hover:text-[#17191f] dark:border-white/10 dark:bg-white/[0.04] dark:text-[#a9adbb] dark:hover:text-[#f1f2f6]"
                    >
                      <Star className="h-3.5 w-3.5" />
                      {settings.featuredImages.includes(selectedProcess.imageName) ? 'Unstar' : 'Star'}
                    </button>
                  </div>
                </div>

                {/* Metadata Grid */}
                <div className="space-y-1.5 border-t border-black/[0.07] pt-3 dark:border-white/[0.07]">
                  <div className="font-semibold text-[#17191f] dark:text-[#f1f2f6]">Process & Resources</div>
                  {[
                    ['User', selectedProcess.user],
                    ['Parent PID', String(selectedProcess.ppid)],
                    ['Architecture', selectedProcess.architecture],
                    ['Started', selectedProcess.startTime],
                    ['Threads / Handles', `${selectedProcess.threads} / ${selectedProcess.handles}`],
                    ['Commit size', formatMemoryMB(selectedProcess.commitMB)],
                    ['GPU / VRAM', `${formatPercent(selectedProcess.gpuPercent, 1)} · ${formatMemoryMB(selectedProcess.gpuMemoryMB)}`],
                    ['Power usage', estimatePowerRating(selectedProcess.cpuPercent, selectedProcess.gpuPercent, selectedProcess.diskMBps)],
                    ['Digital signature', selectedProcess.signature === 'signed' ? `Signed (${selectedProcess.signer ?? selectedProcess.company})` : 'Unsigned'],
                  ].map(([k, v]) => (
                    <div key={k} className="flex items-center justify-between gap-2">
                      <span className="text-[#646978] dark:text-[#8f95a6]">{k}</span>
                      <span className="truncate text-right font-mono-num text-[#17191f] dark:text-[#e1e3eb]">{v}</span>
                    </div>
                  ))}
                </div>

                <div className="space-y-1 border-t border-black/[0.07] pt-3 dark:border-white/[0.07]">
                  <div className="font-semibold text-[#17191f] dark:text-[#f1f2f6]">Command line</div>
                  <p className="break-all rounded bg-black/[0.04] p-2 font-mono-num text-[11px] text-[#454a57] dark:bg-white/[0.04] dark:text-[#a9adbb]">
                    {selectedProcess.commandLine}
                  </p>
                </div>

                {processes.filter((p) => p.appGroupId === selectedProcess.appGroupId).length > 1 && (
                  <button
                    type="button"
                    onClick={() => onStopGroup(selectedProcess.appGroupId)}
                    className="w-full rounded-md border border-red-500/25 py-1.5 text-center font-medium text-red-700 hover:bg-red-500/10 dark:text-[#ff7a70]"
                  >
                    End entire {selectedProcess.appGroupName} group
                  </button>
                )}
              </div>
            ) : (
              /* THIS PC hardware summary when nothing is selected */
              <div className="space-y-3 text-xs">
                <div>
                  <h3 className="text-sm font-semibold text-[#17191f] dark:text-[#f1f2f6]">This PC</h3>
                  <p className="text-[11px] text-[#646978] dark:text-[#8f95a6]">
                    Click any device to inspect its live graph & active process consumers
                  </p>
                </div>

                <div className="space-y-1.5">
                  {[
                    { id: 'cpu' as DeviceTabId, title: 'Processor', sub: perf.cpuModel, stat: `${Math.round(perf.cpuUtilization)}% · ${perf.cpuTempC} °C` },
                    { id: 'memory' as DeviceTabId, title: 'Memory', sub: `${perf.memoryTotalGB} GB DDR5-${perf.memorySpeedMTs}`, stat: `${perf.memoryInUseGB.toFixed(1)} GB in use` },
                    { id: 'disk-0' as DeviceTabId, title: 'Disk 0 (C:)', sub: perf.disks[0].model, stat: `${perf.disks[0].healthStatus} · ${perf.disks[0].tempC} °C` },
                    { id: 'disk-1' as DeviceTabId, title: 'Disk 1 (D:)', sub: perf.disks[1].model, stat: `${perf.disks[1].healthStatus} · ${perf.disks[1].tempC} °C` },
                    { id: 'net-eth' as DeviceTabId, title: 'Ethernet', sub: perf.networks[0].adapterName, stat: `↓ ${formatNetRate(perf.networks[0].receiveMbps)}` },
                    { id: 'gpu-0' as DeviceTabId, title: 'GPU 0', sub: perf.gpus[0].model, stat: `${Math.round(perf.gpus[0].utilization)}% · ${perf.gpus[0].dedicatedUsedGB.toFixed(1)}/${perf.gpus[0].dedicatedTotalGB} GB` },
                    { id: 'npu-0' as DeviceTabId, title: 'NPU 0', sub: perf.npus[0].model, stat: `${Math.round(perf.npus[0].utilization)}%` },
                  ].map((hw) => (
                    <button
                      key={hw.id}
                      type="button"
                      onClick={() => onJumpToDevice(hw.id)}
                      className="w-full rounded-md border border-black/[0.07] bg-white px-3 py-2 text-left transition-colors hover:border-[#0067c0]/40 dark:border-white/[0.07] dark:bg-white/[0.03] dark:hover:border-[#4cc2ff]/40"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#17191f] dark:text-[#f1f2f6]">{hw.title}</span>
                        <span className="font-mono-num text-[11px] text-[#0067c0] dark:text-[#4cc2ff]">{hw.stat}</span>
                      </div>
                      <div className="mt-0.5 truncate text-[11px] text-[#646978] dark:text-[#8f95a6]">{hw.sub}</div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </aside>
        )}
      </div>

      {/* Inspect Process Modal (Handles / Files / DLLs / Threads) */}
      {inspectProcess && inspectData && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Inspect ${inspectProcess.name}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
          onClick={() => setInspectPid(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[82vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-black/15 bg-white shadow-2xl dark:border-white/12 dark:bg-[#23242a]"
          >
            <div className="flex items-center justify-between border-b border-black/[0.08] px-4 py-3 dark:border-white/[0.08]">
              <div className="flex items-center gap-2.5">
                <ProcessIcon iconKey={inspectProcess.iconKey} size={20} />
                <div>
                  <h3 className="text-sm font-semibold">
                    Inspect: {inspectProcess.name}
                  </h3>
                  <p className="font-mono-num text-[11px] text-[#646978] dark:text-[#a9adbb]">
                    {inspectProcess.imageName} · PID {inspectProcess.pid} · {inspectProcess.path}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setInspectPid(null)}
                aria-label="Close inspect dialog"
                className="rounded p-1.5 text-[#646978] hover:bg-black/5 dark:text-[#a9adbb] dark:hover:bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex items-center gap-1 border-b border-black/[0.07] px-4 py-2 text-xs dark:border-white/[0.07]">
              {(
                [
                  { id: 'handles', label: `Handles (${inspectData.handles.length})` },
                  { id: 'files', label: `Files (${inspectData.files.length})` },
                  { id: 'modules', label: `DLLs / modules (${inspectData.modules.length})` },
                  { id: 'threads', label: `Threads (${inspectData.threads.length})` },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setInspectTab(t.id)}
                  className={`whitespace-nowrap rounded-md px-3 py-1 font-medium transition-colors ${
                    inspectTab === t.id
                      ? 'bg-[#0067c0]/12 text-[#0067c0] dark:bg-[#4cc2ff]/15 dark:text-[#4cc2ff]'
                      : 'text-[#646978] hover:text-[#17191f] dark:text-[#a9adbb] dark:hover:text-[#f1f2f6]'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="min-h-0 flex-1 overflow-auto">
              {(inspectTab === 'handles' || inspectTab === 'files') && (
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 border-b border-black/[0.07] bg-[#f3f4f7] text-[11px] text-[#646978] dark:border-white/[0.07] dark:bg-[#1e1f24] dark:text-[#a9adbb]">
                    <tr>
                      <th className="px-4 py-2 font-medium">Handle</th>
                      <th className="px-4 py-2 font-medium">Type</th>
                      <th className="px-4 py-2 font-medium">Object / Path</th>
                      <th className="px-4 py-2 font-medium">Access mask</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/[0.04] dark:divide-white/[0.05]">
                    {(inspectTab === 'handles' ? inspectData.handles : inspectData.files).map((h) => (
                      <tr key={`${h.handle}-${h.name}`}>
                        <td className="px-4 py-1.5 font-mono-num text-[#646978] dark:text-[#a9adbb]">{h.handle}</td>
                        <td className="px-4 py-1.5">{h.type}</td>
                        <td className="px-4 py-1.5 font-mono-num break-all">{h.name}</td>
                        <td className="px-4 py-1.5 font-mono-num text-[#646978] dark:text-[#a9adbb]">{h.access}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              {inspectTab === 'modules' && (
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 border-b border-black/[0.07] bg-[#f3f4f7] text-[11px] text-[#646978] dark:border-white/[0.07] dark:bg-[#1e1f24] dark:text-[#a9adbb]">
                    <tr>
                      <th className="px-4 py-2 font-medium">Module</th>
                      <th className="px-4 py-2 font-medium">Base address</th>
                      <th className="px-4 py-2 text-right font-medium">Size</th>
                      <th className="px-4 py-2 font-medium">Path</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/[0.04] dark:divide-white/[0.05]">
                    {inspectData.modules.map((m) => (
                      <tr key={m.baseAddress}>
                        <td className="px-4 py-1.5 font-medium">{m.name}</td>
                        <td className="px-4 py-1.5 font-mono-num text-[#646978] dark:text-[#a9adbb]">{m.baseAddress}</td>
                        <td className="px-4 py-1.5 text-right font-mono-num">{(m.sizeBytes / 1024).toFixed(0)} KB</td>
                        <td className="px-4 py-1.5 font-mono-num text-[#646978] dark:text-[#a9adbb]">{m.path}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}

              {inspectTab === 'threads' && (
                <table className="w-full text-left text-xs">
                  <thead className="sticky top-0 border-b border-black/[0.07] bg-[#f3f4f7] text-[11px] text-[#646978] dark:border-white/[0.07] dark:bg-[#1e1f24] dark:text-[#a9adbb]">
                    <tr>
                      <th className="px-4 py-2 font-medium">TID</th>
                      <th className="px-4 py-2 font-medium">Start address</th>
                      <th className="px-4 py-2 font-medium">State</th>
                      <th className="px-4 py-2 font-medium">Wait reason</th>
                      <th className="px-4 py-2 text-right font-medium">CPU time</th>
                      <th className="px-4 py-2 text-right font-medium">Ctx switches</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/[0.04] dark:divide-white/[0.05]">
                    {inspectData.threads.map((th) => (
                      <tr key={th.tid}>
                        <td className="px-4 py-1.5 font-mono-num">{th.tid}</td>
                        <td className="px-4 py-1.5 font-mono-num text-[#646978] dark:text-[#a9adbb]">{th.startAddress}</td>
                        <td className="px-4 py-1.5">{th.state}</td>
                        <td className="px-4 py-1.5 text-[#646978] dark:text-[#a9adbb]">{th.waitReason}</td>
                        <td className="px-4 py-1.5 text-right font-mono-num">{th.cpuTimeMs} ms</td>
                        <td className="px-4 py-1.5 text-right font-mono-num">{th.contextSwitches.toLocaleString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
