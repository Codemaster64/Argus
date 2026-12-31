import { useState } from 'react';
import { Download, Moon, Plus, RotateCcw, Settings, Sun, Trash2, X } from 'lucide-react';
import type { ArgusSettings, PriorityClass, ProcessRule } from '../types/argus';

interface SettingsModalProps {
  open: boolean;
  settings: ArgusSettings;
  onClose: () => void;
  onUpdateSettings: (patch: Partial<ArgusSettings>) => void;
  onResetDefaults: () => void;
}

const PRIORITIES: PriorityClass[] = [
  'Realtime',
  'High',
  'Above normal',
  'Normal',
  'Below normal',
  'Idle',
];

export function SettingsModal({
  open,
  settings,
  onClose,
  onUpdateSettings,
  onResetDefaults,
}: SettingsModalProps) {
  const [newImage, setNewImage] = useState('');
  const [newPriority, setNewPriority] = useState<PriorityClass>('Below normal');
  const [newAffinity, setNewAffinity] = useState<ProcessRule['coreAffinity']>('E-cores only');
  const [newEff, setNewEff] = useState(true);

  if (!open) return null;

  const handleAddRule = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newImage.trim();
    if (!cleaned) return;
    const rule: ProcessRule = {
      id: `rule-${Date.now()}`,
      imageName: cleaned.endsWith('.exe') ? cleaned : `${cleaned}.exe`,
      priority: newPriority,
      efficiencyMode: newEff,
      coreAffinity: newAffinity,
      enabled: true,
    };
    onUpdateSettings({ rules: [...settings.rules, rule] });
    setNewImage('');
  };

  const toggleRule = (id: string) => {
    onUpdateSettings({
      rules: settings.rules.map((r) => (r.id === id ? { ...r, enabled: !r.enabled } : r)),
    });
  };

  const deleteRule = (id: string) => {
    onUpdateSettings({
      rules: settings.rules.filter((r) => r.id !== id),
    });
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(settings, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'argus-settings.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Argus settings"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-lg border border-black/15 bg-white text-[#17191f] shadow-2xl dark:border-white/15 dark:bg-[#202126] dark:text-[#f1f2f6]"
      >
        <div className="flex items-center justify-between border-b border-black/[0.08] px-4 py-3 dark:border-white/[0.08]">
          <div className="flex items-center gap-2">
            <Settings className="h-4 w-4 text-[#0067c0] dark:text-[#4cc2ff]" />
            <h2 className="text-sm font-semibold">Settings & Process Rules</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Settings"
            className="rounded p-1 text-[#646978] hover:bg-black/5 dark:text-[#a9adbb] dark:hover:bg-white/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4 text-xs">
          {/* Appearance & Sampling */}
          <section className="space-y-3">
            <h3 className="font-semibold text-[#17191f] dark:text-[#f1f2f6]">Appearance & Sampling</h3>
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-md border border-black/[0.08] bg-[#f8f9fb] p-3 dark:border-white/[0.08] dark:bg-white/[0.03]">
                <div className="mb-2 text-[11px] text-[#646978] dark:text-[#8f95a6]">Theme</div>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => onUpdateSettings({ theme: 'dark' })}
                    className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded border px-2.5 py-1.5 font-medium ${
                      settings.theme === 'dark'
                        ? 'border-[#0067c0] bg-[#0067c0]/12 text-[#0067c0] dark:border-[#4cc2ff] dark:bg-[#4cc2ff]/16 dark:text-[#4cc2ff]'
                        : 'border-black/10 bg-white dark:border-white/10 dark:bg-white/[0.04]'
                    }`}
                  >
                    <Moon className="h-3.5 w-3.5" />
                    Dark
                  </button>
                  <button
                    type="button"
                    onClick={() => onUpdateSettings({ theme: 'light' })}
                    className={`inline-flex flex-1 items-center justify-center gap-1.5 rounded border px-2.5 py-1.5 font-medium ${
                      settings.theme === 'light'
                        ? 'border-[#0067c0] bg-[#0067c0]/12 text-[#0067c0] dark:border-[#4cc2ff] dark:bg-[#4cc2ff]/16 dark:text-[#4cc2ff]'
                        : 'border-black/10 bg-white dark:border-white/10 dark:bg-white/[0.04]'
                    }`}
                  >
                    <Sun className="h-3.5 w-3.5" />
                    Light
                  </button>
                </div>
              </div>

              <div className="rounded-md border border-black/[0.08] bg-[#f8f9fb] p-3 dark:border-white/[0.08] dark:bg-white/[0.03]">
                <div className="mb-2 text-[11px] text-[#646978] dark:text-[#8f95a6]">Update speed</div>
                <div className="flex gap-1.5 font-mono-num">
                  {([500, 1000, 2000] as const).map((ms) => (
                    <button
                      key={ms}
                      type="button"
                      onClick={() => onUpdateSettings({ refreshIntervalMs: ms })}
                      className={`flex-1 rounded border px-2 py-1.5 font-medium ${
                        settings.refreshIntervalMs === ms
                          ? 'border-[#0067c0] bg-[#0067c0]/12 text-[#0067c0] dark:border-[#4cc2ff] dark:bg-[#4cc2ff]/16 dark:text-[#4cc2ff]'
                          : 'border-black/10 bg-white dark:border-white/10 dark:bg-white/[0.04]'
                      }`}
                    >
                      {ms === 500 ? '0.5s' : `${ms / 1000}s`}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="grid gap-2 sm:grid-cols-2">
              {(
                [
                  { key: 'showOverviewBand', label: 'Show overview sparkline band' },
                  { key: 'confirmEndTask', label: 'Confirm before stopping a process' },
                  { key: 'pauseSortOnHover', label: 'Pause sorting while hovering table' },
                  { key: 'hideSystemProcesses', label: 'Hide Windows system processes' },
                ] as const
              ).map((opt) => (
                <label
                  key={opt.key}
                  className="flex cursor-pointer items-center justify-between rounded-md border border-black/[0.07] bg-[#f8f9fb] px-3 py-2 dark:border-white/[0.07] dark:bg-white/[0.03]"
                >
                  <span>{opt.label}</span>
                  <input
                    type="checkbox"
                    checked={settings[opt.key]}
                    onChange={(e) => onUpdateSettings({ [opt.key]: e.target.checked })}
                    className="h-3.5 w-3.5 accent-[#0067c0] dark:accent-[#4cc2ff]"
                  />
                </label>
              ))}
            </div>
          </section>

          {/* Process Rules */}
          <section className="space-y-2.5">
            <div>
              <h3 className="font-semibold text-[#17191f] dark:text-[#f1f2f6]">Process Rules</h3>
              <p className="text-[11px] text-[#646978] dark:text-[#8f95a6]">
                Automatically apply priority, efficiency mode, and P/E-core affinity when matching images launch.
              </p>
            </div>

            <div className="divide-y divide-black/[0.06] overflow-hidden rounded-md border border-black/[0.08] dark:divide-white/[0.06] dark:border-white/[0.08]">
              {settings.rules.map((rule) => (
                <div
                  key={rule.id}
                  className="flex flex-wrap items-center justify-between gap-2 bg-[#f8f9fb] px-3 py-2 dark:bg-white/[0.025]"
                >
                  <div className="flex items-center gap-2.5">
                    <input
                      type="checkbox"
                      checked={rule.enabled}
                      onChange={() => toggleRule(rule.id)}
                      aria-label={`Toggle rule for ${rule.imageName}`}
                      className="h-3.5 w-3.5 accent-[#0067c0] dark:accent-[#4cc2ff]"
                    />
                    <span className="font-mono-num font-semibold">{rule.imageName}</span>
                    <span className="text-[11px] text-[#646978] dark:text-[#a9adbb]">
                      {rule.priority} · {rule.coreAffinity}
                      {rule.efficiencyMode ? ' · Eco' : ''}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => deleteRule(rule.id)}
                    aria-label={`Delete rule for ${rule.imageName}`}
                    className="rounded p-1 text-[#646978] hover:bg-red-500/10 hover:text-red-600 dark:text-[#8f95a6] dark:hover:text-[#ff7a70]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
              {settings.rules.length === 0 && (
                <div className="px-3 py-4 text-center text-[11px] text-[#646978] dark:text-[#8f95a6]">
                  No process rules configured.
                </div>
              )}
            </div>

            <form onSubmit={handleAddRule} className="grid gap-2 sm:grid-cols-12">
              <input
                type="text"
                value={newImage}
                onChange={(e) => setNewImage(e.target.value)}
                placeholder="Image (e.g. blender.exe)"
                className="rounded border border-black/12 bg-[#f3f4f7] px-2.5 py-1.5 font-mono-num text-xs outline-none focus:border-[#0067c0] sm:col-span-4 dark:border-white/12 dark:bg-white/[0.04] dark:focus:border-[#4cc2ff]"
              />
              <select
                value={newPriority}
                onChange={(e) => setNewPriority(e.target.value as PriorityClass)}
                className="rounded border border-black/12 bg-white px-2 py-1.5 text-xs outline-none sm:col-span-3 dark:border-white/12 dark:bg-[#23242a]"
              >
                {PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
              <select
                value={newAffinity}
                onChange={(e) => setNewAffinity(e.target.value as ProcessRule['coreAffinity'])}
                className="rounded border border-black/12 bg-white px-2 py-1.5 text-xs outline-none sm:col-span-3 dark:border-white/12 dark:bg-[#23242a]"
              >
                <option value="All cores">All cores</option>
                <option value="P-cores only">P-cores only</option>
                <option value="E-cores only">E-cores only</option>
              </select>
              <button
                type="submit"
                disabled={!newImage.trim()}
                className="inline-flex items-center justify-center gap-1 rounded bg-[#0067c0] px-2.5 py-1.5 font-semibold text-white hover:bg-[#0058a3] disabled:opacity-40 sm:col-span-2 dark:bg-[#4cc2ff] dark:text-[#111318]"
              >
                <Plus className="h-3.5 w-3.5" />
                Add
              </button>
              <label className="flex cursor-pointer items-center gap-2 text-[11px] text-[#646978] sm:col-span-12 dark:text-[#a9adbb]">
                <input
                  type="checkbox"
                  checked={newEff}
                  onChange={(e) => setNewEff(e.target.checked)}
                  className="h-3.5 w-3.5 accent-[#0067c0] dark:accent-[#4cc2ff]"
                />
                Enable Efficiency mode for this rule
              </label>
            </form>
          </section>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-black/[0.08] px-4 py-3 text-xs dark:border-white/[0.08]">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExportJson}
              className="inline-flex items-center gap-1.5 rounded border border-black/12 bg-white px-2.5 py-1.5 font-medium hover:bg-black/5 dark:border-white/12 dark:bg-white/[0.04] dark:hover:bg-white/10"
            >
              <Download className="h-3.5 w-3.5" />
              Export JSON
            </button>
            <button
              type="button"
              onClick={onResetDefaults}
              className="inline-flex items-center gap-1.5 rounded border border-black/12 bg-white px-2.5 py-1.5 font-medium hover:bg-black/5 dark:border-white/12 dark:bg-white/[0.04] dark:hover:bg-white/10"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset defaults
            </button>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md bg-[#0067c0] px-4 py-1.5 font-semibold text-white hover:bg-[#0058a3] dark:bg-[#4cc2ff] dark:text-[#111318]"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
