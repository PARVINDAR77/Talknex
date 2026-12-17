import {
  BadGatewayException,
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
  ServiceUnavailableException,
  UnauthorizedException
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as crypto from 'node:crypto';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { EncryptionService } from '../../infrastructure/crypto/encryption.service';
import { CacheService } from '../../infrastructure/cache/cache.service';
import { TelephonyService } from '../telephony/telephony.service';
import { KnowledgeService } from '../knowledge/knowledge.service';
import { AgentToolsService } from '../agent-tools/agent-tools.service';
import { ConvozaChatBrainService } from './convoza-chat-brain.service';
import { assertSafePublicUrl, safeOutboundFetch } from '../webhooks/ssrf.util';
import {
  CallStatus,
  DEFAULT_VOICE_AGENT_CONFIG,
  VoiceChannel,
  isWithinTraiCallingWindow,
  normalizeIndianPhoneE164,
  normalizeVoiceAgentConfig
} from '@talknex/shared';
import {
  ConvozaCallSummaryPayload,
  InitiateConvozaWhatsAppCallParams,
  SendConvozaMediaParams,
  SendConvozaTemplateParams,
  UpsertConvozaBridgeDto
} from './dto/convoza-bridge.dto';

const DEFAULT_CONVOZA_BASE_URL = 'https://convoza.emperorsmartsolutions.com';
const BRIDGE_MAX_CLOCK_SKEW_MS = 300_000; // 5 minutes
const BRIDGE_NONCE_TTL_SECONDS = 300;
const MAX_LOCAL_NONCES = 5000;
const PLACEHOLDER_SIP_HOSTS = new Set([
  'sip.tatatelebusiness.com',
  'sip.airtelbusiness.in',
  'example.com',
  'localhost',
  '127.0.0.1',
  '::1',
  '0.0.0.0'
]);

export interface VerifiedBridgeContext {
  organizationId: string;
  bridgeSecret: string;
  config: {
    id: string;
    organizationId: string;
    enabled: boolean;
    convozaBaseUrl: string;
    convozaOrgId: string;
    encryptedBridgeSecret: string;
    defaultPhoneNumberId: string | null;
    syncCallSummaries: boolean;
    routeBrochureViaConvoza: boolean;
    lastVerifiedAt: Date | null;
  };
}

@Injectable()
export class ConvozaBridgeService {
  private readonly logger = new Logger(ConvozaBridgeService.name);
  private readonly localNonces = new Map<string, number>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly encryptionService: EncryptionService,
    private readonly configService: ConfigService,
    private readonly telephonyService: TelephonyService,
    @Optional() private readonly cacheService?: CacheService,
    @Optional() private readonly knowledgeService?: KnowledgeService,
    @Optional() private readonly agentToolsService?: AgentToolsService,
    @Optional() private readonly chatBrainService?: ConvozaChatBrainService
  ) {}

  private extractHeader(
    headers: Record<string, string | string[] | undefined>,
    name: string
  ): string | undefined {
    const lower = name.toLowerCase();
    for (const [k, v] of Object.entries(headers || {})) {
      if (k.toLowerCase() === lower) {
        if (Array.isArray(v)) {
          return v[0]?.trim();
        }
        return typeof v === 'string' ? v.trim() : undefined;
      }
    }
    return undefined;
  }

  private timingSafeEquals(expected: string, provided: string): boolean {
    const a = Buffer.from(expected, 'utf8');
    const b = Buffer.from(provided, 'utf8');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }

  signBridgePayload(
    targetOrgId: string,
    bridgeSecret: string,
    payload: Record<string, unknown>
  ): { rawBody: string; headers: Record<string, string> } {
    const rawBody = JSON.stringify(payload);
    const timestamp = String(Date.now());
    const nonce = crypto.randomBytes(16).toString('hex');
    const signatureHex = crypto
      .createHmac('sha256', bridgeSecret)
      .update(`${timestamp}.${nonce}.${rawBody}`)
      .digest('hex');

    return {
      rawBody,
      headers: {
        'Content-Type': 'application/json',
        'X-ESS-Bridge-Org': targetOrgId,
        'X-ESS-Timestamp': timestamp,
        'X-ESS-Nonce': nonce,
        'X-ESS-Bridge-Signature': `sha256=${signatureHex}`
      }
    };
  }

  private async claimNonceOrReject(organizationId: string, nonce: string): Promise<void> {
    const nonceKey = `ess:bridge:nonce:${organizationId}:${nonce}`;

    const redisClient = this.cacheService?.getClient?.();
    if (redisClient) {
      try {
        const result = await redisClient.set(
          nonceKey,
          '1',
          'EX',
          BRIDGE_NONCE_TTL_SECONDS,
          'NX'
        );
        if (result !== 'OK') {
          throw new UnauthorizedException('Replayed bridge request nonce');
        }
        return;
      } catch (err) {
        if (err instanceof UnauthorizedException) throw err;
        // Fall through to bounded local/cache check if Redis temporarily errored
      }
    }

    if (this.cacheService) {
      const existing = await this.cacheService.get<string>(nonceKey);
      if (existing) {
        throw new UnauthorizedException('Replayed bridge request nonce');
      }
      await this.cacheService.set(nonceKey, '1', BRIDGE_NONCE_TTL_SECONDS);
      return;
    }

    const now = Date.now();
    for (const [k, expiresAt] of this.localNonces.entries()) {
      if (expiresAt <= now) {
        this.localNonces.delete(k);
      }
    }
    if (this.localNonces.has(nonceKey)) {
      throw new UnauthorizedException('Replayed bridge request nonce');
    }
    if (this.localNonces.size >= MAX_LOCAL_NONCES) {
      const oldestKey = this.localNonces.keys().next().value;
      if (oldestKey !== undefined) {
        this.localNonces.delete(oldestKey);
      }
    }
    this.localNonces.set(nonceKey, now + BRIDGE_MAX_CLOCK_SKEW_MS);
  }

  async verifyBridgeRequest(
    headers: Record<string, string | string[] | undefined>,
    rawBody: Buffer | string | undefined,
    parsedBody?: unknown
  ): Promise<VerifiedBridgeContext> {
    const targetOrgId = this.extractHeader(headers, 'x-ess-bridge-org');
    const timestamp = this.extractHeader(headers, 'x-ess-timestamp');
    const nonce = this.extractHeader(headers, 'x-ess-nonce');
    const signature = this.extractHeader(headers, 'x-ess-bridge-signature');

    if (!targetOrgId || !timestamp || !nonce || !signature) {
      throw new UnauthorizedException('Missing required ESS bridge authentication headers');
    }

    if (!/^\d+$/.test(timestamp)) {
      throw new UnauthorizedException('Invalid bridge timestamp format');
    }
    const tsMs = Number(timestamp);
    if (!Number.isFinite(tsMs) || Math.abs(Date.now() - tsMs) > BRIDGE_MAX_CLOCK_SKEW_MS) {
      throw new UnauthorizedException('Expired or out-of-window bridge timestamp');
    }

    if (nonce.length === 0 || nonce.length > 128) {
      throw new UnauthorizedException('Invalid bridge nonce');
    }

    if (!signature.startsWith('sha256=')) {
      throw new UnauthorizedException('Malformed bridge signature header');
    }

    const config = await this.prisma.convozaBridgeConfig?.findUnique({
      where: { organizationId: targetOrgId }
    });

    if (!config || !config.enabled || !config.encryptedBridgeSecret) {
      throw new UnauthorizedException('CONVOZA bridge is not configured or enabled for this workspace');
    }

    let bridgeSecret: string;
    try {
      bridgeSecret = this.encryptionService.decrypt(config.encryptedBridgeSecret);
    } catch {
      throw new UnauthorizedException('Unable to verify bridge credentials');
    }

    const rawBodyString =
      typeof rawBody === 'string'
        ? rawBody
        : Buffer.isBuffer(rawBody)
          ? rawBody.toString('utf8')
          : JSON.stringify(parsedBody ?? {});

    const expectedHex = crypto
      .createHmac('sha256', bridgeSecret)
      .update(`${timestamp}.${nonce}.${rawBodyString}`)
      .digest('hex');
    const expectedSig = `sha256=${expectedHex}`;

    if (!this.timingSafeEquals(expectedSig, signature)) {
      throw new UnauthorizedException('Invalid bridge signature');
    }

    await this.claimNonceOrReject(targetOrgId, nonce);

    return {
      organizationId: targetOrgId,
      bridgeSecret,
      config
    };
  }

  private mapPortalConfig(organizationId: string, config: any | null) {
    return {
      configured: Boolean(config),
      enabled: Boolean(config?.enabled),
      organizationId,
      convozaBaseUrl: config?.convozaBaseUrl ?? DEFAULT_CONVOZA_BASE_URL,
      convozaOrgId: config?.convozaOrgId ?? '',
      defaultPhoneNumberId: config?.defaultPhoneNumberId ?? null,
      syncCallSummaries: config ? Boolean(config.syncCallSummaries) : true,
      routeBrochureViaConvoza: config ? Boolean(config.routeBrochureViaConvoza) : true,
      hasBridgeSecret: Boolean(config?.encryptedBridgeSecret),
      lastVerifiedAt: config?.lastVerifiedAt ?? null
    };
  }

  async getPortalConfig(organizationId: string) {
    const config = await this.prisma.convozaBridgeConfig?.findUnique({
      where: { organizationId }
    });
    return this.mapPortalConfig(organizationId, config ?? null);
  }

  async upsertPortalConfig(organizationId: string, dto: UpsertConvozaBridgeDto) {
    const existing = await this.prisma.convozaBridgeConfig?.findUnique({
      where: { organizationId }
    });

    const baseUrlRaw = (
      dto.convozaBaseUrl?.trim() ||
      existing?.convozaBaseUrl ||
      DEFAULT_CONVOZA_BASE_URL
    ).replace(/\/+$/, '');

    await assertSafePublicUrl(baseUrlRaw);

    const enabled =
      typeof dto.enabled === 'boolean' ? dto.enabled : Boolean(existing?.enabled ?? false);

    const convozaOrgId = (dto.convozaOrgId ?? existing?.convozaOrgId ?? '').trim();
    if (!convozaOrgId) {
      throw new BadRequestException('CONVOZA Workspace ID is required');
    }

    let encryptedBridgeSecret = existing?.encryptedBridgeSecret || '';
    let generatedBridgeSecret: string | undefined;

    const providedSecret = dto.bridgeSecret?.trim() || '';
    if (dto.generateSecret === true) {
      generatedBridgeSecret = crypto.randomBytes(32).toString('hex');
      encryptedBridgeSecret = this.encryptionService.encrypt(generatedBridgeSecret);
    } else if (providedSecret.length > 0) {
      if (providedSecret.length < 16) {
        throw new BadRequestException('Shared pairing key must be at least 16 characters');
      }
      encryptedBridgeSecret = this.encryptionService.encrypt(providedSecret);
    } else if (!existing?.encryptedBridgeSecret) {
      generatedBridgeSecret = crypto.randomBytes(32).toString('hex');
      encryptedBridgeSecret = this.encryptionService.encrypt(generatedBridgeSecret);
    }

    const defaultPhoneNumberId =
      dto.defaultPhoneNumberId !== undefined
        ? dto.defaultPhoneNumberId?.trim() || null
        : existing?.defaultPhoneNumberId ?? null;

    const syncCallSummaries =
      typeof dto.syncCallSummaries === 'boolean'
        ? dto.syncCallSummaries
        : Boolean(existing?.syncCallSummaries ?? true);

    const routeBrochureViaConvoza =
      typeof dto.routeBrochureViaConvoza === 'boolean'
        ? dto.routeBrochureViaConvoza
        : Boolean(existing?.routeBrochureViaConvoza ?? true);

    const saved = await this.prisma.convozaBridgeConfig.upsert({
      where: { organizationId },
      update: {
        enabled,
        convozaBaseUrl: baseUrlRaw,
        convozaOrgId,
        encryptedBridgeSecret,
        defaultPhoneNumberId,
        syncCallSummaries,
        routeBrochureViaConvoza
      },
      create: {
        organizationId,
        enabled,
        convozaBaseUrl: baseUrlRaw,
        convozaOrgId,
        encryptedBridgeSecret,
        defaultPhoneNumberId,
        syncCallSummaries,
        routeBrochureViaConvoza
      }
    });

    const response = this.mapPortalConfig(organizationId, saved);
    return generatedBridgeSecret
      ? { ...response, generatedBridgeSecret }
      : response;
  }

  private isPlaceholderSipHost(rawHost: string | null | undefined): boolean {
    const cleaned = (rawHost || '').trim().toLowerCase().split(':')[0];
    if (!cleaned) {
      return true;
    }
    if (PLACEHOLDER_SIP_HOSTS.has(cleaned)) {
      return true;
    }
    if (cleaned.endsWith('.example.com') || cleaned.endsWith('.local')) {
      return true;
    }
    return false;
  }

  private hasUsableLiveSipTrunk(trunks: any[]): boolean {
    if (!Array.isArray(trunks) || trunks.length === 0) {
      return false;
    }
    const envSipUser = (this.configService.get<string>('TATA_SIP_TRUNK_USERNAME') || '').trim();
    const envSipPass = (this.configService.get<string>('TATA_SIP_TRUNK_PASSWORD') || '').trim();
    const hasEnvSipAuth = Boolean(envSipUser && envSipPass);

    return trunks.some((trunk) => {
      if (!trunk || trunk.isActive === false) {
        return false;
      }
      if (this.isPlaceholderSipHost(trunk.sipHost)) {
        return false;
      }
      const livekitTrunkId =
        typeof trunk.livekitTrunkId === 'string' ? trunk.livekitTrunkId.trim() : '';
      const hasRealLivekitTrunk =
        Boolean(livekitTrunkId) &&
        !livekitTrunkId.startsWith('lk_trunk_tata_sandbox') &&
        !livekitTrunkId.startsWith('lk_sandbox_');
      const hasTrunkAuth = Boolean(
        (typeof trunk.authUsername === 'string' &&
          trunk.authUsername.trim() &&
          typeof trunk.authPassword === 'string' &&
          trunk.authPassword.trim()) ||
          hasEnvSipAuth
      );
      return hasRealLivekitTrunk || hasTrunkAuth;
    });
  }

  async handlePing(
    headers: Record<string, string | string[] | undefined>,
    rawBody: Buffer | string | undefined,
    body?: Record<string, unknown>
  ) {
    const { organizationId } = await this.verifyBridgeRequest(headers, rawBody, body);

    const [, organization, agents, sipTrunks] = await Promise.all([
      this.prisma.convozaBridgeConfig.update({
        where: { organizationId },
        data: { lastVerifiedAt: new Date() }
      }),
      this.prisma.organization.findUnique({
        where: { id: organizationId },
        select: { id: true, name: true }
      }),
      this.prisma.voiceAgent.findMany({
        where: { organizationId, isActive: true },
        orderBy: { createdAt: 'asc' }
      }),
      this.prisma.sipTrunkPool?.findMany
        ? this.prisma.sipTrunkPool.findMany({
            where: {
              isActive: true,
              OR: [{ organizationId }, { organizationId: null }]
            }
          })
        : Promise.resolve([])
    ]);

    const hasLiveSipTrunk = this.hasUsableLiveSipTrunk(sipTrunks);

    return {
      ok: true,
      organizationId,
      organizationName: organization?.name ?? 'TalkNex Workspace',
      sandboxMode: this.telephonyService.isSandboxMode(),
      whatsappAiCallingReady: true,
      hasLiveSipTrunk,
      agents: agents.map((a: any) => ({
        id: a.id,
        name: a.name,
        language: a.languagePrimary || a.language || 'hi-IN',
        voiceProvider: a.ttsProvider || a.voiceProvider || 'azure',
        status: a.status || (a.isActive ? 'ACTIVE' : 'INACTIVE')
      }))
    };
  }

  private async dispatchLiveKitAgentBestEffort(params: {
    callRecordId: string;
    organizationId: string;
    agentId: string;
    roomName: string;
    channel: VoiceChannel;
    callerNumber: string;
    contactName?: string;
    conversationId?: string;
    conversationContext?: string;
    reason?: string;
    language: string;
    voiceId?: string;
  }): Promise<boolean> {
    if (this.configService.get<string>('NODE_ENV') === 'test') {
      return false;
    }

    const voiceEngineUrl = this.configService
      .get<string>('VOICE_ENGINE_URL', 'http://voice-engine:8081')
      .replace(/\/+$/, '');
    const internalSecret = this.configService.get<string>('INTERNAL_SERVICE_SECRET', '');

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3000);
      const res = await fetch(`${voiceEngineUrl}/internal/dispatch`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-TalkNex-Internal-Secret': internalSecret
        },
        body: JSON.stringify({
          callRecordId: params.callRecordId,
          organizationId: params.organizationId,
          agentId: params.agentId,
          roomName: params.roomName,
          channel: params.channel,
          callerNumber: params.callerNumber,
          participantIdentity:
            params.channel === VoiceChannel.PSTN_SIP
              ? `sip-${params.callRecordId}`
              : `wa-${params.callRecordId}`,
          metadata: {
            source: 'convoza_bridge',
            language: params.language,
            voiceId: params.voiceId ?? null,
            callerLabel: params.contactName ?? null,
            conversationId: params.conversationId ?? null,
            conversationContext: params.conversationContext ?? null,
            reason: params.reason ?? null
          }
        }),
        signal: controller.signal
      });
      clearTimeout(timer);
      if (!res.ok) {
        const text = await res.text().catch(() => '');
        this.logger.warn(`Voice engine dispatch returned HTTP ${res.status}: ${text.slice(0, 160)}`);
        return false;
      }
      return true;
    } catch (err) {
      this.logger.warn(
        `Best-effort voice engine dispatch skipped for room ${params.roomName}: ${err instanceof Error ? err.message : err}`
      );
      return false;
    }
  }

  async handleTriggerCall(
    headers: Record<string, string | string[] | undefined>,
    rawBody: Buffer | string | undefined,
    body: Record<string, any>
  ) {
    const { organizationId, config } = await this.verifyBridgeRequest(headers, rawBody, body);

    const payload = body && typeof body === 'object' ? body : {};
    const convozaOrgId =
      typeof payload.convozaOrgId === 'string' ? payload.convozaOrgId.trim() : '';
    if (convozaOrgId && convozaOrgId !== config.convozaOrgId) {
      throw new UnauthorizedException('CONVOZA workspace mismatch for paired bridge');
    }

    const rawContactPhone =
      typeof payload.contactPhone === 'string' ? payload.contactPhone.trim() : '';
    if (!rawContactPhone) {
      throw new BadRequestException('contactPhone is required');
    }

    const requestedChannel =
      typeof payload.channel === 'string' ? payload.channel.trim().toUpperCase() : 'PSTN_SIP';
    if (requestedChannel !== 'PSTN_SIP' && requestedChannel !== 'WHATSAPP') {
      throw new BadRequestException('channel must be PSTN_SIP or WHATSAPP');
    }
    const channel =
      requestedChannel === 'WHATSAPP' ? VoiceChannel.WHATSAPP : VoiceChannel.PSTN_SIP;

    const requestedAgentId =
      typeof payload.agentId === 'string' && payload.agentId.trim()
        ? payload.agentId.trim()
        : undefined;

    const agent = requestedAgentId
      ? await this.prisma.voiceAgent.findFirst({
          where: { id: requestedAgentId, organizationId, isActive: true }
        })
      : await this.prisma.voiceAgent.findFirst({
          where: { organizationId, isActive: true },
          orderBy: { createdAt: 'asc' }
        });

    if (!agent) {
      if (requestedAgentId) {
        throw new NotFoundException(`Active voice agent '${requestedAgentId}' not found in workspace`);
      }
      throw new BadRequestException('No active voice agent available in this TalkNex workspace');
    }

    const normalizedPhone = normalizeIndianPhoneE164(rawContactPhone);
    const contactName =
      typeof payload.contactName === 'string' && payload.contactName.trim()
        ? payload.contactName.trim().slice(0, 160)
        : undefined;
    const conversationId =
      typeof payload.conversationId === 'string' && payload.conversationId.trim()
        ? payload.conversationId.trim().slice(0, 160)
        : undefined;
    const conversationContext =
      typeof payload.conversationContext === 'string' && payload.conversationContext.trim()
        ? payload.conversationContext.trim().slice(0, 4000)
        : undefined;
    const reason =
      typeof payload.reason === 'string' && payload.reason.trim()
        ? payload.reason.trim().slice(0, 500)
        : undefined;

    const sandboxMode = this.telephonyService.isSandboxMode();

    // Enforce TRAI 09:00-21:00 IST window for live outbound PSTN calls
    if (channel === VoiceChannel.PSTN_SIP && !sandboxMode && !isWithinTraiCallingWindow(new Date())) {
      throw new BadRequestException(
        'Outbound PSTN calls are only permitted during TRAI calling hours (09:00-21:00 IST)'
      );
    }

    const roomName = `convoza-${crypto.randomUUID().slice(0, 12)}`;
    const startedAt = new Date();

    const callRecord = await this.prisma.callRecord.create({
      data: {
        organizationId,
        agentId: agent.id,
        agentName: agent.name,
        callerNumber: normalizedPhone,
        callerLabel: contactName ?? null,
        direction: 'outbound',
        channel: channel as any,
        status: CallStatus.IN_PROGRESS as any,
        livekitRoomName: roomName,
        sttProvider: agent.sttProvider ?? null,
        llmProvider: agent.llmProvider ?? null,
        ttsProvider: agent.ttsProvider ?? null,
        startedAt
      }
    });

    // Strict dual-channel rule: NEVER bridge WhatsApp VoIP onto PSTN!
    if (channel === VoiceChannel.PSTN_SIP && !sandboxMode) {
      await this.telephonyService.dialOutboundSipParticipant({
        organizationId,
        callRecordId: callRecord.id,
        roomName,
        toNumber: normalizedPhone,
        agentId: agent.id
      });
    }

    await this.dispatchLiveKitAgentBestEffort({
      callRecordId: callRecord.id,
      organizationId,
      agentId: agent.id,
      roomName,
      channel,
      callerNumber: normalizedPhone,
      contactName,
      conversationId,
      conversationContext,
      reason,
      language: agent.languagePrimary || 'hi-IN',
      voiceId: agent.voiceId ?? undefined
    });

    await this.prisma.auditLog
      ?.create({
        data: {
          action: 'CONVOZA_BRIDGE_CALL_INITIATED',
          entityType: 'CallRecord',
          entityId: callRecord.id,
          payload: {
            organizationId,
            convozaOrgId: config.convozaOrgId,
            conversationId: conversationId ?? null,
            agentId: agent.id,
            channel,
            sandboxMode,
            reason: reason ?? null
          }
        }
      })
      .catch(() => {});

    return {
      callRecordId: callRecord.id,
      roomName,
      status: 'INITIATED' as const,
      sandboxMode,
      agentId: agent.id,
      agentName: agent.name,
      channel,
      startedAt: startedAt.toISOString(),
      message: sandboxMode
        ? `Sandbox ${channel} call initiated with ${agent.name} for ${normalizedPhone}.`
        : `Live ${channel} call initiated with ${agent.name} for ${normalizedPhone}.`
    };
  }

  private assertConvozaOrgMatches(payload: Record<string, any>, expectedConvozaOrgId: string): void {
    const convozaOrgId =
      typeof payload.convozaOrgId === 'string' ? payload.convozaOrgId.trim() : '';
    if (convozaOrgId && convozaOrgId !== expectedConvozaOrgId) {
      throw new UnauthorizedException('CONVOZA workspace mismatch for paired bridge');
    }
  }

  private async resolveActiveVoiceAgent(organizationId: string, requestedAgentId?: string) {
    const agent = requestedAgentId
      ? await this.prisma.voiceAgent.findFirst({
          where: { id: requestedAgentId, organizationId, isActive: true }
        })
      : await this.prisma.voiceAgent.findFirst({
          where: { organizationId, isActive: true },
          orderBy: { createdAt: 'asc' }
        });

    if (!agent) {
      if (requestedAgentId) {
        throw new NotFoundException(`Active voice agent '${requestedAgentId}' not found in workspace`);
      }
      throw new BadRequestException('No active voice agent available in this TalkNex workspace');
    }
    return agent;
  }

  private buildDeterministicMockSdp(sessionId: string, kind: 'offer' | 'answer'): string {
    const publicIp = (this.configService.get<string>('PUBLIC_IP', '95.111.242.173') || '95.111.242.173').trim();
    const setupRole = kind === 'offer' ? 'actpass' : 'active';
    const sessionNum = crypto.createHash('sha256').update(sessionId).digest('hex').slice(0, 10);
    return [
      'v=0',
      `o=talknex ${parseInt(sessionNum, 16) % 1000000000} 2 IN IP4 ${publicIp}`,
      's=-',
      't=0 0',
      'a=group:BUNDLE 0',
      'm=audio 40000 UDP/TLS/RTP/SAVPF 111',
      `c=IN IP4 ${publicIp}`,
      'a=mid:0',
      'a=sendrecv',
      'a=rtcp-mux',
      'a=ice-ufrag:talknexmock',
      'a=ice-pwd:talknexmockpassword1234567890',
      `a=setup:${setupRole}`,
      'a=rtpmap:111 opus/48000/2',
      `a=candidate:1 1 udp 2122260223 ${publicIp} 40000 typ host`,
      ''
    ].join('\r\n');
  }

  private isWhatsAppWebRTCMockMode(): boolean {
    return (
      this.configService.get<string>('NODE_ENV') === 'test' ||
      this.telephonyService.isSandboxMode()
    );
  }

  private async callVoiceEngineInternal<T>(
    path: string,
    body: Record<string, unknown>,
    timeoutMs = 10_000
  ): Promise<T> {
    const voiceEngineUrl = this.configService
      .get<string>('VOICE_ENGINE_URL', 'http://voice-engine:8081')
      .replace(/\/+$/, '');
    const internalSecret = this.configService.get<string>('INTERNAL_SERVICE_SECRET', '');

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(`${voiceEngineUrl}${path}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-TalkNex-Internal-Secret': internalSecret
        },
        body: JSON.stringify(body),
        signal: controller.signal
      });
      if (!res.ok) {
        const text = await res.text().catch(() => '');
        throw new BadGatewayException(
          `Voice engine ${path} returned HTTP ${res.status}: ${text.slice(0, 200)}`
        );
      }
      return (await res.json()) as T;
    } catch (err) {
      if (err instanceof BadGatewayException) {
        throw err;
      }
      throw new BadGatewayException(
        `Voice engine ${path} unreachable: ${err instanceof Error ? err.message : String(err)}`
      );
    } finally {
      clearTimeout(timer);
    }
  }

  async handleWhatsAppCallOffer(
    headers: Record<string, string | string[] | undefined>,
    rawBody: Buffer | string | undefined,
    body: Record<string, any>
  ) {
    const { organizationId, config } = await this.verifyBridgeRequest(headers, rawBody, body);
    const payload = body && typeof body === 'object' ? body : {};
    this.assertConvozaOrgMatches(payload, config.convozaOrgId);

    const rawContactPhone =
      typeof payload.contactPhone === 'string' ? payload.contactPhone.trim() : '';
    if (!rawContactPhone) {
      throw new BadRequestException('contactPhone is required');
    }

    const requestedAgentId =
      typeof payload.agentId === 'string' && payload.agentId.trim()
        ? payload.agentId.trim()
        : undefined;
    const agent = await this.resolveActiveVoiceAgent(organizationId, requestedAgentId);

    const normalizedPhone = normalizeIndianPhoneE164(rawContactPhone);
    const contactName =
      typeof payload.contactName === 'string' && payload.contactName.trim()
        ? payload.contactName.trim().slice(0, 160)
        : undefined;
    const conversationId =
      typeof payload.conversationId === 'string' && payload.conversationId.trim()
        ? payload.conversationId.trim().slice(0, 160)
        : undefined;
    const conversationContext =
      typeof payload.conversationContext === 'string' && payload.conversationContext.trim()
        ? payload.conversationContext.trim().slice(0, 4000)
        : undefined;
    const reason =
      typeof payload.reason === 'string' && payload.reason.trim()
        ? payload.reason.trim().slice(0, 500)
        : undefined;

    const sessionId = `wa-convoza-${crypto.randomUUID().slice(0, 12)}`;

    const callRecord = await this.prisma.callRecord.create({
      data: {
        organizationId,
        agentId: agent.id,
        agentName: agent.name,
        callerNumber: normalizedPhone,
        callerLabel: contactName ?? null,
        direction: 'outbound',
        channel: VoiceChannel.WHATSAPP as any,
        status: CallStatus.IN_PROGRESS as any,
        livekitRoomName: sessionId,
        sttProvider: agent.sttProvider ?? null,
        llmProvider: agent.llmProvider ?? null,
        ttsProvider: agent.ttsProvider ?? null,
        startedAt: null
      }
    });

    let sdpOffer: string;
    if (this.isWhatsAppWebRTCMockMode()) {
      sdpOffer = this.buildDeterministicMockSdp(sessionId, 'offer');
    } else {
      try {
        const veRes = await this.callVoiceEngineInternal<{ sessionId?: string; sdpOffer: string }>(
          '/internal/whatsapp-webrtc/create-offer',
          {
            sessionId,
            callRecordId: callRecord.id,
            organizationId,
            agentId: agent.id,
            callerNumber: normalizedPhone,
            contactName: contactName ?? null,
            conversationId: conversationId ?? null,
            conversationContext: conversationContext ?? null,
            reason: reason ?? null
          }
        );
        sdpOffer = veRes.sdpOffer;
      } catch (err) {
        await this.prisma.callRecord
          .update?.({
            where: { id: callRecord.id },
            data: {
              status: CallStatus.FAILED as any,
              endedAt: new Date(),
              endedReason: 'WEBRTC_OFFER_FAILED'
            }
          })
          .catch(() => {});
        throw err;
      }
    }

    await this.prisma.auditLog
      ?.create({
        data: {
          action: 'CONVOZA_BRIDGE_WHATSAPP_OFFER_CREATED',
          entityType: 'CallRecord',
          entityId: callRecord.id,
          payload: {
            organizationId,
            convozaOrgId: config.convozaOrgId,
            conversationId: conversationId ?? null,
            sessionId,
            agentId: agent.id,
            channel: VoiceChannel.WHATSAPP,
            reason: reason ?? null
          }
        }
      })
      .catch(() => {});

    return {
      ok: true,
      callRecordId: callRecord.id,
      sessionId,
      sdpOffer,
      agentId: agent.id,
      agentName: agent.name
    };
  }

  async handleWhatsAppCallAnswer(
    headers: Record<string, string | string[] | undefined>,
    rawBody: Buffer | string | undefined,
    body: Record<string, any>
  ) {
    const { organizationId, config } = await this.verifyBridgeRequest(headers, rawBody, body);
    const payload = body && typeof body === 'object' ? body : {};
    this.assertConvozaOrgMatches(payload, config.convozaOrgId);

    const sessionId = typeof payload.sessionId === 'string' ? payload.sessionId.trim() : '';
    const sdpAnswer = typeof payload.sdpAnswer === 'string' ? payload.sdpAnswer.trim() : '';
    if (!sessionId) {
      throw new BadRequestException('sessionId is required');
    }
    if (!sdpAnswer) {
      throw new BadRequestException('sdpAnswer is required');
    }

    const existingCall = await this.prisma.callRecord.findFirst?.({
      where: { organizationId, livekitRoomName: sessionId }
    });
    if (existingCall) {
      await this.prisma.callRecord.update?.({
        where: { id: existingCall.id },
        data: {
          status: CallStatus.IN_PROGRESS as any,
          startedAt: existingCall.startedAt ?? new Date()
        }
      });
    }

    if (!this.isWhatsAppWebRTCMockMode()) {
      await this.callVoiceEngineInternal('/internal/whatsapp-webrtc/set-answer', {
        sessionId,
        sdpAnswer
      });
    }

    return {
      ok: true,
      sessionId,
      status: 'IN_PROGRESS' as const
    };
  }

  async handleWhatsAppCallInboundAccept(
    headers: Record<string, string | string[] | undefined>,
    rawBody: Buffer | string | undefined,
    body: Record<string, any>
  ) {
    const { organizationId, config } = await this.verifyBridgeRequest(headers, rawBody, body);
    const payload = body && typeof body === 'object' ? body : {};
    this.assertConvozaOrgMatches(payload, config.convozaOrgId);

    const rawContactPhone =
      typeof payload.contactPhone === 'string' ? payload.contactPhone.trim() : '';
    const sdpOffer = typeof payload.sdpOffer === 'string' ? payload.sdpOffer.trim() : '';
    const metaCallId = typeof payload.metaCallId === 'string' ? payload.metaCallId.trim() : '';
    if (!rawContactPhone) {
      throw new BadRequestException('contactPhone is required');
    }
    if (!sdpOffer) {
      throw new BadRequestException('sdpOffer is required');
    }

    const requestedAgentId =
      typeof payload.agentId === 'string' && payload.agentId.trim()
        ? payload.agentId.trim()
        : undefined;
    const agent = await this.resolveActiveVoiceAgent(organizationId, requestedAgentId);

    const normalizedPhone = normalizeIndianPhoneE164(rawContactPhone);
    const contactName =
      typeof payload.contactName === 'string' && payload.contactName.trim()
        ? payload.contactName.trim().slice(0, 160)
        : undefined;
    const conversationId =
      typeof payload.conversationId === 'string' && payload.conversationId.trim()
        ? payload.conversationId.trim().slice(0, 160)
        : undefined;
    const conversationContext =
      typeof payload.conversationContext === 'string' && payload.conversationContext.trim()
        ? payload.conversationContext.trim().slice(0, 4000)
        : undefined;

    const sessionId = `wa-convoza-${crypto.randomUUID().slice(0, 12)}`;
    const startedAt = new Date();

    const callRecord = await this.prisma.callRecord.create({
      data: {
        organizationId,
        agentId: agent.id,
        agentName: agent.name,
        callerNumber: normalizedPhone,
        callerLabel: contactName ?? null,
        direction: 'inbound',
        channel: VoiceChannel.WHATSAPP as any,
        status: CallStatus.IN_PROGRESS as any,
        livekitRoomName: sessionId,
        sttProvider: agent.sttProvider ?? null,
        llmProvider: agent.llmProvider ?? null,
        ttsProvider: agent.ttsProvider ?? null,
        startedAt
      }
    });

    let sdpAnswer: string;
    if (this.isWhatsAppWebRTCMockMode()) {
      sdpAnswer = this.buildDeterministicMockSdp(sessionId, 'answer');
    } else {
      try {
        const veRes = await this.callVoiceEngineInternal<{ sessionId?: string; sdpAnswer: string }>(
          '/internal/whatsapp-webrtc/accept-offer',
          {
            sessionId,
            callRecordId: callRecord.id,
            organizationId,
            agentId: agent.id,
            callerNumber: normalizedPhone,
            contactName: contactName ?? null,
            conversationId: conversationId ?? null,
            sdpOffer,
            conversationContext: conversationContext ?? null
          }
        );
        sdpAnswer = veRes.sdpAnswer;
      } catch (err) {
        await this.prisma.callRecord
          .update?.({
            where: { id: callRecord.id },
            data: {
              status: CallStatus.FAILED as any,
              endedAt: new Date(),
              endedReason: 'WEBRTC_ACCEPT_FAILED'
            }
          })
          .catch(() => {});
        throw err;
      }
    }

    await this.prisma.auditLog
      ?.create({
        data: {
          action: 'CONVOZA_BRIDGE_WHATSAPP_INBOUND_ACCEPTED',
          entityType: 'CallRecord',
          entityId: callRecord.id,
          payload: {
            organizationId,
            convozaOrgId: config.convozaOrgId,
            conversationId: conversationId ?? null,
            metaCallId: metaCallId || null,
            sessionId,
            agentId: agent.id,
            channel: VoiceChannel.WHATSAPP
          }
        }
      })
      .catch(() => {});

    return {
      ok: true,
      callRecordId: callRecord.id,
      sessionId,
      sdpAnswer,
      agentId: agent.id,
      agentName: agent.name
    };
  }

  async handleWhatsAppCallTerminate(
    headers: Record<string, string | string[] | undefined>,
    rawBody: Buffer | string | undefined,
    body: Record<string, any>
  ) {
    const { organizationId, config } = await this.verifyBridgeRequest(headers, rawBody, body);
    const payload = body && typeof body === 'object' ? body : {};
    this.assertConvozaOrgMatches(payload, config.convozaOrgId);

    const sessionId = typeof payload.sessionId === 'string' ? payload.sessionId.trim() : '';
    if (!sessionId) {
      throw new BadRequestException('sessionId is required');
    }
    const reason =
      typeof payload.reason === 'string' && payload.reason.trim()
        ? payload.reason.trim().slice(0, 64).toUpperCase()
        : 'COMPLETED';

    if (!this.isWhatsAppWebRTCMockMode()) {
      await this.callVoiceEngineInternal('/internal/whatsapp-webrtc/terminate', {
        sessionId,
        reason
      }).catch((err) => {
        this.logger.warn(
          `Voice engine terminate warning for session ${sessionId}: ${err instanceof Error ? err.message : err}`
        );
      });
    }

    const existingCall = await this.prisma.callRecord.findFirst?.({
      where: { organizationId, livekitRoomName: sessionId }
    });
    if (existingCall) {
      const endedAt = new Date();
      const computedDuration =
        existingCall.durationSeconds && existingCall.durationSeconds > 0
          ? existingCall.durationSeconds
          : existingCall.startedAt
            ? Math.max(1, Math.round((endedAt.getTime() - new Date(existingCall.startedAt).getTime()) / 1000))
            : 0;
      await this.prisma.callRecord.update?.({
        where: { id: existingCall.id },
        data: {
          status: CallStatus.COMPLETED as any,
          endedAt,
          endedReason: reason,
          durationSeconds: computedDuration
        }
      });
    }

    return {
      ok: true,
      sessionId,
      status: 'COMPLETED' as const
    };
  }

  async pushWhatsAppTerminateToConvoza(
    organizationId: string,
    params: { sessionId: string; callRecordId?: string; reason?: string }
  ): Promise<{ pushed: boolean; status?: number; reason?: string }> {
    try {
      const cfg = await this.prisma.convozaBridgeConfig?.findUnique({
        where: { organizationId }
      });

      if (!cfg || !cfg.enabled || !cfg.encryptedBridgeSecret) {
        return { pushed: false, reason: 'bridge_disabled' };
      }

      const bridgeSecret = this.encryptionService.decrypt(cfg.encryptedBridgeSecret);
      const targetUrl = `${cfg.convozaBaseUrl.replace(/\/+$/, '')}/api/v1/webhooks/talknex`;
      await assertSafePublicUrl(targetUrl);

      const signed = this.signBridgePayload(cfg.convozaOrgId, bridgeSecret, {
        event: 'call.terminate_meta',
        convozaOrgId: cfg.convozaOrgId,
        talknexOrgId: organizationId,
        sessionId: params.sessionId,
        callRecordId: params.callRecordId,
        reason: params.reason || 'COMPLETED'
      });

      const res = await safeOutboundFetch(
        targetUrl,
        {
          method: 'POST',
          headers: signed.headers,
          body: signed.rawBody
        },
        { timeoutMs: 5000 }
      );

      if (!res.ok) {
        const text = await res.text().catch(() => '');
        this.logger.warn(
          `CONVOZA terminate_meta push failed (HTTP ${res.status}) for org ${organizationId} session ${params.sessionId}: ${text.slice(0, 200)}`
        );
        return { pushed: false, status: res.status };
      }

      return { pushed: true, status: res.status };
    } catch (err) {
      this.logger.warn(
        `CONVOZA terminate_meta push error for org ${organizationId} session ${params.sessionId}: ${err instanceof Error ? err.message : err}`
      );
      return { pushed: false, reason: err instanceof Error ? err.message : 'push_error' };
    }
  }

  async pushCallSummaryToConvoza(
    organizationId: string,
    payload: ConvozaCallSummaryPayload
  ): Promise<{ pushed: boolean; status?: number; reason?: string }> {
    try {
      const cfg = await this.prisma.convozaBridgeConfig?.findUnique({
        where: { organizationId }
      });

      if (!cfg || !cfg.enabled || !cfg.syncCallSummaries || !cfg.encryptedBridgeSecret) {
        return { pushed: false, reason: 'bridge_disabled' };
      }

      const bridgeSecret = this.encryptionService.decrypt(cfg.encryptedBridgeSecret);
      const targetUrl = `${cfg.convozaBaseUrl.replace(/\/+$/, '')}/api/v1/webhooks/talknex`;
      await assertSafePublicUrl(targetUrl);

      const signed = this.signBridgePayload(cfg.convozaOrgId, bridgeSecret, {
        event: 'call.completed',
        convozaOrgId: cfg.convozaOrgId,
        talknexOrgId: organizationId,
        ...payload
      });

      const res = await safeOutboundFetch(
        targetUrl,
        {
          method: 'POST',
          headers: signed.headers,
          body: signed.rawBody
        },
        { timeoutMs: 8000 }
      );

      if (!res.ok) {
        const text = await res.text().catch(() => '');
        this.logger.warn(
          `CONVOZA call summary push failed (HTTP ${res.status}) for org ${organizationId}: ${text.slice(0, 200)}`
        );
        return { pushed: false, status: res.status };
      }

      return { pushed: true, status: res.status };
    } catch (err) {
      this.logger.warn(
        `CONVOZA call summary push error for org ${organizationId}: ${err instanceof Error ? err.message : err}`
      );
      return { pushed: false, reason: err instanceof Error ? err.message : 'push_error' };
    }
  }

  async sendTemplateViaConvoza(
    organizationId: string,
    params: SendConvozaTemplateParams
  ): Promise<{ routedViaConvoza: boolean; sent?: boolean; wamid?: string }> {
    const cfg = await this.prisma.convozaBridgeConfig?.findUnique({
      where: { organizationId }
    });

    if (!cfg || !cfg.enabled || !cfg.routeBrochureViaConvoza || !cfg.encryptedBridgeSecret) {
      return { routedViaConvoza: false };
    }

    try {
      const bridgeSecret = this.encryptionService.decrypt(cfg.encryptedBridgeSecret);
      const targetUrl = `${cfg.convozaBaseUrl.replace(/\/+$/, '')}/api/v1/webhooks/talknex`;
      await assertSafePublicUrl(targetUrl);

      const signed = this.signBridgePayload(cfg.convozaOrgId, bridgeSecret, {
        event: 'tool.send_whatsapp',
        convozaOrgId: cfg.convozaOrgId,
        talknexOrgId: organizationId,
        phoneNumberId: cfg.defaultPhoneNumberId || undefined,
        contactPhone: params.contactPhone,
        contactName: params.contactName,
        templateName: params.templateName,
        bodyParams: params.bodyParams,
        ...(params.bodyText ? { bodyText: params.bodyText } : {}),
        ...(params.buttons ? { buttons: params.buttons } : {}),
        callRecordId: params.callRecordId
      });

      const res = await safeOutboundFetch(
        targetUrl,
        {
          method: 'POST',
          headers: signed.headers,
          body: signed.rawBody
        },
        { timeoutMs: 8000 }
      );

      const raw = await res.json().catch(() => null);
      const data = raw && typeof raw === 'object' && 'data' in raw ? (raw as any).data : raw;

      if (!res.ok) {
        this.logger.warn(
          `CONVOZA WhatsApp template route failed (HTTP ${res.status}) for org ${organizationId}`
        );
        return {
          routedViaConvoza: true,
          sent: false,
          wamid: ''
        };
      }

      return {
        routedViaConvoza: true,
        sent: Boolean(data?.sent),
        wamid: typeof data?.wamid === 'string' ? data.wamid : ''
      };
    } catch (err) {
      this.logger.warn(
        `CONVOZA WhatsApp template dispatch error for org ${organizationId}: ${err instanceof Error ? err.message : err}`
      );
      return {
        routedViaConvoza: true,
        sent: false,
        wamid: ''
      };
    }
  }

  async sendMediaViaConvoza(
    organizationId: string,
    params: SendConvozaMediaParams
  ): Promise<{ routedViaConvoza: boolean; sent?: boolean; wamid?: string }> {
    const cfg = await this.prisma.convozaBridgeConfig?.findUnique({
      where: { organizationId }
    });

    if (!cfg || !cfg.enabled || !cfg.routeBrochureViaConvoza || !cfg.encryptedBridgeSecret) {
      return { routedViaConvoza: false };
    }

    try {
      const bridgeSecret = this.encryptionService.decrypt(cfg.encryptedBridgeSecret);
      const targetUrl = `${cfg.convozaBaseUrl.replace(/\/+$/, '')}/api/v1/webhooks/talknex`;
      await assertSafePublicUrl(targetUrl);

      const signed = this.signBridgePayload(cfg.convozaOrgId, bridgeSecret, {
        event: 'tool.send_whatsapp',
        convozaOrgId: cfg.convozaOrgId,
        talknexOrgId: organizationId,
        phoneNumberId: cfg.defaultPhoneNumberId || undefined,
        contactPhone: params.contactPhone,
        contactName: params.contactName,
        mediaType: params.mediaType,
        mediaUrl: params.mediaUrl,
        caption: params.caption,
        filename: params.filename,
        assetKey: params.assetKey,
        callRecordId: params.callRecordId
      });

      const res = await safeOutboundFetch(
        targetUrl,
        {
          method: 'POST',
          headers: signed.headers,
          body: signed.rawBody
        },
        { timeoutMs: 8000 }
      );

      const raw = await res.json().catch(() => null);
      const data = raw && typeof raw === 'object' && 'data' in raw ? (raw as any).data : raw;

      if (!res.ok) {
        this.logger.warn(
          `CONVOZA WhatsApp media route failed (HTTP ${res.status}) for org ${organizationId}`
        );
        return {
          routedViaConvoza: true,
          sent: false,
          wamid: ''
        };
      }

      return {
        routedViaConvoza: true,
        sent: Boolean(data?.sent),
        wamid: typeof data?.wamid === 'string' ? data.wamid : ''
      };
    } catch (err) {
      this.logger.warn(
        `CONVOZA WhatsApp media dispatch error for org ${organizationId}: ${err instanceof Error ? err.message : err}`
      );
      return {
        routedViaConvoza: true,
        sent: false,
        wamid: ''
      };
    }
  }

  async initiateWhatsAppCallViaConvoza(
    organizationId: string,
    params: InitiateConvozaWhatsAppCallParams
  ): Promise<{ pushed: boolean; status?: number; reason?: string }> {
    try {
      const cfg = await this.prisma.convozaBridgeConfig?.findUnique({
        where: { organizationId }
      });

      if (!cfg || !cfg.enabled || !cfg.encryptedBridgeSecret) {
        return { pushed: false, reason: 'bridge_disabled' };
      }

      const bridgeSecret = this.encryptionService.decrypt(cfg.encryptedBridgeSecret);
      const targetUrl = `${cfg.convozaBaseUrl.replace(/\/+$/, '')}/api/v1/webhooks/talknex`;
      await assertSafePublicUrl(targetUrl);

      const signed = this.signBridgePayload(cfg.convozaOrgId, bridgeSecret, {
        event: 'call.initiate_whatsapp',
        convozaOrgId: cfg.convozaOrgId,
        talknexOrgId: organizationId,
        phoneNumberId: cfg.defaultPhoneNumberId || undefined,
        contactPhone: params.contactPhone,
        contactName: params.contactName,
        sessionId: params.sessionId,
        callRecordId: params.callRecordId,
        sdpOffer: params.sdpOffer,
        agentId: params.agentId,
        callNowRequestId: params.callNowRequestId
      });

      const res = await safeOutboundFetch(
        targetUrl,
        {
          method: 'POST',
          headers: signed.headers,
          body: signed.rawBody
        },
        { timeoutMs: 8000 }
      );

      if (!res.ok) {
        return { pushed: false, status: res.status, reason: `http_${res.status}` };
      }
      return { pushed: true, status: res.status };
    } catch (err) {
      this.logger.warn(
        `CONVOZA call.initiate_whatsapp error for org ${organizationId}: ${err instanceof Error ? err.message : err}`
      );
      return { pushed: false, reason: err instanceof Error ? err.message : 'push_error' };
    }
  }

  private async resolvePairedAgent(organizationId: string, requestedAgentId?: string) {
    if (requestedAgentId && typeof requestedAgentId === 'string' && requestedAgentId.trim()) {
      const exact = await this.prisma.voiceAgent.findFirst({
        where: { id: requestedAgentId.trim(), organizationId }
      });
      if (exact) return exact;
    }
    const fallback = await this.prisma.voiceAgent.findFirst({
      where: { organizationId, isActive: true },
      orderBy: { createdAt: 'asc' }
    });
    if (!fallback) {
      throw new NotFoundException('No active TalkNex AI Voice Agent found for this paired workspace.');
    }
    return fallback;
  }

  async handleAgentStudioGet(
    headers: Record<string, string | string[] | undefined>,
    rawBody: Buffer | undefined,
    payload: Record<string, any>
  ) {
    const { organizationId } = await this.verifyBridgeRequest(headers, rawBody, payload);
    const [allAgents, selectedAgent] = await Promise.all([
      this.prisma.voiceAgent.findMany({
        where: { organizationId },
        orderBy: { createdAt: 'asc' },
        select: {
          id: true,
          name: true,
          industry: true,
          languagePrimary: true,
          voiceId: true,
          isActive: true
        }
      }),
      this.resolvePairedAgent(organizationId, payload?.agentId)
    ]);

    const docs = await this.prisma.knowledgeDocument.findMany({
      where: {
        organizationId,
        OR: [{ agentId: selectedAgent.id }, { agentId: null }]
      },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        agentId: true,
        title: true,
        sourceType: true,
        status: true,
        chunkCount: true,
        createdAt: true
      }
    });

    return {
      ok: true,
      organizationId,
      defaults: DEFAULT_VOICE_AGENT_CONFIG,
      agents: allAgents,
      voiceOptions: [
        { id: 'priya', label: 'Priya — Young & Bright (Female)', gender: 'female' },
        { id: 'ritu', label: 'Ritu — Lively & Crisp (Female)', gender: 'female' },
        { id: 'suhani', label: 'Suhani — Soft & Gentle (Female)', gender: 'female' },
        { id: 'simran', label: 'Simran — Warm & Friendly (Female)', gender: 'female' },
        { id: 'shubh', label: 'Shubh — Warm Indian Male', gender: 'male' },
        { id: 'rohan', label: 'Rohan — Energetic Young Male', gender: 'male' },
        { id: 'kabir', label: 'Kabir — Calm Executive Male', gender: 'male' }
      ],
      agent: {
        id: selectedAgent.id,
        name: selectedAgent.name,
        industry: selectedAgent.industry,
        languagePrimary: selectedAgent.languagePrimary,
        voiceId: selectedAgent.voiceId,
        greetingMessage: selectedAgent.greetingMessage,
        systemPrompt: selectedAgent.systemPrompt,
        isActive: selectedAgent.isActive,
        voiceConfig: normalizeVoiceAgentConfig((selectedAgent as any).voiceConfig)
      },
      knowledgeDocuments: docs
    };
  }

  async handleAgentStudioUpdate(
    headers: Record<string, string | string[] | undefined>,
    rawBody: Buffer | undefined,
    payload: Record<string, any>
  ) {
    const { organizationId } = await this.verifyBridgeRequest(headers, rawBody, payload);
    const agent = await this.resolvePairedAgent(organizationId, payload?.agentId);

    const existingVoiceConfig = normalizeVoiceAgentConfig((agent as any).voiceConfig);
    const nextVoiceConfig =
      payload?.voiceConfig && typeof payload.voiceConfig === 'object'
        ? normalizeVoiceAgentConfig({
            ...existingVoiceConfig,
            ...payload.voiceConfig
          })
        : existingVoiceConfig;

    const updateData: Record<string, unknown> = {
      voiceConfig: nextVoiceConfig as any
    };
    if (typeof payload?.name === 'string' && payload.name.trim().length >= 2) {
      updateData.name = payload.name.trim().slice(0, 100);
    }
    if (typeof payload?.languagePrimary === 'string' && payload.languagePrimary.trim().length >= 2) {
      updateData.languagePrimary = payload.languagePrimary.trim().slice(0, 20);
    }
    if (typeof payload?.voiceId === 'string' && payload.voiceId.trim().length >= 1) {
      updateData.voiceId = payload.voiceId.trim().slice(0, 120);
    }
    if (typeof payload?.greetingMessage === 'string' && payload.greetingMessage.trim().length >= 5) {
      updateData.greetingMessage = payload.greetingMessage.trim().slice(0, 500);
    }
    if (typeof payload?.systemPrompt === 'string' && payload.systemPrompt.trim().length >= 20) {
      updateData.systemPrompt = payload.systemPrompt.trim().slice(0, 8000);
    }

    const updated = await this.prisma.voiceAgent.update({
      where: { id: agent.id },
      data: updateData
    });

    return {
      ok: true,
      agent: {
        id: updated.id,
        name: updated.name,
        industry: updated.industry,
        languagePrimary: updated.languagePrimary,
        voiceId: updated.voiceId,
        greetingMessage: updated.greetingMessage,
        systemPrompt: updated.systemPrompt,
        isActive: updated.isActive,
        voiceConfig: normalizeVoiceAgentConfig((updated as any).voiceConfig)
      }
    };
  }

  async handleAgentStudioAddKnowledge(
    headers: Record<string, string | string[] | undefined>,
    rawBody: Buffer | undefined,
    payload: Record<string, any>
  ) {
    const { organizationId } = await this.verifyBridgeRequest(headers, rawBody, payload);
    if (!this.knowledgeService) {
      throw new BadGatewayException('Knowledge indexing service is unavailable');
    }
    const agent = await this.resolvePairedAgent(organizationId, payload?.agentId);
    const title = typeof payload?.title === 'string' ? payload.title.trim() : '';
    const content = typeof payload?.content === 'string' ? payload.content.trim() : '';
    if (title.length < 2 || content.length < 10) {
      throw new BadRequestException('Provide a title (2+ chars) and training content (10+ chars).');
    }

    const doc = await this.knowledgeService.ingestTextOrFaq(organizationId, {
      agentId: agent.id,
      title: title.slice(0, 140),
      sourceType: payload?.sourceType === 'FAQ' ? ('FAQ' as any) : ('TEXT' as any),
      content: content.slice(0, 25000)
    });

    return {
      ok: true,
      document: doc
    };
  }

  async handleAgentStudioDeleteKnowledge(
    headers: Record<string, string | string[] | undefined>,
    rawBody: Buffer | undefined,
    payload: Record<string, any>
  ) {
    const { organizationId } = await this.verifyBridgeRequest(headers, rawBody, payload);
    if (!this.knowledgeService) {
      throw new BadGatewayException('Knowledge indexing service is unavailable');
    }
    const documentId = typeof payload?.documentId === 'string' ? payload.documentId.trim() : '';
    if (!documentId) {
      throw new BadRequestException('documentId is required');
    }
    await this.knowledgeService.deleteDocument(organizationId, documentId);
    return {
      ok: true,
      deleted: true,
      documentId
    };
  }

  async handleChatReply(
    headers: Record<string, string | string[] | undefined>,
    rawBody: Buffer | string | undefined,
    payload: Record<string, any>
  ) {
    const { organizationId, config } = await this.verifyBridgeRequest(headers, rawBody, payload);
    this.assertConvozaOrgMatches(payload, config.convozaOrgId);

    if (!this.chatBrainService) {
      throw new BadGatewayException('Unified AI chat brain service is unavailable');
    }

    const message = typeof payload?.message === 'string' ? payload.message.trim() : '';
    if (!message) {
      throw new BadRequestException('message is required');
    }

    const history = Array.isArray(payload?.history)
      ? payload.history
          .slice(-8)
          .filter((item: any) => item && typeof item.content === 'string')
          .map((item: any) => ({
            role: (item.role === 'assistant' ? 'assistant' : 'user') as 'user' | 'assistant',
            content: String(item.content).slice(0, 1000)
          }))
      : [];

    const result = await this.chatBrainService.generateUnifiedChatReply(organizationId, {
      message: message.slice(0, 2000),
      agentId: typeof payload?.agentId === 'string' ? payload.agentId.trim() : undefined,
      conversationId:
        typeof payload?.conversationId === 'string' ? payload.conversationId.trim() : undefined,
      contactPhone:
        typeof payload?.contactPhone === 'string' ? payload.contactPhone.trim() : undefined,
      contactName:
        typeof payload?.contactName === 'string' ? payload.contactName.trim() : undefined,
      history,
      handoffKeywords: Array.isArray(payload?.handoffKeywords)
        ? payload.handoffKeywords.map((k: unknown) => String(k || '').trim()).filter(Boolean)
        : undefined,
      handoffMessage:
        typeof payload?.handoffMessage === 'string' ? payload.handoffMessage.trim() : undefined
    });

    return {
      ok: true,
      ...result
    };
  }

  async handleAgentStudioListTools(
    headers: Record<string, string | string[] | undefined>,
    rawBody: Buffer | string | undefined,
    payload: Record<string, any>
  ) {
    const { organizationId } = await this.verifyBridgeRequest(headers, rawBody, payload);
    if (!this.agentToolsService) {
      throw new BadGatewayException('Live lookup tools service is unavailable');
    }
    const agentId = typeof payload?.agentId === 'string' ? payload.agentId.trim() : undefined;
    const tools = await this.agentToolsService.listTools(organizationId, agentId);
    return { ok: true, tools };
  }

  async handleAgentStudioCreateTool(
    headers: Record<string, string | string[] | undefined>,
    rawBody: Buffer | string | undefined,
    payload: Record<string, any>
  ) {
    const { organizationId } = await this.verifyBridgeRequest(headers, rawBody, payload);
    if (!this.agentToolsService) {
      throw new BadGatewayException('Live lookup tools service is unavailable');
    }
    const tool = await this.agentToolsService.createTool(organizationId, {
      agentId: payload?.agentId ?? null,
      name: payload?.name,
      displayName: payload?.displayName,
      description: payload?.description,
      presetType: payload?.presetType,
      storeDomain: payload?.storeDomain,
      httpMethod: payload?.httpMethod,
      endpointUrl: payload?.endpointUrl,
      authType: payload?.authType,
      authHeaderName: payload?.authHeaderName,
      authSecret: payload?.authSecret,
      parametersSchema: payload?.parametersSchema,
      responseFields: payload?.responseFields,
      requireVerifiedPhone: payload?.requireVerifiedPhone,
      timeoutMs: payload?.timeoutMs,
      isActive: payload?.isActive
    });
    return { ok: true, tool };
  }

  async handleAgentStudioUpdateTool(
    headers: Record<string, string | string[] | undefined>,
    rawBody: Buffer | string | undefined,
    payload: Record<string, any>
  ) {
    const { organizationId } = await this.verifyBridgeRequest(headers, rawBody, payload);
    if (!this.agentToolsService) {
      throw new BadGatewayException('Live lookup tools service is unavailable');
    }
    const toolId = typeof payload?.toolId === 'string' ? payload.toolId.trim() : '';
    if (!toolId) {
      throw new BadRequestException('toolId is required');
    }
    const tool = await this.agentToolsService.updateTool(organizationId, toolId, {
      agentId: payload?.agentId,
      displayName: payload?.displayName,
      description: payload?.description,
      httpMethod: payload?.httpMethod,
      endpointUrl: payload?.endpointUrl,
      authType: payload?.authType,
      authHeaderName: payload?.authHeaderName,
      authSecret: payload?.authSecret,
      parametersSchema: payload?.parametersSchema,
      responseFields: payload?.responseFields,
      requireVerifiedPhone: payload?.requireVerifiedPhone,
      timeoutMs: payload?.timeoutMs,
      isActive: payload?.isActive
    });
    return { ok: true, tool };
  }

  async handleAgentStudioDeleteTool(
    headers: Record<string, string | string[] | undefined>,
    rawBody: Buffer | string | undefined,
    payload: Record<string, any>
  ) {
    const { organizationId } = await this.verifyBridgeRequest(headers, rawBody, payload);
    if (!this.agentToolsService) {
      throw new BadGatewayException('Live lookup tools service is unavailable');
    }
    const toolId = typeof payload?.toolId === 'string' ? payload.toolId.trim() : '';
    if (!toolId) {
      throw new BadRequestException('toolId is required');
    }
    const res = await this.agentToolsService.deleteTool(organizationId, toolId);
    return { ok: true, ...res };
  }

  async handleAgentStudioTestTool(
    headers: Record<string, string | string[] | undefined>,
    rawBody: Buffer | string | undefined,
    payload: Record<string, any>
  ) {
    const { organizationId } = await this.verifyBridgeRequest(headers, rawBody, payload);
    if (!this.agentToolsService) {
      throw new BadGatewayException('Live lookup tools service is unavailable');
    }
    const toolId = typeof payload?.toolId === 'string' ? payload.toolId.trim() : '';
    if (!toolId) {
      throw new BadRequestException('toolId is required');
    }
    const result = await this.agentToolsService.testTool(organizationId, toolId, {
      arguments: payload?.arguments && typeof payload.arguments === 'object' ? payload.arguments : {},
      callerPhone: typeof payload?.callerPhone === 'string' ? payload.callerPhone : ''
    });
    return { ok: true, result };
  }

  private getEcosystemProvisionKey(): string {
    return (
      this.configService.get<string>('ESS_ECOSYSTEM_PROVISION_KEY') ||
      process.env.ESS_ECOSYSTEM_PROVISION_KEY ||
      ''
    ).trim();
  }

  private async verifyEcosystemProvisionRequest(
    headers: Record<string, string | string[] | undefined>,
    rawBody: Buffer | string | undefined,
    parsedBody?: unknown
  ): Promise<void> {
    const provisionKey = this.getEcosystemProvisionKey();
    if (!provisionKey || provisionKey.length < 32) {
      throw new ServiceUnavailableException(
        'Automatic TalkNex workspace provisioning is not configured on this server yet.'
      );
    }

    const timestamp = this.extractHeader(headers, 'x-ess-provision-timestamp');
    const nonce = this.extractHeader(headers, 'x-ess-provision-nonce');
    const signature = this.extractHeader(headers, 'x-ess-provision-signature');

    if (!timestamp || !nonce || !signature) {
      throw new UnauthorizedException('Missing required ecosystem provisioning headers');
    }

    if (!/^\d+$/.test(timestamp)) {
      throw new UnauthorizedException('Invalid provisioning timestamp format');
    }
    const tsMs = Number(timestamp);
    if (!Number.isFinite(tsMs) || Math.abs(Date.now() - tsMs) > BRIDGE_MAX_CLOCK_SKEW_MS) {
      throw new UnauthorizedException('Expired or out-of-window provisioning timestamp');
    }

    if (nonce.length === 0 || nonce.length > 128) {
      throw new UnauthorizedException('Invalid provisioning nonce');
    }

    if (!signature.startsWith('sha256=')) {
      throw new UnauthorizedException('Malformed provisioning signature header');
    }

    const rawText =
      typeof rawBody === 'string'
        ? rawBody
        : Buffer.isBuffer(rawBody)
          ? rawBody.toString('utf8')
          : JSON.stringify(parsedBody ?? {});

    const expectedHex = crypto
      .createHmac('sha256', provisionKey)
      .update(`${timestamp}.${nonce}.${rawText}`)
      .digest('hex');

    if (!this.timingSafeEquals(`sha256=${expectedHex}`, signature)) {
      throw new UnauthorizedException('Invalid ecosystem provisioning signature');
    }

    await this.claimNonceOrReject('ecosystem-provision', nonce);
  }

  /**
   * Idempotently provisions an isolated TalkNex Organization + default AI Assistant + paired
   * ConvozaBridgeConfig for a CONVOZA workspace in 1 click without manual Org ID / key copying.
   */
  async handleAutoProvision(
    headers: Record<string, string | string[] | undefined>,
    rawBody: Buffer | string | undefined,
    payload: Record<string, any>
  ) {
    await this.verifyEcosystemProvisionRequest(headers, rawBody, payload);

    const convozaOrgId = typeof payload?.convozaOrgId === 'string' ? payload.convozaOrgId.trim() : '';
    const orgNameRaw = typeof payload?.orgName === 'string' ? payload.orgName.trim() : '';
    const ownerEmailRaw = typeof payload?.ownerEmail === 'string' ? payload.ownerEmail.trim() : '';
    const bridgeSecret = typeof payload?.bridgeSecret === 'string' ? payload.bridgeSecret.trim() : '';
    const convozaBaseUrlRaw =
      typeof payload?.convozaBaseUrl === 'string' && payload.convozaBaseUrl.trim()
        ? payload.convozaBaseUrl.trim().replace(/\/+$/, '')
        : DEFAULT_CONVOZA_BASE_URL;

    if (!convozaOrgId || convozaOrgId.length > 128) {
      throw new BadRequestException('Valid convozaOrgId is required');
    }
    if (!bridgeSecret || bridgeSecret.length < 32 || bridgeSecret.length > 256) {
      throw new BadRequestException('bridgeSecret must be between 32 and 256 characters');
    }

    await assertSafePublicUrl(convozaBaseUrlRaw);

    const cleanOrgName = (orgNameRaw || 'My Business').slice(0, 100);
    const cleanEmail =
      ownerEmailRaw && ownerEmailRaw.includes('@') && ownerEmailRaw.length <= 180
        ? ownerEmailRaw
        : `workspace-${convozaOrgId.slice(0, 8).toLowerCase()}@convoza.local`;
    const encryptedBridgeSecret = this.encryptionService.encrypt(bridgeSecret);
    const now = new Date();

    const buildDefaultAgentInput = (organizationId: string) => ({
      organizationId,
      name: `${cleanOrgName} AI Assistant`,
      industry: 'WhatsApp Business',
      languagePrimary: 'hi-IN',
      supportedLanguages: ['hi-IN', 'en-IN', 'gu-IN'],
      systemPrompt: [
        `You are the official AI Assistant for ${cleanOrgName}, helping customers over WhatsApp Chat and Voice Calls.`,
        'Respond warmly, concisely, and naturally in the exact language the customer uses (English, Hindi, Hinglish, or Gujarati).',
        'Answer strictly from the verified business training documents and live order tools provided.',
        'If you do not have a verified detail (such as custom pricing or refund approval), politely offer to connect a human team member rather than guessing.'
      ].join(' '),
      greetingMessage: `Namaste! Welcome to ${cleanOrgName}. Main aapki AI assistant bol rahi hoon — bataiye main aapki kya madad kar sakti hoon?`,
      sttProvider: 'groq_whisper',
      llmProvider: 'groq',
      ttsProvider: 'edge_neural',
      voiceId: 'priya',
      voiceConfig: DEFAULT_VOICE_AGENT_CONFIG as any,
      isActive: true
    });

    // Idempotent path: reuse existing paired TalkNex workspace for this convozaOrgId
    const existingBridge = await this.prisma.convozaBridgeConfig.findFirst({
      where: { convozaOrgId }
    });

    if (existingBridge) {
      await this.prisma.convozaBridgeConfig.update({
        where: { id: existingBridge.id },
        data: {
          enabled: true,
          convozaBaseUrl: convozaBaseUrlRaw,
          encryptedBridgeSecret,
          lastVerifiedAt: now
        }
      });

      let activeAgent = await this.prisma.voiceAgent.findFirst({
        where: { organizationId: existingBridge.organizationId, isActive: true },
        orderBy: { createdAt: 'asc' }
      });

      if (!activeAgent) {
        activeAgent = await this.prisma.voiceAgent.create({
          data: buildDefaultAgentInput(existingBridge.organizationId)
        });
      }

      this.logger.log(
        `Auto-provision reused TalkNex org ${existingBridge.organizationId} for CONVOZA org ${convozaOrgId}`
      );

      return {
        ok: true,
        provisioned: false,
        reused: true,
        talknexOrgId: existingBridge.organizationId,
        defaultAgentId: activeAgent.id,
        defaultAgentName: activeAgent.name
      };
    }

    // Fresh isolated TalkNex Organization + default AI Assistant + paired bridge
    const slugBase = cleanOrgName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 32) || 'workspace';
    const shortHash = crypto.createHash('sha256').update(convozaOrgId).digest('hex').slice(0, 10);
    const slug = `convoza-${slugBase}-${shortHash}`;

    const created = await this.prisma.$transaction(async (tx) => {
      const org = await tx.organization.create({
        data: {
          name: cleanOrgName,
          slug,
          businessEmail: cleanEmail,
          industry: 'WhatsApp Business',
          status: 'ACTIVE'
        }
      });

      const agent = await tx.voiceAgent.create({
        data: buildDefaultAgentInput(org.id)
      });

      await tx.convozaBridgeConfig.create({
        data: {
          organizationId: org.id,
          enabled: true,
          convozaBaseUrl: convozaBaseUrlRaw,
          convozaOrgId,
          encryptedBridgeSecret,
          syncCallSummaries: true,
          routeBrochureViaConvoza: true,
          lastVerifiedAt: now
        }
      });

      return { org, agent };
    });

    this.logger.log(
      `Auto-provision created TalkNex org ${created.org.id} + assistant ${created.agent.id} for CONVOZA org ${convozaOrgId}`
    );

    return {
      ok: true,
      provisioned: true,
      reused: false,
      talknexOrgId: created.org.id,
      defaultAgentId: created.agent.id,
      defaultAgentName: created.agent.name
    };
  }
}
