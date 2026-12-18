import { BadRequestException } from '@nestjs/common';
import * as dns from 'node:dns/promises';
import * as http from 'node:http';
import * as https from 'node:https';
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

export interface ResolvedSafeUrl {
  url: URL;
  pinnedAddress: string;
  pinnedFamily: 4 | 6;
}

export async function resolveAndAssertSafePublicUrl(
  rawUrl: string,
  dnsLookup: DnsLookupFn = defaultDnsLookup
): Promise<ResolvedSafeUrl> {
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
  const ipVersion = net.isIP(hostWithoutZone);
  if (ipVersion !== 0) {
    if (isPrivateOrReservedIp(hostWithoutZone)) {
      throw new BadRequestException('Blocked private, loopback, or metadata IP address');
    }
    return {
      url,
      pinnedAddress: hostWithoutZone,
      pinnedFamily: ipVersion === 6 ? 6 : 4
    };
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

  const first = records[0];
  return {
    url,
    pinnedAddress: first.address,
    pinnedFamily: first.family === 6 ? 6 : 4
  };
}

export async function assertSafePublicUrl(
  rawUrl: string,
  dnsLookup: DnsLookupFn = defaultDnsLookup
): Promise<URL> {
  const resolved = await resolveAndAssertSafePublicUrl(rawUrl, dnsLookup);
  return resolved.url;
}

/**
 * Executes a single HTTP/HTTPS request pinned strictly to the pre-validated IP address
 * (eliminating DNS-rebinding TOCTOU between dns.lookup() and socket connect) while
 * preserving TLS SNI and the original Host header.
 */
export async function pinnedSingleFetch(
  resolved: ResolvedSafeUrl,
  init: RequestInit = {},
  timeoutMs = 8000
): Promise<Response> {
  const { url, pinnedAddress, pinnedFamily } = resolved;
  const isHttps = url.protocol === 'https:';
  const transport = isHttps ? https : http;

  const headersObj: Record<string, string> = {};
  if (init.headers) {
    const h = new Headers(init.headers);
    h.forEach((value, key) => {
      headersObj[key] = value;
    });
  }
  if (!headersObj.host && !headersObj.Host) {
    headersObj.Host = url.host;
  }

  const bodyBuf =
    init.body == null
      ? undefined
      : typeof init.body === 'string'
      ? Buffer.from(init.body, 'utf8')
      : init.body instanceof Uint8Array
      ? Buffer.from(init.body)
      : Buffer.from(String(init.body), 'utf8');

  if (bodyBuf && !headersObj['content-length'] && !headersObj['Content-Length']) {
    headersObj['Content-Length'] = String(bodyBuf.byteLength);
  }

  return new Promise<Response>((resolve, reject) => {
    const req = transport.request(
      {
        protocol: url.protocol,
        hostname: url.hostname,
        port: url.port ? Number(url.port) : isHttps ? 443 : 80,
        path: `${url.pathname}${url.search}`,
        method: (init.method || 'GET').toUpperCase(),
        headers: headersObj,
        servername: isHttps ? url.hostname : undefined,
        lookup: ((_hostname: string, options: any, cb: any) => {
          const callback = typeof options === 'function' ? options : cb;
          if (typeof options === 'object' && options?.all) {
            callback(null, [{ address: pinnedAddress, family: pinnedFamily }]);
          } else {
            callback(null, pinnedAddress, pinnedFamily);
          }
        }) as any
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk) => chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)));
        res.on('end', () => {
          const raw = Buffer.concat(chunks);
          const responseHeaders = new Headers();
          for (const [k, v] of Object.entries(res.headers)) {
            if (Array.isArray(v)) {
              v.forEach((val) => responseHeaders.append(k, val));
            } else if (v !== undefined) {
              responseHeaders.set(k, v);
            }
          }
          const status = res.statusCode || 502;
          const isNullBodyStatus = status === 204 || status === 205 || status === 304;
          resolve(
            new Response(isNullBodyStatus ? null : raw, {
              status,
              statusText: res.statusMessage || '',
              headers: responseHeaders
            })
          );
        });
        res.on('error', reject);
      }
    );

    const timer = setTimeout(() => {
      req.destroy(new Error(`Outbound request timed out after ${timeoutMs}ms`));
    }, timeoutMs);

    const onAbort = () => {
      clearTimeout(timer);
      req.destroy(new Error('Outbound request aborted'));
    };

    if (init.signal) {
      if (init.signal.aborted) {
        onAbort();
        return;
      }
      init.signal.addEventListener('abort', onAbort, { once: true });
    }

    req.on('close', () => {
      clearTimeout(timer);
      if (init.signal) init.signal.removeEventListener('abort', onAbort);
    });
    req.on('error', (err) => {
      clearTimeout(timer);
      reject(err);
    });

    if (bodyBuf) {
      req.write(bodyBuf);
    }
    req.end();
  });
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
    const resolved = await resolveAndAssertSafePublicUrl(current, dnsLookup);
    const res = await pinnedSingleFetch(resolved, init, timeoutMs);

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
