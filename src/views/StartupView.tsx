import { useMemo, useState } from 'react';
import { Power, Search, X } from 'lucide-react';
import type { StartupEntry } from '../types/argus';

interface StartupViewProps {
  entries: StartupEntry[];
  onToggleEntry: (id: string) => void;
}

export function StartupView({ entries, onToggleEntry }: StartupViewProps) {
  const [query, setQuery] = useState('');
  const [locationFilter, setLocationFilter] = useState<string>('all');

  const locations = useMemo(() => {
    const set = new Set(entries.map((e) => e.location));
    return ['all', ...Array.from(set)];
  }, [entries]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return entries.filter((entry) => {
      if (locationFilter !== 'all' && entry.location !== locationFilter) return false;
      if (!q) return true;
      return (
        entry.name.toLowerCase().includes(q) ||
        entry.publisher.toLowerCase().includes(q) ||
        entry.command.toLowerCase().includes(q) ||
        entry.location.toLowerCase().includes(q)
      );
    });
  }, [entries, query, locationFilter]);

  const enabledCount = useMemo(() => entries.filter((e) => e.enabled).length, [entries]);
  const totalImpactMs = useMemo(
    () => entries.filter((e) => e.enabled).reduce((s, e) => s + e.lastDurationMs, 0),
    [entries],
  );

  const impactTone = (impact: StartupEntry['impact']) => {
    switch (impact) {
      case 'High':
        return 'text-red-700 dark:text-[#ff7a70]';
      case 'Medium':
        return 'text-amber-700 dark:text-[#f4b446]';
      case 'Low':
        return 'text-emerald-700 dark:text-[#4fd18b]';
      default:
        return 'text-[#646978] dark:text-[#8f95a6]';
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
              placeholder="Search startup apps, publisher, or command…"
              aria-label="Search startup entries"
              className="w-full rounded-md border border-black/10 bg-[#f3f4f7] py-1.5 pr-7 pl-8 text-xs text-[#17191f] placeholder-[#646978] outline-none focus:border-[#0067c0] dark:border-white/10 dark:bg-white/[0.04] dark:text-[#f1f2f6] dark:placeholder-[#7b8091] dark:focus:border-[#4cc2ff]"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear startup search"
                className="absolute top-1/2 right-2 -translate-y-1/2 text-[#646978] hover:text-[#17191f] dark:text-[#8f95a6] dark:hover:text-[#f1f2f6]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <select
            aria-label="Filter by startup location"
            value={locationFilter}
            onChange={(e) => setLocationFilter(e.target.value)}
            className="rounded-md border border-black/10 bg-white px-2.5 py-1.5 text-xs text-[#17191f] outline-none focus:border-[#0067c0] dark:border-white/10 dark:bg-[#23242a] dark:text-[#f1f2f6] dark:focus:border-[#4cc2ff]"
          >
            {locations.map((loc) => (
              <option key={loc} value={loc}>
                {loc === 'all' ? 'All locations' : loc}
              </option>
            ))}
          </select>
        </div>

        <div className="font-mono-num text-xs text-[#646978] dark:text-[#a9adbb]">
          {enabledCount} of {entries.length} enabled · Est. sign-in time {(totalImpactMs / 1000).toFixed(2)} s
        </div>
      </div>

      {/* Table */}
      <div className="min-h-0 flex-1 overflow-auto">
        <table className="w-full min-w-[840px] border-collapse text-left text-xs">
          <thead className="sticky top-0 z-10 border-b border-black/[0.08] bg-[#f3f4f7] text-[11px] text-[#646978] dark:border-white/[0.08] dark:bg-[#202126] dark:text-[#a9adbb]">
            <tr>
              <th className="px-4 py-2 font-medium">Name</th>
              <th className="px-3 py-2 font-medium">Publisher</th>
              <th className="px-3 py-2 font-medium">Location</th>
              <th className="px-3 py-2 font-medium">Startup impact</th>
              <th className="px-3 py-2 text-right font-medium">Last duration</th>
              <th className="px-3 py-2 font-medium">Status</th>
              <th className="px-4 py-2 text-right font-medium">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-black/[0.05] dark:divide-white/[0.05]">
            {filtered.map((entry) => (
              <tr key={entry.id} className="hover:bg-black/[0.025] dark:hover:bg-white/[0.03]">
                <td className="px-4 py-2.5">
                  <div className="font-semibold text-[#17191f] dark:text-[#f1f2f6]">{entry.name}</div>
                  <div className="max-w-[340px] truncate font-mono-num text-[11px] text-[#646978] dark:text-[#7b8091]">
                    {entry.command}
                  </div>
                </td>
                <td className="px-3 py-2.5 text-[#646978] dark:text-[#a9adbb]">{entry.publisher}</td>
                <td className="px-3 py-2.5 text-[#646978] dark:text-[#a9adbb]">{entry.location}</td>
                <td className={`px-3 py-2.5 font-semibold ${impactTone(entry.impact)}`}>{entry.impact}</td>
                <td className="px-3 py-2.5 text-right font-mono-num text-[#646978] dark:text-[#a9adbb]">
                  {entry.lastDurationMs} ms
                </td>
                <td className="px-3 py-2.5 font-medium">
                  <span
                    className={
                      entry.enabled
                        ? 'text-emerald-700 dark:text-[#4fd18b]'
                        : 'text-[#646978] dark:text-[#8f95a6]'
                    }
                  >
                    {entry.enabled ? 'Enabled' : 'Disabled'}
                  </span>
                </td>
                <td className="px-4 py-2.5 text-right">
                  <button
                    type="button"
                    onClick={() => onToggleEntry(entry.id)}
                    className={`inline-flex items-center gap-1 whitespace-nowrap rounded border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                      entry.enabled
                        ? 'border-black/10 bg-white text-[#17191f] hover:bg-black/5 dark:border-white/10 dark:bg-white/[0.05] dark:text-[#f1f2f6] dark:hover:bg-white/10'
                        : 'border-[#0067c0]/40 bg-[#0067c0]/10 text-[#0067c0] hover:bg-[#0067c0]/20 dark:border-[#4cc2ff]/40 dark:bg-[#4cc2ff]/12 dark:text-[#4cc2ff]'
                    }`}
                  >
                    <Power className="h-3 w-3" />
                    {entry.enabled ? 'Disable' : 'Enable'}
                  </button>
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={7} className="px-4 py-12 text-center text-xs text-[#646978] dark:text-[#8f95a6]">
                  No startup applications match your filter.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
