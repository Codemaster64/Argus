import { useMemo, useState } from 'react';
import { ArrowUpRight, Play, RotateCw, Search, Square, X } from 'lucide-react';
import type { ProcessRecord, ServiceStartupType, WindowsService } from '../types/argus';

interface ServicesViewProps {
  services: WindowsService[];
  processes: ProcessRecord[];
  onStartService: (name: string) => void;
  onStopService: (name: string) => void;
  onRestartService: (name: string) => void;
  onChangeStartupType: (name: string, startupType: ServiceStartupType) => void;
  onGoToProcess: (pid: number) => void;
}

const STARTUP_TYPES: ServiceStartupType[] = [
  'Automatic',
  'Automatic (Delayed)',
  'Manual',
  'Disabled',
];

export function ServicesView({
  services,
  processes,
  onStartService,
  onStopService,
  onRestartService,
  onChangeStartupType,
  onGoToProcess,
}: ServicesViewProps) {
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'Running' | 'Stopped'>('all');

  const livePids = useMemo(() => new Set(processes.map((p) => p.pid)), [processes]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return services.filter((svc) => {
      if (statusFilter !== 'all' && svc.status !== statusFilter) return false;
      if (!q) return true;
      return (
        svc.name.toLowerCase().includes(q) ||
        svc.displayName.toLowerCase().includes(q) ||
        svc.description.toLowerCase().includes(q) ||
        svc.group.toLowerCase().includes(q) ||
        String(svc.pid ?? '').includes(q)
      );
    });
  }, [services, query, statusFilter]);

  const runningCount = useMemo(
    () => services.filter((s) => s.status === 'Running').length,
    [services],
  );
  const stoppedCount = useMemo(
    () => services.filter((s) => s.status === 'Stopped').length,
    [services],
  );

  return (
    <div className="flex h-full min-h-0 flex-col bg-[#f3f4f7] text-[#17191f] dark:bg-[#1c1d21] dark:text-[#f1f2f6]">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-black/[0.08] bg-white/80 px-4 py-2.5 dark:border-white/[0.07] dark:bg-[#202126]">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-64 sm:w-80">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#646978] dark:text-[#8f95a6]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search service name, description, or PID…"
              aria-label="Search Windows services"
              className="w-full rounded-md border border-black/10 bg-[#f3f4f7] py-1.5 pr-7 pl-8 text-xs text-[#17191f] placeholder-[#646978] outline-none focus:border-[#0067c0] dark:border-white/10 dark:bg-white/[0.04] dark:text-[#f1f2f6] dark:placeholder-[#7b8091] dark:focus:border-[#4cc2ff]"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear service search"
                className="absolute top-1/2 right-2 -translate-y-1/2 text-[#646978] hover:text-[#17191f] dark:text-[#8f95a6] dark:hover:text-[#f1f2f6]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center rounded-md border border-black/[0.08] bg-[#f3f4f7] p-0.5 text-xs dark:border-white/[0.08] dark:bg-white/[0.03]">
            {(
              [
                { id: 'all', label: `All (${services.length})` },
                { id: 'Running', label: `Running (${runningCount})` },
                { id: 'Stopped', label: `Stopped (${stoppedCount})` },
              ] as const
            ).map((btn) => (
              <button
                key={btn.id}
                type="button"
                onClick={() => setStatusFilter(btn.id)}
                className={`whitespace-nowrap rounded px-2.5 py-1 font-medium transition-colors ${
                  statusFilter === btn.id
                    ? 'bg-white text-[#17191f] shadow-xs dark:bg-white/[0.1] dark:text-[#f1f2f6]'
                    : 'text-[#646978] hover:text-[#17191f] dark:text-[#a9adbb] dark:hover:text-[#f1f2f6]'
                }`}
              >
                {btn.label}
              </button>
            ))}
          </div>
        </div>

        <span className="text-xs text-[#646978] dark:text-[#8f95a6]">
          Showing {filtered.length} services
        </span>
      </div>

      {/* Table */}
      <div className="min-h-0 flex-1 overflow-auto">
        <table className="w-full min-w-[900px] border-collapse text-left text-xs">
          <thead className="sticky top-0 z-10 border-b border-black/[0.08] bg-[#f3f4f7] text-[11px] text-[#646978] dark:border-white/[0.08] dark:bg-[#202126] dark:text-[#a9adbb]">
            <tr>
              <th className="px-4 py-2 font-medium">Service</th>
              <th className="px-3 py-2 font-medium">Description</th>
              <th className="px-3 py-2 font-medium">Status</th>
              <th className="px-3 py-2 font-medium">Startup type</th>
              <th className="px-3 py-2 text-right font-medium">PID</th>
              <th className="px-3 py-2 font-medium">Group</th>
              <th className="px-4 py-2 text-right font-medium">Controls</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-black/[0.05] dark:divide-white/[0.05]">
            {filtered.map((svc) => {
              const isRunning = svc.status === 'Running';
              const hasLiveHost = svc.pid !== null && livePids.has(svc.pid);

              return (
                <tr key={svc.name} className="hover:bg-black/[0.025] dark:hover:bg-white/[0.03]">
                  <td className="px-4 py-2.5">
                    <div className="font-semibold text-[#17191f] dark:text-[#f1f2f6]">{svc.name}</div>
                    <div className="text-[11px] text-[#646978] dark:text-[#8f95a6]">{svc.displayName}</div>
                  </td>
                  <td className="max-w-[300px] px-3 py-2.5 text-[#646978] dark:text-[#a9adbb]">
                    <p className="line-clamp-2">{svc.description}</p>
                  </td>
                  <td className="px-3 py-2.5 font-medium">
                    <span
                      className={
                        isRunning
                          ? 'text-emerald-700 dark:text-[#4fd18b]'
                          : 'text-[#646978] dark:text-[#8f95a6]'
                      }
                    >
                      {svc.status}
                    </span>
                  </td>
                  <td className="px-3 py-2.5">
                    <select
                      aria-label={`Startup type for ${svc.name}`}
                      value={svc.startupType}
                      onChange={(e) =>
                        onChangeStartupType(svc.name, e.target.value as ServiceStartupType)
                      }
                      className="rounded border border-black/10 bg-white px-2 py-1 text-[11px] text-[#17191f] outline-none focus:border-[#0067c0] dark:border-white/10 dark:bg-[#23242a] dark:text-[#f1f2f6] dark:focus:border-[#4cc2ff]"
                    >
                      {STARTUP_TYPES.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono-num">
                    {svc.pid ? (
                      hasLiveHost ? (
                        <button
                          type="button"
                          onClick={() => onGoToProcess(svc.pid!)}
                          className="inline-flex items-center gap-0.5 font-semibold text-[#0067c0] hover:underline dark:text-[#4cc2ff]"
                        >
                          {svc.pid}
                          <ArrowUpRight className="h-3 w-3" />
                        </button>
                      ) : (
                        <span className="text-[#646978] dark:text-[#a9adbb]">{svc.pid}</span>
                      )
                    ) : (
                      <span className="text-[#646978] dark:text-[#6f7384]">—</span>
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-[#646978] dark:text-[#a9adbb]">{svc.group}</td>
                  <td className="px-4 py-2.5 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      {!isRunning ? (
                        <button
                          type="button"
                          disabled={svc.startupType === 'Disabled'}
                          onClick={() => onStartService(svc.name)}
                          className="inline-flex items-center gap-1 whitespace-nowrap rounded border border-emerald-600/35 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-500/20 disabled:opacity-40 dark:border-emerald-400/30 dark:bg-emerald-500/12 dark:text-[#4fd18b]"
                        >
                          <Play className="h-2.5 w-2.5 fill-current" />
                          Start
                        </button>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => onRestartService(svc.name)}
                            className="inline-flex items-center gap-1 whitespace-nowrap rounded border border-black/10 bg-white px-2 py-1 text-[11px] font-medium hover:bg-black/5 dark:border-white/10 dark:bg-white/[0.04] dark:hover:bg-white/10"
                          >
                            <RotateCw className="h-3 w-3" />
                            Restart
                          </button>
                          <button
                            type="button"
                            onClick={() => onStopService(svc.name)}
                            className="inline-flex items-center gap-1 whitespace-nowrap rounded border border-red-500/35 bg-red-500/10 px-2 py-1 text-[11px] font-semibold text-red-700 hover:bg-red-500/20 dark:border-red-400/30 dark:bg-red-500/15 dark:text-[#ff7a70]"
                          >
                            <Square className="h-2.5 w-2.5 fill-current" />
                            Stop
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-12 text-center text-xs text-[#646978] dark:text-[#8f95a6]">
                  No services match your search.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
