import { BadRequestException } from '@nestjs/common';
import * as dns from 'node:dns/promises';
import * as net from 'node:net';

export type DnsLookupFn = (hostname: string) => Promise<Array<{ address: string; family: number }>>;

const defaultDnsLookup: DnsLookupFn = async (hostname: string) => {
  return dns.lookup(hostname, { all: true });
};

function expandIpv6Hextets(rawIp: string): number[] | null {
  let ip = rawIp.trim().toLowerCase().replace(/^\[|\]$/g, '');
  const zoneIdx = ip.indexOf('%');
  if (zoneIdx !== -1) {
    ip = ip.slice(0, zoneIdx);
  }
  if (!net.isIPv6(ip)) {
    return null;
  }

  // Handle embedded dotted-quad IPv4 at tail (e.g. ::ffff:127.0.0.1, ::127.0.0.1, 64:ff9b::8.8.8.8)
  const lastColon = ip.lastIndexOf(':');
  if (lastColon !== -1 && ip.slice(lastColon + 1).includes('.')) {
    const ipv4Part = ip.slice(lastColon + 1);
    if (!net.isIPv4(ipv4Part)) return null;
    const octets = ipv4Part.split('.').map(Number);
    const hi = ((octets[0] << 8) | octets[1]).toString(16);
    const lo = ((octets[2] << 8) | octets[3]).toString(16);
    ip = `${ip.slice(0, lastColon + 1)}${hi}:${lo}`;
  }

  const doubleColonParts = ip.split('::');
  if (doubleColonParts.length > 2) return null;

  const left = doubleColonParts[0] ? doubleColonParts[0].split(':').filter(Boolean) : [];
  const right =
    doubleColonParts.length === 2 && doubleColonParts[1]
      ? doubleColonParts[1].split(':').filter(Boolean)
      : [];

  const missing = 8 - (left.length + right.length);
  if (doubleColonParts.length === 1 && missing !== 0) return null;
  if (doubleColonParts.length === 2 && missing < 0) return null;

  const fullGroups = [
    ...left,
    ...new Array<string>(Math.max(0, missing)).fill('0'),
    ...right
  ];
  if (fullGroups.length !== 8) return null;

  const hextets = fullGroups.map((g) => Number.parseInt(g, 16));
  if (hextets.some((h) => !Number.isInteger(h) || h < 0 || h > 0xffff)) {
    return null;
  }
  return hextets;
}

function hextetsToIpv4(hi: number, lo: number): string {
  return `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
}

export function isPrivateOrReservedIp(ip: string): boolean {
  const trimmed = ip.trim().replace(/^\[|\]$/g, '');
  const cleanV4 = trimmed.replace(/^::ffff:/i, '');

  if (net.isIPv4(cleanV4)) {
    const parts = cleanV4.split('.').map((n) => Number(n));
    if (parts.length !== 4 || parts.some((p) => !Number.isInteger(p) || p < 0 || p > 255)) {
      return true;
    }
    const [a, b, c] = parts;
    return (
      a === 0 || // 0.0.0.0/8
      a === 10 || // RFC1918 10.0.0.0/8
      a === 127 || // Loopback 127.0.0.0/8
      (a === 100 && b >= 64 && b <= 127) || // CGNAT 100.64.0.0/10
      (a === 169 && b === 254) || // Link-local & AWS/GCP IMDS 169.254.0.0/16
      (a === 172 && b >= 16 && b <= 31) || // RFC1918 172.16.0.0/12
      (a === 192 && b === 0 && c === 0) || // 192.0.0.0/24
      (a === 192 && b === 0 && c === 2) || // TEST-NET-1
      (a === 192 && b === 168) || // RFC1918 192.168.0.0/16
      (a === 198 && (b === 18 || b === 19)) || // Benchmarking 198.18.0.0/15
      a >= 224 // Multicast / Reserved 224.0.0.0/4+
    );
  }

  const h = expandIpv6Hextets(trimmed);
  if (!h) {
    return true;
  }

  // IPv4-mapped IPv6 ::ffff:0:0/96 -> validate ONLY embedded IPv4
  if (h[0] === 0 && h[1] === 0 && h[2] === 0 && h[3] === 0 && h[4] === 0 && h[5] === 0xffff) {
    return isPrivateOrReservedIp(hextetsToIpv4(h[6], h[7]));
  }

  // IPv4-translated ::ffff:0:0:0/96 -> validate embedded IPv4
  if (h[0] === 0 && h[1] === 0 && h[2] === 0 && h[3] === 0 && h[4] === 0xffff && h[5] === 0) {
    return isPrivateOrReservedIp(hextetsToIpv4(h[6], h[7]));
  }

  // Unspecified (::), Loopback (::1), and deprecated IPv4-compatible ::/96 (e.g. ::127.0.0.1, ::7f00:1, ::a9fe:a9fe)
  if (h[0] === 0 && h[1] === 0 && h[2] === 0 && h[3] === 0 && h[4] === 0 && h[5] === 0) {
    return true;
  }

  // NAT64 well-known (64:ff9b::/96) & local-use (64:ff9b:1::/48)
  if (h[0] === 0x0064 && h[1] === 0xff9b && ((h[2] === 0 && h[3] === 0 && h[4] === 0 && h[5] === 0) || h[2] === 0x0001)) {
    return true;
  }

  // Discard-only 100::/64
  if (h[0] === 0x0100 && h[1] === 0 && h[2] === 0 && h[3] === 0) {
    return true;
  }

  // Teredo 2001::/32
  if (h[0] === 0x2001 && h[1] === 0x0000) {
    return true;
  }

  // Benchmarking 2001:2::/48 and Documentation 2001:db8::/32
  if (h[0] === 0x2001 && ((h[1] === 0x0002 && h[2] === 0x0000) || h[1] === 0x0db8)) {
    return true;
  }

  // 6to4 2002::/16 -> block if embedded IPv4 (h1, h2) is private/reserved
  if (h[0] === 0x2002 && isPrivateOrReservedIp(hextetsToIpv4(h[1], h[2]))) {
    return true;
  }

  // ULA fc00::/7
  if ((h[0] & 0xfe00) === 0xfc00) {
    return true;
  }

  // Link-local fe80::/10
  if ((h[0] & 0xffc0) === 0xfe80) {
    return true;
  }

  // Multicast ff00::/8
  if ((h[0] & 0xff00) === 0xff00) {
    return true;
  }

  return false;
}

export function isBlockedHostname(hostname: string): boolean {
  const lower = hostname.trim().toLowerCase().replace(/\.$/, '');
  if (!lower) return true;
  if (
    lower === 'localhost' ||
    lower.endsWith('.localhost') ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal') ||
    lower === 'metadata.google.internal' ||
    lower === 'metadata'
  ) {
    return true;
  }
  return false;
}

export async function assertSafePublicUrl(
  rawUrl: string,
  dnsLookup: DnsLookupFn = defaultDnsLookup
): Promise<URL> {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new BadRequestException('Invalid URL format');
  }

  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new BadRequestException('Only http and https URLs are permitted');
  }
  if (url.username || url.password) {
    throw new BadRequestException('Embedded credentials in URLs are not allowed');
  }

  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (isBlockedHostname(host)) {
    throw new BadRequestException('Blocked internal or loopback hostname');
  }

  const hostWithoutZone = host.split('%')[0];
  if (net.isIP(hostWithoutZone) !== 0) {
    if (isPrivateOrReservedIp(hostWithoutZone)) {
      throw new BadRequestException('Blocked private, loopback, or metadata IP address');
    }
    return url;
  }

  let records: Array<{ address: string; family: number }>;
  try {
    records = await dnsLookup(host);
  } catch {
    throw new BadRequestException('Unable to resolve destination hostname');
  }

  if (!records.length || records.some((r) => isPrivateOrReservedIp(r.address))) {
    throw new BadRequestException('Destination resolved to a private or reserved IP address');
  }

  return url;
}

export async function safeOutboundFetch(
  rawUrl: string,
  init: RequestInit = {},
  options: { maxRedirects?: number; timeoutMs?: number; dnsLookup?: DnsLookupFn } = {}
): Promise<Response> {
  const maxRedirects = options.maxRedirects ?? 3;
  const timeoutMs = options.timeoutMs ?? 8000;
  const dnsLookup = options.dnsLookup ?? defaultDnsLookup;

  let current = rawUrl;
  for (let hop = 0; hop <= maxRedirects; hop++) {
    await assertSafePublicUrl(current, dnsLookup);

    const res = await fetch(current, {
      ...init,
      redirect: 'manual',
      signal: init.signal ?? AbortSignal.timeout(timeoutMs)
    });

    if (res.status >= 300 && res.status < 400) {
      const location = res.headers.get('location');
      if (!location) {
        return res;
      }
      current = new URL(location, current).toString();
      continue;
    }

    return res;
  }

  throw new BadRequestException('Too many HTTP redirects');
}
