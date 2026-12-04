import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../../infrastructure/database/prisma.service';
import { AiProviderModel, ProviderCategory, ProviderHealthStatus } from '@talknex/shared';
import { safeOutboundFetch } from '../../webhooks/ssrf.util';

@Injectable()
export class AdminAiProvidersService {
  constructor(private readonly prisma: PrismaService) {}

  async listProviders(category?: string) {
    const where: any = {};
    if (category && category !== 'ALL') {
      where.category = category;
    }
    return this.prisma.aiProvider.findMany({
      where,
      orderBy: [{ priority: 'asc' }, { usageSharePercent: 'desc' }]
    });
  }

  async getProviderById(id: string): Promise<AiProviderModel> {
    const found = await this.prisma.aiProvider.findFirst({
      where: { OR: [{ id }, { adapterId: id }] }
    });
    if (!found) {
      throw new NotFoundException(`AI Provider '${id}' not found`);
    }
    return found as unknown as AiProviderModel;
  }

  async createProvider(dto: Partial<AiProviderModel>): Promise<AiProviderModel> {
    const adapterId = dto.adapterId || `adapter-${Date.now()}`;
    const created = await this.prisma.aiProvider.create({
      data: {
        name: dto.name || 'New AI Provider',
        category: (dto.category || ProviderCategory.STT) as any,
        adapterId,
        endpointUrl: dto.endpointUrl || null,
        apiKeyMasked: dto.apiKeyMasked ? `****${dto.apiKeyMasked.slice(-4)}` : '****configured',
        supportedModels: (dto.supportedModels || ['default-model']) as any,
        supportedLanguages: (dto.supportedLanguages || ['en-IN']) as any,
        status: ProviderHealthStatus.HEALTHY as any,
        priority: dto.priority ?? 2,
        latencyMs: dto.latencyMs ?? 150,
        errorRatePercent: 0.0,
        usageSharePercent: dto.usageSharePercent ?? 0.0,
        estimatedCostPerUnit: dto.estimatedCostPerUnit ?? 0.0,
        isActive: true
      }
    });

    await this.prisma.auditLog.create({
      data: {
        action: 'AI_PROVIDER_CREATE',
        entityType: 'AiProvider',
        entityId: created.id,
        payload: { name: created.name, category: created.category }
      }
    });

    return created as unknown as AiProviderModel;
  }

  async updateProvider(id: string, updates: Partial<AiProviderModel>): Promise<AiProviderModel> {
    await this.getProviderById(id);
    const updated = await this.prisma.aiProvider.update({
      where: { id },
      data: {
        ...(updates.name !== undefined ? { name: updates.name } : {}),
        ...(updates.priority !== undefined ? { priority: updates.priority } : {}),
        ...(updates.latencyMs !== undefined ? { latencyMs: updates.latencyMs } : {}),
        ...(updates.isActive !== undefined ? { isActive: updates.isActive } : {}),
        ...(updates.status !== undefined ? { status: updates.status as any } : {})
      }
    });

    await this.prisma.auditLog.create({
      data: {
        action: 'AI_PROVIDER_UPDATE',
        entityType: 'AiProvider',
        entityId: id,
        payload: updates as any
      }
    });

    return updated as unknown as AiProviderModel;
  }

  async testConnection(
    id: string
  ): Promise<{ success: boolean; latencyMs: number; status: string; message: string }> {
    const prov = await this.getProviderById(id);

    if (!prov.endpointUrl) {
      return {
        success: false,
        latencyMs: 0,
        status: ProviderHealthStatus.TESTING,
        message: `No endpointUrl configured for ${prov.name}. Set a valid HTTPS endpoint first.`
      };
    }

    const start = Date.now();
    let ok = false;
    let statusCode = 0;
    let errorMsg = '';

    try {
      const res = await safeOutboundFetch(
        prov.endpointUrl,
        { method: 'HEAD' },
        { maxRedirects: 2, timeoutMs: 4000 }
      );
      statusCode = res.status;
      // Provider base endpoints frequently return 401/403/404/405 without auth headers, which proves live TLS/HTTP reachability
      ok = statusCode > 0 && statusCode < 500;
    } catch (err: any) {
      errorMsg = err instanceof Error ? err.message : 'Endpoint unreachable';
    }

    const latencyMs = Math.max(1, Date.now() - start);
    const nextStatus = ok ? ProviderHealthStatus.HEALTHY : ProviderHealthStatus.DEGRADED;

    await this.prisma.aiProvider.update({
      where: { id: prov.id },
      data: { latencyMs, status: nextStatus as any }
    });

    await this.prisma.auditLog.create({
      data: {
        action: 'AI_PROVIDER_TEST_CONNECTION',
        entityType: 'AiProvider',
        entityId: id,
        payload: { latencyMs, status: nextStatus, statusCode, error: errorMsg || null }
      }
    });

    return {
      success: ok,
      latencyMs,
      status: nextStatus,
      message: ok
        ? `Live HTTPS probe to ${prov.name} succeeded (HTTP ${statusCode}) in ${latencyMs}ms.`
        : `Probe to ${prov.name} failed (${errorMsg || `HTTP ${statusCode}`}) after ${latencyMs}ms.`
    };
  }
}
