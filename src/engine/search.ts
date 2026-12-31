import type { NetworkConnection, ProcessRecord } from '../types/argus';

export interface SearchToken {
  field?: string;
  value: string;
}

/**
 * Parses Argus search syntax:
 * - Alternatives separated by `|` (OR)
 * - Space-separated conditions within an alternative (AND)
 * - `field:value` tokens and quoted values like `path:"Program Files"`
 * - Preserves drive paths like `C:\Windows` as plain tokens
 */
export function parseSearchQuery(raw: string): SearchToken[][] {
  const trimmed = raw.trim();
  if (!trimmed) return [];

  const knownFields = new Set([
    'pid',
    'name',
    'cmd',
    'path',
    'user',
    'company',
    'win',
    'elevated',
    'sig',
    'port',
    'lport',
    'rport',
    'proto',
    'state',
    'addr',
    'local',
    'remote',
  ]);

  return trimmed
    .split('|')
    .map((group) => {
      const tokens: SearchToken[] = [];
      const regex = /([a-zA-Z]+:"[^"]*"|"[^"]*"|\S+)/g;
      let match: RegExpExecArray | null;
      while ((match = regex.exec(group)) !== null) {
        const part = match[1];
        const colonIdx = part.indexOf(':');
        if (colonIdx > 0) {
          const maybeField = part.slice(0, colonIdx).toLowerCase();
          if (knownFields.has(maybeField)) {
            const val = part.slice(colonIdx + 1).replace(/^"|"$/g, '').toLowerCase();
            if (val) tokens.push({ field: maybeField, value: val });
            continue;
          }
        }
        const plain = part.replace(/^"|"$/g, '').toLowerCase();
        if (plain) tokens.push({ value: plain });
      }
      return tokens;
    })
    .filter((g) => g.length > 0);
}

export function matchesProcessQuery(proc: ProcessRecord, rawQuery: string): boolean {
  const groups = parseSearchQuery(rawQuery);
  if (groups.length === 0) return true;

  return groups.some((andTokens) =>
    andTokens.every((token) => {
      const v = token.value;
      switch (token.field) {
        case 'pid':
          return String(proc.pid).startsWith(v);
        case 'name':
          return (
            proc.name.toLowerCase().includes(v) ||
            proc.imageName.toLowerCase().includes(v) ||
            proc.appGroupName.toLowerCase().includes(v)
          );
        case 'cmd':
          return proc.commandLine.toLowerCase().includes(v);
        case 'path':
          return proc.path.toLowerCase().includes(v);
        case 'user':
          return proc.user.toLowerCase().includes(v);
        case 'company':
          return proc.company.toLowerCase().includes(v);
        case 'win':
          return (proc.windowTitle ?? '').toLowerCase().includes(v);
        case 'elevated':
          return (v === 'true' || v === 'yes' || v === '1') ? proc.elevated : !proc.elevated;
        case 'sig':
          return proc.signature === v;
        default: {
          if (/^\d+$/.test(v)) {
            return (
              String(proc.pid).startsWith(v) ||
              proc.name.toLowerCase().includes(v) ||
              proc.imageName.toLowerCase().includes(v)
            );
          }
          return (
            proc.name.toLowerCase().includes(v) ||
            proc.imageName.toLowerCase().includes(v) ||
            proc.appGroupName.toLowerCase().includes(v) ||
            proc.company.toLowerCase().includes(v) ||
            proc.path.toLowerCase().includes(v) ||
            proc.commandLine.toLowerCase().includes(v) ||
            (proc.windowTitle ?? '').toLowerCase().includes(v) ||
            (proc.hostedServices ?? []).some((s) => s.toLowerCase().includes(v))
          );
        }
      }
    }),
  );
}

export function matchesConnectionQuery(conn: NetworkConnection, rawQuery: string): boolean {
  const groups = parseSearchQuery(rawQuery);
  if (groups.length === 0) return true;

  return groups.some((andTokens) =>
    andTokens.every((token) => {
      const v = token.value;
      switch (token.field) {
        case 'pid':
          return String(conn.pid).startsWith(v);
        case 'name':
          return conn.processName.toLowerCase().includes(v);
        case 'port':
          return (
            String(conn.localPort).startsWith(v) ||
            (conn.remotePort !== null && String(conn.remotePort).startsWith(v))
          );
        case 'lport':
          return String(conn.localPort).startsWith(v);
        case 'rport':
          return conn.remotePort !== null && String(conn.remotePort).startsWith(v);
        case 'proto':
          return conn.protocol.toLowerCase().includes(v);
        case 'state':
          return conn.state.toLowerCase().includes(v);
        case 'local':
          return conn.localAddress.toLowerCase().includes(v);
        case 'remote':
          return conn.remoteAddress.toLowerCase().includes(v);
        case 'addr':
          return (
            conn.localAddress.toLowerCase().includes(v) ||
            conn.remoteAddress.toLowerCase().includes(v)
          );
        default: {
          if (/^\d+$/.test(v)) {
            return (
              String(conn.localPort) === v ||
              String(conn.remotePort ?? '') === v ||
              String(conn.pid) === v
            );
          }
          return (
            conn.processName.toLowerCase().includes(v) ||
            conn.localAddress.toLowerCase().includes(v) ||
            conn.remoteAddress.toLowerCase().includes(v) ||
            String(conn.localPort).includes(v) ||
            String(conn.remotePort ?? '').includes(v) ||
            conn.protocol.toLowerCase().includes(v) ||
            conn.state.toLowerCase().includes(v)
          );
        }
      }
    }),
  );
}
