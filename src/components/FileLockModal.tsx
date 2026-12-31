import { useMemo, useState } from 'react';
import { ArrowUpRight, FileLock2, Search, Square, X } from 'lucide-react';
import { ProcessIcon } from './ProcessIcon';
import type { ProcessRecord } from '../types/argus';

interface FileLockModalProps {
  open: boolean;
  processes: ProcessRecord[];
  onClose: () => void;
  onStopProcess: (pid: number) => void;
  onGoToProcess: (pid: number) => void;
}

export function FileLockModal({
  open,
  processes,
  onClose,
  onStopProcess,
  onGoToProcess,
}: FileLockModalProps) {
  const [query, setQuery] = useState('');

  const quickFiles = useMemo(() => {
    const files: string[] = [];
    for (const p of processes) {
      for (const f of p.lockedFiles ?? []) {
        if (!files.includes(f)) files.push(f);
      }
    }
    return files;
  }, [processes]);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    const out: { proc: ProcessRecord; filePath: string }[] = [];
    for (const p of processes) {
      for (const f of p.lockedFiles ?? []) {
        if (!q || f.toLowerCase().includes(q) || p.name.toLowerCase().includes(q) || p.imageName.toLowerCase().includes(q)) {
          out.push({ proc: p, filePath: f });
        }
      }
    }
    return out;
  }, [processes, query]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="File Lock Finder"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[80vh] w-full max-w-2xl flex-col overflow-hidden rounded-lg border border-black/15 bg-white text-[#17191f] shadow-2xl dark:border-white/15 dark:bg-[#202126] dark:text-[#f1f2f6]"
      >
        <div className="flex items-center justify-between border-b border-black/[0.08] px-4 py-3 dark:border-white/[0.08]">
          <div className="flex items-center gap-2">
            <FileLock2 className="h-4 w-4 text-[#0067c0] dark:text-[#4cc2ff]" />
            <h2 className="text-sm font-semibold">File Lock Finder</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close File Lock Finder"
            className="rounded p-1 text-[#646978] hover:bg-black/5 dark:text-[#a9adbb] dark:hover:bg-white/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 border-b border-black/[0.07] p-4 dark:border-white/[0.07]">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#646978] dark:text-[#8f95a6]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Enter file path or filename (e.g. .git\index.lock or 4K_Studio_Master.mkv)…"
              className="w-full rounded-md border border-black/12 bg-[#f3f4f7] py-2 pr-8 pl-8 font-mono-num text-xs outline-none focus:border-[#0067c0] dark:border-white/12 dark:bg-white/[0.04] dark:focus:border-[#4cc2ff]"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="absolute top-1/2 right-2.5 -translate-y-1/2 text-[#646978] hover:text-[#17191f] dark:text-[#8f95a6] dark:hover:text-[#f1f2f6]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {quickFiles.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              <span className="text-[#646978] dark:text-[#8f95a6]">Locked now:</span>
              {quickFiles.slice(0, 5).map((f) => {
                const shortName = f.split('\\').pop() ?? f;
                return (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setQuery(shortName)}
                    className="rounded border border-black/10 bg-[#f3f4f7] px-2 py-0.5 font-mono-num text-[#17191f] hover:border-[#0067c0] dark:border-white/10 dark:bg-white/[0.05] dark:text-[#e2e4ec] dark:hover:border-[#4cc2ff]"
                  >
                    {shortName}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto divide-y divide-black/[0.06] dark:divide-white/[0.06]">
          {matches.map(({ proc, filePath }) => (
            <div key={`${proc.pid}-${filePath}`} className="flex items-center justify-between gap-3 px-4 py-3 text-xs">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <ProcessIcon iconKey={proc.iconKey} hasWindow={Boolean(proc.windowTitle)} size={16} />
                  <span className="font-semibold">{proc.name}</span>
                  <span className="font-mono-num text-[11px] text-[#646978] dark:text-[#8f95a6]">
                    {proc.imageName} · PID {proc.pid}
                  </span>
                </div>
                <div className="mt-1 truncate font-mono-num text-[11px] text-[#646978] dark:text-[#a9adbb]">
                  {filePath}
                </div>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onGoToProcess(proc.pid);
                    onClose();
                  }}
                  className="inline-flex items-center gap-1 whitespace-nowrap rounded border border-black/10 bg-white px-2 py-1 text-[11px] font-medium hover:bg-black/5 dark:border-white/10 dark:bg-white/[0.05] dark:hover:bg-white/10"
                >
                  <ArrowUpRight className="h-3 w-3" />
                  Inspect
                </button>
                <button
                  type="button"
                  disabled={proc.pid === 4}
                  onClick={() => onStopProcess(proc.pid)}
                  className="inline-flex items-center gap-1 whitespace-nowrap rounded border border-red-500/35 bg-red-500/10 px-2 py-1 text-[11px] font-semibold text-red-700 hover:bg-red-500/20 disabled:opacity-40 dark:border-red-400/30 dark:bg-red-500/15 dark:text-[#ff7a70]"
                >
                  <Square className="h-2.5 w-2.5 fill-current" />
                  Unlock & Stop
                </button>
              </div>
            </div>
          ))}
          {matches.length === 0 && (
            <div className="px-4 py-10 text-center text-xs text-[#646978] dark:text-[#8f95a6]">
              No active process holds a file lock matching that path.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
