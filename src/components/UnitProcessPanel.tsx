import { ArrowUpRight, Pause, Play, Square } from 'lucide-react';
import { ProcessIcon } from './ProcessIcon';
import type { UnitSampleFrame } from '../engine/seed';
import type { ProcessRecord } from '../types/argus';

interface UnitProcessPanelProps {
  unitLabel: string;
  accentColor: string;
  frame: UnitSampleFrame | undefined;
  isPinned: boolean;
  onClearPin: () => void;
  liveProcesses: ProcessRecord[];
  onStopProcess: (pid: number) => void;
  onToggleSuspend: (pid: number) => void;
  onGoToProcess: (pid: number) => void;
}

export function UnitProcessPanel({
  unitLabel,
  accentColor,
  frame,
  isPinned,
  onClearPin,
  liveProcesses,
  onStopProcess,
  onToggleSuspend,
  onGoToProcess,
}: UnitProcessPanelProps) {
  const liveByPid = new Map<number, ProcessRecord>();
  for (const p of liveProcesses) {
    liveByPid.set(p.pid, p);
  }

  const rows = frame?.processes ?? [];

  return (
    <section
      aria-label={`Processes using ${unitLabel}`}
      className="rounded-lg border border-black/10 bg-white dark:border-white/[0.08] dark:bg-white/[0.035]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-black/[0.06] px-4 py-2.5 dark:border-white/[0.07]">
        <div className="flex items-center gap-2.5">
          <span
            className="h-2.5 w-2.5 shrink-0 rounded-[2px]"
            style={{ backgroundColor: accentColor }}
            aria-hidden="true"
          />
          <h3 className="text-xs font-semibold text-[#17191f] dark:text-[#f1f2f6]">
            {isPinned && frame
              ? `Processes using ${unitLabel} at ${frame.timestamp}`
              : `Processes currently using ${unitLabel}`}
          </h3>
          <span className="text-xs text-[#646978] dark:text-[#8f95a6]">
            · {rows.length} {rows.length === 1 ? 'process' : 'processes'}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {isPinned ? (
            <button
              type="button"
              onClick={onClearPin}
              className="whitespace-nowrap rounded-md border border-[#0067c0]/30 bg-[#0067c0]/10 px-2.5 py-1 text-xs font-medium text-[#0067c0] hover:bg-[#0067c0]/15 dark:border-[#4cc2ff]/35 dark:bg-[#4cc2ff]/12 dark:text-[#4cc2ff] dark:hover:bg-[#4cc2ff]/20"
            >
              Return to live
            </button>
          ) : (
            <span className="text-xs text-[#646978] dark:text-[#6f7384]">
              Live · Click graph above to inspect past timestamps
            </span>
          )}
        </div>
      </div>

      {rows.length === 0 ? (
        <div className="px-4 py-6 text-center text-xs text-[#646978] dark:text-[#8f95a6]">
          No active processes recorded significant {unitLabel} usage at this sample.
        </div>
      ) : (
        <div className="divide-y divide-black/[0.05] dark:divide-white/[0.05]">
          {rows.map((item) => {
            const liveProc = liveByPid.get(item.pid);
            const isExited = !liveProc;
            const isSuspended = liveProc?.suspended ?? false;
            const isCritical = item.pid === 4;

            return (
              <div
                key={`${item.pid}-${item.imageName}`}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-2 text-xs transition-colors hover:bg-black/[0.025] dark:hover:bg-white/[0.03]"
              >
                <div className="flex min-w-[200px] flex-1 items-center gap-2.5">
                  <ProcessIcon iconKey={item.iconKey} size={18} hasWindow={Boolean(liveProc?.windowTitle)} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span
                        className={`truncate font-medium ${
                          isExited
                            ? 'text-[#646978] line-through dark:text-[#6f7384]'
                            : 'text-[#17191f] dark:text-[#f1f2f6]'
                        }`}
                      >
                        {item.name}
                      </span>
                      <span className="truncate font-mono-num text-[11px] text-[#646978] dark:text-[#6f7384]">
                        {item.imageName} · PID {item.pid}
                      </span>
                      {isExited && (
                        <span className="text-[11px] font-medium text-[#b45309] dark:text-[#f4b446]">
                          · Exited
                        </span>
                      )}
                      {!isExited && isSuspended && (
                        <span className="text-[11px] font-medium text-[#0067c0] dark:text-[#4cc2ff]">
                          · Suspended
                        </span>
                      )}
                    </div>
                    {/* Proportional usage bar */}
                    <div className="mt-1 h-1.5 w-full max-w-[260px] overflow-hidden rounded-full bg-black/[0.06] dark:bg-white/[0.07]">
                      <div
                        className="h-full rounded-full transition-all duration-200"
                        style={{
                          width: `${Math.max(4, item.sharePercent)}%`,
                          backgroundColor: isExited ? '#6f7384' : accentColor,
                        }}
                      />
                    </div>
                  </div>
                </div>

                {/* Usage reading + direct actions */}
                <div className="flex items-center gap-3">
                  <div className="w-24 text-right font-mono-num font-semibold text-[#17191f] dark:text-[#f1f2f6]">
                    {item.displayValue}
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={isExited}
                      onClick={() => onGoToProcess(item.pid)}
                      aria-label={`Inspect ${item.name} in Processes`}
                      className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-black/10 px-2 py-1 text-[11px] font-medium text-[#17191f] transition-colors hover:bg-black/[0.05] disabled:cursor-not-allowed disabled:opacity-40 dark:border-white/10 dark:text-[#d6d9e2] dark:hover:bg-white/[0.08]"
                    >
                      <ArrowUpRight className="h-3.5 w-3.5" />
                      Inspect
                    </button>

                    <button
                      type="button"
                      disabled={isExited || isCritical}
                      onClick={() => onToggleSuspend(item.pid)}
                      aria-label={`${isSuspended ? 'Resume' : 'Suspend'} ${item.name}`}
                      className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-black/10 px-2 py-1 text-[11px] font-medium text-[#17191f] transition-colors hover:bg-black/[0.05] disabled:cursor-not-allowed disabled:opacity-40 dark:border-white/10 dark:text-[#d6d9e2] dark:hover:bg-white/[0.08]"
                    >
                      {isSuspended ? (
                        <>
                          <Play className="h-3 w-3" />
                          Resume
                        </>
                      ) : (
                        <>
                          <Pause className="h-3 w-3" />
                          Suspend
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      disabled={isExited || isCritical}
                      onClick={() => onStopProcess(item.pid)}
                      aria-label={`Stop ${item.name} (PID ${item.pid})`}
                      className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-red-500/30 bg-red-500/10 px-2.5 py-1 text-[11px] font-semibold text-red-700 transition-colors hover:bg-red-500/20 disabled:cursor-not-allowed disabled:opacity-40 dark:border-red-400/30 dark:bg-red-500/15 dark:text-[#ff7a70] dark:hover:bg-red-500/25"
                    >
                      <Square className="h-3 w-3 fill-current" />
                      Stop
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
