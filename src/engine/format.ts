import type { PowerRating } from '../types/argus';

export type HeatLevel = 'normal' | 'high' | 'critical';

/** Ported from crates/argus-view-logic/src/heat.rs thresholds */
export const HEAT_HIGH = 80;
export const HEAT_CRITICAL = 95;
export const DISK_WARNING_TEMP = 70;

export function classifyHeat(value: number, high = HEAT_HIGH, critical = HEAT_CRITICAL): HeatLevel {
  if (!Number.isFinite(value)) return 'normal';
  if (value >= critical) return 'critical';
  if (value >= high) return 'high';
  return 'normal';
}

/**
 * Computes subtle Argus-style amber cell shading alpha (0 to 0.36),
 * matching the amber heat-map columns in processes-en-dark.svg.
 */
export function computeHeatAlpha(value: number, maxScale: number): number {
  if (!Number.isFinite(value) || value <= 0 || maxScale <= 0) return 0;
  const ratio = Math.min(1, value / maxScale);
  if (ratio < 0.03) return 0;
  return Number((0.04 + ratio * 0.32).toFixed(3));
}

export function formatMemoryMB(mb: number): string {
  if (!Number.isFinite(mb) || mb < 0) return '—';
  if (mb >= 1024) {
    return `${(mb / 1024).toFixed(2)} GB`;
  }
  return `${mb.toFixed(1)} MB`;
}

export function formatPercent(val: number, decimals = 1): string {
  if (!Number.isFinite(val)) return '—';
  if (val < 0.05) return '0%';
  return `${val.toFixed(decimals)}%`;
}

export function formatDiskRate(mbps: number): string {
  if (!Number.isFinite(mbps)) return '—';
  if (mbps < 0.05) return '0 MB/s';
  if (mbps >= 1000) return `${(mbps / 1024).toFixed(2)} GB/s`;
  return `${mbps.toFixed(1)} MB/s`;
}

export function formatNetRate(mbps: number): string {
  if (!Number.isFinite(mbps)) return '—';
  if (mbps < 0.05) return '0 Mbps';
  if (mbps >= 1000) return `${(mbps / 1000).toFixed(2)} Gbps`;
  return `${mbps.toFixed(1)} Mbps`;
}

export function formatUptime(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const days = Math.floor(safe / 86400);
  const hours = Math.floor((safe % 86400) / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${days}:${pad(hours)}:${pad(mins)}:${pad(secs)}`;
}

export function estimatePowerRating(cpuPercent: number, gpuPercent: number, diskMBps: number): PowerRating {
  const score = cpuPercent * 1.1 + gpuPercent * 1.3 + diskMBps * 0.25;
  if (score >= 45) return 'Very high';
  if (score >= 20) return 'High';
  if (score >= 6) return 'Moderate';
  if (score >= 1.5) return 'Low';
  return 'Very low';
}

export function formatHexRaw(n: number): string {
  return `0x${Math.max(0, Math.floor(n)).toString(16).toUpperCase().padStart(12, '0')}`;
}
