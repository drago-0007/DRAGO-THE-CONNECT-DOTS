export type P2PNetworkMode = 'lan' | 'internet';

export type NatType =
  | 'unknown'
  | 'lan-only'
  | 'open-or-cone'
  | 'symmetric-suspected'
  | 'stun-blocked';

export type IceCandidateType = 'host' | 'srflx' | 'prflx' | 'relay' | 'unknown';

export interface ParsedIceCandidate {
  raw: string;
  foundation: string;
  protocol: string;
  address: string;
  port: number;
  type: IceCandidateType;
  raddr?: string;
  rport?: number;
}

export interface P2PIceDiagnostics {
  mode: P2PNetworkMode;
  natType: NatType;
  hostCount: number;
  srflxCount: number;
  prflxCount: number;
  relayCount: number;
  uniqueSrflxPorts: number;
  hasIpv4Host: boolean;
  hasIpv6Host: boolean;
  summary: string;
  warning: string | null;
  recommendation: string | null;
  gatheredAt: number;
}

/**
 * Credential-free public STUN servers ONLY (zero TURN relay, zero paid APIs,
 * zero private backend servers). In 'lan' mode, iceServers is completely empty
 * so zero external network traffic is generated.
 */
export const PUBLIC_STUN_SERVERS: RTCIceServer[] = [
  {
    urls: [
      'stun:stun.l.google.com:19302',
      'stun:stun1.l.google.com:19302',
      'stun:stun.cloudflare.com:3478',
    ],
  },
];

export function buildRtcConfiguration(mode: P2PNetworkMode): RTCConfiguration {
  if (mode === 'lan') {
    return {
      iceServers: [],
      iceCandidatePoolSize: 0,
    };
  }
  return {
    iceServers: PUBLIC_STUN_SERVERS,
    iceCandidatePoolSize: 0,
  };
}

export function parseIceCandidateLine(candidateStr: string): ParsedIceCandidate | null {
  const trimmed = candidateStr.trim().replace(/^a=/i, '');
  if (!trimmed.toLowerCase().startsWith('candidate:')) return null;

  const body = trimmed.slice('candidate:'.length).trim();
  const tokens = body.split(/\s+/);
  // RFC 8445 minimum: foundation component transport priority address port typ type
  if (tokens.length < 8) return null;

  const foundation = tokens[0];
  const protocol = (tokens[2] || '').toLowerCase();
  const address = tokens[4] || '';
  const port = Number(tokens[5]);
  if (!Number.isFinite(port)) return null;

  let type: IceCandidateType = 'unknown';
  let raddr: string | undefined;
  let rport: number | undefined;

  for (let i = 6; i < tokens.length - 1; i++) {
    const key = tokens[i].toLowerCase();
    const val = tokens[i + 1];
    if (key === 'typ') {
      if (val === 'host' || val === 'srflx' || val === 'prflx' || val === 'relay') {
        type = val;
      }
      i++;
    } else if (key === 'raddr') {
      raddr = val;
      i++;
    } else if (key === 'rport') {
      const rp = Number(val);
      if (Number.isFinite(rp)) rport = rp;
      i++;
    }
  }

  return {
    raw: trimmed,
    foundation,
    protocol,
    address,
    port,
    type,
    raddr,
    rport,
  };
}

function isIpv6Address(addr: string): boolean {
  return addr.includes(':');
}

function isPrivateOrLocalAddress(addr: string): boolean {
  const lower = addr.toLowerCase();
  if (lower.endsWith('.local')) return true;
  if (lower.startsWith('10.') || lower.startsWith('192.168.')) return true;
  if (/^172\.(1[6-9]|2\d|3[0-1])\./.test(lower)) return true;
  if (lower.startsWith('fe80:') || lower.startsWith('fc') || lower.startsWith('fd')) return true;
  return false;
}

export function extractCandidateLinesFromSdp(sdp: string): string[] {
  if (!sdp) return [];
  return sdp
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.toLowerCase().startsWith('a=candidate:'));
}

export function analyzeGatheredCandidates(
  candidateLines: string[],
  mode: P2PNetworkMode
): P2PIceDiagnostics {
  const parsed: ParsedIceCandidate[] = [];
  for (const line of candidateLines) {
    const c = parseIceCandidateLine(line);
    if (c) parsed.push(c);
  }

  let hostCount = 0;
  let srflxCount = 0;
  let prflxCount = 0;
  let relayCount = 0;
  let hasIpv4Host = false;
  let hasIpv6Host = false;

  // Map local endpoint ("raddr:rport" or "proto") -> set of mapped public ports
  const mappedPortsByLocal = new Map<string, Set<number>>();
  const allSrflxPorts = new Set<number>();

  for (const c of parsed) {
    if (c.type === 'host') {
      hostCount++;
      if (isIpv6Address(c.address)) hasIpv6Host = true;
      else hasIpv4Host = true;
    } else if (c.type === 'srflx') {
      srflxCount++;
      allSrflxPorts.add(c.port);
      if (c.raddr && c.rport !== undefined) {
        const key = `${c.protocol}:${c.raddr}:${c.rport}`;
        const set = mappedPortsByLocal.get(key) ?? new Set<number>();
        set.add(c.port);
        mappedPortsByLocal.set(key, set);
      }
    } else if (c.type === 'prflx') {
      prflxCount++;
    } else if (c.type === 'relay') {
      relayCount++;
    }
  }

  // Detect likely symmetric NAT when the same local UDP socket maps to multiple
  // distinct external ports across different STUN servers.
  let symmetricDetected = false;
  let maxMappedPortsForSameSocket = 0;
  for (const ports of mappedPortsByLocal.values()) {
    if (ports.size > maxMappedPortsForSameSocket) {
      maxMappedPortsForSameSocket = ports.size;
    }
    if (ports.size >= 2) {
      symmetricDetected = true;
    }
  }

  const uniqueSrflxPorts = allSrflxPorts.size;

  if (mode === 'lan') {
    const warning =
      hostCount === 0
        ? 'No local Wi-Fi/LAN candidates were discovered. Check that Wi-Fi or a mobile hotspot is enabled.'
        : null;
    return {
      mode,
      natType: 'lan-only',
      hostCount,
      srflxCount,
      prflxCount,
      relayCount,
      uniqueSrflxPorts,
      hasIpv4Host,
      hasIpv6Host,
      summary:
        hostCount > 0
          ? `LAN mode ready (${hostCount} local route${hostCount === 1 ? '' : 's'}, zero external servers).`
          : 'LAN mode found no local network addresses.',
      warning,
      recommendation:
        hostCount === 0
          ? 'Connect both devices to the same Wi-Fi network or turn on one phone’s mobile hotspot.'
          : 'Keep both devices on the same Wi-Fi router or hotspot without AP/client isolation.',
      gatheredAt: Date.now(),
    };
  }

  // Internet P2P mode diagnostics
  const hasPublicHost = parsed.some(
    (c) => c.type === 'host' && !isPrivateOrLocalAddress(c.address) && !isIpv6Address(c.address)
  );

  if (symmetricDetected) {
    return {
      mode,
      natType: 'symmetric-suspected',
      hostCount,
      srflxCount,
      prflxCount,
      relayCount,
      uniqueSrflxPorts,
      hasIpv4Host,
      hasIpv6Host,
      summary: `Likely Symmetric NAT detected (${maxMappedPortsForSameSocket} different public ports for one socket).`,
      warning:
        'Without a TURN relay server, direct internet P2P often fails across Symmetric NATs or strict 4G/5G carrier NAT (CGNAT).',
      recommendation:
        'If the connection fails, switch both devices to the same Wi-Fi or a phone hotspot and choose Wi-Fi LAN mode.',
      gatheredAt: Date.now(),
    };
  }

  if (srflxCount === 0 && !hasPublicHost) {
    return {
      mode,
      natType: 'stun-blocked',
      hostCount,
      srflxCount,
      prflxCount,
      relayCount,
      uniqueSrflxPorts,
      hasIpv4Host,
      hasIpv6Host,
      summary: 'Public STUN returned no external address (UDP or STUN may be blocked).',
      warning:
        'Your network firewall, VPN, or mobile carrier may be blocking direct UDP hole-punching required for serverless internet play.',
      recommendation:
        'Try disabling VPN/data-saver, switching networks, or using Wi-Fi LAN / Hotspot mode on the same local network.',
      gatheredAt: Date.now(),
    };
  }

  return {
    mode,
    natType: 'open-or-cone',
    hostCount,
    srflxCount,
    prflxCount,
    relayCount,
    uniqueSrflxPorts,
    hasIpv4Host,
    hasIpv6Host,
    summary: `Direct P2P ready (${srflxCount} public STUN route${srflxCount === 1 ? '' : 's'}, ${hostCount} local).`,
    warning:
      'Direct internet P2P works on most home Wi-Fi networks, though strict symmetric NATs or corporate firewalls can still block it without a relay server.',
    recommendation: null,
    gatheredAt: Date.now(),
  };
}

export function explainConnectionFailure(
  diagnostics: P2PIceDiagnostics | null,
  mode: P2PNetworkMode,
  reason?: string
): string {
  if (reason && /mismatch|invalid|expired|room|key|decode/i.test(reason)) {
    return reason;
  }

  if (mode === 'lan') {
    return 'Direct Wi-Fi LAN connection failed. Make sure both devices are on the exact same Wi-Fi or mobile hotspot, AP/client isolation is disabled, and you exchanged the latest Offer and Answer codes.';
  }

  if (diagnostics?.natType === 'symmetric-suspected') {
    return 'Connection blocked by likely Symmetric NAT. Because this app uses true serverless P2P with no TURN relay server, Symmetric NATs and some mobile networks cannot connect directly over the internet. Connect both devices to the same Wi-Fi or a phone hotspot and use Wi-Fi LAN mode.';
  }

  if (diagnostics?.natType === 'stun-blocked') {
    return 'STUN discovery was blocked on this network. A firewall, VPN, or strict mobile carrier is likely blocking direct UDP traffic. Disable any VPN, try home Wi-Fi, or play together via a phone hotspot in Wi-Fi LAN mode.';
  }

  return 'Direct peer-to-peer connection timed out. Either one device is behind a restrictive NAT/firewall (no TURN relay is used), the other player closed the screen, or the Answer code did not match the latest Offer. Generate fresh codes to retry, or switch to Wi-Fi LAN / Hotspot mode.';
}
