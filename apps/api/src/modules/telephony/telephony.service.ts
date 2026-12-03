import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AccessToken, SipClient } from 'livekit-server-sdk';
import { SIPTransport } from '@livekit/protocol';
import { Subject, Observable } from 'rxjs';
import * as crypto from 'node:crypto';
import { PrismaService } from '../../infrastructure/database/prisma.service';
import { CacheService } from '../../infrastructure/cache/cache.service';
import { VoiceChannel } from '@talknex/shared';
import { SipPoolSelection, SipPoolService } from './sip-pool.service';

export interface InboxTransferAlert {
  id: string;
  callRecordId: string;
  organizationId: string;
  roomName: string;
  channel: VoiceChannel | string;
  callerNumber: string;
  agentName: string;
  summary: string;
  reason: string;
  status: 'RINGING' | 'ACCEPTED' | 'COMPLETED';
  createdAt: string;
  acceptedAt?: string;
  acceptedBy?: string;
}

@Injectable()
export class TelephonyService {
  private readonly logger = new Logger(TelephonyService.name);
  private readonly inboxSubject = new Subject<InboxTransferAlert>();
  private readonly inMemoryTransfers = new Map<string, InboxTransferAlert[]>();

  constructor(
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService,
    private readonly cacheService: CacheService,
    private readonly sipPoolService: SipPoolService
  ) {}

  isSandboxMode(): boolean {
    return this.configService.get<string>('VOICE_SANDBOX_MODE', 'true') === 'true';
  }

  private getLiveKitHttpUrl(): string {
    const wsUrl = this.configService.get<string>('LIVEKIT_URL', 'ws://localhost:7880');
    return wsUrl.replace(/^ws:\/\//i, 'http://').replace(/^wss:\/\//i, 'https://');
  }

  private getLiveKitKeys(): { apiKey: string; apiSecret: string } | null {
    const apiKey = this.configService.get<string>('LIVEKIT_API_KEY')?.trim();
    const apiSecret = this.configService.get<string>('LIVEKIT_API_SECRET')?.trim();
    if (!apiKey || !apiSecret || apiSecret.startsWith('change_me')) {
      return null;
    }
    return { apiKey, apiSecret };
  }

  private createSipClient(): SipClient | null {
    const keys = this.getLiveKitKeys();
    if (!keys || this.isSandboxMode()) {
      return null;
    }
    return new SipClient(this.getLiveKitHttpUrl(), keys.apiKey, keys.apiSecret);
  }

  async createLiveKitRoomToken(params: {
    roomName: string;
    identity: string;
    name: string;
    ttlSeconds: number;
    metadata?: Record<string, unknown>;
  }): Promise<{
    token: string | null;
    livekitUrl: string | null;
    sandboxMode: boolean;
  }> {
    const keys = this.getLiveKitKeys();
    if (!keys || this.isSandboxMode()) {
      return {
        token: null,
        livekitUrl: null,
        sandboxMode: true
      };
    }

    const token = new AccessToken(keys.apiKey, keys.apiSecret, {
      identity: params.identity,
      name: params.name,
      ttl: params.ttlSeconds,
      metadata: params.metadata ? JSON.stringify(params.metadata) : undefined
    });
    token.addGrant({
      roomJoin: true,
      room: params.roomName,
      canPublish: true,
      canSubscribe: true,
      canPublishData: true
    });

    const jwt = await token.toJwt();
    const publicUrl = this.configService.get<string>(
      'LIVEKIT_PUBLIC_URL',
      this.configService.get<string>('LIVEKIT_URL', 'ws://localhost:7880')
    );

    return {
      token: jwt,
      livekitUrl: publicUrl,
      sandboxMode: false
    };
  }

  async ensureOutboundTrunk(pool: SipPoolSelection['pool']): Promise<string> {
    if (pool.livekitTrunkId && !pool.livekitTrunkId.startsWith('lk_trunk_tata_sandbox')) {
      return pool.livekitTrunkId;
    }

    const sipClient = this.createSipClient();
    if (!sipClient) {
      return pool.livekitTrunkId || `lk_sandbox_outbound_${pool.id}`;
    }

    const trunk = await sipClient.createSipOutboundTrunk(
      pool.name,
      `${pool.sipHost}:${pool.sipPort}`,
      pool.phoneNumbers,
      {
        transport: SIPTransport.SIP_TRANSPORT_UDP,
        destinationCountry: 'IN',
        authUsername: this.configService.get<string>('TATA_SIP_TRUNK_USERNAME') || undefined,
        authPassword: this.configService.get<string>('TATA_SIP_TRUNK_PASSWORD') || undefined
      }
    );

    if (pool.id !== 'default-tata-pool') {
      await this.prisma.sipTrunkPool
        .update({
          where: { id: pool.id },
          data: { livekitTrunkId: trunk.sipTrunkId }
        })
        .catch(() => {});
    }

    return trunk.sipTrunkId;
  }

  async ensureInboundTrunkAndDispatch(params: {
    pool: SipPoolSelection['pool'];
    organizationId: string;
    agentId: string;
  }): Promise<{ inboundTrunkId: string; dispatchRuleId: string }> {
    const sipClient = this.createSipClient();
    if (!sipClient) {
      return {
        inboundTrunkId: `lk_sandbox_inbound_${params.pool.id}`,
        dispatchRuleId: `lk_sandbox_dispatch_${params.agentId}`
      };
    }

    const inbound = await sipClient.createSipInboundTrunk(
      `${params.pool.name}-inbound`,
      params.pool.phoneNumbers,
      { krispEnabled: true }
    );

    const dispatch = await sipClient.createSipDispatchRule(
      { type: 'individual', roomPrefix: 'sip-in-' },
      {
        name: `dispatch-${params.organizationId}`,
        trunkIds: [inbound.sipTrunkId],
        metadata: JSON.stringify({
          organizationId: params.organizationId,
          agentId: params.agentId,
          channel: VoiceChannel.PSTN_SIP
        })
      }
    );

    return {
      inboundTrunkId: inbound.sipTrunkId,
      dispatchRuleId: dispatch.sipDispatchRuleId
    };
  }

  async dialOutboundSipParticipant(params: {
    organizationId: string;
    callRecordId: string;
    roomName: string;
    toNumber: string;
    agentId: string;
    campaignId?: string;
    campaignLeadId?: string;
  }): Promise<{
    sandbox: boolean;
    sipCallId: string;
    poolId: string;
    trunkId: string;
    fromNumber: string;
  }> {
    const selection = await this.sipPoolService.acquireChannelForOrganization(
      params.organizationId,
      params.callRecordId
    );
    if (!selection) {
      throw new BadRequestException('All SIP trunk channels are currently busy');
    }

    this.sipPoolService.startLeaseHeartbeat(selection.pool.id, params.callRecordId);

    const trunkId = await this.ensureOutboundTrunk(selection.pool);
    const fromNumber = selection.pool.phoneNumbers[0] || '+911408800101';
    const sipClient = this.createSipClient();

    if (!sipClient) {
      return {
        sandbox: true,
        sipCallId: `sip_sandbox_${crypto.randomUUID().slice(0, 12)}`,
        poolId: selection.pool.id,
        trunkId,
        fromNumber
      };
    }

    try {
      const participant = await sipClient.createSipParticipant(
        trunkId,
        params.toNumber,
        params.roomName,
        {
          fromNumber,
          participantIdentity: `sip-${params.callRecordId}`,
          participantName: params.toNumber,
          playDialtone: true,
          krispEnabled: true,
          ringingTimeout: 25,
          maxCallDuration: 600,
          participantMetadata: JSON.stringify({
            organizationId: params.organizationId,
            agentId: params.agentId,
            campaignId: params.campaignId,
            campaignLeadId: params.campaignLeadId,
            callRecordId: params.callRecordId,
            channel: VoiceChannel.PSTN_SIP
          })
        }
      );

      return {
        sandbox: false,
        sipCallId: participant.sipCallId,
        poolId: selection.pool.id,
        trunkId,
        fromNumber
      };
    } catch (err) {
      await this.sipPoolService.releaseLease(selection.pool.id, params.callRecordId);
      throw err;
    }
  }

  /**
   * Dual-channel human transfer enforcement:
   * - PSTN_SIP: executes LiveKit TransferSIPParticipant (Tata SIP REFER) to targetPhone.
   * - WHATSAPP / WEB_WEBRTC: NEVER bridges onto PSTN; pushes real-time WebRTC transfer alert to /app/inbox.
   */
  async transferHumanCall(params: {
    callRecordId: string;
    organizationId: string;
    roomName: string;
    channel: VoiceChannel | string;
    participantIdentity?: string;
    targetPhone?: string;
    sipHost?: string;
    reason?: string;
    callerNumber?: string;
    agentName?: string;
    sipReferExecuted?: boolean;
  }): Promise<{
    channel: string;
    transferMode: 'SIP_REFER' | 'WEBRTC_INBOX';
    status: string;
    transferUri?: string;
    inboxUrl?: string;
    alertId?: string;
    sipReferExecuted?: boolean;
    sandbox: boolean;
  }> {
    if (params.channel === VoiceChannel.PSTN_SIP) {
      const target = (params.targetPhone || '').trim();
      if (!target) {
        throw new BadRequestException('Transfer phone number is required for PSTN SIP REFER');
      }
      const sipHost =
        params.sipHost ||
        this.configService.get<string>('TATA_SIP_HOST', 'sip.tatatelebusiness.com');
      const transferUri =
        target.startsWith('sip:') || target.startsWith('tel:')
          ? target
          : target.startsWith('+')
            ? `tel:${target}`
            : `sip:${target}@${sipHost}`;

      const sipClient = this.createSipClient();
      const shouldExecuteSipRefer = !params.sipReferExecuted;
      if (sipClient && shouldExecuteSipRefer) {
        await sipClient.transferSipParticipant(
          params.roomName,
          params.participantIdentity || 'sip-caller',
          transferUri,
          { playDialtone: true, ringingTimeout: 30 }
        );
      }

      await this.prisma.auditLog.create({
        data: {
          action: 'PSTN_SIP_REFER_TRANSFER',
          entityType: 'CallRecord',
          entityId: params.callRecordId,
          payload: {
            organizationId: params.organizationId,
            roomName: params.roomName,
            transferUri,
            sipReferExecuted: Boolean(params.sipReferExecuted || sipClient),
            reason: params.reason || 'Caller requested human advisor'
          }
        }
      });

      return {
        channel: VoiceChannel.PSTN_SIP,
        transferMode: 'SIP_REFER',
        status: 'TRANSFERRED',
        transferUri,
        sipReferExecuted: Boolean(params.sipReferExecuted || sipClient),
        sandbox: !sipClient
      };
    }

    // WHATSAPP or WEB_WEBRTC: Meta policy forbids PSTN bridging — route to /app/inbox WebRTC!
    const reasonText = params.reason || 'Caller requested human advisor';
    const alert: InboxTransferAlert = {
      id: crypto.randomUUID(),
      callRecordId: params.callRecordId,
      organizationId: params.organizationId,
      roomName: params.roomName,
      channel: params.channel,
      callerNumber: params.callerNumber || 'WhatsApp Caller',
      agentName: params.agentName || 'TalkNex AI Agent',
      summary: reasonText,
      reason: reasonText,
      status: 'RINGING',
      createdAt: new Date().toISOString()
    };

    const existing = await this.getInboxTransfers(params.organizationId);
    const updated = [
      alert,
      ...existing.filter((item) => item.callRecordId !== params.callRecordId)
    ].slice(0, 50);

    await this.saveInboxTransfers(params.organizationId, updated);
    this.inboxSubject.next(alert);

    return {
      channel: String(params.channel),
      transferMode: 'WEBRTC_INBOX',
      status: 'RINGING_INBOX',
      inboxUrl: '/app/inbox',
      alertId: alert.id,
      sandbox: this.isSandboxMode() || !this.getLiveKitKeys()
    };
  }

  private inboxCacheKey(organizationId: string): string {
    return `inbox:transfers:${organizationId}`;
  }

  private async saveInboxTransfers(
    organizationId: string,
    list: InboxTransferAlert[]
  ): Promise<void> {
    this.inMemoryTransfers.set(organizationId, list);
    await this.cacheService.set(this.inboxCacheKey(organizationId), list, 3600);
  }

  async getInboxTransfers(organizationId: string): Promise<InboxTransferAlert[]> {
    const cached = await this.cacheService.get<InboxTransferAlert[]>(
      this.inboxCacheKey(organizationId)
    );
    if (Array.isArray(cached)) {
      return cached;
    }
    return this.inMemoryTransfers.get(organizationId) ?? [];
  }

  getInboxStream(): Observable<InboxTransferAlert> {
    return this.inboxSubject.asObservable();
  }

  async acceptInboxTransfer(
    organizationId: string,
    callId: string,
    advisorName: string,
    advisorId: string
  ) {
    const list = await this.getInboxTransfers(organizationId);
    const target = list.find((a) => a.callRecordId === callId || a.id === callId);
    const callRecord =
      target
        ? null
        : await this.prisma.callRecord.findFirst({
            where: { id: callId, organizationId }
          });

    const roomName = target?.roomName || callRecord?.livekitRoomName;
    if (!roomName) {
      throw new BadRequestException('No active WebRTC transfer found for this call');
    }

    const updatedList = list.map((item) =>
      item.callRecordId === callId || item.id === callId
        ? {
            ...item,
            status: 'ACCEPTED' as const,
            acceptedAt: new Date().toISOString(),
            acceptedBy: advisorName
          }
        : item
    );
    await this.saveInboxTransfers(organizationId, updatedList);

    const tokenData = await this.createLiveKitRoomToken({
      roomName,
      identity: `advisor-${advisorId}`,
      name: advisorName,
      ttlSeconds: 1800,
      metadata: {
        role: 'human_advisor',
        organizationId,
        callRecordId: callId
      }
    });

    return {
      callId,
      roomName,
      transferMode: 'WEBRTC_INBOX' as const,
      ...tokenData
    };
  }
}
