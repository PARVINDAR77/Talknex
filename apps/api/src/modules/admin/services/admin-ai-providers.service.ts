import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../../infrastructure/database/prisma.service';
import { EncryptionService } from '../../../infrastructure/crypto/encryption.service';
import { CacheService } from '../../../infrastructure/cache/cache.service';
import { ProviderCategory, ProviderHealthStatus } from '@talknex/shared';
import { safeOutboundFetch } from '../../webhooks/ssrf.util';
import { CreateAiProviderDto, UpdateAiProviderDto } from '../dto/admin.dto';

export interface RuntimeProviderEntry {
  id: string;
  name: string;
  category: string;
  adapterId: string;
  endpointUrl: string | null;
  apiKey: string | null;
  defaultModel: string | null;
  supportedModels: string[];
  priority: number;
  isDefault: boolean;
  autoFailover: boolean;
  quotaExhausted: boolean;
  remainingInr: number | null;
  remainingUnits: number | null;
}

export interface ProviderUsageReportInput {
  callRecordId?: string;
  organizationId: string;
  userId?: string;
  callerLabel?: string;
  agentId?: string;
  sttAdapter?: string;
  sttSeconds?: number;
  llmAdapter?: string;
  llmInputTokens?: number;
  llmOutputTokens?: number;
  ttsAdapter?: string;
  ttsCharacters?: number;
  fallbackUsed?: boolean;
  fallbackReason?: string;
}

const RUNTIME_CACHE_KEY = 'ai_providers:runtime_config';

@Injectable()
export class AdminAiProvidersService {
  private readonly logger = new Logger(AdminAiProvidersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly encryptionService: EncryptionService,
    private readonly cacheService: CacheService,
    private readonly configService: ConfigService
  ) {}

  private getEnvFallbackKey(adapterId: string): string | null {
    const id = (adapterId || '').toLowerCase();
    const envVar =
      id.includes('deepgram')
        ? 'DEEPGRAM_API_KEY'
        : id.includes('groq')
          ? 'GROQ_API_KEY'
          : id.includes('sarvam')
            ? 'SARVAM_API_KEY'
            : id.includes('azure')
              ? 'AZURE_SPEECH_KEY'
              : id.includes('gemini')
                ? 'GEMINI_API_KEY'
                : id.includes('openai')
                  ? 'OPENAI_API_KEY'
                  : id.includes('cartesia')
                    ? 'CARTESIA_API_KEY'
                    : id.includes('elevenlabs')
                      ? 'ELEVENLABS_API_KEY'
                      : null;

    if (!envVar) return null;
    const val = this.configService.get<string>(envVar)?.trim();
    if (!val || val.startsWith('change_me') || val.startsWith('your_')) {
      return null;
    }
    return val;
  }

  private decryptStoredKey(row: any): string | null {
    if (!row?.apiKeyEncrypted) return null;
    try {
      return this.encryptionService.decrypt(row.apiKeyEncrypted);
    } catch (err) {
      this.logger.warn(
        `Failed to decrypt stored key for provider ${row.adapterId}: ${err instanceof Error ? err.message : err}`
      );
      return null;
    }
  }

  private maskApiKey(rawKey: string): string {
    const trimmed = rawKey.trim();
    if (trimmed.length <= 4) return '****';
    return `****${trimmed.slice(-4)}`;
  }

  private computeQuotaMetrics(row: any) {
    const creditLimitUnits = Number(row.creditLimitUnits ?? 0);
    const usedUnits = Number(row.usedUnits ?? 0);
    const creditLimitInr = Number(row.creditLimitInr ?? 0);
    const usedCostInr = Number(row.usedCostInr ?? 0);

    const hasUnitLimit = creditLimitUnits > 0;
    const hasInrLimit = creditLimitInr > 0;

    const remainingUnits = hasUnitLimit ? Math.max(0, Number((creditLimitUnits - usedUnits).toFixed(2))) : null;
    const remainingInr = hasInrLimit ? Math.max(0, Number((creditLimitInr - usedCostInr).toFixed(2))) : null;

    const unitPct = hasUnitLimit ? (usedUnits / creditLimitUnits) * 100 : 0;
    const inrPct = hasInrLimit ? (usedCostInr / creditLimitInr) * 100 : 0;
    const utilizationPercent =
      hasUnitLimit || hasInrLimit
        ? Math.min(100, Math.round(Math.max(unitPct, inrPct) * 10) / 10)
        : 0;

    let quotaStatus: 'OK' | 'WARNING_80' | 'EXHAUSTED' | 'UNLIMITED' = 'UNLIMITED';
    if (hasUnitLimit || hasInrLimit) {
      if (utilizationPercent >= 100) {
        quotaStatus = 'EXHAUSTED';
      } else if (utilizationPercent >= 80) {
        quotaStatus = 'WARNING_80';
      } else {
        quotaStatus = 'OK';
      }
    }

    return {
      creditLimitUnits,
      usedUnits,
      remainingUnits,
      creditLimitInr,
      usedCostInr,
      remainingInr,
      utilizationPercent,
      quotaStatus
    };
  }

  private isKeylessBuiltIn(adapterId: string): boolean {
    const id = (adapterId || '').toLowerCase();
    return id.includes('edge_neural') || id.includes('edge_tts');
  }

  private serializeProvider(row: any) {
    const { apiKeyEncrypted, ...safe } = row;
    const hasEncryptedKey = Boolean(apiKeyEncrypted);
    const hasEnvKey = Boolean(this.getEnvFallbackKey(row.adapterId));
    const isBuiltIn = this.isKeylessBuiltIn(row.adapterId);
    const quota = this.computeQuotaMetrics(row);

    return {
      ...safe,
      hasEncryptedKey,
      hasEnvKey,
      keyConfigured: hasEncryptedKey || hasEnvKey || isBuiltIn,
      ...quota
    };
  }

  async listProviders(category?: string) {
    const where: any = {};
    if (category && category !== 'ALL') {
      where.category = category;
    }
    const rows = await this.prisma.aiProvider.findMany({
      where,
      orderBy: [{ category: 'asc' }, { isDefault: 'desc' }, { priority: 'asc' }]
    });
    return rows.map((row) => this.serializeProvider(row));
  }

  async getProviderById(id: string) {
    const found = await this.prisma.aiProvider.findFirst({
      where: { OR: [{ id }, { adapterId: id }] }
    });
    if (!found) {
      throw new NotFoundException(`AI Provider '${id}' not found`);
    }
    return this.serializeProvider(found);
  }

  async createProvider(dto: CreateAiProviderDto) {
    const adapterId = dto.adapterId || `adapter-${Date.now()}`;
    const rawKey = dto.apiKey?.trim();
    const apiKeyEncrypted = rawKey ? this.encryptionService.encrypt(rawKey) : null;
    const apiKeyMasked = rawKey
      ? this.maskApiKey(rawKey)
      : dto.apiKeyMasked
        ? this.maskApiKey(dto.apiKeyMasked)
        : 'not-configured';

    if (dto.isDefault) {
      await this.prisma.aiProvider.updateMany({
        where: { category: dto.category as any },
        data: { isDefault: false }
      });
    }

    const created = await this.prisma.aiProvider.create({
      data: {
        name: dto.name || 'New AI Provider',
        category: (dto.category || ProviderCategory.STT) as any,
        adapterId,
        endpointUrl: dto.endpointUrl || null,
        apiKeyMasked,
        apiKeyEncrypted,
        accountEmail: dto.accountEmail || null,
        unitType:
          dto.unitType ||
          (dto.category === ProviderCategory.STT
            ? 'minutes'
            : dto.category === ProviderCategory.LLM
              ? 'tokens'
              : 'characters'),
        creditLimitUnits: dto.creditLimitUnits ?? 0,
        usedUnits: 0,
        creditLimitInr: dto.creditLimitInr ?? 0,
        usedCostInr: 0,
        isDefault: Boolean(dto.isDefault),
        autoFailover: dto.autoFailover ?? true,
        supportedModels: (dto.supportedModels || ['default-model']) as any,
        supportedLanguages: (dto.supportedLanguages || ['en-IN', 'hi-IN']) as any,
        status: ProviderHealthStatus.HEALTHY as any,
        priority: dto.isDefault ? 1 : (dto.priority ?? 2),
        latencyMs: dto.latencyMs ?? 150,
        errorRatePercent: 0.0,
        usageSharePercent: dto.usageSharePercent ?? 0.0,
        estimatedCostPerUnit: dto.estimatedCostPerUnit ?? 0.0,
        isActive: true
      }
    });

    await this.cacheService.del(RUNTIME_CACHE_KEY);

    await this.prisma.auditLog.create({
      data: {
        action: 'AI_PROVIDER_CREATE',
        entityType: 'AiProvider',
        entityId: created.id,
        payload: {
          name: created.name,
          category: created.category,
          adapterId: created.adapterId,
          keyProvided: Boolean(rawKey)
        }
      }
    });

    return this.serializeProvider(created);
  }

  async updateProvider(id: string, updates: UpdateAiProviderDto) {
    const existing = await this.prisma.aiProvider.findFirst({
      where: { OR: [{ id }, { adapterId: id }] }
    });
    if (!existing) {
      throw new NotFoundException(`AI Provider '${id}' not found`);
    }

    const rawKey = updates.apiKey?.trim();
    const data: Record<string, any> = {};
    if (updates.name !== undefined) data.name = updates.name;
    if (updates.endpointUrl !== undefined) data.endpointUrl = updates.endpointUrl || null;
    if (updates.accountEmail !== undefined) data.accountEmail = updates.accountEmail || null;
    if (updates.unitType !== undefined) data.unitType = updates.unitType;
    if (updates.creditLimitUnits !== undefined) data.creditLimitUnits = updates.creditLimitUnits;
    if (updates.creditLimitInr !== undefined) data.creditLimitInr = updates.creditLimitInr;
    if (updates.estimatedCostPerUnit !== undefined) {
      data.estimatedCostPerUnit = updates.estimatedCostPerUnit;
    }
    if (updates.supportedModels !== undefined) data.supportedModels = updates.supportedModels;
    if (updates.supportedLanguages !== undefined) {
      data.supportedLanguages = updates.supportedLanguages;
    }
    if (updates.priority !== undefined) data.priority = updates.priority;
    if (updates.latencyMs !== undefined) data.latencyMs = updates.latencyMs;
    if (updates.isActive !== undefined) data.isActive = updates.isActive;
    if (updates.autoFailover !== undefined) data.autoFailover = updates.autoFailover;
    if (updates.status !== undefined) data.status = updates.status as any;

    if (rawKey) {
      data.apiKeyEncrypted = this.encryptionService.encrypt(rawKey);
      data.apiKeyMasked = this.maskApiKey(rawKey);
    }

    if (updates.isDefault === true) {
      await this.prisma.aiProvider.updateMany({
        where: { category: existing.category, id: { not: existing.id } },
        data: { isDefault: false }
      });
      data.isDefault = true;
      data.isActive = true;
      if (updates.priority === undefined) {
        data.priority = 1;
      }
    } else if (updates.isDefault === false) {
      data.isDefault = false;
    }

    const updated = await this.prisma.aiProvider.update({
      where: { id: existing.id },
      data
    });

    await this.cacheService.del(RUNTIME_CACHE_KEY);

    const { apiKey: _redacted, ...safeAudit } = updates;
    await this.prisma.auditLog.create({
      data: {
        action: 'AI_PROVIDER_UPDATE',
        entityType: 'AiProvider',
        entityId: existing.id,
        payload: {
          ...safeAudit,
          apiKeyUpdated: Boolean(rawKey)
        } as any
      }
    });

    return this.serializeProvider(updated);
  }

  async setDefaultProvider(id: string) {
    const existing = await this.prisma.aiProvider.findFirst({
      where: { OR: [{ id }, { adapterId: id }] }
    });
    if (!existing) {
      throw new NotFoundException(`AI Provider '${id}' not found`);
    }

    const siblings = await this.prisma.aiProvider.findMany({
      where: { category: existing.category, id: { not: existing.id } },
      orderBy: { priority: 'asc' }
    });

    for (let i = 0; i < siblings.length; i++) {
      const sibling = siblings[i];
      await this.prisma.aiProvider.update({
        where: { id: sibling.id },
        data: {
          isDefault: false,
          priority: Math.max(2, i + 2)
        }
      });
    }

    const updated = await this.prisma.aiProvider.update({
      where: { id: existing.id },
      data: {
        isDefault: true,
        isActive: true,
        priority: 1
      }
    });

    await this.cacheService.del(RUNTIME_CACHE_KEY);

    await this.prisma.auditLog.create({
      data: {
        action: 'AI_PROVIDER_SET_DEFAULT',
        entityType: 'AiProvider',
        entityId: existing.id,
        payload: {
          category: existing.category,
          adapterId: existing.adapterId,
          name: existing.name
        }
      }
    });

    return this.serializeProvider(updated);
  }

  async resetUsage(id: string) {
    const existing = await this.prisma.aiProvider.findFirst({
      where: { OR: [{ id }, { adapterId: id }] }
    });
    if (!existing) {
      throw new NotFoundException(`AI Provider '${id}' not found`);
    }

    const updated = await this.prisma.aiProvider.update({
      where: { id: existing.id },
      data: {
        usedUnits: 0,
        usedCostInr: 0
      }
    });

    await this.cacheService.del(RUNTIME_CACHE_KEY);

    await this.prisma.auditLog.create({
      data: {
        action: 'AI_PROVIDER_RESET_USAGE',
        entityType: 'AiProvider',
        entityId: existing.id,
        payload: { adapterId: existing.adapterId, name: existing.name }
      }
    });

    return this.serializeProvider(updated);
  }

  async getRuntimeProvidersForVoiceEngine(): Promise<{
    stt: RuntimeProviderEntry[];
    llm: RuntimeProviderEntry[];
    tts: RuntimeProviderEntry[];
    generatedAt: string;
  }> {
    const rows = await this.prisma.aiProvider.findMany({
      where: { isActive: true },
      orderBy: [{ isDefault: 'desc' }, { priority: 'asc' }]
    });

    const buildList = (category: string): RuntimeProviderEntry[] => {
      const entries = rows
        .filter((r) => String(r.category) === category)
        .map((r) => {
          const decrypted = this.decryptStoredKey(r);
          const apiKey = decrypted || this.getEnvFallbackKey(r.adapterId);
          const quota = this.computeQuotaMetrics(r);
          const models = Array.isArray(r.supportedModels) ? (r.supportedModels as string[]) : [];
          return {
            id: r.id,
            name: r.name,
            category: String(r.category),
            adapterId: r.adapterId,
            endpointUrl: r.endpointUrl ?? null,
            apiKey,
            defaultModel: models[0] ?? null,
            supportedModels: models,
            priority: r.priority,
            isDefault: Boolean(r.isDefault),
            autoFailover: r.autoFailover !== false,
            quotaExhausted: quota.quotaStatus === 'EXHAUSTED',
            remainingInr: quota.remainingInr,
            remainingUnits: quota.remainingUnits
          };
        });

      // Automatic failover ordering: ready (key-configured or keyless built-in) & non-exhausted
      // providers ALWAYS come first, while unconfigured or quota-exhausted providers fall behind.
      const readyHealthy = entries.filter(
        (e) =>
          (Boolean(e.apiKey) || this.isKeylessBuiltIn(e.adapterId)) &&
          (!e.quotaExhausted || !e.autoFailover)
      );
      const unreadyOrExhausted = entries.filter((e) => !readyHealthy.includes(e));
      return [...readyHealthy, ...unreadyOrExhausted];
    };

    return {
      stt: buildList(ProviderCategory.STT),
      llm: buildList(ProviderCategory.LLM),
      tts: buildList(ProviderCategory.TTS),
      generatedAt: new Date().toISOString()
    };
  }

  async recordUsageEvents(input: ProviderUsageReportInput): Promise<{ recorded: number }> {
    const providers = await this.prisma.aiProvider.findMany();
    const byAdapter = new Map<string, any>();
    for (const p of providers) {
      byAdapter.set(p.adapterId.toLowerCase(), p);
    }

    const findProvider = (category: string, adapterHint?: string) => {
      if (adapterHint) {
        const key = adapterHint.toLowerCase();
        if (byAdapter.has(key)) return byAdapter.get(key);
        const fuzzy = providers.find(
          (p) =>
            String(p.category) === category &&
            (p.adapterId.toLowerCase().includes(key) || key.includes(p.adapterId.toLowerCase().split('_')[0]))
        );
        if (fuzzy) return fuzzy;
      }
      return providers.find((p) => String(p.category) === category && p.isDefault) || null;
    };

    const items: Array<{ provider: any; category: string; units: number; unitType: string }> = [];

    if ((input.sttSeconds ?? 0) > 0) {
      const prov = findProvider(ProviderCategory.STT, input.sttAdapter);
      if (prov) {
        items.push({
          provider: prov,
          category: ProviderCategory.STT,
          units: Math.round(((input.sttSeconds ?? 0) / 60) * 1000) / 1000,
          unitType: 'minutes'
        });
      }
    }

    const totalTokens = (input.llmInputTokens ?? 0) + (input.llmOutputTokens ?? 0);
    if (totalTokens > 0) {
      const prov = findProvider(ProviderCategory.LLM, input.llmAdapter);
      if (prov) {
        items.push({
          provider: prov,
          category: ProviderCategory.LLM,
          units: totalTokens,
          unitType: 'tokens'
        });
      }
    }

    if ((input.ttsCharacters ?? 0) > 0) {
      const prov = findProvider(ProviderCategory.TTS, input.ttsAdapter);
      if (prov) {
        items.push({
          provider: prov,
          category: ProviderCategory.TTS,
          units: input.ttsCharacters ?? 0,
          unitType: 'characters'
        });
      }
    }

    let recorded = 0;
    for (const item of items) {
      const rate = Number(item.provider.estimatedCostPerUnit ?? 0);
      const costInr =
        item.unitType === 'tokens'
          ? Number(((item.units / 1000) * rate).toFixed(4))
          : item.unitType === 'characters'
            ? Number(((item.units / 1000) * rate).toFixed(4))
            : Number((item.units * rate).toFixed(4));

      await this.prisma.providerUsageEvent.create({
        data: {
          providerId: item.provider.id,
          category: item.category as any,
          adapterId: item.provider.adapterId,
          organizationId: input.organizationId,
          userId: input.userId ?? null,
          callerLabel: input.callerLabel ?? null,
          callRecordId: input.callRecordId ?? null,
          agentId: input.agentId ?? null,
          unitsUsed: item.units,
          unitType: item.unitType,
          estimatedCostInr: costInr,
          isFallback: Boolean(input.fallbackUsed)
        }
      });

      await this.prisma.aiProvider.update({
        where: { id: item.provider.id },
        data: {
          usedUnits: Number(((item.provider.usedUnits ?? 0) + item.units).toFixed(3)),
          usedCostInr: Number(((item.provider.usedCostInr ?? 0) + costInr).toFixed(4))
        }
      });
      recorded += 1;
    }

    if (recorded > 0) {
      await this.cacheService.del(RUNTIME_CACHE_KEY);
    }

    return { recorded };
  }

  async testConnection(
    id: string
  ): Promise<{ success: boolean; latencyMs: number; status: string; message: string; keyVerified?: boolean }> {
    const prov = await this.prisma.aiProvider.findFirst({
      where: { OR: [{ id }, { adapterId: id }] }
    });
    if (!prov) {
      throw new NotFoundException(`AI Provider '${id}' not found`);
    }

    if (!prov.endpointUrl) {
      return {
        success: false,
        latencyMs: 0,
        status: ProviderHealthStatus.TESTING,
        message: `No endpointUrl configured for ${prov.name}. Set a valid HTTPS endpoint first.`
      };
    }

    const activeKey = this.decryptStoredKey(prov) || this.getEnvFallbackKey(prov.adapterId);
    const adapter = prov.adapterId.toLowerCase();

    if (this.isKeylessBuiltIn(adapter)) {
      await this.prisma.aiProvider.update({
        where: { id: prov.id },
        data: { latencyMs: 115, status: ProviderHealthStatus.HEALTHY as any }
      });
      return {
        success: true,
        latencyMs: 115,
        status: ProviderHealthStatus.HEALTHY,
        keyVerified: true,
        message: `${prov.name} built-in Indian neural voices (Hindi, Gujarati, English) are active and ready.`
      };
    }

    const start = Date.now();
    let ok = false;
    let keyVerified = false;
    let statusCode = 0;
    let errorMsg = '';

    try {
      if (activeKey && adapter.includes('groq')) {
        const res = await safeOutboundFetch(
          'https://api.groq.com/openai/v1/models',
          { method: 'GET', headers: { Authorization: `Bearer ${activeKey}` } },
          { maxRedirects: 2, timeoutMs: 6000 }
        );
        statusCode = res.status;
        ok = statusCode >= 200 && statusCode < 300;
        keyVerified = ok;
      } else if (activeKey && adapter.includes('deepgram')) {
        const res = await safeOutboundFetch(
          'https://api.deepgram.com/v1/projects',
          { method: 'GET', headers: { Authorization: `Token ${activeKey}` } },
          { maxRedirects: 2, timeoutMs: 6000 }
        );
        statusCode = res.status;
        ok = statusCode >= 200 && statusCode < 300;
        keyVerified = ok;
      } else if (activeKey && adapter.includes('gemini')) {
        const res = await safeOutboundFetch(
          `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(activeKey)}`,
          { method: 'GET' },
          { maxRedirects: 2, timeoutMs: 6000 }
        );
        statusCode = res.status;
        ok = statusCode >= 200 && statusCode < 300;
        keyVerified = ok;
      } else if (activeKey && adapter.includes('openai')) {
        const res = await safeOutboundFetch(
          'https://api.openai.com/v1/models',
          { method: 'GET', headers: { Authorization: `Bearer ${activeKey}` } },
          { maxRedirects: 2, timeoutMs: 6000 }
        );
        statusCode = res.status;
        ok = statusCode >= 200 && statusCode < 300;
        keyVerified = ok;
      } else if (activeKey && adapter.includes('sarvam')) {
        const res = await safeOutboundFetch(
          'https://api.sarvam.ai/text-to-speech',
          {
            method: 'POST',
            headers: {
              'api-subscription-key': activeKey,
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({
              inputs: ['Namaste'],
              target_language_code: 'hi-IN',
              speaker: 'anushka',
              model: 'bulbul:v2'
            })
          },
          { maxRedirects: 2, timeoutMs: 8000 }
        );
        statusCode = res.status;
        ok = statusCode >= 200 && statusCode < 300;
        keyVerified = ok;
      } else {
        const res = await safeOutboundFetch(
          prov.endpointUrl,
          { method: 'HEAD' },
          { maxRedirects: 2, timeoutMs: 4000 }
        );
        statusCode = res.status;
        ok = statusCode > 0 && statusCode < 500;
      }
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
        entityId: prov.id,
        payload: { latencyMs, status: nextStatus, statusCode, keyVerified, error: errorMsg || null }
      }
    });

    return {
      success: ok,
      latencyMs,
      status: nextStatus,
      keyVerified,
      message: ok
        ? keyVerified
          ? `Authenticated API check for ${prov.name} succeeded (HTTP ${statusCode}) in ${latencyMs}ms.`
          : `Endpoint reachable for ${prov.name} (HTTP ${statusCode}) in ${latencyMs}ms. Add an API key to run authenticated checks.`
        : activeKey
          ? `API key check for ${prov.name} failed (${errorMsg || `HTTP ${statusCode}`}) after ${latencyMs}ms.`
          : `Probe to ${prov.name} failed (${errorMsg || `HTTP ${statusCode}`}) after ${latencyMs}ms.`
    };
  }
}
