import { ExecutionContext, Injectable, Logger } from '@nestjs/common';
import {
  ThrottlerGuard,
  ThrottlerStorage,
  ThrottlerModuleOptions
} from '@nestjs/throttler';
import { ThrottlerStorageRecord } from '@nestjs/throttler/dist/throttler-storage-record.interface';
import { ThrottlerRequest } from '@nestjs/throttler/dist/throttler.guard.interface';
import { Reflector } from '@nestjs/core';
import { CacheService } from '../../infrastructure/cache/cache.service';

interface MemoryThrottleBucket {
  hits: number;
  expiresAt: number;
  blockedUntil: number;
}

const LUA_INCREMENT_SCRIPT = `
local hitsKey = KEYS[1]
local blockKey = KEYS[2]
local ttlMs = tonumber(ARGV[1])
local limit = tonumber(ARGV[2])
local blockDurationMs = tonumber(ARGV[3])

local blockedTtl = redis.call('PTTL', blockKey)
if blockedTtl and blockedTtl > 0 then
  local currentHits = tonumber(redis.call('GET', hitsKey) or limit)
  return { currentHits, ttlMs, 1, blockedTtl }
end

local current = redis.call('INCR', hitsKey)
if current == 1 then
  redis.call('PEXPIRE', hitsKey, ttlMs)
end
local pttl = redis.call('PTTL', hitsKey)
if pttl < 0 then
  redis.call('PEXPIRE', hitsKey, ttlMs)
  pttl = ttlMs
end

local isBlocked = 0
local timeToBlockExpire = 0
if current > limit and blockDurationMs > 0 then
  redis.call('SET', blockKey, '1', 'PX', blockDurationMs)
  isBlocked = 1
  timeToBlockExpire = blockDurationMs
end

return { current, pttl, isBlocked, timeToBlockExpire }
`;

@Injectable()
export class RedisThrottlerStorage implements ThrottlerStorage {
  private readonly logger = new Logger(RedisThrottlerStorage.name);
  private readonly memoryBuckets = new Map<string, MemoryThrottleBucket>();
  private readonly maxMemoryBuckets = 5000;

  constructor(private readonly cacheService: CacheService) {}

  async increment(
    key: string,
    ttl: number,
    limit: number,
    blockDuration: number,
    throttlerName: string
  ): Promise<ThrottlerStorageRecord> {
    const client = this.cacheService.getClient();
    const fullKey = `rl:${throttlerName}:${key}`;
    const blockKey = `rl:block:${throttlerName}:${key}`;

    if (client) {
      try {
        const res = (await client.eval(
          LUA_INCREMENT_SCRIPT,
          2,
          fullKey,
          blockKey,
          String(ttl),
          String(limit),
          String(blockDuration || 0)
        )) as [number, number, number, number];

        return {
          totalHits: Number(res[0]),
          timeToExpire: Math.max(1, Math.ceil(Number(res[1]) / 1000)),
          isBlocked: Number(res[2]) === 1,
          timeToBlockExpire: Math.max(0, Math.ceil(Number(res[3]) / 1000))
        };
      } catch (err) {
        this.logger.warn(
          `Redis throttler fallback to bounded memory: ${err instanceof Error ? err.message : err}`
        );
      }
    }

    return this.incrementMemory(fullKey, ttl, limit, blockDuration);
  }

  private incrementMemory(
    fullKey: string,
    ttl: number,
    limit: number,
    blockDuration: number
  ): ThrottlerStorageRecord {
    const now = Date.now();
    let bucket = this.memoryBuckets.get(fullKey);

    if (bucket && bucket.blockedUntil > now) {
      return {
        totalHits: bucket.hits,
        timeToExpire: Math.max(1, Math.ceil((bucket.expiresAt - now) / 1000)),
        isBlocked: true,
        timeToBlockExpire: Math.max(1, Math.ceil((bucket.blockedUntil - now) / 1000))
      };
    }

    if (!bucket || bucket.expiresAt <= now) {
      if (this.memoryBuckets.size >= this.maxMemoryBuckets) {
        const oldest = this.memoryBuckets.keys().next().value;
        if (oldest !== undefined) this.memoryBuckets.delete(oldest);
      }
      bucket = { hits: 0, expiresAt: now + ttl, blockedUntil: 0 };
    }

    bucket.hits += 1;
    let isBlocked = false;
    let timeToBlockExpire = 0;

    if (bucket.hits > limit && blockDuration > 0) {
      bucket.blockedUntil = now + blockDuration;
      isBlocked = true;
      timeToBlockExpire = Math.ceil(blockDuration / 1000);
    }

    this.memoryBuckets.delete(fullKey);
    this.memoryBuckets.set(fullKey, bucket);

    return {
      totalHits: bucket.hits,
      timeToExpire: Math.max(1, Math.ceil((bucket.expiresAt - now) / 1000)),
      isBlocked,
      timeToBlockExpire
    };
  }
}

export function getTrustedClientIp(req: Record<string, any>): string {
  const raw = req.ip || req.socket?.remoteAddress || 'unknown';
  return String(raw).replace(/^::ffff:/, '');
}

export function getIpv4Subnet24(ip: string): string {
  const parts = ip.split('.');
  return parts.length === 4 ? `${parts[0]}.${parts[1]}.${parts[2]}.0/24` : ip;
}

@Injectable()
export class DistributedThrottlerGuard extends ThrottlerGuard {
  constructor(
    options: ThrottlerModuleOptions,
    storageService: ThrottlerStorage,
    reflector: Reflector
  ) {
    super(options, storageService, reflector);
  }

  private setRateHeaders(
    res: Record<string, any> | undefined,
    limit: number,
    totalHits: number,
    timeToExpireSec: number,
    blockedSec = 0
  ): void {
    if (!res || typeof res.setHeader !== 'function') return;
    const remaining = Math.max(0, limit - totalHits);
    const retrySec = Math.max(1, blockedSec > 0 ? blockedSec : timeToExpireSec);
    res.setHeader('X-RateLimit-Limit', String(limit));
    res.setHeader('X-RateLimit-Remaining', String(remaining));
    res.setHeader('X-RateLimit-Reset', String(Math.ceil(Date.now() / 1000) + retrySec));
    if (totalHits > limit || blockedSec > 0) {
      res.setHeader('Retry-After', String(retrySec));
    }
  }

  protected async handleRequest(requestProps: ThrottlerRequest): Promise<boolean> {
    const { context, limit, ttl, throttler, blockDuration } = requestProps;
    const { req, res } = this.getRequestResponse(context);
    const routePath = String(req.route?.path || req.path || req.url || 'unknown');

    if (routePath.includes('login')) {
      const ip = getTrustedClientIp(req);
      const ipSprayLimit = Math.max(12, limit);
      const ipKey = this.generateKey(context, `ip-spray:${ip}:${routePath}`, throttler.name);
      const ipRecord = await this.storageService.increment(
        ipKey,
        ttl,
        ipSprayLimit,
        blockDuration,
        throttler.name
      );

      if (ipRecord.isBlocked || ipRecord.totalHits > ipSprayLimit) {
        this.setRateHeaders(
          res,
          ipSprayLimit,
          ipRecord.totalHits,
          ipRecord.timeToExpire,
          ipRecord.timeToBlockExpire
        );
        await this.throwThrottlingException(context, {
          limit: ipSprayLimit,
          ttl,
          key: ipKey,
          tracker: ip,
          totalHits: ipRecord.totalHits,
          timeToExpire: ipRecord.timeToExpire,
          isBlocked: ipRecord.isBlocked,
          timeToBlockExpire: ipRecord.timeToBlockExpire
        });
      }

      // /24 subnet credential-stuffing guard (stops distributed subnet sprays)
      if (ip !== '127.0.0.1' && ip !== '::1' && ip !== 'unknown') {
        const subnet = getIpv4Subnet24(ip);
        const subnetLimit = Math.max(50, limit * 4);
        const subnetKey = this.generateKey(context, `subnet-spray:${subnet}`, throttler.name);
        const subnetRecord = await this.storageService.increment(
          subnetKey,
          15 * 60 * 1000,
          subnetLimit,
          15 * 60 * 1000,
          throttler.name
        );
        if (subnetRecord.isBlocked || subnetRecord.totalHits > subnetLimit) {
          this.setRateHeaders(
            res,
            subnetLimit,
            subnetRecord.totalHits,
            subnetRecord.timeToExpire,
            subnetRecord.timeToBlockExpire
          );
          await this.throwThrottlingException(context, {
            limit: subnetLimit,
            ttl: 15 * 60 * 1000,
            key: subnetKey,
            tracker: subnet,
            totalHits: subnetRecord.totalHits,
            timeToExpire: subnetRecord.timeToExpire,
            isBlocked: subnetRecord.isBlocked,
            timeToBlockExpire: subnetRecord.timeToBlockExpire
          });
        }
      }
    }

    const tracker = await this.getTracker(req);
    const key = this.generateKey(context, tracker, throttler.name);
    const { totalHits, timeToExpire, isBlocked, timeToBlockExpire } =
      await this.storageService.increment(key, ttl, limit, blockDuration, throttler.name);

    this.setRateHeaders(res, limit, totalHits, timeToExpire, timeToBlockExpire);

    if (isBlocked || totalHits > limit) {
      await this.throwThrottlingException(context, {
        limit,
        ttl,
        key,
        tracker,
        totalHits,
        timeToExpire,
        isBlocked,
        timeToBlockExpire
      });
    }

    return true;
  }

  protected async getTracker(req: Record<string, any>): Promise<string> {
    const ip = getTrustedClientIp(req);
    const userId = req.user?.id ? `u:${req.user.id}` : `ip:${ip}`;
    const routePath = req.route?.path || req.path || req.url || 'unknown';
    if (typeof req.body?.email === 'string' && String(routePath).includes('login')) {
      const normalizedEmail = req.body.email.trim().toLowerCase();
      return `${ip}:${normalizedEmail}:${routePath}`;
    }
    return `${userId}:${routePath}`;
  }

  protected generateKey(context: ExecutionContext, suffix: string, name: string): string {
    return `${name}:${suffix}`;
  }
}
