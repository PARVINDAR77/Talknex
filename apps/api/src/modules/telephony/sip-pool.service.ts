import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { CacheService } from '../../infrastructure/cache/cache.service';

const LUA_ACQUIRE_SIP_LEASE = `
local key = KEYS[1]
local nowMs = tonumber(ARGV[1])
local expiresAtMs = tonumber(ARGV[2])
local maxChannels = tonumber(ARGV[3])
local callId = ARGV[4]

redis.call('ZREMRANGEBYSCORE', key, '-inf', nowMs)
local existing = redis.call('ZSCORE', key, callId)
if existing then
  redis.call('ZADD', key, expiresAtMs, callId)
  redis.call('PEXPIRE', key, math.max(1000, expiresAtMs - nowMs))
  return { 1, redis.call('ZCARD', key) }
end

local active = redis.call('ZCARD', key)
if active >= maxChannels then
  return { 0, active }
end

redis.call('ZADD', key, expiresAtMs, callId)
redis.call('PEXPIRE', key, math.max(1000, expiresAtMs - nowMs))
return { 1, active + 1 }
`;

const LUA_RENEW_SIP_LEASE = `
local key = KEYS[1]
local nowMs = tonumber(ARGV[1])
local expiresAtMs = tonumber(ARGV[2])
local callId = ARGV[3]

redis.call('ZREMRANGEBYSCORE', key, '-inf', nowMs)
local existing = redis.call('ZSCORE', key, callId)
if not existing then
  return 0
end

redis.call('ZADD', key, expiresAtMs, callId)
redis.call('PEXPIRE', key, math.max(1000, expiresAtMs - nowMs))
return 1
`;

export interface SipLeaseResult {
  acquired: boolean;
  poolId: string;
  callId: string;
  activeChannels: number;
  maxChannels: number;
  expiresAtMs: number;
}

export interface SipPoolSelection {
  pool: {
    id: string;
    name: string;
    providerType: string;
    livekitTrunkId: string | null;
    sipHost: string;
    sipPort: number;
    callerIdPrefix: string;
    phoneNumbers: string[];
    maxChannels: number;
    priority: number;
    organizationId: string | null;
  };
  lease: SipLeaseResult;
}

@Injectable()
export class SipPoolService implements OnModuleDestroy {
  private readonly logger = new Logger(SipPoolService.name);
  private readonly memoryLeases = new Map<string, Map<string, number>>();
  private readonly leaseHeartbeats = new Map<
    string,
    { poolId: string; timer: NodeJS.Timeout }
  >();
  private readonly activeCallPools = new Map<string, string>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly cacheService: CacheService,
    private readonly configService: ConfigService
  ) {}

  onModuleDestroy() {
    for (const entry of this.leaseHeartbeats.values()) {
      clearInterval(entry.timer);
    }
    this.leaseHeartbeats.clear();
    this.activeCallPools.clear();
  }

  startLeaseHeartbeat(
    poolId: string,
    callId: string,
    leaseTtlMs = 60_000,
    intervalMs = 20_000
  ): void {
    this.stopLeaseHeartbeat(callId);
    this.activeCallPools.set(callId, poolId);
    const timer = setInterval(() => {
      void this.renewLease(poolId, callId, leaseTtlMs).then((renewed) => {
        if (!renewed) {
          this.stopLeaseHeartbeat(callId);
        }
      });
    }, intervalMs);
    if (typeof timer.unref === 'function') {
      timer.unref();
    }
    this.leaseHeartbeats.set(callId, { poolId, timer });
  }

  stopLeaseHeartbeat(callId: string): void {
    const existing = this.leaseHeartbeats.get(callId);
    if (existing) {
      clearInterval(existing.timer);
      this.leaseHeartbeats.delete(callId);
    }
  }

  hasActiveHeartbeat(callId: string): boolean {
    return this.leaseHeartbeats.has(callId);
  }

  ensureHeartbeatForCall(callId: string, leaseTtlMs = 60_000, intervalMs = 20_000): void {
    const poolId = this.activeCallPools.get(callId);
    if (poolId && !this.leaseHeartbeats.has(callId)) {
      this.startLeaseHeartbeat(poolId, callId, leaseTtlMs, intervalMs);
    }
  }

  private leaseKey(poolId: string): string {
    return `sip:pool:${poolId}:leases`;
  }

  private pruneMemoryPool(poolId: string, nowMs: number): Map<string, number> {
    let map = this.memoryLeases.get(poolId);
    if (!map) {
      map = new Map<string, number>();
      this.memoryLeases.set(poolId, map);
    }
    for (const [id, exp] of map.entries()) {
      if (exp <= nowMs) {
        map.delete(id);
      }
    }
    return map;
  }

  async acquireLease(
    poolId: string,
    callId: string,
    maxChannels: number,
    leaseTtlMs = 60_000,
    nowMs = Date.now()
  ): Promise<SipLeaseResult> {
    const safeMax = Math.max(1, maxChannels);
    const expiresAtMs = nowMs + Math.max(1000, leaseTtlMs);
    const redis = this.cacheService.getClient();

    if (redis) {
      try {
        const res = (await redis.eval(
          LUA_ACQUIRE_SIP_LEASE,
          1,
          this.leaseKey(poolId),
          String(nowMs),
          String(expiresAtMs),
          String(safeMax),
          callId
        )) as [number, number];

        return {
          acquired: Number(res[0]) === 1,
          poolId,
          callId,
          activeChannels: Number(res[1]),
          maxChannels: safeMax,
          expiresAtMs
        };
      } catch (err) {
        this.logger.warn(
          `Redis SIP lease fallback to memory: ${err instanceof Error ? err.message : err}`
        );
      }
    }

    const map = this.pruneMemoryPool(poolId, nowMs);
    if (map.has(callId)) {
      map.set(callId, expiresAtMs);
      return {
        acquired: true,
        poolId,
        callId,
        activeChannels: map.size,
        maxChannels: safeMax,
        expiresAtMs
      };
    }

    if (map.size >= safeMax) {
      return {
        acquired: false,
        poolId,
        callId,
        activeChannels: map.size,
        maxChannels: safeMax,
        expiresAtMs: 0
      };
    }

    map.set(callId, expiresAtMs);
    return {
      acquired: true,
      poolId,
      callId,
      activeChannels: map.size,
      maxChannels: safeMax,
      expiresAtMs
    };
  }

  async renewLease(
    poolId: string,
    callId: string,
    leaseTtlMs = 60_000,
    nowMs = Date.now()
  ): Promise<boolean> {
    const expiresAtMs = nowMs + Math.max(1000, leaseTtlMs);
    const redis = this.cacheService.getClient();

    if (redis) {
      try {
        const res = await redis.eval(
          LUA_RENEW_SIP_LEASE,
          1,
          this.leaseKey(poolId),
          String(nowMs),
          String(expiresAtMs),
          callId
        );
        return Number(res) === 1;
      } catch {
        // Fallback to memory
      }
    }

    const map = this.pruneMemoryPool(poolId, nowMs);
    if (!map.has(callId)) {
      return false;
    }
    map.set(callId, expiresAtMs);
    return true;
  }

  async releaseLease(poolId: string, callId: string): Promise<void> {
    this.stopLeaseHeartbeat(callId);
    this.activeCallPools.delete(callId);
    const redis = this.cacheService.getClient();
    if (redis) {
      try {
        await redis.zrem(this.leaseKey(poolId), callId);
      } catch {
        // Ignore fallback
      }
    }
    const map = this.memoryLeases.get(poolId);
    if (map) {
      map.delete(callId);
    }
  }

  async releaseLeaseByCallId(callId: string): Promise<void> {
    this.stopLeaseHeartbeat(callId);
    const poolId = this.activeCallPools.get(callId);
    if (poolId) {
      await this.releaseLease(poolId, callId);
    }
  }

  async getActiveLeaseCount(poolId: string, nowMs = Date.now()): Promise<number> {
    const redis = this.cacheService.getClient();
    if (redis) {
      try {
        const key = this.leaseKey(poolId);
        await redis.zremrangebyscore(key, '-inf', nowMs);
        return await redis.zcard(key);
      } catch {
        // Fallback to memory
      }
    }
    return this.pruneMemoryPool(poolId, nowMs).size;
  }

  async listPoolsForOrganization(organizationId: string) {
    const allActive = await this.prisma.sipTrunkPool.findMany({
      where: { isActive: true },
      orderBy: { priority: 'asc' }
    });

    const orgPools = allActive.filter((p) => p.organizationId === organizationId);
    const sharedPools = allActive.filter((p) => !p.organizationId);
    const ordered = [...orgPools, ...sharedPools];

    if (ordered.length > 0) {
      return ordered.map((p) => ({
        id: p.id,
        name: p.name,
        providerType: String(p.providerType),
        livekitTrunkId: p.livekitTrunkId ?? null,
        sipHost: p.sipHost,
        sipPort: p.sipPort ?? 5060,
        callerIdPrefix: p.callerIdPrefix ?? '140',
        phoneNumbers: Array.isArray(p.phoneNumbers) ? (p.phoneNumbers as string[]) : [],
        maxChannels: p.maxChannels ?? 30,
        priority: p.priority ?? 1,
        organizationId: p.organizationId ?? null
      }));
    }

    return [
      {
        id: 'default-tata-pool',
        name: 'Tata Tele 30-Ch Mumbai (Default)',
        providerType: 'TATATELE',
        livekitTrunkId: null,
        sipHost: this.configService.get<string>('TATA_SIP_HOST', 'sip.tatatelebusiness.com'),
        sipPort: Number(this.configService.get<number>('TATA_SIP_PORT', 5060)),
        callerIdPrefix: this.configService.get<string>('TATA_SIP_CALLER_ID_PREFIX', '140'),
        phoneNumbers: ['+911408800101'],
        maxChannels: 30,
        priority: 1,
        organizationId: null
      }
    ];
  }

  async acquireChannelForOrganization(
    organizationId: string,
    callId: string,
    leaseTtlMs = 60_000,
    nowMs = Date.now()
  ): Promise<SipPoolSelection | null> {
    const pools = await this.listPoolsForOrganization(organizationId);
    for (const pool of pools) {
      const lease = await this.acquireLease(pool.id, callId, pool.maxChannels, leaseTtlMs, nowMs);
      if (lease.acquired) {
        return { pool, lease };
      }
    }
    return null;
  }
}
