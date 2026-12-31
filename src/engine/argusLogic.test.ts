import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyHeat,
  computeHeatAlpha,
  estimatePowerRating,
  formatDiskRate,
  formatHexRaw,
  formatMemoryMB,
  formatNetRate,
  formatPercent,
  formatUptime,
} from './format';
import { matchesConnectionQuery, matchesProcessQuery, parseSearchQuery } from './search';
import { computeTreemapLayout } from './treemap';
import {
  aggregateAppGroups,
  buildProcessTree,
  flattenProcessTree,
  sortAppGroups,
  type SortColumn,
} from './processTree';
import {
  buildInspectData,
  createHistorySeries,
  createInitialConnections,
  createInitialPerformance,
  createInitialProcesses,
  createInitialServices,
  createInitialStartupEntries,
  type PerformanceUnitKey,
} from './seed';
import { computeUnitProcessAttribution, createInitialUnitHistory, stepTelemetryTick } from './telemetry';

test('heat classification matches Argus thresholds', () => {
  assert.equal(classifyHeat(0), 'normal');
  assert.equal(classifyHeat(79.9), 'normal');
  assert.equal(classifyHeat(80), 'high');
  assert.equal(classifyHeat(94.9), 'high');
  assert.equal(classifyHeat(95), 'critical');
  assert.equal(computeHeatAlpha(0, 100), 0);
  assert.equal(computeHeatAlpha(-5, 100), 0);
  assert.ok(computeHeatAlpha(50, 100) > 0.15);
  assert.ok(computeHeatAlpha(500, 100) <= 0.45);
});

test('formatters and power ratings produce clean tabular values', () => {
  assert.equal(formatMemoryMB(2670), '2.61 GB');
  assert.equal(formatMemoryMB(212), '212.0 MB');
  assert.equal(formatDiskRate(0), '0 MB/s');
  assert.equal(formatDiskRate(42.5), '42.5 MB/s');
  assert.equal(formatNetRate(0), '0 Mbps');
  assert.equal(formatNetRate(142.6), '142.6 Mbps');
  assert.equal(formatPercent(34.84, 1), '34.8%');
  assert.equal(formatUptime(90061), '1:01:01:01');
  assert.equal(formatHexRaw(255), '0x0000000000FF');
  assert.equal(estimatePowerRating(0.1, 0, 0), 'Very low');
  assert.equal(estimatePowerRating(35, 28, 30), 'Very high');
});

test('search parser supports field:value, quotes, Windows paths, AND and OR', () => {
  const parsed = parseSearchQuery('company:"Microsoft Corporation" code | pid:10068');
  assert.equal(parsed.length, 2);
  assert.deepEqual(parsed[0][0], { field: 'company', value: 'microsoft corporation' });
  assert.deepEqual(parsed[0][1], { value: 'code' });
  assert.deepEqual(parsed[1][0], { field: 'pid', value: '10068' });

  // Windows drive paths like C:\Windows must remain plain tokens rather than field:value
  const winPath = parseSearchQuery('C:\\Windows\\System32');
  assert.equal(winPath.length, 1);
  assert.equal(winPath[0][0].field, undefined);
  assert.equal(winPath[0][0].value, 'c:\\windows\\system32');

  const procs = createInitialProcesses();
  assert.ok(procs.filter((p) => matchesProcessQuery(p, 'code')).some((p) => p.imageName === 'Code.exe'));
  assert.equal(procs.filter((p) => matchesProcessQuery(p, 'pid:10068')).length, 1);
  assert.ok(procs.filter((p) => matchesProcessQuery(p, 'elevated:true')).every((p) => p.elevated));
  assert.ok(procs.filter((p) => matchesProcessQuery(p, 'sig:unsigned')).every((p) => p.signature === 'unsigned'));
  assert.ok(procs.filter((p) => matchesProcessQuery(p, 'handbrake | blender')).length >= 2);
});

test('connection query filters ports, protocols, states, and process names accurately', () => {
  const conns = createInitialConnections();
  const port8080 = conns.filter((c) => matchesConnectionQuery(c, '8080'));
  assert.equal(port8080.length, 2);

  const listening = conns.filter((c) => matchesConnectionQuery(c, 'state:listening'));
  assert.ok(listening.length > 0);
  assert.ok(listening.every((c) => c.state === 'Listening'));

  const udp = conns.filter((c) => matchesConnectionQuery(c, 'proto:udp'));
  assert.ok(udp.length > 0);
  assert.ok(udp.every((c) => c.protocol.toUpperCase().startsWith('UDP')));

  const lportJava = conns.filter((c) => matchesConnectionQuery(c, 'lport:8080 name:java'));
  assert.equal(lportJava.length, 1);
  assert.equal(lportJava[0].processName, 'java.exe');
});

test('treemap preserves total area across all blocks and handles empty/zero inputs', () => {
  assert.deepEqual(computeTreemapLayout([], 1000, 500), []);
  assert.deepEqual(
    computeTreemapLayout(
      [{ id: 'z', label: 'Zero', value: 0, processCount: 1, kind: 'process', color: '#46cff4' }],
      1000,
      500,
    ),
    [],
  );

  const rects = computeTreemapLayout(
    [
      { id: 'a', label: 'A', value: 40, processCount: 1, kind: 'process', color: '#46cff4' },
      { id: 'b', label: 'B', value: 30, processCount: 2, kind: 'process', color: '#9b8cff' },
      { id: 'c', label: 'Idle', value: 30, processCount: 0, kind: 'idle', color: '#333' },
    ],
    1000,
    500,
  );
  assert.equal(rects.length, 3);
  const totalArea = rects.reduce((s, r) => s + r.width * r.height, 0);
  assert.ok(Math.abs(totalArea - 500000) < 1e-6);
  for (const r of rects) {
    assert.ok(r.width > 0 && r.height > 0);
  }
});

test('app groups aggregate, sort on every column, and process tree flattens accurately', () => {
  const procs = createInitialProcesses();
  const groups = aggregateAppGroups(procs);
  const edge = groups.find((g) => g.groupId === 'grp-edge');
  assert.ok(edge);
  assert.equal(edge.members.length, 3);
  assert.ok(edge.memoryMB > 2500);

  const cols: SortColumn[] = ['name', 'pid', 'cpu', 'memory', 'disk', 'network', 'gpu', 'gpuMemory'];
  for (const col of cols) {
    const desc = sortAppGroups(groups, col, 'desc');
    const asc = sortAppGroups(groups, col, 'asc');
    assert.equal(desc.length, groups.length);
    assert.equal(asc.length, groups.length);
  }

  const byVram = sortAppGroups(groups, 'gpuMemory', 'desc');
  assert.equal(byVram[0].imageName, 'blender.exe');

  const tree = buildProcessTree(procs);
  const flatCollapsed = flattenProcessTree(tree, new Set());
  const flatExpanded = flattenProcessTree(tree, new Set(), true);
  assert.equal(flatExpanded.length, procs.length);
  assert.ok(flatCollapsed.length < flatExpanded.length);
});

test('all 9 hardware units initialize 60-second ring buffers with valid attribution', () => {
  const procs = createInitialProcesses();
  const perf = createInitialPerformance();
  const history = createInitialUnitHistory(procs, perf, 1_700_000_000_000);

  const allUnits: PerformanceUnitKey[] = [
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

  for (const unit of allUnits) {
    assert.equal(history[unit].length, 60, `Expected 60 frames for ${unit}`);
    const latest = history[unit][59];
    assert.ok(Number.isFinite(latest.value), `Finite value for ${unit}`);
    assert.ok(latest.processes.length > 0, `Expected at least 1 attributed process for ${unit}`);
    for (const p of latest.processes) {
      assert.ok(p.value > 0 && Number.isFinite(p.value));
      assert.ok(p.sharePercent >= 0 && p.sharePercent <= 100);
    }
  }

  // Spot-check expected top consumers per unit
  assert.equal(computeUnitProcessAttribution('cpu', procs, perf)[0].imageName, 'HandBrake.exe');
  assert.equal(computeUnitProcessAttribution('net-eth', procs, perf)[0].imageName, 'steam.exe');
  assert.equal(computeUnitProcessAttribution('gpu-0', procs, perf)[0].imageName, 'blender.exe');
  assert.equal(computeUnitProcessAttribution('gpu-0-vram', procs, perf)[0].imageName, 'blender.exe');
  assert.equal(computeUnitProcessAttribution('npu-0', procs, perf)[0].imageName, 'ollama.exe');
});

test('stopping or suspending top process visibly drops CPU, Ethernet, GPU, VRAM, and NPU while preserving history', () => {
  const procs = createInitialProcesses();
  const perf = createInitialPerformance();
  const history = createInitialUnitHistory(procs, perf, 1_700_000_000_000);

  // 1. Stop HandBrake -> CPU drops sharply, past frame preserves HandBrake
  const withoutHandBrake = procs.filter((p) => p.imageName !== 'HandBrake.exe');
  const afterStopCpu = stepTelemetryTick(withoutHandBrake, perf, history, 1, 1_700_000_001_000);
  assert.ok(afterStopCpu.perf.cpuUtilization < perf.cpuUtilization - 15);
  assert.equal(afterStopCpu.unitHistory.cpu[59].processes.some((p) => p.imageName === 'HandBrake.exe'), false);
  assert.equal(afterStopCpu.unitHistory.cpu[58].processes.some((p) => p.imageName === 'HandBrake.exe'), true);

  // 2. Stop Steam -> Ethernet throughput drops sharply
  const ethBefore = afterStopCpu.perf.networks[0].receiveMbps;
  const withoutSteam = afterStopCpu.processes.filter((p) => p.imageName !== 'steam.exe');
  const afterStopEth = stepTelemetryTick(withoutSteam, afterStopCpu.perf, afterStopCpu.unitHistory, 2, 1_700_000_002_000);
  assert.ok(afterStopEth.perf.networks[0].receiveMbps < ethBefore - 60);
  assert.equal(afterStopEth.unitHistory['net-eth'][59].processes.some((p) => p.imageName === 'steam.exe'), false);
  assert.equal(afterStopEth.unitHistory['net-eth'][58].processes.some((p) => p.imageName === 'steam.exe'), true);

  // 3. Stop Blender -> GPU utilization and Dedicated VRAM both drop sharply
  const gpuBefore = afterStopEth.perf.gpus[0].utilization;
  const vramBefore = afterStopEth.perf.gpus[0].dedicatedUsedGB;
  const withoutBlender = afterStopEth.processes.filter((p) => p.imageName !== 'blender.exe');
  const afterStopGpu = stepTelemetryTick(withoutBlender, afterStopEth.perf, afterStopEth.unitHistory, 3, 1_700_000_003_000);
  assert.ok(afterStopGpu.perf.gpus[0].utilization < gpuBefore - 15);
  assert.ok(afterStopGpu.perf.gpus[0].dedicatedUsedGB < vramBefore - 3);

  // 4. Suspend Ollama -> NPU utilization drops and Ollama is excluded from active attribution
  const withSuspendedOllama = afterStopGpu.processes.map((p) =>
    p.imageName === 'ollama.exe' ? { ...p, suspended: true } : p,
  );
  const afterSuspendNpu = stepTelemetryTick(
    withSuspendedOllama,
    afterStopGpu.perf,
    afterStopGpu.unitHistory,
    4,
    1_700_000_004_000,
  );
  assert.ok(afterSuspendNpu.perf.npus[0].utilization < 10);
  assert.equal(afterSuspendNpu.unitHistory['npu-0'][59].processes.some((p) => p.imageName === 'ollama.exe'), false);
});

test('long-running telemetry simulation (120 ticks) remains stable without drift or NaN', () => {
  let procs = createInitialProcesses();
  let perf = createInitialPerformance();
  let history = createInitialUnitHistory(procs, perf, 1_700_000_000_000);

  for (let t = 1; t <= 120; t++) {
    const next = stepTelemetryTick(procs, perf, history, t, 1_700_000_000_000 + t * 1000);
    procs = next.processes;
    perf = next.perf;
    history = next.unitHistory;

    assert.ok(Number.isFinite(perf.cpuUtilization) && perf.cpuUtilization >= 0 && perf.cpuUtilization <= 99);
    assert.ok(Number.isFinite(perf.memoryInUseGB) && perf.memoryInUseGB > 0 && perf.memoryInUseGB <= perf.memoryTotalGB);
    assert.ok(Number.isFinite(perf.gpus[0].utilization) && perf.gpus[0].utilization >= 0 && perf.gpus[0].utilization <= 99);
    assert.ok(Number.isFinite(perf.networks[0].receiveMbps) && perf.networks[0].receiveMbps >= 0);
  }

  // Ring buffers remain strictly capped at 60 samples
  assert.equal(history.cpu.length, 60);
  assert.equal(history['gpu-0-vram'].length, 60);
  assert.equal(perf.cpuHistory.length, 60);
  // Ethernet should stay bounded (no exponential runaway drift)
  assert.ok(perf.networks[0].receiveMbps < 450, `Expected bounded Ethernet rate, got ${perf.networks[0].receiveMbps}`);
});

test('history series, inspect data, services, and startup seed generators are consistent', () => {
  for (const range of ['5m', '3h', '1d', '3d'] as const) {
    const pts = createHistorySeries(range);
    assert.equal(pts.length, 60);
    // Compile spike at index 20 and encode spike at index 44
    assert.ok(pts[20].topProcesses.some((p) => p.imageName === 'cargo.exe'));
    assert.ok(pts[44].topProcesses.some((p) => p.imageName === 'HandBrake.exe'));
  }

  const procs = createInitialProcesses();
  const handbrake = procs.find((p) => p.imageName === 'HandBrake.exe');
  assert.ok(handbrake);
  const inspect = buildInspectData(handbrake);
  assert.ok(inspect.handles.length >= 5);
  assert.ok(inspect.files.some((f) => f.name.includes('4K_Studio_Master.mkv')));
  assert.ok(inspect.modules.some((m) => m.name === 'ntdll.dll'));
  assert.ok(inspect.threads.length >= 4);

  const services = createInitialServices();
  assert.ok(services.some((s) => s.status === 'Running'));
  assert.ok(services.some((s) => s.status === 'Stopped'));

  const startups = createInitialStartupEntries();
  assert.ok(startups.some((s) => s.enabled));
  assert.ok(startups.some((s) => !s.enabled));
});
