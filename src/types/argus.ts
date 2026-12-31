export type PageId =
  | 'processes'
  | 'performance'
  | 'services'
  | 'startup'
  | 'connections'
  | 'history';

export type ProcessViewMode = 'apps' | 'tree' | 'list' | 'distribution';
export type ProcessCategory = 'app' | 'background' | 'windows';
export type PriorityClass = 'Realtime' | 'High' | 'Above normal' | 'Normal' | 'Below normal' | 'Idle';
export type SignatureStatus = 'signed' | 'unsigned' | 'invalid';
export type PowerRating = 'Very low' | 'Low' | 'Moderate' | 'High' | 'Very high';

export interface ProcessHandleItem {
  handle: string;
  type: 'File' | 'Key' | 'Event' | 'Mutant' | 'Section' | 'Directory';
  name: string;
  access: string;
}

export interface ProcessModuleItem {
  baseAddress: string;
  sizeBytes: number;
  name: string;
  path: string;
}

export interface ProcessThreadItem {
  tid: number;
  startAddress: string;
  priority: number;
  state: 'Running' | 'Waiting' | 'Ready';
  waitReason: string;
  cpuTimeMs: number;
  contextSwitches: number;
}

export interface ProcessRecord {
  pid: number;
  ppid: number;
  name: string;
  imageName: string;
  category: ProcessCategory;
  iconKey: 'edge' | 'vscode' | 'excel' | 'handbrake' | 'explorer' | 'node' | 'onedrive' | 'terminal' | 'java' | 'curl' | 'system' | 'docker' | 'spotify' | 'default';
  appGroupId: string;
  appGroupName: string;
  windowTitle?: string;
  company: string;
  path: string;
  commandLine: string;
  user: string;
  sessionId: number;
  architecture: '64-bit' | '32-bit';
  elevated: boolean;
  signature: SignatureStatus;
  signer?: string;
  notResponding?: boolean;
  leakSuspected?: boolean;
  efficiencyMode: boolean;
  suspended: boolean;
  priority: PriorityClass;
  cpuPercent: number;
  memoryMB: number;
  workingSetMB: number;
  commitMB: number;
  diskMBps: number;
  networkMbps: number;
  gpuPercent: number;
  gpuMemoryMB: number;
  threads: number;
  handles: number;
  startTime: string;
  cpuHistory: number[];
  memHistory: number[];
  hostedServices?: string[];
  lockedFiles?: string[];
}

export interface CpuCoreSample {
  id: string;
  index: number;
  kind: 'P' | 'E';
  usage: number;
  clockGHz: number;
  tempC: number;
  history: number[];
}

export interface SmartAttribute {
  id: string;
  name: string;
  current: number;
  worst: number;
  threshold: number;
  rawDec: number;
  status: 'ok' | 'caution' | 'bad';
}

export interface DiskDevice {
  id: string;
  label: string;
  driveLetters: string;
  model: string;
  mediaType: 'NVMe SSD' | 'SATA SSD' | 'HDD';
  interfaceName: string;
  capacityGB: number;
  activePercent: number;
  readMBps: number;
  writeMBps: number;
  avgResponseMs: number;
  tempC: number;
  warningTempC: number;
  criticalTempC: number;
  healthStatus: 'Good' | 'Caution' | 'Bad';
  remainingLifePct: number;
  availableSparePct: number;
  spareThresholdPct: number;
  totalReadTB: number;
  totalWrittenTB: number;
  powerOnHours: number;
  powerCycles: number;
  unsafeShutdowns: number;
  mediaErrors: number;
  firmware: string;
  serial: string;
  history: number[];
  smartAttributes: SmartAttribute[];
}

export interface NetworkDevice {
  id: string;
  label: string;
  adapterName: string;
  kind: 'Wi-Fi' | 'Ethernet';
  ssid?: string;
  ipv4: string;
  ipv6: string;
  mac: string;
  receiveMbps: number;
  sendMbps: number;
  linkSpeedRxMbps: number;
  linkSpeedTxMbps: number;
  signalStrengthPct?: number;
  historyRx: number[];
  historyTx: number[];
}

export interface GpuEngine {
  name: string;
  usage: number;
  history: number[];
}

export interface GpuDevice {
  id: string;
  label: string;
  model: string;
  driverVersion: string;
  pcieLink: string;
  utilization: number;
  tempC: number;
  hotspotTempC: number;
  powerW: number;
  powerLimitW: number;
  clockMHz: number;
  fanRpm: number;
  dedicatedUsedGB: number;
  dedicatedTotalGB: number;
  sharedUsedGB: number;
  sharedTotalGB: number;
  history: number[];
  engines: GpuEngine[];
}

export interface NpuDevice {
  id: string;
  label: string;
  model: string;
  utilization: number;
  driverVersion: string;
  memoryUsedMB: number;
  memoryTotalMB: number;
  history: number[];
}

export interface MemorySlot {
  slot: string;
  manufacturer: string;
  partNumber: string;
  capacityGB: number;
  configuredMTs: number;
  ratedMTs: number;
  voltageV: number;
  tempC: number;
  populated: boolean;
}

export interface SystemPerformance {
  cpuModel: string;
  cpuBaseGHz: number;
  cpuClockGHz: number;
  cpuUtilization: number;
  cpuKernelUtilization: number;
  cpuTempC: number;
  cpuPowerW: number;
  cpuVoltageV: number;
  cpuSockets: number;
  cpuPhysicalCores: number;
  cpuLogicalProcessors: number;
  cpuL1Cache: string;
  cpuL2Cache: string;
  cpuL3Cache: string;
  cpuHistory: number[];
  cpuKernelHistory: number[];
  cores: CpuCoreSample[];
  uptimeSeconds: number;
  contextSwitchesPerSec: number;
  memoryTotalGB: number;
  memoryInUseGB: number;
  memoryCompressedGB: number;
  memoryModifiedGB: number;
  memoryStandbyGB: number;
  memoryFreeGB: number;
  memoryCommittedGB: number;
  memoryCommitLimitGB: number;
  memoryPagedPoolMB: number;
  memoryNonPagedPoolMB: number;
  memorySpeedMTs: number;
  memoryHistory: number[];
  memorySlots: MemorySlot[];
  disks: DiskDevice[];
  networks: NetworkDevice[];
  gpus: GpuDevice[];
  npus: NpuDevice[];
}

export type ServiceStatus = 'Running' | 'Stopped' | 'Paused';
export type ServiceStartupType = 'Automatic' | 'Automatic (Delayed)' | 'Manual' | 'Disabled';

export interface WindowsService {
  name: string;
  displayName: string;
  description: string;
  status: ServiceStatus;
  startupType: ServiceStartupType;
  pid: number | null;
  group: string;
  binaryPath: string;
}

export interface StartupEntry {
  id: string;
  name: string;
  publisher: string;
  command: string;
  location: 'Current user (Registry)' | 'All users (Registry)' | 'Startup folder' | 'Task Scheduler';
  enabled: boolean;
  impact: 'High' | 'Medium' | 'Low' | 'Not measured';
  lastDurationMs: number;
}

export type ConnectionProtocol = 'TCP' | 'TCPv6' | 'UDP' | 'UDPv6';
export type ConnectionState = 'Listening' | 'Established' | 'TimeWait' | 'CloseWait' | 'Bound';

export interface NetworkConnection {
  id: string;
  pid: number;
  processName: string;
  iconKey: ProcessRecord['iconKey'];
  protocol: ConnectionProtocol;
  localAddress: string;
  localPort: number;
  remoteAddress: string;
  remotePort: number | null;
  state: ConnectionState;
  bytesPerSec: number;
}

export type HistoryRangeKey = '5m' | '3h' | '1d' | '3d';
export type HistoryMetricKey = 'cpu' | 'memory' | 'disk' | 'network' | 'gpu';

export interface HistoryTopProcess {
  name: string;
  imageName: string;
  iconKey: ProcessRecord['iconKey'];
  cpuPercent: number;
  memoryMB: number;
  diskMBps: number;
  networkMbps: number;
  gpuPercent: number;
}

export interface HistoryPoint {
  index: number;
  label: string;
  fullTimestamp: string;
  cpu: number;
  cpuTemp: number;
  memoryPct: number;
  diskMBps: number;
  networkMbps: number;
  gpu: number;
  topProcesses: HistoryTopProcess[];
}

export interface ProcessRule {
  id: string;
  imageName: string;
  priority: PriorityClass;
  efficiencyMode: boolean;
  coreAffinity: 'All cores' | 'P-cores only' | 'E-cores only';
  enabled: boolean;
}

export interface ArgusSettings {
  theme: 'dark' | 'light';
  refreshIntervalMs: 500 | 1000 | 2000;
  pauseSortOnHover: boolean;
  confirmEndTask: boolean;
  showOverviewBand: boolean;
  hideSystemProcesses: boolean;
  featuredImages: string[];
  showOnlyFeatured: boolean;
  rules: ProcessRule[];
}
