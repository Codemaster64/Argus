import { useState } from 'react';
import { Play, Shield, Terminal, X } from 'lucide-react';

interface RunTaskModalProps {
  open: boolean;
  onClose: () => void;
  onSpawnTask: (command: string, elevated: boolean) => void;
}

const PRESETS = [
  { label: 'FFmpeg 4K Transcode', cmd: 'ffmpeg.exe -i raw_clip.mov -c:v hevc_nvenc out.mp4' },
  { label: 'Cargo Release Build', cmd: 'cargo.exe build --release --workspace' },
  { label: 'Python LoRA Training', cmd: 'python.exe train_lora.py --device cuda' },
  { label: 'PowerShell 7', cmd: 'pwsh.exe -NoLogo' },
];

export function RunTaskModal({ open, onClose, onSpawnTask }: RunTaskModalProps) {
  const [command, setCommand] = useState('');
  const [elevated, setElevated] = useState(false);

  if (!open) return null;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = command.trim();
    if (!cleaned) return;
    onSpawnTask(cleaned, elevated);
    setCommand('');
    setElevated(false);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Run new task"
      onClick={onClose}
    >
      <form
        onSubmit={submit}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg overflow-hidden rounded-lg border border-black/15 bg-white text-[#17191f] shadow-2xl dark:border-white/15 dark:bg-[#202126] dark:text-[#f1f2f6]"
      >
        <div className="flex items-center justify-between border-b border-black/[0.08] px-4 py-3 dark:border-white/[0.08]">
          <div className="flex items-center gap-2">
            <Terminal className="h-4 w-4 text-[#0067c0] dark:text-[#4cc2ff]" />
            <h2 className="text-sm font-semibold">Run new task</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Run new task dialog"
            className="rounded p-1 text-[#646978] hover:bg-black/5 dark:text-[#a9adbb] dark:hover:bg-white/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-4 text-xs">
          <p className="text-[#646978] dark:text-[#a9adbb]">
            Type the name of a program or command line to launch a new tracked workload.
          </p>

          <div>
            <label htmlFor="run-task-input" className="mb-1.5 block font-medium">
              Open
            </label>
            <input
              id="run-task-input"
              type="text"
              autoFocus
              value={command}
              onChange={(e) => setCommand(e.target.value)}
              placeholder="e.g. ffmpeg.exe -i input.mkv -c:v hevc_nvenc out.mp4"
              className="w-full rounded-md border border-black/15 bg-[#f3f4f7] px-3 py-2 font-mono-num text-xs outline-none focus:border-[#0067c0] dark:border-white/15 dark:bg-white/[0.04] dark:focus:border-[#4cc2ff]"
            />
          </div>

          <div className="space-y-1.5">
            <div className="text-[11px] text-[#646978] dark:text-[#8f95a6]">Quick workloads:</div>
            <div className="flex flex-wrap gap-1.5">
              {PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => setCommand(preset.cmd)}
                  className="rounded border border-black/10 bg-[#f3f4f7] px-2 py-1 text-[11px] hover:border-[#0067c0] dark:border-white/10 dark:bg-white/[0.05] dark:hover:border-[#4cc2ff]"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <label className="flex cursor-pointer items-center gap-2 select-none">
            <input
              type="checkbox"
              checked={elevated}
              onChange={(e) => setElevated(e.target.checked)}
              className="h-3.5 w-3.5 rounded accent-[#0067c0] dark:accent-[#4cc2ff]"
            />
            <Shield className="h-3.5 w-3.5 text-amber-600 dark:text-[#f4b446]" />
            <span>Create this task with administrative privileges</span>
          </label>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-black/[0.08] px-4 py-3 dark:border-white/[0.08]">
          <button
            type="button"
            onClick={onClose}
            className="rounded-md border border-black/12 bg-white px-3 py-1.5 text-xs font-medium hover:bg-black/5 dark:border-white/12 dark:bg-white/[0.05] dark:hover:bg-white/10"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!command.trim()}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#0067c0] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0058a3] disabled:opacity-40 dark:bg-[#4cc2ff] dark:text-[#111318] dark:hover:bg-[#6bd0ff]"
          >
            <Play className="h-3 w-3 fill-current" />
            Run
          </button>
        </div>
      </form>
    </div>
  );
}
