import * as crypto from 'node:crypto';
import { BadRequestException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CallStatus, VoiceChannel } from '@talknex/shared';
import { EncryptionService } from '../../infrastructure/crypto/encryption.service';
import { CacheService } from '../../infrastructure/cache/cache.service';
import { ConvozaBridgeService } from './convoza-bridge.service';

describe('ConvozaBridgeService', () => {
  const TEST_ENC_KEY =
    '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
  const ORG_ID = 'org-talknex-alpha';
  const CONVOZA_ORG_ID = 'org-convoza-alpha';
  const BRIDGE_SECRET = 'a'.repeat(64);

  let service: ConvozaBridgeService;
  let encryptionService: EncryptionService;
  let cacheService: CacheService;
  let mockPrisma: any;
  let mockTelephony: any;
  let storedConfig: any;
  let createdCalls: any[];
  let sipTrunkPools: any[];

  function makeSignedRequest(
    bodyObj: Record<string, unknown>,
    opts: {
      orgId?: string;
      secret?: string;
      timestamp?: string;
      nonce?: string;
      rawBodyOverride?: string;
    } = {}
  ) {
    const rawBody = JSON.stringify(bodyObj);
    const timestamp = opts.timestamp ?? String(Date.now());
    const nonce = opts.nonce ?? crypto.randomBytes(16).toString('hex');
    const secret = opts.secret ?? BRIDGE_SECRET;
    const sigHex = crypto
      .createHmac('sha256', secret)
      .update(`${timestamp}.${nonce}.${rawBody}`)
      .digest('hex');

    return {
      headers: {
        'content-type': 'application/json',
        'x-ess-bridge-org': opts.orgId ?? ORG_ID,
        'x-ess-timestamp': timestamp,
        'x-ess-nonce': nonce,
        'x-ess-bridge-signature': `sha256=${sigHex}`
      },
      rawBody: Buffer.from(opts.rawBodyOverride ?? rawBody, 'utf8'),
      body: bodyObj
    };
  }

  beforeEach(() => {
    const configService = new ConfigService({
      NODE_ENV: 'test',
      ENCRYPTION_KEY: TEST_ENC_KEY,
      VOICE_SANDBOX_MODE: 'true'
    });
    encryptionService = new EncryptionService(configService);
    cacheService = new CacheService(configService);
    createdCalls = [];
    sipTrunkPools = [
      {
        id: 'pool-tata-demo',
        name: 'Tata Tele 30-Ch Mumbai (Demo)',
        providerType: 'TATATELE',
        livekitTrunkId: null,
        sipHost: 'sip.tatatelebusiness.com',
        sipPort: 5060,
        isActive: true,
        organizationId: null
      },
      {
        id: 'pool-airtel-demo',
        name: 'Airtel 30-Ch Failover Delhi (Demo)',
        providerType: 'AIRTEL',
        livekitTrunkId: 'lk_trunk_tata_sandbox_1',
        sipHost: 'sip.airtelbusiness.in',
        sipPort: 5060,
        isActive: true,
        organizationId: null
      }
    ];

    storedConfig = {
      id: 'cfg-bridge-1',
      organizationId: ORG_ID,
      enabled: true,
      convozaBaseUrl: 'https://convoza.emperorsmartsolutions.com',
      convozaOrgId: CONVOZA_ORG_ID,
      encryptedBridgeSecret: encryptionService.encrypt(BRIDGE_SECRET),
      defaultPhoneNumberId: 'wa_phone_123',
      syncCallSummaries: true,
      routeBrochureViaConvoza: true,
      lastVerifiedAt: null,
      createdAt: new Date(),
      updatedAt: new Date()
    };

    const activeAgents = [
      {
        id: 'agent-riya-1',
        organizationId: ORG_ID,
        name: 'Riya Sales Advisor',
        languagePrimary: 'hi-IN',
        ttsProvider: 'sarvam_bulbul',
        sttProvider: 'sarvam',
        llmProvider: 'groq',
        voiceId: 'priya',
        isActive: true
      }
    ];

    mockPrisma = {
      convozaBridgeConfig: {
        findUnique: jest.fn(async ({ where }: any) =>
          where.organizationId === storedConfig?.organizationId ? storedConfig : null
        ),
        update: jest.fn(async ({ where, data }: any) => {
          if (where.organizationId === storedConfig?.organizationId) {
            storedConfig = { ...storedConfig, ...data };
            return storedConfig;
          }
          throw new Error('Not found');
        }),
        upsert: jest.fn(async ({ create, update }: any) => {
          storedConfig = storedConfig
            ? { ...storedConfig, ...update, updatedAt: new Date() }
            : { id: 'cfg-new-1', ...create, createdAt: new Date(), updatedAt: new Date() };
          return storedConfig;
        })
      },
      organization: {
        findUnique: jest.fn(async ({ where }: any) =>
          where.id === ORG_ID ? { id: ORG_ID, name: 'Emperor Smart Solutions' } : null
        )
      },
      voiceAgent: {
        findMany: jest.fn(async () => activeAgents),
        findFirst: jest.fn(async ({ where }: any) => {
          if (where.id) {
            return activeAgents.find((a) => a.id === where.id && a.organizationId === where.organizationId) ?? null;
          }
          return activeAgents.find((a) => a.organizationId === where.organizationId && a.isActive) ?? null;
        })
      },
      callRecord: {
        create: jest.fn(async ({ data }: any) => {
          const record = {
            id: `call-${createdCalls.length + 1}`,
            durationSeconds: 0,
            ...data,
            createdAt: new Date()
          };
          createdCalls.push(record);
          return record;
        }),
        findFirst: jest.fn(async ({ where }: any) => {
          return (
            createdCalls.find(
              (c) =>
                (!where.organizationId || c.organizationId === where.organizationId) &&
                (!where.livekitRoomName || c.livekitRoomName === where.livekitRoomName) &&
                (!where.id || c.id === where.id)
            ) ?? null
          );
        }),
        update: jest.fn(async ({ where, data }: any) => {
          const target = createdCalls.find((c) => c.id === where.id);
          if (!target) throw new Error('CallRecord not found');
          Object.assign(target, data);
          return target;
        })
      },
      sipTrunkPool: {
        findMany: jest.fn(async () => sipTrunkPools)
      },
      auditLog: {
        create: jest.fn(async ({ data }: any) => ({ id: 'audit-1', ...data }))
      }
    };

    mockTelephony = {
      isSandboxMode: jest.fn(() => true),
      dialOutboundSipParticipant: jest.fn(async () => ({
        sandbox: false,
        sipCallId: 'sip-live-1',
        poolId: 'pool-1',
        trunkId: 'trunk-1',
        fromNumber: '+911408800101'
      }))
    };

    service = new ConvozaBridgeService(
      mockPrisma,
      encryptionService,
      configService,
      mockTelephony,
      cacheService
    );
  });

  it('verifies a valid HMAC signed request and returns active agents on ping', async () => {
    const req = makeSignedRequest({ source: 'convoza' });

    const res = await service.handlePing(req.headers, req.rawBody, req.body);

    expect(res.ok).toBe(true);
    expect(res.organizationId).toBe(ORG_ID);
    expect(res.organizationName).toBe('Emperor Smart Solutions');
    expect(res.sandboxMode).toBe(true);
    expect(res.whatsappAiCallingReady).toBe(true);
    expect(res.hasLiveSipTrunk).toBe(false);
    expect(res.agents).toEqual([
      {
        id: 'agent-riya-1',
        name: 'Riya Sales Advisor',
        language: 'hi-IN',
        voiceProvider: 'sarvam_bulbul',
        status: 'ACTIVE'
      }
    ]);
    expect(mockPrisma.convozaBridgeConfig.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { organizationId: ORG_ID },
        data: { lastVerifiedAt: expect.any(Date) }
      })
    );
  });

  it('rejects a tampered request body with 401 Unauthorized', async () => {
    const req = makeSignedRequest(
      { convozaOrgId: CONVOZA_ORG_ID, contactPhone: '+919876543210' },
      {
        rawBodyOverride: JSON.stringify({
          convozaOrgId: CONVOZA_ORG_ID,
          contactPhone: '+919999999999'
        })
      }
    );

    await expect(
      service.verifyBridgeRequest(req.headers, req.rawBody, req.body)
    ).rejects.toThrow(UnauthorizedException);
  });

  it('rejects an expired timestamp (>5 minutes old) with 401 Unauthorized', async () => {
    const expiredTs = String(Date.now() - 305_000);
    const req = makeSignedRequest({ ping: true }, { timestamp: expiredTs });

    await expect(
      service.verifyBridgeRequest(req.headers, req.rawBody, req.body)
    ).rejects.toThrow(UnauthorizedException);
  });

  it('rejects a replayed nonce within 300s with 401 Unauthorized', async () => {
    const fixedNonce = crypto.randomBytes(16).toString('hex');
    const req = makeSignedRequest({ ping: true }, { nonce: fixedNonce });

    // First call succeeds
    const verified = await service.verifyBridgeRequest(req.headers, req.rawBody, req.body);
    expect(verified.organizationId).toBe(ORG_ID);

    // Immediate replay with exact same nonce fails with 401
    await expect(
      service.verifyBridgeRequest(req.headers, req.rawBody, req.body)
    ).rejects.toThrow(UnauthorizedException);
  });

  it('initiates an outbound sandbox call and persists a CallRecord without PSTN dialing in sandbox mode', async () => {
    const body = {
      convozaOrgId: CONVOZA_ORG_ID,
      conversationId: 'conv-1001',
      contactPhone: '9876543210',
      contactName: 'Aarav Patel',
      agentId: 'agent-riya-1',
      channel: 'PSTN_SIP',
      conversationContext: 'Customer inquired about 3 BHK pricing on WhatsApp.',
      reason: 'High-intent WhatsApp escalation'
    };
    const req = makeSignedRequest(body);

    const res = await service.handleTriggerCall(req.headers, req.rawBody, req.body);

    expect(res.status).toBe('INITIATED');
    expect(res.sandboxMode).toBe(true);
    expect(res.callRecordId).toBe('call-1');
    expect(res.roomName).toMatch(/^convoza-[0-9a-f-]{12}$/);
    expect(res.agentId).toBe('agent-riya-1');
    expect(res.agentName).toBe('Riya Sales Advisor');
    expect(res.channel).toBe(VoiceChannel.PSTN_SIP);
    expect(typeof res.startedAt).toBe('string');
    expect(res.message).toContain('+919876543210');

    expect(createdCalls).toHaveLength(1);
    expect(createdCalls[0]).toMatchObject({
      organizationId: ORG_ID,
      agentId: 'agent-riya-1',
      callerNumber: '+919876543210',
      callerLabel: 'Aarav Patel',
      direction: 'outbound',
      channel: VoiceChannel.PSTN_SIP,
      status: CallStatus.IN_PROGRESS
    });
    expect(mockTelephony.dialOutboundSipParticipant).not.toHaveBeenCalled();
  });

  it('never bridges WHATSAPP calls onto PSTN SIP even when sandbox mode is false', async () => {
    mockTelephony.isSandboxMode.mockReturnValue(false);
    const body = {
      convozaOrgId: CONVOZA_ORG_ID,
      contactPhone: '+919876543210',
      channel: 'WHATSAPP'
    };
    const req = makeSignedRequest(body);

    const res = await service.handleTriggerCall(req.headers, req.rawBody, req.body);

    expect(res.status).toBe('INITIATED');
    expect(res.channel).toBe(VoiceChannel.WHATSAPP);
    expect(res.sandboxMode).toBe(false);
    expect(mockTelephony.dialOutboundSipParticipant).not.toHaveBeenCalled();
  });

  it('blocks private/loopback URLs (SSRF) when saving portal config and never returns raw secret on GET', async () => {
    await expect(
      service.upsertPortalConfig(ORG_ID, {
        enabled: true,
        convozaBaseUrl: 'http://127.0.0.1:4000',
        convozaOrgId: CONVOZA_ORG_ID
      })
    ).rejects.toThrow(BadRequestException);

    const portalView = await service.getPortalConfig(ORG_ID);
    expect(portalView.configured).toBe(true);
    expect(portalView.hasBridgeSecret).toBe(true);
    expect((portalView as any).encryptedBridgeSecret).toBeUndefined();
    expect((portalView as any).bridgeSecret).toBeUndefined();
  });

  it('returns routedViaConvoza=false when bridge is disabled', async () => {
    storedConfig.enabled = false;
    const res = await service.sendTemplateViaConvoza(ORG_ID, {
      contactPhone: '+919876543210',
      templateName: 'brochure_followup'
    });
    expect(res).toEqual({ routedViaConvoza: false });
  });

  it('reports hasLiveSipTrunk=false on placeholder Tata/Airtel trunks and true only on real provisioned SIP trunks', async () => {
    const pingPlaceholder = await service.handlePing(
      ...Object.values(makeSignedRequest({ source: 'convoza' })) as [any, any, any]
    );
    expect(pingPlaceholder.whatsappAiCallingReady).toBe(true);
    expect(pingPlaceholder.hasLiveSipTrunk).toBe(false);

    // Add a real non-placeholder SIP trunk with a real LiveKit trunk ID
    sipTrunkPools.push({
      id: 'pool-real-1',
      name: 'Customer Dedicated Mumbai SIP',
      providerType: 'SIP_CUSTOM',
      livekitTrunkId: 'ST_live_prod_998877',
      sipHost: 'sip.customer-carrier.in',
      sipPort: 5060,
      isActive: true,
      organizationId: ORG_ID
    });

    const reqLive = makeSignedRequest({ source: 'convoza' });
    const pingLive = await service.handlePing(reqLive.headers, reqLive.rawBody, reqLive.body);
    expect(pingLive.whatsappAiCallingReady).toBe(true);
    expect(pingLive.hasLiveSipTrunk).toBe(true);
  });

  it('handles full outbound WhatsApp WebRTC offer -> answer -> terminate lifecycle with HMAC auth', async () => {
    const offerReq = makeSignedRequest({
      convozaOrgId: CONVOZA_ORG_ID,
      conversationId: 'conv-wa-1',
      contactPhone: '9876543210',
      contactName: 'Aarav Patel',
      agentId: 'agent-riya-1',
      conversationContext: 'Customer asked for 3 BHK floor plan.',
      reason: 'WhatsApp voice demo'
    });
    const offerRes = await service.handleWhatsAppCallOffer(
      offerReq.headers,
      offerReq.rawBody,
      offerReq.body
    );

    expect(offerRes.ok).toBe(true);
    expect(offerRes.callRecordId).toBe('call-1');
    expect(offerRes.sessionId).toMatch(/^wa-convoza-[0-9a-f-]{12}$/);
    expect(offerRes.sdpOffer).toContain('v=0');
    expect(offerRes.sdpOffer).toContain('opus/48000/2');
    expect(offerRes.agentId).toBe('agent-riya-1');
    expect(offerRes.agentName).toBe('Riya Sales Advisor');
    expect(createdCalls[0]).toMatchObject({
      organizationId: ORG_ID,
      channel: VoiceChannel.WHATSAPP,
      direction: 'outbound',
      livekitRoomName: offerRes.sessionId,
      callerNumber: '+919876543210'
    });

    const answerReq = makeSignedRequest({
      convozaOrgId: CONVOZA_ORG_ID,
      sessionId: offerRes.sessionId,
      metaCallId: 'wacid.meta_123',
      sdpAnswer: 'v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n'
    });
    const answerRes = await service.handleWhatsAppCallAnswer(
      answerReq.headers,
      answerReq.rawBody,
      answerReq.body
    );
    expect(answerRes).toEqual({
      ok: true,
      sessionId: offerRes.sessionId,
      status: 'IN_PROGRESS'
    });
    expect(createdCalls[0].status).toBe(CallStatus.IN_PROGRESS);
    expect(createdCalls[0].startedAt).toBeInstanceOf(Date);

    const termReq = makeSignedRequest({
      convozaOrgId: CONVOZA_ORG_ID,
      sessionId: offerRes.sessionId,
      metaCallId: 'wacid.meta_123',
      reason: 'CUSTOMER_HANGUP'
    });
    const termRes = await service.handleWhatsAppCallTerminate(
      termReq.headers,
      termReq.rawBody,
      termReq.body
    );
    expect(termRes).toEqual({
      ok: true,
      sessionId: offerRes.sessionId,
      status: 'COMPLETED'
    });
    expect(createdCalls[0].status).toBe(CallStatus.COMPLETED);
    expect(createdCalls[0].endedAt).toBeInstanceOf(Date);
    expect(createdCalls[0].endedReason).toBe('CUSTOMER_HANGUP');
  });

  it('accepts an inbound WhatsApp WebRTC offer and persists an inbound WHATSAPP CallRecord', async () => {
    const req = makeSignedRequest({
      convozaOrgId: CONVOZA_ORG_ID,
      conversationId: 'conv-wa-in-1',
      metaCallId: 'wacid.inbound_999',
      contactPhone: '+919820012345',
      contactName: 'Priya Sharma',
      sdpOffer: 'v=0\r\nm=audio 9 UDP/TLS/RTP/SAVPF 111\r\n',
      conversationContext: 'Inbound WhatsApp inquiry'
    });

    const res = await service.handleWhatsAppCallInboundAccept(
      req.headers,
      req.rawBody,
      req.body
    );

    expect(res.ok).toBe(true);
    expect(res.callRecordId).toBe('call-1');
    expect(res.sessionId).toMatch(/^wa-convoza-[0-9a-f-]{12}$/);
    expect(res.sdpAnswer).toContain('v=0');
    expect(res.sdpAnswer).toContain('a=setup:active');
    expect(res.agentId).toBe('agent-riya-1');
    expect(res.agentName).toBe('Riya Sales Advisor');
    expect(createdCalls[0]).toMatchObject({
      organizationId: ORG_ID,
      channel: VoiceChannel.WHATSAPP,
      direction: 'inbound',
      status: CallStatus.IN_PROGRESS,
      livekitRoomName: res.sessionId,
      callerNumber: '+919820012345'
    });
    expect(createdCalls[0].startedAt).toBeInstanceOf(Date);
  });

  it('forwards live WhatsApp WebRTC offer/answer/inbound/terminate calls to voice-engine with internal secret', async () => {
    const prodConfig = new ConfigService({
      NODE_ENV: 'production',
      ENCRYPTION_KEY: TEST_ENC_KEY,
      VOICE_SANDBOX_MODE: 'false',
      VOICE_ENGINE_URL: 'http://voice-engine:8081',
      INTERNAL_SERVICE_SECRET: 'internal-secret-32-chars-prod-ok'
    });
    mockTelephony.isSandboxMode.mockReturnValue(false);
    const liveService = new ConvozaBridgeService(
      mockPrisma,
      encryptionService,
      prodConfig,
      mockTelephony,
      cacheService
    );

    const fetchMock = jest.spyOn(global, 'fetch' as any).mockImplementation(async (url: any) => {
      const u = String(url);
      if (u.endsWith('/internal/whatsapp-webrtc/create-offer')) {
        return { ok: true, json: async () => ({ sessionId: 's', sdpOffer: 'v=0\r\nlive-offer\r\n' }) } as any;
      }
      if (u.endsWith('/internal/whatsapp-webrtc/set-answer')) {
        return { ok: true, json: async () => ({ ok: true, status: 'IN_PROGRESS' }) } as any;
      }
      if (u.endsWith('/internal/whatsapp-webrtc/accept-offer')) {
        return { ok: true, json: async () => ({ sessionId: 's', sdpAnswer: 'v=0\r\nlive-answer\r\n' }) } as any;
      }
      if (u.endsWith('/internal/whatsapp-webrtc/terminate')) {
        return { ok: true, json: async () => ({ ok: true, status: 'COMPLETED' }) } as any;
      }
      throw new Error(`Unexpected fetch URL: ${u}`);
    });

    try {
      const offerReq = makeSignedRequest({
        convozaOrgId: CONVOZA_ORG_ID,
        contactPhone: '+919876543210'
      });
      const offerRes = await liveService.handleWhatsAppCallOffer(
        offerReq.headers,
        offerReq.rawBody,
        offerReq.body
      );
      expect(offerRes.sdpOffer).toBe('v=0\r\nlive-offer\r\n');

      const ansReq = makeSignedRequest({
        convozaOrgId: CONVOZA_ORG_ID,
        sessionId: offerRes.sessionId,
        sdpAnswer: 'v=0\r\nmeta-answer\r\n'
      });
      await liveService.handleWhatsAppCallAnswer(ansReq.headers, ansReq.rawBody, ansReq.body);

      const inReq = makeSignedRequest({
        convozaOrgId: CONVOZA_ORG_ID,
        metaCallId: 'wacid.live_1',
        contactPhone: '+919876543210',
        sdpOffer: 'v=0\r\nmeta-offer\r\n'
      });
      const inRes = await liveService.handleWhatsAppCallInboundAccept(
        inReq.headers,
        inReq.rawBody,
        inReq.body
      );
      expect(inRes.sdpAnswer).toBe('v=0\r\nlive-answer\r\n');

      const termReq = makeSignedRequest({
        convozaOrgId: CONVOZA_ORG_ID,
        sessionId: offerRes.sessionId,
        reason: 'COMPLETED'
      });
      await liveService.handleWhatsAppCallTerminate(termReq.headers, termReq.rawBody, termReq.body);

      expect(fetchMock).toHaveBeenCalledTimes(4);
      for (const call of fetchMock.mock.calls) {
        expect((call[1] as any).headers['X-TalkNex-Internal-Secret']).toBe(
          'internal-secret-32-chars-prod-ok'
        );
      }
    } finally {
      fetchMock.mockRestore();
    }
  });

  it('pushes HMAC-SHA256 signed call.terminate_meta event to CONVOZA via pushWhatsAppTerminateToConvoza', async () => {
    const ssrfUtil = require('../webhooks/ssrf.util');
    const assertSpy = jest
      .spyOn(ssrfUtil, 'assertSafePublicUrl')
      .mockResolvedValue(new URL('https://convoza.emperorsmartsolutions.com/api/v1/webhooks/talknex'));
    const fetchSpy = jest
      .spyOn(ssrfUtil, 'safeOutboundFetch')
      .mockResolvedValue({ ok: true, status: 200, text: async () => '' } as any);

    try {
      // Should still push terminate_meta even when syncCallSummaries is disabled
      storedConfig.syncCallSummaries = false;
      const res = await service.pushWhatsAppTerminateToConvoza(ORG_ID, {
        sessionId: 'wa-convoza-term-1',
        callRecordId: 'call-rec-1',
        reason: 'CALLER_REQUESTED_HANGUP'
      });

      expect(res).toEqual({ pushed: true, status: 200 });
      expect(assertSpy).toHaveBeenCalledWith(
        'https://convoza.emperorsmartsolutions.com/api/v1/webhooks/talknex'
      );
      expect(fetchSpy).toHaveBeenCalledTimes(1);

      const [calledUrl, init, opts] = fetchSpy.mock.calls[0] as [string, any, any];
      expect(calledUrl).toBe('https://convoza.emperorsmartsolutions.com/api/v1/webhooks/talknex');
      expect(init.method).toBe('POST');
      expect(opts).toEqual({ timeoutMs: 5000 });
      expect(init.headers['X-ESS-Bridge-Org']).toBe(CONVOZA_ORG_ID);
      expect(init.headers['X-ESS-Bridge-Signature']).toMatch(/^sha256=[a-f0-9]{64}$/);

      // Verify HMAC signature matches timestamp.nonce.rawBody
      const expectedSig =
        'sha256=' +
        crypto
          .createHmac('sha256', BRIDGE_SECRET)
          .update(`${init.headers['X-ESS-Timestamp']}.${init.headers['X-ESS-Nonce']}.${init.body}`)
          .digest('hex');
      expect(init.headers['X-ESS-Bridge-Signature']).toBe(expectedSig);

      const parsedBody = JSON.parse(init.body);
      expect(parsedBody).toEqual({
        event: 'call.terminate_meta',
        convozaOrgId: CONVOZA_ORG_ID,
        talknexOrgId: ORG_ID,
        sessionId: 'wa-convoza-term-1',
        callRecordId: 'call-rec-1',
        reason: 'CALLER_REQUESTED_HANGUP'
      });

      // Disabled bridge returns bridge_disabled without outbound fetch
      storedConfig.enabled = false;
      const disabledRes = await service.pushWhatsAppTerminateToConvoza(ORG_ID, {
        sessionId: 'wa-convoza-term-2',
        reason: 'COMPLETED'
      });
      expect(disabledRes).toEqual({ pushed: false, reason: 'bridge_disabled' });
      expect(fetchSpy).toHaveBeenCalledTimes(1);
    } finally {
      assertSpy.mockRestore();
      fetchSpy.mockRestore();
    }
  });

  it('pushes enriched call.completed summary with sessionId, extractedDetails, and transcriptTurns', async () => {
    const ssrfUtil = require('../webhooks/ssrf.util');
    const assertSpy = jest
      .spyOn(ssrfUtil, 'assertSafePublicUrl')
      .mockResolvedValue(new URL('https://convoza.emperorsmartsolutions.com/api/v1/webhooks/talknex'));
    const fetchSpy = jest
      .spyOn(ssrfUtil, 'safeOutboundFetch')
      .mockResolvedValue({ ok: true, status: 201, text: async () => '' } as any);

    try {
      const res = await service.pushCallSummaryToConvoza(ORG_ID, {
        callRecordId: 'call-rich-1',
        sessionId: 'wa-convoza-rich-1',
        contactPhone: '+919876543210',
        contactName: 'Rahul Mehta',
        agentName: 'Riya Sales Advisor',
        channel: 'WHATSAPP',
        status: 'COMPLETED',
        durationSeconds: 74,
        summary: 'Rahul Mehta from Apex Builders wants a custom CRM demo tomorrow.',
        temperature: 'HOT',
        score: 91,
        nextAction: 'Send proposal to rahul@apexbuilders.in',
        recordingUrl: null,
        endedReason: 'CALLER_REQUESTED_HANGUP',
        extractedDetails: {
          customerName: 'Rahul Mehta',
          company: 'Apex Builders',
          email: 'rahul@apexbuilders.in',
          budget: '₹5 Lakh',
          authority: 'Primary Decision Maker',
          need: 'Product Demo & Evaluation',
          timeline: 'Tomorrow',
          languageDetected: 'hinglish'
        },
        transcriptTurns: [
          {
            turnIndex: 1,
            speaker: 'AGENT',
            text: 'Namaste! Main Riya bol rahi hoon.',
            language: 'hi-IN',
            createdAt: '2026-12-09T07:00:00.000Z'
          },
          {
            turnIndex: 2,
            speaker: 'USER',
            text: 'My name is Rahul Mehta from Apex Builders, email rahul@apexbuilders.in.',
            language: 'en-IN',
            createdAt: '2026-12-09T07:00:08.000Z'
          }
        ]
      });

      expect(res).toEqual({ pushed: true, status: 201 });
      expect(fetchSpy).toHaveBeenCalledTimes(1);

      const [, init] = fetchSpy.mock.calls[0] as [string, any];
      const parsedBody = JSON.parse(init.body);
      expect(parsedBody.event).toBe('call.completed');
      expect(parsedBody.sessionId).toBe('wa-convoza-rich-1');
      expect(parsedBody.extractedDetails).toEqual({
        customerName: 'Rahul Mehta',
        company: 'Apex Builders',
        email: 'rahul@apexbuilders.in',
        budget: '₹5 Lakh',
        authority: 'Primary Decision Maker',
        need: 'Product Demo & Evaluation',
        timeline: 'Tomorrow',
        languageDetected: 'hinglish'
      });
      expect(parsedBody.transcriptTurns).toHaveLength(2);
      expect(parsedBody.transcriptTurns[1]).toMatchObject({
        turnIndex: 2,
        speaker: 'USER',
        language: 'en-IN'
      });
    } finally {
      assertSpy.mockRestore();
      fetchSpy.mockRestore();
    }
  });

  describe('handleAutoProvision (1-click isolated CONVOZA workspace provisioning)', () => {
    const PROVISION_KEY = 'p'.repeat(64);

    function makeProvisionReq(
      bodyObj: Record<string, unknown>,
      opts: { key?: string; timestamp?: string; nonce?: string } = {}
    ) {
      const rawBody = JSON.stringify(bodyObj);
      const timestamp = opts.timestamp ?? String(Date.now());
      const nonce = opts.nonce ?? crypto.randomBytes(16).toString('hex');
      const sigHex = crypto
        .createHmac('sha256', opts.key ?? PROVISION_KEY)
        .update(`${timestamp}.${nonce}.${rawBody}`)
        .digest('hex');
      return {
        headers: {
          'content-type': 'application/json',
          'x-ess-provision-timestamp': timestamp,
          'x-ess-provision-nonce': nonce,
          'x-ess-provision-signature': `sha256=${sigHex}`
        },
        rawBody: Buffer.from(rawBody, 'utf8'),
        body: bodyObj
      };
    }

    it('creates an isolated org + default AI assistant + bridge config and is idempotent on repeat calls', async () => {
      const ssrfMod = require('../webhooks/ssrf.util');
      const assertSpy = jest.spyOn(ssrfMod, 'assertSafePublicUrl').mockResolvedValue(undefined);
      const provisionedOrgs: any[] = [];
      const provisionedAgents: any[] = [];
      const provisionedBridges: any[] = [];

      const txPrisma: any = {
        organization: {
          create: jest.fn(async ({ data }: any) => {
            const o = { id: `tn-org-${provisionedOrgs.length + 1}`, ...data };
            provisionedOrgs.push(o);
            return o;
          })
        },
        voiceAgent: {
          create: jest.fn(async ({ data }: any) => {
            const a = { id: `tn-agent-${provisionedAgents.length + 1}`, ...data };
            provisionedAgents.push(a);
            return a;
          }),
          findFirst: jest.fn(async ({ where }: any) =>
            provisionedAgents.find((a) => a.organizationId === where.organizationId && a.isActive) ?? null
          )
        },
        convozaBridgeConfig: {
          findFirst: jest.fn(async ({ where }: any) =>
            provisionedBridges.find((b) => b.convozaOrgId === where.convozaOrgId) ?? null
          ),
          create: jest.fn(async ({ data }: any) => {
            const b = { id: `tn-bridge-${provisionedBridges.length + 1}`, ...data };
            provisionedBridges.push(b);
            return b;
          }),
          update: jest.fn(async ({ where, data }: any) => {
            const target = provisionedBridges.find((b) => b.id === where.id);
            Object.assign(target, data);
            return target;
          })
        },
        $transaction: jest.fn(async (cb: any) => cb(txPrisma))
      };

      const cfgWithKey = new ConfigService({
        NODE_ENV: 'test',
        ENCRYPTION_KEY: TEST_ENC_KEY,
        ESS_ECOSYSTEM_PROVISION_KEY: PROVISION_KEY
      });
      const provService = new ConvozaBridgeService(
        txPrisma,
        encryptionService,
        cfgWithKey,
        mockTelephony,
        cacheService
      );

      try {
        const body = {
          convozaOrgId: 'convoza-brand-new-1',
          orgName: 'Sunrise Dental Care',
          ownerEmail: 'hello@sunrisedental.in',
          convozaBaseUrl: 'https://convoza.emperorsmartsolutions.com',
          bridgeSecret: 'b'.repeat(64)
        };

        const req1 = makeProvisionReq(body);
        const res1 = await provService.handleAutoProvision(req1.headers, req1.rawBody, req1.body);
        expect(res1).toEqual({
          ok: true,
          provisioned: true,
          reused: false,
          talknexOrgId: 'tn-org-1',
          defaultAgentId: 'tn-agent-1',
          defaultAgentName: 'Sunrise Dental Care AI Assistant'
        });
        expect(provisionedOrgs).toHaveLength(1);
        expect(provisionedAgents).toHaveLength(1);
        expect(provisionedBridges).toHaveLength(1);

        // Repeat call with fresh nonce reuses existing org idempotently without creating duplicates
        const req2 = makeProvisionReq({ ...body, bridgeSecret: 'c'.repeat(64) });
        const res2 = await provService.handleAutoProvision(req2.headers, req2.rawBody, req2.body);
        expect(res2.reused).toBe(true);
        expect(res2.provisioned).toBe(false);
        expect(res2.talknexOrgId).toBe('tn-org-1');
        expect(provisionedOrgs).toHaveLength(1);
      } finally {
        assertSpy.mockRestore();
      }
    });

    it('fails closed when ESS_ECOSYSTEM_PROVISION_KEY is missing or signature/nonce is invalid', async () => {
      const body = {
        convozaOrgId: 'convoza-org-x',
        orgName: 'Test Biz',
        bridgeSecret: 'd'.repeat(64)
      };

      // Missing key on default test service fails closed with 503
      const reqNoKey = makeProvisionReq(body);
      await expect(
        service.handleAutoProvision(reqNoKey.headers, reqNoKey.rawBody, reqNoKey.body)
      ).rejects.toThrow(/not configured/i);

      // Configured key rejects wrong signature with 401
      const cfgWithKey = new ConfigService({
        NODE_ENV: 'test',
        ENCRYPTION_KEY: TEST_ENC_KEY,
        ESS_ECOSYSTEM_PROVISION_KEY: PROVISION_KEY
      });
      const provService = new ConvozaBridgeService(
        mockPrisma,
        encryptionService,
        cfgWithKey,
        mockTelephony,
        cacheService
      );
      const badSigReq = makeProvisionReq(body, { key: 'z'.repeat(64) });
      await expect(
        provService.handleAutoProvision(badSigReq.headers, badSigReq.rawBody, badSigReq.body)
      ).rejects.toThrow(UnauthorizedException);
    });
  });
});
