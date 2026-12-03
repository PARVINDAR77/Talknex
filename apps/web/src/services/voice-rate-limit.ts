import type { NextRequest } from 'next/server';

const WINDOW_MS = 60_000;
const MAX_REQUESTS_PER_WINDOW = 20;
const MAX_TRACKED_IPS = 2_000;

const requestBuckets = new Map<string, number[]>();

export function getClientIp(req: NextRequest): string {
  const realIp = req.headers.get('x-real-ip')?.trim();
  if (realIp) return realIp;
  const forwardedHeader = req.headers.get('x-forwarded-for');
  if (forwardedHeader) {
    const hops = forwardedHeader
      .split(',')
      .map((part) => part.trim())
      .filter(Boolean);
    const rightMost = hops[hops.length - 1];
    if (rightMost) return rightMost;
  }
  return 'unknown';
}

export function checkVoiceApiRateLimit(req: NextRequest): { allowed: boolean; retryAfterSec: number } {
  const ip = getClientIp(req);
  const now = Date.now();
  const cutoff = now - WINDOW_MS;

  if (requestBuckets.size > MAX_TRACKED_IPS) {
    for (const [key, timestamps] of requestBuckets.entries()) {
      const recent = timestamps.filter((ts) => ts > cutoff);
      if (recent.length === 0) {
        requestBuckets.delete(key);
      } else {
        requestBuckets.set(key, recent);
      }
    }
  }

  const recent = (requestBuckets.get(ip) || []).filter((ts) => ts > cutoff);
  if (recent.length >= MAX_REQUESTS_PER_WINDOW) {
    const oldest = recent[0] ?? now;
    const retryAfterSec = Math.max(1, Math.ceil((oldest + WINDOW_MS - now) / 1000));
    return { allowed: false, retryAfterSec };
  }

  recent.push(now);
  requestBuckets.set(ip, recent);
  return { allowed: true, retryAfterSec: 0 };
}
