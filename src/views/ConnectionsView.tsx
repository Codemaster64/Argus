import { useMemo, useState } from 'react';
import { ArrowUpRight, EyeOff, Search, Square, Unplug, X } from 'lucide-react';
import { ProcessIcon } from '../components/ProcessIcon';
import { formatNetRate } from '../engine/format';
import { matchesConnectionQuery } from '../engine/search';
import type { NetworkConnection, ProcessRecord } from '../types/argus';

interface ConnectionsViewProps {
  connections: NetworkConnection[];
  processes: ProcessRecord[];
  onDisconnect: (connectionId: string) => void;
  onStopProcess: (pid: number) => void;
  onGoToProcess: (pid: number) => void;
}

type StateFilter = 'all' | 'Listening' | 'Established' | 'UDP';
type ProtoFilter = 'all' | 'tcp' | 'udp';

export function ConnectionsView({
  connections,
  processes,
  onDisconnect,
  onStopProcess,
  onGoToProcess,
}: ConnectionsViewProps) {
  const [query, setQuery] = useState('');
  const [stateFilter, setStateFilter] = useState<StateFilter>('all');
  const [protoFilter, setProtoFilter] = useState<ProtoFilter>('all');
  const [hideSystem, setHideSystem] = useState(false);

  const procByPid = useMemo(() => {
    const map = new Map<number, ProcessRecord>();
    for (const p of processes) map.set(p.pid, p);
    return map;
  }, [processes]);

  const trimmedPortQuery = /^\d+$/.test(query.trim()) ? query.trim() : null;

  const filtered = useMemo(() => {
    return connections.filter((c) => {
      if (hideSystem) {
        const proc = procByPid.get(c.pid);
        if (proc?.category === 'windows' || c.pid === 4) return false;
      }
      if (stateFilter === 'Listening' && c.state !== 'Listening') return false;
      if (stateFilter === 'Established' && c.state !== 'Established') return false;
      if (stateFilter === 'UDP' && !c.protocol.startsWith('UDP')) return false;
      if (protoFilter === 'tcp' && !c.protocol.startsWith('TCP')) return false;
      if (protoFilter === 'udp' && !c.protocol.startsWith('UDP')) return false;
      return matchesConnectionQuery(c, query);
    });
  }, [connections, hideSystem, procByPid, stateFilter, protoFilter, query]);

  const listeningCount = useMemo(
    () => connections.filter((c) => c.state === 'Listening').length,
    [connections],
  );
  const establishedCount = useMemo(
    () => connections.filter((c) => c.state === 'Established').length,
    [connections],
  );
  const udpCount = useMemo(
    () => connections.filter((c) => c.protocol.startsWith('UDP')).length,
    [connections],
  );

  const stateTone = (state: NetworkConnection['state']) => {
    switch (state) {
      case 'Listening':
        return 'text-[#0067c0] dark:text-[#4cc2ff]';
      case 'Established':
        return 'text-emerald-700 dark:text-[#4fd18b]';
      case 'CloseWait':
      case 'TimeWait':
        return 'text-amber-700 dark:text-[#f4b446]';
      default:
        return 'text-[#646978] dark:text-[#a9adbb]';
    }
  };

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
              placeholder="Filter port (8080), lport:, state:, name:…"
              aria-label="Filter network connections"
              className="w-full rounded-md border border-black/10 bg-[#f3f4f7] py-1.5 pr-7 pl-8 text-xs text-[#17191f] placeholder-[#646978] outline-none focus:border-[#0067c0] dark:border-white/10 dark:bg-white/[0.04] dark:text-[#f1f2f6] dark:placeholder-[#7b8091] dark:focus:border-[#4cc2ff]"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear connection filter"
                className="absolute top-1/2 right-2 -translate-y-1/2 text-[#646978] hover:text-[#17191f] dark:text-[#8f95a6] dark:hover:text-[#f1f2f6]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center rounded-md border border-black/[0.08] bg-[#f3f4f7] p-0.5 text-xs dark:border-white/[0.08] dark:bg-white/[0.03]">
            {(
              [
                { id: 'all', label: `All (${connections.length})` },
                { id: 'Listening', label: `Listening (${listeningCount})` },
                { id: 'Established', label: `Established (${establishedCount})` },
                { id: 'UDP', label: `UDP (${udpCount})` },
              ] as const
            ).map((btn) => (
              <button
                key={btn.id}
                type="button"
                onClick={() => setStateFilter(btn.id)}
                className={`whitespace-nowrap rounded px-2.5 py-1 text-xs font-medium transition-colors ${
                  stateFilter === btn.id
                    ? 'bg-white text-[#17191f] shadow-xs dark:bg-white/[0.1] dark:text-[#f1f2f6]'
                    : 'text-[#646978] hover:text-[#17191f] dark:text-[#a9adbb] dark:hover:text-[#f1f2f6]'
                }`}
              >
                {btn.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <div className="flex items-center rounded-md border border-black/[0.08] bg-[#f3f4f7] p-0.5 dark:border-white/[0.08] dark:bg-white/[0.03]">
            {(
              [
                { id: 'all', label: 'All protocols' },
                { id: 'tcp', label: 'TCP' },
                { id: 'udp', label: 'UDP' },
              ] as const
            ).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setProtoFilter(p.id)}
                className={`whitespace-nowrap rounded px-2 py-1 font-medium transition-colors ${
                  protoFilter === p.id
                    ? 'bg-white text-[#17191f] shadow-xs dark:bg-white/[0.1] dark:text-[#f1f2f6]'
                    : 'text-[#646978] hover:text-[#17191f] dark:text-[#a9adbb] dark:hover:text-[#f1f2f6]'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setHideSystem((v) => !v)}
            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border px-2.5 py-1.5 font-medium transition-colors ${
              hideSystem
                ? 'border-[#0067c0]/40 bg-[#0067c0]/10 text-[#0067c0] dark:border-[#4cc2ff]/40 dark:bg-[#4cc2ff]/12 dark:text-[#4cc2ff]'
                : 'border-black/10 bg-white text-[#646978] hover:text-[#17191f] dark:border-white/10 dark:bg-white/[0.04] dark:text-[#a9adbb] dark:hover:text-[#f1f2f6]'
            }`}
          >
            <EyeOff className="h-3.5 w-3.5" />
            Hide system
          </button>
        </div>
      </div>

      {/* Table */}
      <div className="min-h-0 flex-1 overflow-auto">
        <table className="w-full min-w-[880px] border-collapse text-left text-xs">
          <thead className="sticky top-0 z-10 border-b border-black/[0.08] bg-[#f3f4f7] text-[11px] text-[#646978] dark:border-white/[0.08] dark:bg-[#202126] dark:text-[#a9adbb]">
            <tr>
              <th className="px-4 py-2 font-medium">Process ({filtered.length})</th>
              <th className="px-3 py-2 text-right font-medium">PID</th>
              <th className="px-3 py-2 font-medium">Protocol</th>
              <th className="px-3 py-2 font-medium">Local endpoint</th>
              <th className="px-3 py-2 font-medium">Remote endpoint</th>
              <th className="px-3 py-2 font-medium">State</th>
              <th className="px-3 py-2 text-right font-medium">Throughput</th>
              <th className="px-4 py-2 text-right font-medium">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-black/[0.05] dark:divide-white/[0.05]">
            {filtered.map((conn) => {
              const liveProc = procByPid.get(conn.pid);
              const localPortMatch = trimmedPortQuery !== null && String(conn.localPort) === trimmedPortQuery;
              const remotePortMatch =
                trimmedPortQuery !== null &&
                conn.remotePort !== null &&
                String(conn.remotePort) === trimmedPortQuery;
              const canDisconnect = conn.protocol.startsWith('TCP') && conn.state === 'Established';

              return (
                <tr
                  key={conn.id}
                  className="transition-colors hover:bg-black/[0.025] dark:hover:bg-white/[0.03]"
                >
                  <td className="px-4 py-2">
                    <div className="flex items-center gap-2">
                      <ProcessIcon iconKey={conn.iconKey} hasWindow={Boolean(liveProc?.windowTitle)} size={16} />
                      <span className="font-medium text-[#17191f] dark:text-[#f1f2f6]">
                        {conn.processName}
                      </span>
                      {!liveProc && (
                        <span className="text-[11px] text-[#646978] dark:text-[#8f95a6]">· Exited</span>
                      )}
                    </div>
                  </td>
                  <td className="px-3 py-2 text-right font-mono-num text-[#646978] dark:text-[#a9adbb]">
                    {conn.pid}
                  </td>
                  <td className="px-3 py-2 font-mono-num text-[#646978] dark:text-[#a9adbb]">
                    {conn.protocol}
                  </td>
                  <td className="px-3 py-2 font-mono-num">
                    <span className="text-[#646978] dark:text-[#a9adbb]">{conn.localAddress}:</span>
                    <span
                      className={
                        localPortMatch
                          ? 'font-bold text-[#0067c0] dark:text-[#4cc2ff]'
                          : 'font-semibold text-[#17191f] dark:text-[#f1f2f6]'
                      }
                    >
                      {conn.localPort}
                    </span>
                  </td>
                  <td className="px-3 py-2 font-mono-num">
                    {conn.remotePort !== null ? (
                      <>
                        <span className="text-[#646978] dark:text-[#a9adbb]">{conn.remoteAddress}:</span>
                        <span
                          className={
                            remotePortMatch
                              ? 'font-bold text-[#0067c0] dark:text-[#4cc2ff]'
                              : 'text-[#17191f] dark:text-[#e2e4ec]'
                          }
                        >
                          {conn.remotePort}
                        </span>
                      </>
                    ) : (
                      <span className="text-[#646978] dark:text-[#6f7384]">{conn.remoteAddress}</span>
                    )}
                  </td>
                  <td className={`px-3 py-2 font-medium ${stateTone(conn.state)}`}>{conn.state}</td>
                  <td className="px-3 py-2 text-right font-mono-num text-[#646978] dark:text-[#a9adbb]">
                    {conn.bytesPerSec > 0 ? formatNetRate((conn.bytesPerSec * 8) / 1_000_000) : '—'}
                  </td>
                  <td className="px-4 py-2 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      {liveProc && (
                        <button
                          type="button"
                          onClick={() => onGoToProcess(conn.pid)}
                          className="inline-flex items-center gap-1 whitespace-nowrap rounded border border-black/10 bg-white px-2 py-1 text-[11px] font-medium text-[#17191f] hover:bg-black/5 dark:border-white/10 dark:bg-white/[0.04] dark:text-[#f1f2f6] dark:hover:bg-white/10"
                        >
                          <ArrowUpRight className="h-3 w-3" />
                          Go to process
                        </button>
                      )}
                      {canDisconnect && (
                        <button
                          type="button"
                          onClick={() => onDisconnect(conn.id)}
                          className="inline-flex items-center gap-1 whitespace-nowrap rounded border border-amber-500/35 bg-amber-500/10 px-2 py-1 text-[11px] font-medium text-amber-800 hover:bg-amber-500/20 dark:border-amber-400/30 dark:bg-amber-500/12 dark:text-[#f4b446]"
                        >
                          <Unplug className="h-3 w-3" />
                          Disconnect
                        </button>
                      )}
                      {liveProc && liveProc.pid !== 4 && (
                        <button
                          type="button"
                          onClick={() => onStopProcess(conn.pid)}
                          className="inline-flex items-center gap-1 whitespace-nowrap rounded border border-red-500/35 bg-red-500/10 px-2 py-1 text-[11px] font-semibold text-red-700 hover:bg-red-500/20 dark:border-red-400/30 dark:bg-red-500/15 dark:text-[#ff7a70]"
                        >
                          <Square className="h-2.5 w-2.5 fill-current" />
                          End
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={8} className="px-4 py-12 text-center text-xs text-[#646978] dark:text-[#8f95a6]">
                  No network connections or listening ports match your filter.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
