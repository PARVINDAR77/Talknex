import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../../infrastructure/database/prisma.service';
import { CacheService } from '../../../infrastructure/cache/cache.service';
import { ProviderHealthStatus, TelephonyProviderModel, TelephonyProviderType } from '@talknex/shared';

@Injectable()
export class AdminTelephonyService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cache: CacheService
  ) {}

  async listProviders() {
    return this.prisma.telephonyProvider.findMany({
      orderBy: { concurrencyLimit: 'desc' }
    });
  }

  async createProvider(dto: {
    name: string;
    providerType: TelephonyProviderType;
    sipTrunkEndpoint?: string;
    phoneNumbers?: string[];
    concurrencyLimit?: number;
  }) {
    const created = await this.prisma.telephonyProvider.create({
      data: {
        name: dto.name.trim(),
        providerType: dto.providerType as any,
        sipTrunkEndpoint: dto.sipTrunkEndpoint?.trim() || null,
        phoneNumbers: (dto.phoneNumbers || []) as any,
        concurrencyLimit: dto.concurrencyLimit ?? 30,
        activeChannels: 0,
        status: ProviderHealthStatus.HEALTHY as any,
        isActive: true
      }
    });

    await this.prisma.auditLog.create({
      data: {
        action: 'TELEPHONY_PROVIDER_CREATE',
        entityType: 'TelephonyProvider',
        entityId: created.id,
        payload: { name: created.name, providerType: created.providerType }
      }
    });

    return created;
  }

  async getProviderById(id: string): Promise<TelephonyProviderModel> {
    const found = await this.prisma.telephonyProvider.findUnique({ where: { id } });
    if (!found) {
      throw new NotFoundException(`Telephony provider '${id}' not found`);
    }
    return found as unknown as TelephonyProviderModel;
  }

  async updateProvider(
    id: string,
    updates: Partial<TelephonyProviderModel>
  ): Promise<TelephonyProviderModel> {
    await this.getProviderById(id);

    const updated = await this.prisma.telephonyProvider.update({
      where: { id },
      data: {
        ...(updates.name !== undefined ? { name: updates.name } : {}),
        ...(updates.sipTrunkEndpoint !== undefined
          ? { sipTrunkEndpoint: updates.sipTrunkEndpoint }
          : {}),
        ...(updates.phoneNumbers !== undefined
          ? { phoneNumbers: updates.phoneNumbers as any }
          : {}),
        ...(updates.concurrencyLimit !== undefined
          ? { concurrencyLimit: updates.concurrencyLimit }
          : {}),
        ...(updates.isActive !== undefined ? { isActive: updates.isActive } : {}),
        ...(updates.status !== undefined ? { status: updates.status as any } : {})
      }
    });

    await this.prisma.auditLog.create({
      data: {
        action: 'TELEPHONY_PROVIDER_UPDATE',
        entityType: 'TelephonyProvider',
        entityId: id,
        payload: updates as any
      }
    });

    return updated as unknown as TelephonyProviderModel;
  }

  async deleteProvider(id: string) {
    await this.getProviderById(id);
    await this.prisma.telephonyProvider.delete({ where: { id } });
    await this.prisma.auditLog.create({
      data: {
        action: 'TELEPHONY_PROVIDER_DELETE',
        entityType: 'TelephonyProvider',
        entityId: id
      }
    });
    return { success: true };
  }

  async testSipHandshake(
    id: string
  ): Promise<{ success: boolean; latencyMs: number; status: string; message: string }> {
    const prov = await this.getProviderById(id);
    const start = Date.now();
    let ok = false;
    let detail = '';

    const rawHost = (prov.sipTrunkEndpoint || '')
      .replace(/^sips?:\/\//i, '')
      .split(':')[0]
      .split('/')[0]
      .trim();

    if (!rawHost) {
      return {
        success: false,
        latencyMs: 0,
        status: ProviderHealthStatus.TESTING,
        message: `No SIP trunk endpoint configured for ${prov.name}.`
      };
    }

    try {
      const dns = await import('node:dns/promises');
      const records = await dns.lookup(rawHost, { all: true });
      ok = records.length > 0;
      detail = `Resolved ${records.length} address(es)`;
    } catch (err: any) {
      ok = false;
      detail = err instanceof Error ? err.message : 'DNS resolution failed';
    }

    const latencyMs = Math.max(1, Date.now() - start);
    const nextStatus = ok ? ProviderHealthStatus.HEALTHY : ProviderHealthStatus.DEGRADED;

    await this.prisma.telephonyProvider.update({
      where: { id: prov.id },
      data: { status: nextStatus as any }
    });

    await this.prisma.auditLog.create({
      data: {
        action: 'TELEPHONY_SIP_TEST',
        entityType: 'TelephonyProvider',
        entityId: id,
        payload: { sipEndpoint: prov.sipTrunkEndpoint, latencyMs, ok, detail }
      }
    });

    return {
      success: ok,
      latencyMs,
      status: nextStatus,
      message: ok
        ? `SIP trunk ${prov.name} (${rawHost}) DNS verified in ${latencyMs}ms (${detail}).`
        : `SIP trunk ${prov.name} (${rawHost}) probe failed: ${detail}.`
    };
  }

  // ==========================================
  // SIP TRUNK POOLS (LiveKit + Tata / Airtel)
  // ==========================================

  async listSipPools() {
    const pools = await this.prisma.sipTrunkPool.findMany({
      orderBy: [{ priority: 'asc' }, { createdAt: 'desc' }],
      include: {
        organization: { select: { id: true, name: true } }
      }
    });

    const redis = this.cache.getClient();
    const now = Date.now();

    return Promise.all(
      pools.map(async (pool) => {
        let activeLeases = 0;
        if (redis) {
          try {
            const key = `sip:pool:${pool.id}:leases`;
            await redis.zremrangebyscore(key, 0, now);
            activeLeases = await redis.zcard(key);
          } catch {
            activeLeases = 0;
          }
        }
        return {
          ...pool,
          activeLeases,
          organizationName: pool.organization?.name ?? null
        };
      })
    );
  }

  async createSipPool(dto: {
    name: string;
    providerType: TelephonyProviderType;
    sipHost: string;
    sipPort?: number;
    callerIdPrefix?: string;
    phoneNumbers?: string[];
    maxChannels?: number;
    priority?: number;
    organizationId?: string;
    livekitTrunkId?: string;
  }) {
    const created = await this.prisma.sipTrunkPool.create({
      data: {
        name: dto.name.trim(),
        providerType: dto.providerType as any,
        sipHost: dto.sipHost.trim(),
        sipPort: dto.sipPort ?? 5060,
        callerIdPrefix: dto.callerIdPrefix?.trim() || '140',
        phoneNumbers: (dto.phoneNumbers || []) as any,
        maxChannels: dto.maxChannels ?? 30,
        priority: dto.priority ?? 1,
        organizationId: dto.organizationId || null,
        livekitTrunkId: dto.livekitTrunkId || null,
        isActive: true
      }
    });

    await this.cache.invalidatePattern('admin:overview:*');
    await this.prisma.auditLog.create({
      data: {
        action: 'SIP_POOL_CREATE',
        entityType: 'SipTrunkPool',
        entityId: created.id,
        payload: { name: created.name, maxChannels: created.maxChannels }
      }
    });
    return created;
  }

  async updateSipPool(
    id: string,
    dto: {
      name?: string;
      sipHost?: string;
      sipPort?: number;
      callerIdPrefix?: string;
      phoneNumbers?: string[];
      maxChannels?: number;
      priority?: number;
      isActive?: boolean;
      organizationId?: string | null;
      livekitTrunkId?: string | null;
    }
  ) {
    const existing = await this.prisma.sipTrunkPool.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException(`SIP Trunk Pool '${id}' not found`);

    const updated = await this.prisma.sipTrunkPool.update({
      where: { id },
      data: {
        ...(dto.name !== undefined ? { name: dto.name } : {}),
        ...(dto.sipHost !== undefined ? { sipHost: dto.sipHost } : {}),
        ...(dto.sipPort !== undefined ? { sipPort: dto.sipPort } : {}),
        ...(dto.callerIdPrefix !== undefined ? { callerIdPrefix: dto.callerIdPrefix } : {}),
        ...(dto.phoneNumbers !== undefined ? { phoneNumbers: dto.phoneNumbers as any } : {}),
        ...(dto.maxChannels !== undefined ? { maxChannels: dto.maxChannels } : {}),
        ...(dto.priority !== undefined ? { priority: dto.priority } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
        ...(dto.organizationId !== undefined ? { organizationId: dto.organizationId || null } : {}),
        ...(dto.livekitTrunkId !== undefined ? { livekitTrunkId: dto.livekitTrunkId || null } : {})
      }
    });

    await this.cache.invalidatePattern('admin:overview:*');
    await this.prisma.auditLog.create({
      data: {
        action: 'SIP_POOL_UPDATE',
        entityType: 'SipTrunkPool',
        entityId: id,
        payload: dto as any
      }
    });
    return updated;
  }

  async deleteSipPool(id: string) {
    const existing = await this.prisma.sipTrunkPool.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException(`SIP Trunk Pool '${id}' not found`);
    await this.prisma.sipTrunkPool.delete({ where: { id } });
    await this.cache.invalidatePattern('admin:overview:*');
    await this.prisma.auditLog.create({
      data: {
        action: 'SIP_POOL_DELETE',
        entityType: 'SipTrunkPool',
        entityId: id
      }
    });
    return { success: true };
  }
}
