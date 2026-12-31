import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Activity,
  Clock,
  Cog,
  FileLock2,
  ListTree,
  Moon,
  Network,
  Pause,
  Play,
  Plus,
  Rocket,
  Settings,
  Sun,
} from 'lucide-react';
import { FileLockModal } from './components/FileLockModal';
import { RunTaskModal } from './components/RunTaskModal';
import { SettingsModal } from './components/SettingsModal';
import {
  createInitialConnections,
  createInitialPerformance,
  createInitialProcesses,
  createInitialServices,
  createInitialStartupEntries,
  DEFAULT_SETTINGS,
  type UnitHistoryMap,
} from './engine/seed';
import { createInitialUnitHistory, stepTelemetryTick } from './engine/telemetry';
import type {
  ArgusSettings,
  NetworkConnection,
  PageId,
  PriorityClass,
  ProcessRecord,
  ServiceStartupType,
  StartupEntry,
  SystemPerformance,
  WindowsService,
} from './types/argus';
import { ConnectionsView } from './views/ConnectionsView';
import { HistoryView } from './views/HistoryView';
import { PerformanceView, type DeviceTabId } from './views/PerformanceView';
import { ProcessesView } from './views/ProcessesView';
import { ServicesView } from './views/ServicesView';
import { StartupView } from './views/StartupView';

const SETTINGS_STORAGE_KEY = 'argus.web.settings.v1';
const STARTUP_STORAGE_KEY = 'argus.web.startup.v1';

function loadSettings(): ArgusSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<ArgusSettings>;
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      rules: Array.isArray(parsed.rules) ? parsed.rules : DEFAULT_SETTINGS.rules,
      featuredImages: Array.isArray(parsed.featuredImages)
        ? parsed.featuredImages
        : DEFAULT_SETTINGS.featuredImages,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function loadStartupEntries(): StartupEntry[] {
  const initial = createInitialStartupEntries();
  try {
    const raw = localStorage.getItem(STARTUP_STORAGE_KEY);
    if (!raw) return initial;
    const saved = JSON.parse(raw) as Record<string, boolean>;
    return initial.map((entry) =>
      typeof saved[entry.id] === 'boolean' ? { ...entry, enabled: saved[entry.id] } : entry,
    );
  } catch {
    return initial;
  }
}

const NAV_TABS: { id: PageId; label: string; icon: typeof ListTree; shortcut: string }[] = [
  { id: 'processes', label: 'Processes', icon: ListTree, shortcut: '1' },
  { id: 'performance', label: 'Performance', icon: Activity, shortcut: '2' },
  { id: 'services', label: 'Services', icon: Cog, shortcut: '3' },
  { id: 'startup', label: 'Startup', icon: Rocket, shortcut: '4' },
  { id: 'connections', label: 'Connections', icon: Network, shortcut: '5' },
  { id: 'history', label: 'History', icon: Clock, shortcut: '6' },
];

interface TelemetryState {
  processes: ProcessRecord[];
  perf: SystemPerformance;
  unitHistory: UnitHistoryMap;
  tick: number;
}

function createInitialTelemetry(): TelemetryState {
  const processes = createInitialProcesses();
  const perf = createInitialPerformance();
  const unitHistory = createInitialUnitHistory(processes, perf);
  return { processes, perf, unitHistory, tick: 1 };
}

export function App() {
  const [page, setPage] = useState<PageId>('processes');
  const [selectedDevice, setSelectedDevice] = useState<DeviceTabId>('cpu');
  const [selectedPid, setSelectedPid] = useState<number | null>(null);
  const [paused, setPaused] = useState(false);

  const [telemetry, setTelemetry] = useState<TelemetryState>(() => createInitialTelemetry());
  const [connections, setConnections] = useState<NetworkConnection[]>(() => createInitialConnections());
  const [services, setServices] = useState<WindowsService[]>(() => createInitialServices());
  const [startupEntries, setStartupEntries] = useState<StartupEntry[]>(() => loadStartupEntries());
  const [settings, setSettings] = useState<ArgusSettings>(() => loadSettings());

  const [runModalOpen, setRunModalOpen] = useState(false);
  const [fileLockOpen, setFileLockOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [confirmTarget, setConfirmTarget] = useState<{ pid: number; name: string } | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 3000);
  }, []);

  // Sync Tailwind dark class and persist settings
  useEffect(() => {
    document.documentElement.classList.toggle('dark', settings.theme === 'dark');
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // Ignore storage quota errors
    }
  }, [settings]);

  // Persist startup toggles
  useEffect(() => {
    try {
      const map: Record<string, boolean> = {};
      for (const e of startupEntries) map[e.id] = e.enabled;
      localStorage.setItem(STARTUP_STORAGE_KEY, JSON.stringify(map));
    } catch {
      // Ignore storage quota errors
    }
  }, [startupEntries]);

  // Live telemetry sampling loop
  useEffect(() => {
    if (paused) return;
    const id = window.setInterval(() => {
      setTelemetry((prev) => {
        const next = stepTelemetryTick(prev.processes, prev.perf, prev.unitHistory, prev.tick);
        return {
          processes: next.processes,
          perf: next.perf,
          unitHistory: next.unitHistory,
          tick: prev.tick + 1,
        };
      });
    }, settings.refreshIntervalMs);
    return () => window.clearInterval(id);
  }, [paused, settings.refreshIntervalMs]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      const isTyping = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';

      if (e.key === 'Escape') {
        setRunModalOpen(false);
        setFileLockOpen(false);
        setSettingsOpen(false);
        setConfirmTarget(null);
        return;
      }

      if ((e.ctrlKey || e.metaKey) && !e.shiftKey) {
        const idx = Number(e.key);
        if (idx >= 1 && idx <= 6) {
          e.preventDefault();
          setPage(NAV_TABS[idx - 1].id);
          return;
        }
        if (e.key.toLowerCase() === 'n') {
          e.preventDefault();
          setRunModalOpen(true);
          return;
        }
      }

      if (!isTyping && e.code === 'Space') {
        e.preventDefault();
        setPaused((p) => !p);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const executeStopProcess = useCallback(
    (pid: number) => {
      let stoppedName = `PID ${pid}`;
      setTelemetry((prev) => {
        const target = prev.processes.find((p) => p.pid === pid);
        if (!target || target.pid === 4) return prev;
        stoppedName = `${target.name} (${target.imageName})`;
        const remaining = prev.processes.filter((p) => p.pid !== pid);
        const next = stepTelemetryTick(remaining, prev.perf, prev.unitHistory, prev.tick);
        return {
          processes: next.processes,
          perf: next.perf,
          unitHistory: next.unitHistory,
          tick: prev.tick + 1,
        };
      });
      setConnections((prev) => prev.filter((c) => c.pid !== pid));
      setSelectedPid((cur) => (cur === pid ? null : cur));
      showToast(`Stopped ${stoppedName}`);
    },
    [showToast],
  );

  const handleStopProcess = useCallback(
    (pid: number) => {
      const target = telemetry.processes.find((p) => p.pid === pid);
      if (!target || target.pid === 4) return;
      if (settings.confirmEndTask) {
        setConfirmTarget({ pid, name: `${target.name} (${target.imageName})` });
        return;
      }
      executeStopProcess(pid);
    },
    [telemetry.processes, settings.confirmEndTask, executeStopProcess],
  );

  const handleStopGroup = useCallback(
    (groupId: string) => {
      let stoppedGroupName = '';
      let stoppedPids: number[] = [];
      setTelemetry((prev) => {
        const members = prev.processes.filter((p) => p.appGroupId === groupId && p.pid !== 4);
        if (members.length === 0) return prev;
        stoppedGroupName = members[0].appGroupName;
        stoppedPids = members.map((m) => m.pid);
        const pidSet = new Set(stoppedPids);
        const remaining = prev.processes.filter((p) => !pidSet.has(p.pid));
        const next = stepTelemetryTick(remaining, prev.perf, prev.unitHistory, prev.tick);
        return {
          processes: next.processes,
          perf: next.perf,
          unitHistory: next.unitHistory,
          tick: prev.tick + 1,
        };
      });
      if (stoppedPids.length > 0) {
        const pidSet = new Set(stoppedPids);
        setConnections((prev) => prev.filter((c) => !pidSet.has(c.pid)));
        setSelectedPid((cur) => (cur !== null && pidSet.has(cur) ? null : cur));
        showToast(`Ended ${stoppedGroupName} (${stoppedPids.length} processes)`);
      }
    },
    [showToast],
  );

  const handleToggleSuspend = useCallback(
    (pid: number) => {
      let msg = '';
      setTelemetry((prev) => {
        const target = prev.processes.find((p) => p.pid === pid);
        if (!target || target.pid === 4) return prev;
        const willSuspend = !target.suspended;
        msg = `${willSuspend ? 'Suspended' : 'Resumed'} ${target.name}`;
        const updated = prev.processes.map((p) =>
          p.pid === pid ? { ...p, suspended: willSuspend } : p,
        );
        const next = stepTelemetryTick(updated, prev.perf, prev.unitHistory, prev.tick);
        return {
          processes: next.processes,
          perf: next.perf,
          unitHistory: next.unitHistory,
          tick: prev.tick + 1,
        };
      });
      if (msg) showToast(msg);
    },
    [showToast],
  );

  const handleToggleEfficiency = useCallback((pid: number) => {
    setTelemetry((prev) => ({
      ...prev,
      processes: prev.processes.map((p) =>
        p.pid === pid ? { ...p, efficiencyMode: !p.efficiencyMode } : p,
      ),
    }));
  }, []);

  const handleChangePriority = useCallback(
    (pid: number, priority: PriorityClass) => {
      setTelemetry((prev) => ({
        ...prev,
        processes: prev.processes.map((p) => (p.pid === pid ? { ...p, priority } : p)),
      }));
      showToast(`Priority set to ${priority}`);
    },
    [showToast],
  );

  const handleToggleFeaturedImage = useCallback((imageName: string) => {
    setSettings((prev) => {
      const exists = prev.featuredImages.includes(imageName);
      return {
        ...prev,
        featuredImages: exists
          ? prev.featuredImages.filter((x) => x !== imageName)
          : [...prev.featuredImages, imageName],
      };
    });
  }, []);

  const handleUpdateSettings = useCallback((patch: Partial<ArgusSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  }, []);

  const handleJumpToDevice = useCallback((device: DeviceTabId) => {
    setSelectedDevice(device);
    setPage('performance');
  }, []);

  const handleGoToProcess = useCallback((pid: number) => {
    setSelectedPid(pid);
    setPage('processes');
  }, []);

  const handleSpawnTask = useCallback(
    (command: string, elevated: boolean) => {
      const firstToken = command.trim().split(/\s+/)[0].replace(/^"|"$/g, '');
      const base = firstToken.split(/[\\/]/).pop() || 'task.exe';
      const imageName = base.includes('.') ? base : `${base}.exe`;
      const niceName = imageName.replace(/\.exe$/i, '');
      const pid = 12000 + Math.floor(Math.random() * 8000);
      const isGpuHeavy = /ffmpeg|python|cuda|blender|train/i.test(command);
      const isBuild = /cargo|rustc|node|build/i.test(command);

      const newProc: ProcessRecord = {
        pid,
        ppid: 2048,
        name: niceName.charAt(0).toUpperCase() + niceName.slice(1),
        imageName,
        category: 'app',
        iconKey: isBuild ? 'terminal' : 'default',
        appGroupId: `grp-custom-${pid}`,
        appGroupName: niceName.charAt(0).toUpperCase() + niceName.slice(1),
        windowTitle: `${niceName} — Running`,
        company: 'Local Workload',
        path: `C:\\Users\\Alex\\Tools\\${imageName}`,
        commandLine: command,
        user: 'DESKTOP\\Alex',
        sessionId: 1,
        architecture: '64-bit',
        elevated,
        signature: 'unsigned',
        efficiencyMode: false,
        suspended: false,
        priority: 'Normal',
        cpuPercent: isBuild ? 19.4 : isGpuHeavy ? 11.2 : 4.2,
        memoryMB: isGpuHeavy ? 1480 : 380,
        workingSetMB: isGpuHeavy ? 1620 : 420,
        commitMB: isGpuHeavy ? 1890 : 510,
        diskMBps: isBuild ? 28.4 : isGpuHeavy ? 16.2 : 1.5,
        networkMbps: 0.4,
        gpuPercent: isGpuHeavy ? 28.5 : 0,
        gpuMemoryMB: isGpuHeavy ? 1840 : 0,
        threads: isBuild ? 24 : 12,
        handles: 310,
        startTime: new Date().toTimeString().slice(0, 8),
        cpuHistory: Array(24).fill(isBuild ? 18 : isGpuHeavy ? 11 : 4),
        memHistory: Array(24).fill(isGpuHeavy ? 1480 : 380),
      };

      setTelemetry((prev) => {
        const updated = [newProc, ...prev.processes];
        const next = stepTelemetryTick(updated, prev.perf, prev.unitHistory, prev.tick);
        return {
          processes: next.processes,
          perf: next.perf,
          unitHistory: next.unitHistory,
          tick: prev.tick + 1,
        };
      });
      setSelectedPid(pid);
      showToast(`Started ${imageName} (PID ${pid})`);
    },
    [showToast],
  );

  const handleDisconnect = useCallback(
    (connectionId: string) => {
      setConnections((prev) => prev.filter((c) => c.id !== connectionId));
      showToast('Closed TCP connection');
    },
    [showToast],
  );

  const handleStartService = useCallback(
    (name: string) => {
      setServices((prev) =>
        prev.map((s) =>
          s.name === name ? { ...s, status: 'Running', pid: s.pid ?? 2400 + Math.floor(Math.random() * 900) } : s,
        ),
      );
      showToast(`Started service ${name}`);
    },
    [showToast],
  );

  const handleStopService = useCallback(
    (name: string) => {
      setServices((prev) =>
        prev.map((s) => (s.name === name ? { ...s, status: 'Stopped', pid: null } : s)),
      );
      showToast(`Stopped service ${name}`);
    },
    [showToast],
  );

  const handleRestartService = useCallback(
    (name: string) => {
      setServices((prev) =>
        prev.map((s) =>
          s.name === name
            ? { ...s, status: 'Running', pid: 3100 + Math.floor(Math.random() * 900) }
            : s,
        ),
      );
      showToast(`Restarted service ${name}`);
    },
    [showToast],
  );

  const handleChangeStartupType = useCallback((name: string, startupType: ServiceStartupType) => {
    setServices((prev) =>
      prev.map((s) => (s.name === name ? { ...s, startupType } : s)),
    );
  }, []);

  const handleToggleStartupEntry = useCallback(
    (id: string) => {
      setStartupEntries((prev) =>
        prev.map((e) => (e.id === id ? { ...e, enabled: !e.enabled } : e)),
      );
      showToast('Updated startup configuration');
    },
    [showToast],
  );

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#f3f4f7] text-[#17191f] dark:bg-[#1c1d21] dark:text-[#f1f2f6]">
      {/* Top Application Bar */}
      <header className="flex h-12 shrink-0 items-center justify-between gap-2 border-b border-black/[0.08] bg-white px-3 dark:border-white/[0.08] dark:bg-[#202020]">
        {/* Brand + Primary Navigation */}
        <div className="flex min-w-0 items-center gap-3 overflow-x-auto">
          <div className="flex shrink-0 items-center gap-2 pr-1">
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              aria-hidden="true"
              className="shrink-0"
            >
              <rect x="2" y="2" width="20" height="20" rx="5" className="fill-[#0067c0] dark:fill-[#4cc2ff]" fillOpacity="0.16" />
              <circle cx="12" cy="12" r="6" className="stroke-[#0067c0] dark:stroke-[#4cc2ff]" strokeWidth="2" />
              <circle cx="12" cy="12" r="2.2" className="fill-[#0067c0] dark:fill-[#4cc2ff]" />
            </svg>
            <span className="text-sm font-bold tracking-tight">Argus</span>
          </div>

          <nav aria-label="Primary navigation" className="flex items-center gap-0.5">
            {NAV_TABS.map((tab) => {
              const Icon = tab.icon;
              const active = page === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  data-testid={`nav-${tab.id}`}
                  onClick={() => setPage(tab.id)}
                  title={`${tab.label} (Ctrl+${tab.shortcut})`}
                  className={`relative inline-flex h-12 items-center gap-1.5 whitespace-nowrap px-2.5 text-xs font-medium transition-colors ${
                    active
                      ? 'text-[#0067c0] dark:text-[#4cc2ff]'
                      : 'text-[#646978] hover:text-[#17191f] dark:text-[#a9adbb] dark:hover:text-[#f1f2f6]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span>{tab.label}</span>
                  {active && (
                    <span className="absolute right-2 bottom-0 left-2 h-[2px] rounded-full bg-[#0067c0] dark:bg-[#4cc2ff]" />
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Right Utility Actions */}
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            title="Pause or resume sampling (Space)"
            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors ${
              paused
                ? 'border-amber-500/40 bg-amber-500/12 text-amber-800 dark:border-amber-400/40 dark:bg-amber-500/15 dark:text-[#f4b446]'
                : 'border-black/10 bg-[#f3f4f7] text-[#17191f] hover:bg-black/5 dark:border-white/10 dark:bg-white/[0.04] dark:text-[#e2e4ec] dark:hover:bg-white/10'
            }`}
          >
            {paused ? <Play className="h-3 w-3 fill-current" /> : <Pause className="h-3 w-3" />}
            <span className="hidden sm:inline">{paused ? 'Resume' : 'Pause'}</span>
          </button>

          <button
            type="button"
            onClick={() => setRunModalOpen(true)}
            title="Run new task (Ctrl+N)"
            className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-black/10 bg-[#f3f4f7] px-2.5 py-1.5 text-xs font-medium text-[#17191f] hover:bg-black/5 dark:border-white/10 dark:bg-white/[0.04] dark:text-[#e2e4ec] dark:hover:bg-white/10"
          >
            <Plus className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Run task</span>
          </button>

          <button
            type="button"
            onClick={() => setFileLockOpen(true)}
            title="Find process locking a file"
            className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-black/10 bg-[#f3f4f7] px-2.5 py-1.5 text-xs font-medium text-[#17191f] hover:bg-black/5 dark:border-white/10 dark:bg-white/[0.04] dark:text-[#e2e4ec] dark:hover:bg-white/10"
          >
            <FileLock2 className="h-3.5 w-3.5" />
            <span className="hidden lg:inline">File locks</span>
          </button>

          <button
            type="button"
            onClick={() =>
              handleUpdateSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' })
            }
            aria-label={settings.theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            title="Toggle light/dark theme"
            className="inline-flex items-center justify-center rounded-md border border-black/10 bg-[#f3f4f7] p-1.5 text-[#17191f] hover:bg-black/5 dark:border-white/10 dark:bg-white/[0.04] dark:text-[#e2e4ec] dark:hover:bg-white/10"
          >
            {settings.theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
          </button>

          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            aria-label="Open Settings"
            title="Settings & Process Rules"
            className="inline-flex items-center justify-center rounded-md border border-black/10 bg-[#f3f4f7] p-1.5 text-[#17191f] hover:bg-black/5 dark:border-white/10 dark:bg-white/[0.04] dark:text-[#e2e4ec] dark:hover:bg-white/10"
          >
            <Settings className="h-3.5 w-3.5" />
          </button>
        </div>
      </header>

      {/* Active Page Content */}
      <main className="min-h-0 flex-1 overflow-hidden">
        {page === 'processes' && (
          <ProcessesView
            processes={telemetry.processes}
            perf={telemetry.perf}
            settings={settings}
            selectedPid={selectedPid}
            onSelectPid={setSelectedPid}
            onStopProcess={handleStopProcess}
            onStopGroup={handleStopGroup}
            onToggleEfficiency={handleToggleEfficiency}
            onToggleSuspend={handleToggleSuspend}
            onChangePriority={handleChangePriority}
            onToggleFeaturedImage={handleToggleFeaturedImage}
            onUpdateSettings={handleUpdateSettings}
            onJumpToDevice={handleJumpToDevice}
          />
        )}
        {page === 'performance' && (
          <PerformanceView
            perf={telemetry.perf}
            unitHistory={telemetry.unitHistory}
            processes={telemetry.processes}
            selectedDevice={selectedDevice}
            onSelectDevice={setSelectedDevice}
            onStopProcess={handleStopProcess}
            onToggleSuspend={handleToggleSuspend}
            onGoToProcess={handleGoToProcess}
          />
        )}
        {page === 'services' && (
          <ServicesView
            services={services}
            processes={telemetry.processes}
            onStartService={handleStartService}
            onStopService={handleStopService}
            onRestartService={handleRestartService}
            onChangeStartupType={handleChangeStartupType}
            onGoToProcess={handleGoToProcess}
          />
        )}
        {page === 'startup' && (
          <StartupView entries={startupEntries} onToggleEntry={handleToggleStartupEntry} />
        )}
        {page === 'connections' && (
          <ConnectionsView
            connections={connections}
            processes={telemetry.processes}
            onDisconnect={handleDisconnect}
            onStopProcess={handleStopProcess}
            onGoToProcess={handleGoToProcess}
          />
        )}
        {page === 'history' && (
          <HistoryView
            processes={telemetry.processes}
            onGoToProcess={handleGoToProcess}
            onStopProcess={handleStopProcess}
          />
        )}
      </main>

      {/* Modals */}
      <FileLockModal
        open={fileLockOpen}
        processes={telemetry.processes}
        onClose={() => setFileLockOpen(false)}
        onStopProcess={handleStopProcess}
        onGoToProcess={handleGoToProcess}
      />
      <RunTaskModal
        open={runModalOpen}
        onClose={() => setRunModalOpen(false)}
        onSpawnTask={handleSpawnTask}
      />
      <SettingsModal
        open={settingsOpen}
        settings={settings}
        onClose={() => setSettingsOpen(false)}
        onUpdateSettings={handleUpdateSettings}
        onResetDefaults={() => {
          setSettings(DEFAULT_SETTINGS);
          showToast('Reset settings to defaults');
        }}
      />

      {/* End-task confirmation modal */}
      {confirmTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label="Confirm stop process"
          onClick={() => setConfirmTarget(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-lg border border-black/15 bg-white p-4 text-xs text-[#17191f] shadow-2xl dark:border-white/15 dark:bg-[#202126] dark:text-[#f1f2f6]"
          >
            <h3 className="text-sm font-semibold">End process?</h3>
            <p className="mt-1.5 text-[#646978] dark:text-[#a9adbb]">
              Stopping <span className="font-semibold text-[#17191f] dark:text-[#f1f2f6]">{confirmTarget.name}</span> (PID {confirmTarget.pid}) will immediately terminate the process and release its hardware resources.
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmTarget(null)}
                className="rounded-md border border-black/12 bg-white px-3 py-1.5 font-medium hover:bg-black/5 dark:border-white/12 dark:bg-white/[0.05] dark:hover:bg-white/10"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const pid = confirmTarget.pid;
                  setConfirmTarget(null);
                  executeStopProcess(pid);
                }}
                className="rounded-md bg-red-600 px-3 py-1.5 font-semibold text-white hover:bg-red-700 dark:bg-[#e5534b] dark:hover:bg-[#f0645c]"
              >
                End process
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Action toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed right-4 bottom-4 z-50 rounded-md border border-black/15 bg-[#17191f] px-3.5 py-2 text-xs font-medium text-white shadow-lg dark:border-white/15 dark:bg-[#2b2d35]"
        >
          {toast}
        </div>
      )}
    </div>
  );
}

export default App;
