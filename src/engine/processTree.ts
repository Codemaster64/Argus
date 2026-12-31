import type { ProcessCategory, ProcessRecord } from '../types/argus';

export type SortColumn =
  | 'name'
  | 'pid'
  | 'cpu'
  | 'memory'
  | 'disk'
  | 'network'
  | 'gpu'
  | 'gpuMemory';

export type SortDirection = 'asc' | 'desc';

export interface AppGroupRow {
  groupId: string;
  name: string;
  imageName: string;
  iconKey: ProcessRecord['iconKey'];
  category: ProcessCategory;
  members: ProcessRecord[];
  cpuPercent: number;
  memoryMB: number;
  diskMBps: number;
  networkMbps: number;
  gpuPercent: number;
  gpuMemoryMB: number;
  hasWindow: boolean;
  elevated: boolean;
  unsigned: boolean;
  notResponding: boolean;
  leakSuspected: boolean;
  efficiencyMode: boolean;
  suspended: boolean;
}

export interface ProcessTreeNode {
  process: ProcessRecord;
  depth: number;
  hasChildren: boolean;
  children: ProcessTreeNode[];
}

export function aggregateAppGroups(processes: ProcessRecord[]): AppGroupRow[] {
  const byGroup = new Map<string, ProcessRecord[]>();
  for (const p of processes) {
    const list = byGroup.get(p.appGroupId) ?? [];
    list.push(p);
    byGroup.set(p.appGroupId, list);
  }

  const groups: AppGroupRow[] = [];
  for (const [groupId, members] of byGroup.entries()) {
    const lead = members.find((m) => m.windowTitle) ?? members[0];
    const hasApp = members.some((m) => m.category === 'app');
    const allWindows = members.every((m) => m.category === 'windows');
    const category: ProcessCategory = hasApp ? 'app' : allWindows ? 'windows' : 'background';

    groups.push({
      groupId,
      name: lead.appGroupName,
      imageName: lead.imageName,
      iconKey: lead.iconKey,
      category,
      members: [...members].sort((a, b) => b.cpuPercent - a.cpuPercent),
      cpuPercent: Number(members.reduce((s, m) => s + m.cpuPercent, 0).toFixed(1)),
      memoryMB: Number(members.reduce((s, m) => s + m.memoryMB, 0).toFixed(1)),
      diskMBps: Number(members.reduce((s, m) => s + m.diskMBps, 0).toFixed(1)),
      networkMbps: Number(members.reduce((s, m) => s + m.networkMbps, 0).toFixed(1)),
      gpuPercent: Number(members.reduce((s, m) => s + m.gpuPercent, 0).toFixed(1)),
      gpuMemoryMB: Number(members.reduce((s, m) => s + m.gpuMemoryMB, 0).toFixed(0)),
      hasWindow: members.some((m) => Boolean(m.windowTitle)),
      elevated: members.some((m) => m.elevated && m.category !== 'windows'),
      unsigned: members.some((m) => m.signature === 'unsigned'),
      notResponding: members.some((m) => Boolean(m.notResponding)),
      leakSuspected: members.some((m) => Boolean(m.leakSuspected)),
      efficiencyMode: members.every((m) => m.efficiencyMode),
      suspended: members.every((m) => m.suspended),
    });
  }
  return groups;
}

export function sortAppGroups(
  groups: AppGroupRow[],
  column: SortColumn,
  direction: SortDirection,
): AppGroupRow[] {
  const factor = direction === 'asc' ? 1 : -1;
  return [...groups].sort((a, b) => {
    switch (column) {
      case 'name':
        return a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }) * factor;
      case 'pid':
        return ((a.members[0]?.pid ?? 0) - (b.members[0]?.pid ?? 0)) * factor;
      case 'cpu':
        return (a.cpuPercent - b.cpuPercent) * factor;
      case 'memory':
        return (a.memoryMB - b.memoryMB) * factor;
      case 'disk':
        return (a.diskMBps - b.diskMBps) * factor;
      case 'network':
        return (a.networkMbps - b.networkMbps) * factor;
      case 'gpu':
        return (a.gpuPercent - b.gpuPercent) * factor;
      case 'gpuMemory':
        return (a.gpuMemoryMB - b.gpuMemoryMB) * factor;
    }
  });
}

export function buildProcessTree(processes: ProcessRecord[]): ProcessTreeNode[] {
  const byPid = new Map<number, ProcessRecord>();
  const childrenMap = new Map<number, ProcessRecord[]>();

  for (const p of processes) {
    byPid.set(p.pid, p);
  }

  const roots: ProcessRecord[] = [];
  for (const p of processes) {
    if (p.ppid !== p.pid && byPid.has(p.ppid)) {
      const list = childrenMap.get(p.ppid) ?? [];
      list.push(p);
      childrenMap.set(p.ppid, list);
    } else {
      roots.push(p);
    }
  }

  const visited = new Set<number>();

  function buildNode(proc: ProcessRecord, depth: number): ProcessTreeNode {
    visited.add(proc.pid);
    const rawChildren = (childrenMap.get(proc.pid) ?? []).filter((c) => !visited.has(c.pid));
    rawChildren.sort((a, b) => b.cpuPercent - a.cpuPercent);
    const children = rawChildren.map((c) => buildNode(c, depth + 1));
    return {
      process: proc,
      depth,
      hasChildren: children.length > 0,
      children,
    };
  }

  roots.sort((a, b) => b.cpuPercent - a.cpuPercent);
  return roots.map((r) => buildNode(r, 0));
}

export function flattenProcessTree(
  nodes: ProcessTreeNode[],
  expandedPids: Set<number>,
  forceExpand = false,
): ProcessTreeNode[] {
  const out: ProcessTreeNode[] = [];
  function walk(list: ProcessTreeNode[]) {
    for (const node of list) {
      out.push(node);
      if (node.hasChildren && (forceExpand || expandedPids.has(node.process.pid))) {
        walk(node.children);
      }
    }
  }
  walk(nodes);
  return out;
}
