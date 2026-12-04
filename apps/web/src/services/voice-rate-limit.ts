import type { NextRequest } from 'next/server';
import net from 'node:net';

const WINDOW_SEC = 60;
const WINDOW_MS = WINDOW_SEC * 1000;
const MAX_REQUESTS_PER_WINDOW = 20;
const FAIL_CLOSED_LOCAL_MAX = 8;
const MAX_TRACKED_IPS = 2_000;

const insuranceBuckets = new Map<string, number[]>();

export function getClientIp(req: NextRequest): string {
  // Behind hardened Nginx overwriting X-Real-IP with $remote_addr
  const realIp = req.headers.get('x-real-ip')?.trim();
  if (realIp) return realIp.replace(/^::ffff:/, '');
  const cfIp = req.headers.get('cf-connecting-ip')?.trim();
  if (cfIp) return cfIp.replace(/^::ffff:/, '');
  return 'unknown';
}

function parseRedisTarget(): { host: string; port: number; password?: string } | null {
  const url = (process.env.REDIS_URL || '').trim();
  if (url) {
    try {
      const parsed = new URL(url);
      return {
        host: parsed.hostname,
        port: Number(parsed.port || 6379),
        password: parsed.password || undefined
      };
    } catch {
      return null;
    }
  }
  const host = (process.env.REDIS_HOST || '').trim();
  if (!host) return null;
  return {
    host,
    port: Number(process.env.REDIS_PORT || 6379),
    password: process.env.REDIS_PASSWORD || undefined
  };
}

function encodeResp(args: string[]): string {
  let out = `*${args.length}\r\n`;
  for (const arg of args) {
    const bytes = Buffer.byteLength(arg, 'utf8');
    out += `$${bytes}\r\n${arg}\r\n`;
  }
  return out;
}

async function redisFixedWindowIncrement(
  key: string,
  windowSec: number
): Promise<{ count: number; ttlSec: number } | null> {
  const target = parseRedisTarget();
  if (!target) return null;

  return new Promise((resolve) => {
    const socket = net.createConnection({ host: target.host, port: target.port });
    let resolved = false;
    let buffer = '';
    const finish = (val: { count: number; ttlSec: number } | null) => {
      if (resolved) return;
      resolved = true;
      socket.destroy();
      resolve(val);
    };

    socket.setTimeout(800);
    socket.on('timeout', () => finish(null));
    socket.on('error', () => finish(null));

    socket.on('connect', () => {
      let pipeline = '';
      if (target.password) {
        pipeline += encodeResp(['AUTH', target.password]);
      }
      pipeline += encodeResp(['INCR', key]);
      pipeline += encodeResp(['TTL', key]);
      socket.write(pipeline);
    });

    socket.on('data', (chunk) => {
      buffer += chunk.toString('utf8');
      const lines = buffer.split('\r\n').filter(Boolean);
      const offset = target.password ? 1 : 0;
      if (lines.length >= offset + 2) {
        const countLine = lines[offset] || '';
        const ttlLine = lines[offset + 1] || '';
        const count = countLine.startsWith(':') ? Number(countLine.slice(1)) : NaN;
        let ttlSec = ttlLine.startsWith(':') ? Number(ttlLine.slice(1)) : -1;
        if (!Number.isFinite(count)) {
          finish(null);
          return;
        }
        if (count === 1 || ttlSec < 0) {
          socket.write(encodeResp(['EXPIRE', key, String(windowSec)]));
          ttlSec = windowSec;
        }
        finish({ count, ttlSec: Math.max(1, ttlSec) });
      }
    });
  });
}

function checkLocalInsuranceLimit(ip: string): {
  allowed: boolean;
  retryAfterSec: number;
  remaining: number;
  limit: number;
} {
  const now = Date.now();
  const cutoff = now - WINDOW_MS;

  if (insuranceBuckets.size > MAX_TRACKED_IPS) {
    for (const [k, ts] of insuranceBuckets.entries()) {
      const recent = ts.filter((t) => t > cutoff);
      if (recent.length === 0) insuranceBuckets.delete(k);
      else insuranceBuckets.set(k, recent);
    }
  }

  const recent = (insuranceBuckets.get(ip) || []).filter((ts) => ts > cutoff);
  if (recent.length >= FAIL_CLOSED_LOCAL_MAX) {
    const oldest = recent[0] ?? now;
    const retryAfterSec = Math.max(1, Math.ceil((oldest + WINDOW_MS - now) / 1000));
    return { allowed: false, retryAfterSec, remaining: 0, limit: FAIL_CLOSED_LOCAL_MAX };
  }

  recent.push(now);
  insuranceBuckets.set(ip, recent);
  return {
    allowed: true,
    retryAfterSec: 0,
    remaining: Math.max(0, FAIL_CLOSED_LOCAL_MAX - recent.length),
    limit: FAIL_CLOSED_LOCAL_MAX
  };
}

export async function checkVoiceApiRateLimit(req: NextRequest): Promise<{
  allowed: boolean;
  retryAfterSec: number;
  remaining: number;
  limit: number;
}> {
  const ip = getClientIp(req);
  const redisRes = await redisFixedWindowIncrement(`rl:voice:${ip}`, WINDOW_SEC);
  if (redisRes) {
    const allowed = redisRes.count <= MAX_REQUESTS_PER_WINDOW;
    return {
      allowed,
      retryAfterSec: allowed ? 0 : redisRes.ttlSec,
      remaining: Math.max(0, MAX_REQUESTS_PER_WINDOW - redisRes.count),
      limit: MAX_REQUESTS_PER_WINDOW
    };
  }

  return checkLocalInsuranceLimit(ip);
}
