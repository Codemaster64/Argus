import { formatDiskRate, formatMemoryMB, formatNetRate, formatPercent } from './format';
import type {
  PerformanceUnitKey,
  UnitHistoryMap,
  UnitProcessAttribution,
  UnitSampleFrame,
} from './seed';
import type { ProcessRecord, SystemPerformance } from '../types/argus';

function formatClock(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

/**
 * Computes the top processes currently using a specific hardware unit.
 * Uses realistic per-unit metrics so every device (CPU, Memory, Disk 0/1,
 * Ethernet, Wi-Fi, GPU Compute, GPU VRAM, NPU) has accurate, distinct attribution.
 */
export function computeUnitProcessAttribution(
  unit: PerformanceUnitKey,
  processes: ProcessRecord[],
  perf: SystemPerformance,
): UnitProcessAttribution[] {
  const active = processes.filter((p) => !p.suspended);

  const scored: { proc: ProcessRecord; val: number; display: string }[] = [];

  for (const p of active) {
    let val = 0;
    let display = '';

    switch (unit) {
      case 'cpu': {
        val = p.cpuPercent;
        display = formatPercent(val, 1);
        break;
      }
      case 'memory': {
        val = p.memoryMB;
        display = formatMemoryMB(val);
        break;
      }
      case 'disk-0': {
        // System & C: drive workloads (Edge, VS Code, Node, OneDrive, Docker, Windows)
        const isC = p.path.toUpperCase().startsWith('C:') || p.category === 'windows';
        val = isC ? p.diskMBps : p.diskMBps * 0.15;
        display = formatDiskRate(val);
        break;
      }
      case 'disk-1': {
        // Media & D: drive workloads (HandBrake, Blender, Steam, Docker, VS Code repo)
        const isD =
          p.imageName === 'HandBrake.exe' ||
          p.imageName === 'blender.exe' ||
          p.imageName === 'steam.exe' ||
          p.imageName === 'Code.exe' ||
          p.imageName === 'com.docker.backend.exe';
        val = isD ? p.diskMBps * 1.15 : p.diskMBps * 0.08;
        display = formatDiskRate(val);
        break;
      }
      case 'net-eth': {
        // Primary wired 2.5GbE traffic (Steam, OneDrive, Edge, Java, Docker, Node, cURL)
        val = p.networkMbps;
        display = formatNetRate(val);
        break;
      }
      case 'net-wifi': {
        // Secondary Wi-Fi 6E interface traffic (Edge, OneDrive, VS Code sync, Windows services)
        const onWifi =
          p.imageName === 'msedge.exe' ||
          p.imageName === 'OneDrive.exe' ||
          p.imageName === 'Code.exe' ||
          p.imageName === 'svchost.exe';
        val = onWifi ? p.networkMbps * 0.42 : p.networkMbps * 0.04;
        display = formatNetRate(val);
        break;
      }
      case 'gpu-0': {
        val = p.gpuPercent;
        display = formatPercent(val, 1);
        break;
      }
      case 'gpu-0-vram': {
        val = p.gpuMemoryMB;
        display = formatMemoryMB(val);
        break;
      }
      case 'npu-0': {
        // NPU consumers: Ollama AI inference, Edge AI effects, Windows DWM/System studio effects
        if (p.imageName === 'ollama.exe') {
          val = Math.max(4, perf.npus[0]?.utilization * 0.68 || 14);
        } else if (p.imageName === 'msedge.exe' && p.pid === 4240) {
          val = Math.max(1.2, perf.npus[0]?.utilization * 0.19 || 4.2);
        } else if (p.imageName === 'dwm.exe') {
          val = Math.max(0.6, perf.npus[0]?.utilization * 0.09 || 2.1);
        } else if (p.imageName === 'Code.exe' && p.pid === 5296) {
          val = Math.max(0.4, perf.npus[0]?.utilization * 0.04 || 0.9);
        }
        display = formatPercent(val, 1);
        break;
      }
    }

    if (val >= 0.05) {
      scored.push({ proc: p, val, display });
    }
  }

  scored.sort((a, b) => b.val - a.val);
  const top = scored.slice(0, 8);
  const total = top.reduce((sum, item) => sum + item.val, 0) || 1;

  return top.map((item) => ({
    pid: item.proc.pid,
    name: item.proc.name,
    imageName: item.proc.imageName,
    iconKey: item.proc.iconKey,
    value: Number(item.val.toFixed(2)),
    displayValue: item.display,
    sharePercent: Number(Math.min(100, (item.val / total) * 100).toFixed(1)),
  }));
}

/**
 * Generates an initial 60-second ring buffer of per-unit samples so users can
 * immediately click any point along every hardware graph on first paint.
 */
export function createInitialUnitHistory(
  processes: ProcessRecord[],
  perf: SystemPerformance,
  nowMs = Date.now(),
): UnitHistoryMap {
  const units: PerformanceUnitKey[] = [
    'cpu',
    'memory',
    'disk-0',
    'disk-1',
    'net-eth',
    'net-wifi',
    'gpu-0',
    'gpu-0-vram',
    'npu-0',
  ];

  const map = {} as UnitHistoryMap;

  for (const unit of units) {
    const frames: UnitSampleFrame[] = [];
    for (let i = 0; i < 60; i++) {
      const epochMs = nowMs - (59 - i) * 1000;
      const timestamp = formatClock(new Date(epochMs));
      const jitter = 0.82 + Math.sin(i * 0.31 + unit.length) * 0.22 + Math.cos(i * 0.71) * 0.1;

      // Vary per-process attribution slightly across historical seconds so clicking different points shows realistic changes
      const baseList = computeUnitProcessAttribution(unit, processes, perf);
      const varied = baseList
        .map((item, idx) => {
          const factor = Math.max(
            0.25,
            jitter + Math.sin(i * 0.45 + idx * 1.7) * 0.24,
          );
          const v = Number((item.value * factor).toFixed(2));
          let displayValue = item.displayValue;
          if (unit === 'cpu' || unit === 'gpu-0' || unit === 'npu-0') {
            displayValue = formatPercent(Math.min(99, v), 1);
          } else if (unit === 'memory' || unit === 'gpu-0-vram') {
            displayValue = formatMemoryMB(v);
          } else if (unit === 'disk-0' || unit === 'disk-1') {
            displayValue = formatDiskRate(v);
          } else {
            displayValue = formatNetRate(v);
          }
          return { ...item, value: v, displayValue };
        })
        .sort((a, b) => b.value - a.value);

      const sumTop = varied.reduce((s, x) => s + x.value, 0) || 1;
      const normalized = varied.map((x) => ({
        ...x,
        sharePercent: Number(Math.min(100, (x.value / sumTop) * 100).toFixed(1)),
      }));

      let value = 0;
      let secondaryValue: number | undefined;
      switch (unit) {
        case 'cpu':
          value = perf.cpuHistory[i] ?? perf.cpuUtilization;
          secondaryValue = perf.cpuKernelHistory[i] ?? perf.cpuKernelUtilization;
          break;
        case 'memory':
          value = perf.memoryHistory[i] ?? (perf.memoryInUseGB / perf.memoryTotalGB) * 100;
          break;
        case 'disk-0':
          value = perf.disks[0]?.history[i] ?? 15;
          break;
        case 'disk-1':
          value = perf.disks[1]?.history[i] ?? 22;
          break;
        case 'net-eth':
          value = perf.networks[0]?.historyRx[i] ?? 120;
          secondaryValue = perf.networks[0]?.historyTx[i] ?? 20;
          break;
        case 'net-wifi':
          value = perf.networks[1]?.historyRx[i] ?? 20;
          secondaryValue = perf.networks[1]?.historyTx[i] ?? 4;
          break;
        case 'gpu-0':
          value = perf.gpus[0]?.history[i] ?? 55;
          break;
        case 'gpu-0-vram': {
          const g = perf.gpus[0];
          const basePct = g ? (g.dedicatedUsedGB / g.dedicatedTotalGB) * 100 : 75;
          value = Number(Math.max(15, Math.min(98, basePct + Math.sin(i * 0.2) * 3.5)).toFixed(1));
          break;
        }
        case 'npu-0':
          value = perf.npus[0]?.history[i] ?? 18;
          break;
      }

      frames.push({
        timestamp,
        epochMs,
        value,
        secondaryValue,
        processes: normalized,
      });
    }
    map[unit] = frames;
  }

  return map;
}

/**
 * Advances simulation by one sample tick.
 * Derived system totals genuinely respond when processes are stopped or suspended!
 */
export function stepTelemetryTick(
  processes: ProcessRecord[],
  perf: SystemPerformance,
  unitHistory: UnitHistoryMap,
  tick: number,
  nowMs = Date.now(),
): {
  processes: ProcessRecord[];
  perf: SystemPerformance;
  unitHistory: UnitHistoryMap;
} {
  const nextProcesses = processes.map((proc, idx) => {
    if (proc.suspended) {
      return {
        ...proc,
        cpuPercent: 0,
        diskMBps: 0,
        networkMbps: 0,
        gpuPercent: 0,
        cpuHistory: [...proc.cpuHistory.slice(1), 0],
        memHistory: [...proc.memHistory.slice(1), proc.memoryMB],
      };
    }

    const avgCpu =
      proc.cpuHistory.length > 0
        ? proc.cpuHistory.reduce((s, v) => s + v, 0) / proc.cpuHistory.length
        : proc.cpuPercent;
    const wave = Math.sin(tick * 0.65 + idx * 1.37) * 0.09 + Math.cos(tick * 0.41 + idx * 0.83) * 0.05;
    const effScale = proc.efficiencyMode ? 0.86 : 1;

    const targetCpu = avgCpu * (1 + wave) * effScale;
    const nextCpu = Number(
      Math.max(0, Math.min(95, proc.cpuPercent * 0.55 + targetCpu * 0.45)).toFixed(1),
    );
    const nextMem = Number(
      Math.max(10, proc.memoryMB + Math.sin(tick * 0.35 + idx) * (proc.leakSuspected ? 3.2 : 1.6)).toFixed(1),
    );
    const nextDisk = Number(
      Math.max(0, proc.diskMBps * (1 + Math.sin(tick * 0.72 + idx * 1.9) * 0.08)).toFixed(1),
    );
    const nextNet = Number(
      Math.max(0, proc.networkMbps * (1 + Math.cos(tick * 0.68 + idx * 2.1) * 0.07)).toFixed(1),
    );
    const nextGpu = Number(
      Math.max(0, Math.min(92, proc.gpuPercent * (1 + Math.sin(tick * 0.58 + idx * 1.5) * 0.06))).toFixed(1),
    );
    const nextVram = Number(
      Math.max(0, proc.gpuMemoryMB + (proc.gpuMemoryMB > 0 ? Math.sin(tick * 0.3 + idx) * 6 : 0)).toFixed(0),
    );

    return {
      ...proc,
      cpuPercent: nextCpu,
      memoryMB: nextMem,
      workingSetMB: Number((nextMem * 1.1).toFixed(1)),
      diskMBps: nextDisk,
      networkMbps: nextNet,
      gpuPercent: nextGpu,
      gpuMemoryMB: nextVram,
      cpuHistory: [...proc.cpuHistory.slice(1), nextCpu],
      memHistory: [...proc.memHistory.slice(1), nextMem],
    };
  });

  // Aggregate system hardware metrics directly from active processes so stopping a process visibly drops graphs!
  const sumCpu = Math.min(99, nextProcesses.reduce((s, p) => s + p.cpuPercent, 0));
  const kernelCpu = Number(Math.min(sumCpu * 0.3, Math.max(1.8, sumCpu * 0.16)).toFixed(1));
  const sumMemGB = Number(
    Math.min(perf.memoryTotalGB - 1.5, 2.4 + nextProcesses.reduce((s, p) => s + p.memoryMB, 0) / 1024).toFixed(2),
  );
  const memPct = Number(((sumMemGB / perf.memoryTotalGB) * 100).toFixed(1));
  const sumDisk0 = nextProcesses
    .filter((p) => p.path.toUpperCase().startsWith('C:') || p.category === 'windows')
    .reduce((s, p) => s + p.diskMBps, 0);
  const sumDisk1 = nextProcesses
    .filter((p) => ['HandBrake.exe', 'blender.exe', 'steam.exe', 'Code.exe'].includes(p.imageName))
    .reduce((s, p) => s + p.diskMBps, 0);
  const sumEthRx = nextProcesses.reduce((s, p) => s + p.networkMbps, 0);
  const sumEthTx = Number((sumEthRx * 0.17 + 0.8).toFixed(1));
  const sumWifiRx = nextProcesses
    .filter((p) => ['msedge.exe', 'OneDrive.exe', 'Code.exe', 'svchost.exe'].includes(p.imageName))
    .reduce((s, p) => s + p.networkMbps * 0.42, 0);
  const sumWifiTx = Number((sumWifiRx * 0.21 + 0.3).toFixed(1));
  const sumGpu = Number(Math.min(99, nextProcesses.reduce((s, p) => s + p.gpuPercent, 0)).toFixed(1));
  const sumVramGB = Number(
    Math.min(
      perf.gpus[0].dedicatedTotalGB,
      0.45 + nextProcesses.reduce((s, p) => s + p.gpuMemoryMB, 0) / 1024,
    ).toFixed(2),
  );
  const vramPct = Number(((sumVramGB / perf.gpus[0].dedicatedTotalGB) * 100).toFixed(1));
  const hasOllama = nextProcesses.some((p) => p.imageName === 'ollama.exe' && !p.suspended);
  const nextNpu = Number(
    Math.max(1.2, (hasOllama ? 21 : 4.5) + Math.sin(tick * 0.4) * (hasOllama ? 7.5 : 1.8)).toFixed(1),
  );

  const nextCores = perf.cores.map((core) => {
    const target =
      core.kind === 'P'
        ? Math.min(99, Math.max(3, sumCpu * 1.12 + Math.sin(tick * 0.55 + core.index) * 12))
        : Math.min(95, Math.max(2, sumCpu * 0.68 + Math.cos(tick * 0.45 + core.index) * 9));
    const usage = Number(target.toFixed(1));
    return {
      ...core,
      usage,
      clockGHz: Number(
        (core.kind === 'P' ? 3.8 + (usage / 100) * 1.55 : 3.0 + (usage / 100) * 1.25).toFixed(2),
      ),
      tempC: Math.round(42 + usage * 0.42),
      history: [...core.history.slice(1), usage],
    };
  });

  const nextDisk0Active = Number(Math.min(100, sumDisk0 * 0.85 + 1.4).toFixed(1));
  const nextDisk1Active = Number(Math.min(100, sumDisk1 * 0.72 + 0.8).toFixed(1));

  const nextPerf: SystemPerformance = {
    ...perf,
    cpuUtilization: Number(sumCpu.toFixed(1)),
    cpuKernelUtilization: kernelCpu,
    cpuClockGHz: Number((3.4 + (sumCpu / 100) * 1.75).toFixed(2)),
    cpuTempC: Math.round(43 + sumCpu * 0.48),
    cpuPowerW: Math.round(28 + sumCpu * 1.28),
    cpuHistory: [...perf.cpuHistory.slice(1), Number(sumCpu.toFixed(1))],
    cpuKernelHistory: [...perf.cpuKernelHistory.slice(1), kernelCpu],
    cores: nextCores,
    uptimeSeconds: perf.uptimeSeconds + 1,
    contextSwitchesPerSec: Math.round(85000 + sumCpu * 1920),
    memoryInUseGB: sumMemGB,
    memoryStandbyGB: Number(Math.max(1.2, (perf.memoryTotalGB - sumMemGB) * 0.68).toFixed(2)),
    memoryFreeGB: Number(Math.max(0.5, (perf.memoryTotalGB - sumMemGB) * 0.32).toFixed(2)),
    memoryCommittedGB: Number((sumMemGB * 1.24).toFixed(2)),
    memoryHistory: [...perf.memoryHistory.slice(1), memPct],
    disks: [
      {
        ...perf.disks[0],
        activePercent: nextDisk0Active,
        readMBps: Number((sumDisk0 * 0.58).toFixed(1)),
        writeMBps: Number((sumDisk0 * 0.42).toFixed(1)),
        tempC: Math.round(39 + nextDisk0Active * 0.16),
        history: [...perf.disks[0].history.slice(1), nextDisk0Active],
      },
      {
        ...perf.disks[1],
        activePercent: nextDisk1Active,
        readMBps: Number((sumDisk1 * 0.62).toFixed(1)),
        writeMBps: Number((sumDisk1 * 0.38).toFixed(1)),
        tempC: Math.round(41 + nextDisk1Active * 0.18),
        history: [...perf.disks[1].history.slice(1), nextDisk1Active],
      },
    ],
    networks: [
      {
        ...perf.networks[0],
        receiveMbps: Number(sumEthRx.toFixed(1)),
        sendMbps: sumEthTx,
        historyRx: [...perf.networks[0].historyRx.slice(1), Number(sumEthRx.toFixed(1))],
        historyTx: [...perf.networks[0].historyTx.slice(1), sumEthTx],
      },
      {
        ...perf.networks[1],
        receiveMbps: Number(sumWifiRx.toFixed(1)),
        sendMbps: sumWifiTx,
        historyRx: [...perf.networks[1].historyRx.slice(1), Number(sumWifiRx.toFixed(1))],
        historyTx: [...perf.networks[1].historyTx.slice(1), sumWifiTx],
      },
    ],
    gpus: [
      {
        ...perf.gpus[0],
        utilization: sumGpu,
        tempC: Math.round(36 + sumGpu * 0.38),
        hotspotTempC: Math.round(44 + sumGpu * 0.46),
        powerW: Math.round(24 + sumGpu * 2.1),
        clockMHz: Math.round(1450 + sumGpu * 19),
        fanRpm: Math.round(800 + sumGpu * 14),
        dedicatedUsedGB: sumVramGB,
        history: [...perf.gpus[0].history.slice(1), sumGpu],
        engines: perf.gpus[0].engines.map((eng, i) => {
          const factor = i === 0 ? 0.6 : i === 1 ? 0.44 : i === 2 ? 0.24 : 0.12;
          const v = Number(Math.min(99, Math.max(0, sumGpu * factor + Math.sin(tick * 0.5 + i) * 3)).toFixed(1));
          return {
            ...eng,
            usage: v,
            history: [...eng.history.slice(1), v],
          };
        }),
      },
    ],
    npus: [
      {
        ...perf.npus[0],
        utilization: nextNpu,
        memoryUsedMB: hasOllama ? 640 : 120,
        history: [...perf.npus[0].history.slice(1), nextNpu],
      },
    ],
  };

  const timestamp = formatClock(new Date(nowMs));
  const push = (
    unit: PerformanceUnitKey,
    value: number,
    secondaryValue?: number,
  ): UnitSampleFrame[] => {
    const frame: UnitSampleFrame = {
      timestamp,
      epochMs: nowMs,
      value,
      secondaryValue,
      processes: computeUnitProcessAttribution(unit, nextProcesses, nextPerf),
    };
    return [...unitHistory[unit].slice(1), frame];
  };

  const nextUnitHistory: UnitHistoryMap = {
    cpu: push('cpu', nextPerf.cpuUtilization, nextPerf.cpuKernelUtilization),
    memory: push('memory', memPct),
    'disk-0': push('disk-0', nextDisk0Active),
    'disk-1': push('disk-1', nextDisk1Active),
    'net-eth': push('net-eth', nextPerf.networks[0].receiveMbps, nextPerf.networks[0].sendMbps),
    'net-wifi': push('net-wifi', nextPerf.networks[1].receiveMbps, nextPerf.networks[1].sendMbps),
    'gpu-0': push('gpu-0', nextPerf.gpus[0].utilization),
    'gpu-0-vram': push('gpu-0-vram', vramPct),
    'npu-0': push('npu-0', nextPerf.npus[0].utilization),
  };

  return {
    processes: nextProcesses,
    perf: nextPerf,
    unitHistory: nextUnitHistory,
  };
}
