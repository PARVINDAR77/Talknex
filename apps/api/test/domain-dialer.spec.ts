import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import * as crypto from 'node:crypto';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/infrastructure/database/prisma.service';
import { CacheService } from '../src/infrastructure/cache/cache.service';
import { configureApp } from '../src/common/app-config';
import { InMemoryPrismaService } from './helpers/in-memory-prisma';
import { SipPoolService } from '../src/modules/telephony/sip-pool.service';
import { CampaignsService } from '../src/modules/campaigns/campaigns.service';
import { WhatsAppCallingService } from '../src/modules/whatsapp-calling/whatsapp-calling.service';
import { assertSafePublicUrl, safeOutboundFetch } from '../src/modules/webhooks/ssrf.util';
import { deterministicSandboxEmbed } from '../src/modules/knowledge/embedding.util';
import {
  CampaignLeadStatus,
  CampaignStatus,
  LeadTemperature,
  VoiceChannel,
  WebhookDeliveryStatus
} from '@talknex/shared';

function extractCookie(setCookies: string[] | string | undefined, name: string): string | null {
  const list = Array.isArray(setCookies) ? setCookies : setCookies ? [setCookies] : [];
  for (const raw of list) {
    if (raw.startsWith(`${name}=`)) {
      return raw.split(';')[0].slice(name.length + 1);
    }
  }
  return null;
}

describe('TalkNex Domain, Dialer, Telephony, Knowledge & WhatsApp Test Suite (M2)', () => {
  let app: INestApplication;
  let prisma: InMemoryPrismaService;
  let cacheService: CacheService;
  let sipPoolService: SipPoolService;
  let campaignsService: CampaignsService;
  let whatsAppService: WhatsAppCallingService;

  let alphaCookie = '';
  let alphaCsrf = '';
  let betaCookie = '';
  let betaCsrf = '';

  const INTERNAL_SECRET = 'test_internal_voice_engine_secret_32_chars';
  const META_APP_SECRET = 'test_meta_whatsapp_app_secret_2026';
  const META_VERIFY_TOKEN = 'test_meta_verify_token_2026';

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    process.env.VOICE_SANDBOX_MODE = 'true';
    process.env.CORS_ORIGIN = 'http://localhost:3000,https://talknex.com';
    process.env.JWT_ACCESS_SECRET = 'test_jwt_access_secret_at_least_32_chars_long';
    process.env.ENCRYPTION_KEY =
      '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
    process.env.INTERNAL_SERVICE_SECRET = INTERNAL_SECRET;
    process.env.META_APP_SECRET = META_APP_SECRET;
    process.env.META_WHATSAPP_VERIFY_TOKEN = META_VERIFY_TOKEN;
    process.env.DND_BLOCKED_NUMBERS = '+919999900001';
    process.env.RATE_LIMIT_TTL = '60';
    process.env.RATE_LIMIT_MAX = '500';

    prisma = new InMemoryPrismaService();
    await prisma.seedTestUsers();

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule]
    })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .compile();

    app = moduleFixture.createNestApplication({ rawBody: true });
    configureApp(app);
    await app.init();

    cacheService = moduleFixture.get<CacheService>(CacheService);
    sipPoolService = moduleFixture.get<SipPoolService>(SipPoolService);
    campaignsService = moduleFixture.get<CampaignsService>(CampaignsService);
    whatsAppService = moduleFixture.get<WhatsAppCallingService>(WhatsAppCallingService);

    const loginAlpha = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'client@talknex.com', password: 'TalkNexClient#2026!' })
      .expect(200);
    alphaCookie = extractCookie(loginAlpha.headers['set-cookie'], 'talknex_access')!;
    alphaCsrf = extractCookie(loginAlpha.headers['set-cookie'], 'talknex_csrf')!;

    const loginBeta = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'beta@talknex.com', password: 'TalkNexClient#2026!' })
      .expect(200);
    betaCookie = extractCookie(loginBeta.headers['set-cookie'], 'talknex_access')!;
    betaCsrf = extractCookie(loginBeta.headers['set-cookie'], 'talknex_csrf')!;
  });

  afterAll(async () => {
    await app.close();
  });

  describe('1. Tenant Isolation & IDOR Protection (/api/v1/app/*)', () => {
    let alphaAgentId = '';
    let alphaDocId = '';
    let alphaCampaignId = '';

    it('blocks unauthenticated requests to /api/v1/app/* with 401', async () => {
      await request(app.getHttpServer()).get('/api/v1/app/overview').expect(401);
      await request(app.getHttpServer()).get('/api/v1/app/agents').expect(401);
      await request(app.getHttpServer()).get('/api/v1/app/knowledge').expect(401);
      await request(app.getHttpServer()).get('/api/v1/app/campaigns').expect(401);
      await request(app.getHttpServer()).get('/api/v1/app/leads').expect(401);
    });

    it('creates tenant resources in Org Alpha and prevents Org Beta IDOR access (404)', async () => {
      const agentRes = await request(app.getHttpServer())
        .post('/api/v1/app/agents')
        .set('Cookie', [`talknex_access=${alphaCookie}`, `talknex_csrf=${alphaCsrf}`])
        .set('X-CSRF-Token', alphaCsrf)
        .send({
          name: 'Priya Real Estate Advisor',
          industry: 'Real Estate',
          languagePrimary: 'hi-IN',
          supportedLanguages: ['hi-IN', 'en-IN'],
          systemPrompt: 'You are Priya, a helpful real estate voice advisor in Mumbai.',
          greetingMessage: 'Namaste! Welcome to Emperor Realty.',
          sttProvider: 'sarvam',
          llmProvider: 'gemini_flash',
          ttsProvider: 'cartesia',
          voiceId: 'sonic-indian-english',
          allowWhatsAppTransfer: true,
          transferPhoneNumber: '+919820012345'
        })
        .expect(201);

      alphaAgentId = agentRes.body.data.id;
      expect(agentRes.body.data.organizationId).toBe('org-alpha-1');
      expect(agentRes.body.data.creditMultiplierBps).toBe(160);

      // Org Beta attempts cross-tenant PATCH, DELETE, and test-token on Alpha's agent -> 404
      await request(app.getHttpServer())
        .patch(`/api/v1/app/agents/${alphaAgentId}`)
        .set('Cookie', [`talknex_access=${betaCookie}`, `talknex_csrf=${betaCsrf}`])
        .set('X-CSRF-Token', betaCsrf)
        .send({ name: 'Hijacked Agent' })
        .expect(404);

      await request(app.getHttpServer())
        .post(`/api/v1/app/agents/${alphaAgentId}/test-token`)
        .set('Cookie', [`talknex_access=${betaCookie}`, `talknex_csrf=${betaCsrf}`])
        .set('X-CSRF-Token', betaCsrf)
        .expect(404);

      await request(app.getHttpServer())
        .delete(`/api/v1/app/agents/${alphaAgentId}`)
        .set('Cookie', [`talknex_access=${betaCookie}`, `talknex_csrf=${betaCsrf}`])
        .set('X-CSRF-Token', betaCsrf)
        .expect(404);

      // Create FAQ knowledge doc in Org Alpha
      const kbRes = await request(app.getHttpServer())
        .post('/api/v1/app/knowledge/faq')
        .set('Cookie', [`talknex_access=${alphaCookie}`, `talknex_csrf=${alphaCsrf}`])
        .set('X-CSRF-Token', alphaCsrf)
        .send({
          title: 'Skyline Towers Pricing FAQ',
          agentId: alphaAgentId,
          sourceType: 'FAQ',
          faqPairs: [
            {
              question: 'What is the starting price of a 2 BHK in Skyline Towers?',
              answer: '2 BHK residences start at ₹85 Lakhs all-inclusive.'
            }
          ]
        })
        .expect(201);

      alphaDocId = kbRes.body.data.id;
      expect(kbRes.body.data.status).toBe('READY');
      expect(kbRes.body.data.chunkCount).toBe(1);

      // Verify hotfacts cache populated in Redis/CacheService for M3 <3ms RAG
      const hotfacts = await cacheService.get<any>(
        `hotfacts:org-alpha-1:${alphaAgentId}`
      );
      expect(hotfacts?.facts?.length).toBeGreaterThan(0);

      // Org Beta cannot delete Alpha's knowledge document -> 404
      await request(app.getHttpServer())
        .delete(`/api/v1/app/knowledge/${alphaDocId}`)
        .set('Cookie', [`talknex_access=${betaCookie}`, `talknex_csrf=${betaCsrf}`])
        .set('X-CSRF-Token', betaCsrf)
        .expect(404);

      // Create campaign in Org Alpha & verify Beta cannot access
      const campRes = await request(app.getHttpServer())
        .post('/api/v1/app/campaigns')
        .set('Cookie', [`talknex_access=${alphaCookie}`, `talknex_csrf=${alphaCsrf}`])
        .set('X-CSRF-Token', alphaCsrf)
        .send({
          name: 'Mumbai Q4 Launch',
          agentId: alphaAgentId,
          channel: VoiceChannel.PSTN_SIP,
          enableWhatsAppFallback: true
        })
        .expect(201);
      alphaCampaignId = campRes.body.data.id;

      await request(app.getHttpServer())
        .post(`/api/v1/app/campaigns/${alphaCampaignId}/pause`)
        .set('Cookie', [`talknex_access=${betaCookie}`, `talknex_csrf=${betaCsrf}`])
        .set('X-CSRF-Token', betaCsrf)
        .expect(404);
    });
  });

  describe('2. Knowledge Magic-Byte Upload, 1536-Dim Embedder & SSRF Protection', () => {
    it('accepts valid .txt upload and rejects spoofed PDF/executable magic bytes', async () => {
      const validTxt = Buffer.from(
        'Project Possession Timeline: December 2027. RERA ID: P51900012345.',
        'utf8'
      );
      const okRes = await request(app.getHttpServer())
        .post('/api/v1/app/knowledge/upload')
        .set('Cookie', [`talknex_access=${alphaCookie}`, `talknex_csrf=${alphaCsrf}`])
        .set('X-CSRF-Token', alphaCsrf)
        .field('title', 'RERA Project Notes')
        .attach('file', validTxt, 'rera-notes.txt')
        .expect(201);

      expect(okRes.body.data.status).toBe('READY');
      expect(okRes.body.data.chunkCount).toBe(1);

      // Spoofed PDF containing HTML/script bytes -> fails magic-byte check
      const fakePdf = Buffer.from('<script>alert(1)</script>', 'utf8');
      await request(app.getHttpServer())
        .post('/api/v1/app/knowledge/upload')
        .set('Cookie', [`talknex_access=${alphaCookie}`, `talknex_csrf=${alphaCsrf}`])
        .set('X-CSRF-Token', alphaCsrf)
        .attach('file', fakePdf, 'malicious.pdf')
        .expect(400);

      // Disallowed .svg extension -> rejected
      await request(app.getHttpServer())
        .post('/api/v1/app/knowledge/upload')
        .set('Cookie', [`talknex_access=${alphaCookie}`, `talknex_csrf=${alphaCsrf}`])
        .set('X-CSRF-Token', alphaCsrf)
        .attach('file', Buffer.from('<svg></svg>'), 'xss.svg')
        .expect(400);
    });

    it('produces deterministic 1536-dim L2-normalized embedding matching M3 Voice Engine', () => {
      const vec1 = deterministicSandboxEmbed('2 BHK price in Bandra Mumbai ₹85 Lakh');
      const vec2 = deterministicSandboxEmbed('2 BHK price in Bandra Mumbai ₹85 Lakh');
      expect(vec1.length).toBe(1536);
      expect(vec1).toEqual(vec2);

      const norm = Math.sqrt(vec1.reduce((acc, v) => acc + v * v, 0));
      expect(norm).toBeCloseTo(1.0, 5);
    });

    it('blocks SSRF destinations (127.0.0.1, 10.0.0.1, 169.254.169.254, ::1, localhost, private DNS)', async () => {
      const blockedUrls = [
        'http://127.0.0.1:5432/secret',
        'http://10.0.0.1/internal',
        'http://169.254.169.254/latest/meta-data/',
        'http://[::1]:8080/',
        'http://localhost:4000/api/v1/health',
        'http://metadata.google.internal/computeMetadata/v1/'
      ];

      for (const badUrl of blockedUrls) {
        await expect(assertSafePublicUrl(badUrl)).rejects.toThrow();

        await request(app.getHttpServer())
          .post('/api/v1/app/knowledge/url')
          .set('Cookie', [`talknex_access=${alphaCookie}`, `talknex_csrf=${alphaCsrf}`])
          .set('X-CSRF-Token', alphaCsrf)
          .send({ title: 'Evil SSRF Crawl', url: badUrl })
          .expect(400);

        await request(app.getHttpServer())
          .post('/api/v1/app/integrations/webhooks')
          .set('Cookie', [`talknex_access=${alphaCookie}`, `talknex_csrf=${alphaCsrf}`])
          .set('X-CSRF-Token', alphaCsrf)
          .send({
            name: 'Evil SSRF Webhook',
            url: badUrl,
            events: ['lead.qualified']
          })
          .expect(400);
      }

      // DNS rebinding / private A-record resolution check
      await expect(
        safeOutboundFetch(
          'https://rebind.attacker.example/hook',
          {},
          {
            dnsLookup: async () => [{ address: '169.254.169.254', family: 4 }]
          }
        )
      ).rejects.toThrow();

      // IPv6 SSRF bypass coverage: block private/mapped/NAT64/Teredo/6to4, allow public ::ffff:8.8.8.8
      const blockedIpv6Urls = [
        'http://[::]/',
        'http://[::127.0.0.1]/',
        'http://[::7f00:1]/',
        'http://[::a9fe:a9fe]/latest/meta-data/',
        'http://[::ffff:127.0.0.1]/',
        'http://[::ffff:169.254.169.254]/',
        'http://[64:ff9b::127.0.0.1]/',
        'http://[64:ff9b:1::1]/',
        'http://[fc00::1]/',
        'http://[fe80::1]/',
        'http://[ff02::1]/',
        'http://[2001::1]/',
        'http://[2002:7f00:0001::1]/'
      ];
      for (const badV6 of blockedIpv6Urls) {
        await expect(assertSafePublicUrl(badV6)).rejects.toThrow();
      }
      await expect(assertSafePublicUrl('http://[::ffff:8.8.8.8]/hook')).resolves.toBeDefined();
    });
  });

  describe('3. Tata SIP Pool Redis Semaphore Leases (Acquire, Expiry, Renewal & Multi-Pool Scaling)', () => {
    it('enforces maxChannels, auto-expires stale leases, renews & releases cleanly', async () => {
      const poolId = 'test-sip-pool-2ch';
      const t0 = 1_700_000_000_000;

      const l1 = await sipPoolService.acquireLease(poolId, 'call-1', 2, 10_000, t0);
      const l2 = await sipPoolService.acquireLease(poolId, 'call-2', 2, 10_000, t0);
      const l3 = await sipPoolService.acquireLease(poolId, 'call-3', 2, 10_000, t0);

      expect(l1.acquired).toBe(true);
      expect(l2.acquired).toBe(true);
      expect(l3.acquired).toBe(false);
      expect(l3.activeChannels).toBe(2);

      // Renew call-1 before expiry
      const renewed = await sipPoolService.renewLease(poolId, 'call-1', 20_000, t0 + 5_000);
      expect(renewed).toBe(true);

      // At t0 + 12_000, call-2 expired while call-1 (renewed to t0+25_000) remains active!
      const l3AfterExpiry = await sipPoolService.acquireLease(
        poolId,
        'call-3',
        2,
        10_000,
        t0 + 12_000
      );
      expect(l3AfterExpiry.acquired).toBe(true);
      expect(l3AfterExpiry.activeChannels).toBe(2);

      await sipPoolService.releaseLease(poolId, 'call-1');
      await sipPoolService.releaseLease(poolId, 'call-3');
      expect(await sipPoolService.getActiveLeaseCount(poolId, t0 + 12_500)).toBe(0);

      // Heartbeat start & cleanup verification
      await sipPoolService.acquireLease(poolId, 'call-hb-1', 2, 60_000, t0);
      sipPoolService.startLeaseHeartbeat(poolId, 'call-hb-1', 60_000, 20_000);
      expect(sipPoolService.hasActiveHeartbeat('call-hb-1')).toBe(true);
      await sipPoolService.releaseLeaseByCallId('call-hb-1');
      expect(sipPoolService.hasActiveHeartbeat('call-hb-1')).toBe(false);
    });
  });

  describe('4. Omni-Dialer: CSV Import, DND Scrubbing, TRAI 09:00-21:00 IST Guard & AMD Fallback', () => {
    it('imports CSV with DND/opt-out scrubbing, enforces TRAI IST window, reserves wallet & handles AMD', async () => {
      const agents = await prisma.voiceAgent.findMany({
        where: { organizationId: 'org-alpha-1' }
      });
      const agent = agents[0];

      const campaign = await campaignsService.createCampaign('org-alpha-1', {
        name: 'TRAI Compliance Test Campaign',
        agentId: agent.id,
        channel: VoiceChannel.PSTN_SIP,
        enableWhatsAppFallback: true,
        traiWindowStartIst: '09:00',
        traiWindowEndIst: '21:00',
        maxConcurrency: 5,
        maxRetries: 2
      });

      const csvContent = [
        'name,phoneNumber,email,dnd',
        'Rohan Verma,9876543210,rohan@example.com,false',
        'DND Blocked User,9999900001,dnd@example.com,false',
        'Flagged DND User,+919811122233,flag@example.com,true'
      ].join('\n');

      const importRes = await request(app.getHttpServer())
        .post(`/api/v1/app/campaigns/${campaign.id}/leads/import`)
        .set('Cookie', [`talknex_access=${alphaCookie}`, `talknex_csrf=${alphaCsrf}`])
        .set('X-CSRF-Token', alphaCsrf)
        .attach('file', Buffer.from(csvContent, 'utf8'), 'leads.csv')
        .expect(201);

      expect(importRes.body.data.totalLeads).toBe(3);
      expect(importRes.body.data.eligibleCount).toBe(1);
      expect(importRes.body.data.dndBlockedCount).toBe(2);

      const eligibleLead = importRes.body.data.leads.find(
        (l: any) => l.phoneNumber === '+919876543210'
      );
      const dndLead = importRes.body.data.leads.find(
        (l: any) => l.phoneNumber === '+919999900001'
      );
      expect(eligibleLead.status).toBe(CampaignLeadStatus.PENDING);
      expect(dndLead.status).toBe(CampaignLeadStatus.DND_BLOCKED);

      // 22:30 IST = 17:00 UTC -> Outside TRAI window!
      const nightIst = new Date('2026-12-03T17:00:00.000Z');
      await expect(
        campaignsService.startCampaign('org-alpha-1', campaign.id, nightIst)
      ).rejects.toThrow(/TRAI calling window/);

      // 11:30 IST = 06:00 UTC -> Inside TRAI window!
      const morningIst = new Date('2026-12-03T06:00:00.000Z');
      const startRes = await campaignsService.startCampaign(
        'org-alpha-1',
        campaign.id,
        morningIst
      );
      expect(startRes.campaign.status).toBe(CampaignStatus.RUNNING);
      expect(startRes.queuedLeads).toBe(1);

      // Attempting processDialJob at 22:30 IST must refuse to dial and schedule next 09:00 IST window
      const nightDial = await campaignsService.processDialJob(
        {
          organizationId: 'org-alpha-1',
          campaignId: campaign.id,
          leadId: eligibleLead.id
        },
        nightIst
      );
      expect(nightDial.dialed).toBe(false);
      expect(nightDial.reason).toBe('OUTSIDE_TRAI_WINDOW');
      expect((nightDial as any).nextRetryAt).toBe('2026-12-04T03:30:00.000Z');

      // startCampaign must enqueue ALL eligible PENDING leads (> maxConcurrency)
      const largeCamp = await campaignsService.createCampaign('org-alpha-1', {
        name: 'Batch Enqueue Campaign',
        agentId: agent.id,
        channel: VoiceChannel.PSTN_SIP,
        maxConcurrency: 2
      });
      await campaignsService.importLeads('org-alpha-1', largeCamp.id, {
        leads: [
          { name: 'Lead 1', phoneNumber: '9820000001' },
          { name: 'Lead 2', phoneNumber: '9820000002' },
          { name: 'Lead 3', phoneNumber: '9820000003' },
          { name: 'Lead 4', phoneNumber: '9820000004' }
        ]
      });
      const startedLarge = await campaignsService.startCampaign(
        'org-alpha-1',
        largeCamp.id,
        morningIst
      );
      expect(startedLarge.queuedLeads).toBe(4);

      // Attempting processDialJob on DND blocked lead must refuse
      const dndDial = await campaignsService.processDialJob(
        {
          organizationId: 'org-alpha-1',
          campaignId: campaign.id,
          leadId: dndLead.id
        },
        morningIst
      );
      expect(dndDial.dialed).toBe(false);
      expect(dndDial.reason).toBe('DND_BLOCKED');

      // Valid morning dial with AMD=MACHINE -> releases reserve & triggers WhatsApp missed-call fallback
      const machineDial = await campaignsService.processDialJob(
        {
          organizationId: 'org-alpha-1',
          campaignId: campaign.id,
          leadId: eligibleLead.id,
          amdResult: 'MACHINE'
        },
        morningIst
      );
      expect(machineDial.dialed).toBe(true);
      expect(machineDial.amdResult).toBe('MACHINE');
      expect(machineDial.whatsappFallbackTriggered).toBe(true);
    });
  });

  describe('5. Meta WhatsApp Business Calling Webhook (GET Challenge & POST Raw-Body HMAC)', () => {
    it('verifies hub.challenge as plain text and validates X-Hub-Signature-256 against rawBody', async () => {
      const getOk = await request(app.getHttpServer())
        .get('/api/v1/webhooks/whatsapp/calls')
        .query({
          'hub.mode': 'subscribe',
          'hub.verify_token': META_VERIFY_TOKEN,
          'hub.challenge': 'CHALLENGE_998877'
        })
        .expect(200);
      expect(getOk.text).toBe('CHALLENGE_998877');

      await request(app.getHttpServer())
        .get('/api/v1/webhooks/whatsapp/calls')
        .query({
          'hub.mode': 'subscribe',
          'hub.verify_token': 'wrong_token',
          'hub.challenge': 'CHALLENGE_998877'
        })
        .expect(403);

      // Non-sandbox WhatsApp upsertConfig must reject missing secrets when env fallbacks are absent
      const prevSandbox = process.env.VOICE_SANDBOX_MODE;
      const prevAppSecret = process.env.META_APP_SECRET;
      const prevVerify = process.env.META_WHATSAPP_VERIFY_TOKEN;
      const prevToken = process.env.META_WHATSAPP_ACCESS_TOKEN;
      try {
        process.env.VOICE_SANDBOX_MODE = 'false';
        delete process.env.META_APP_SECRET;
        delete process.env.META_WHATSAPP_VERIFY_TOKEN;
        delete process.env.META_WHATSAPP_ACCESS_TOKEN;

        await expect(
          whatsAppService.upsertConfig('org-beta-2', {
            wabaId: 'waba_beta_1',
            phoneNumberId: 'pnid_beta_1',
            displayPhoneNumber: '+919820088888',
            callingEnabled: true
          })
        ).rejects.toThrow();
      } finally {
        process.env.VOICE_SANDBOX_MODE = prevSandbox;
        process.env.META_APP_SECRET = prevAppSecret;
        process.env.META_WHATSAPP_VERIFY_TOKEN = prevVerify;
        process.env.META_WHATSAPP_ACCESS_TOKEN = prevToken;
      }

      // Save tenant WhatsApp config
      await request(app.getHttpServer())
        .put('/api/v1/app/integrations/whatsapp')
        .set('Cookie', [`talknex_access=${alphaCookie}`, `talknex_csrf=${alphaCsrf}`])
        .set('X-CSRF-Token', alphaCsrf)
        .send({
          wabaId: 'waba_alpha_101',
          phoneNumberId: 'pnid_alpha_202',
          displayPhoneNumber: '+919820099999',
          accessToken: 'EAAG_sandbox_token_alpha_12345',
          appSecret: META_APP_SECRET,
          verifyToken: META_VERIFY_TOKEN,
          callingEnabled: true
        })
        .expect(200);

      const payloadObj = {
        object: 'whatsapp_business_account',
        entry: [
          {
            id: 'waba_alpha_101',
            changes: [
              {
                field: 'calls',
                value: {
                  metadata: { phone_number_id: 'pnid_alpha_202' },
                  calls: [
                    {
                      id: 'wacid_inbound_001',
                      event: 'connect',
                      from: '+919819011223'
                    }
                  ]
                }
              }
            ]
          }
        ]
      };
      const rawJson = JSON.stringify(payloadObj);
      const validSig =
        'sha256=' +
        crypto.createHmac('sha256', META_APP_SECRET).update(rawJson).digest('hex');

      // Invalid signature -> 403
      await request(app.getHttpServer())
        .post('/api/v1/webhooks/whatsapp/calls')
        .set('Content-Type', 'application/json')
        .set('X-Hub-Signature-256', 'sha256=deadbeefdeadbeef')
        .send(rawJson)
        .expect(403);

      // Valid raw-body signature -> 200 & creates inbound CallRecord
      const postOk = await request(app.getHttpServer())
        .post('/api/v1/webhooks/whatsapp/calls')
        .set('Content-Type', 'application/json')
        .set('X-Hub-Signature-256', validSig)
        .send(rawJson)
        .expect(200);

      expect(postOk.body.data.received).toBe(true);
      expect(postOk.body.data.processedCount).toBe(1);

      const waCalls = await prisma.callRecord.findMany({
        where: { organizationId: 'org-alpha-1', channel: VoiceChannel.WHATSAPP }
      });
      expect(waCalls.length).toBeGreaterThanOrEqual(1);
    });
  });

  describe('6. Voice Token, Internal Post-Call Qualification, ACID Settlement & Dual-Channel Transfer', () => {
    it('issues rate-limited sandbox token on /api/v1/voice/token with 180s guest cap', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/voice/token')
        .send({ callerName: 'Guest Visitor', language: 'hi-IN' })
        .expect(201);

      expect(res.body.data.sandboxMode).toBe(true);
      expect(res.body.data.mode).toBe('sandbox');
      expect(res.body.data.maxDurationSeconds).toBe(180);
      expect(res.body.data.roomName).toContain('emperornexus-web-');
    });

    it('rejects internal voice calls without secret and processes post-call qualification + ACID billing', async () => {
      const agents = await prisma.voiceAgent.findMany({
        where: { organizationId: 'org-alpha-1' }
      });
      const agent = agents[0];

      // Create active CRM webhook endpoint in Org Alpha
      await request(app.getHttpServer())
        .post('/api/v1/app/integrations/webhooks')
        .set('Cookie', [`talknex_access=${alphaCookie}`, `talknex_csrf=${alphaCsrf}`])
        .set('X-CSRF-Token', alphaCsrf)
        .send({
          name: 'HubSpot Lead Sync',
          url: 'https://93.184.216.34/talknex-crm',
          events: ['lead.qualified', 'appointment.booked'],
          secret: 'crm_webhook_signing_secret_1234'
        })
        .expect(201);

      // Missing internal secret -> 401
      await request(app.getHttpServer())
        .get('/api/v1/internal/voice/agent-config')
        .query({ organizationId: 'org-alpha-1', agentId: agent.id })
        .expect(401);

      // Valid internal secret -> 200
      const cfgRes = await request(app.getHttpServer())
        .get('/api/v1/internal/voice/agent-config')
        .set('X-TalkNex-Internal-Secret', INTERNAL_SECRET)
        .query({ organizationId: 'org-alpha-1', agentId: agent.id })
        .expect(200);
      expect(cfgRes.body.data.id).toBe(agent.id);

      const orgBefore = await prisma.organization.findUnique({
        where: { id: 'org-alpha-1' }
      });
      const balanceBefore = BigInt(orgBefore.walletBalancePaise);

      // Post-call completion hook (90 seconds -> 2 billable minutes * 200 paise * 1.6x = 640 paise)
      const callRecordId = crypto.randomUUID();
      const completeRes = await request(app.getHttpServer())
        .post('/api/v1/internal/voice/calls/completed')
        .set('X-TalkNex-Internal-Secret', INTERNAL_SECRET)
        .send({
          callRecordId,
          organizationId: 'org-alpha-1',
          agentId: agent.id,
          livekitRoomName: 'room-postcall-001',
          channel: VoiceChannel.PSTN_SIP,
          durationSeconds: 90,
          sttProvider: 'sarvam',
          llmProvider: 'gemini_flash',
          ttsProvider: 'cartesia',
          amdResult: 'HUMAN',
          endedReason: 'COMPLETED',
          latencyP50Ms: 430,
          turns: [
            {
              turnIndex: 1,
              speaker: 'USER',
              text: 'Mujhe Bandra mein 2 BHK dekhna hai, budget 90 lakh hai, kal site visit book karo.',
              language: 'hinglish',
              vadMs: 55,
              sttMs: 110,
              ragMs: 18,
              llmTtftMs: 140,
              ttsTtfbMs: 95
            }
          ],
          qualification: {
            temperature: LeadTemperature.HOT,
            score: 92,
            budget: '₹90 Lakh',
            authority: 'Primary Decision Maker',
            need: '2 BHK Residential Unit',
            timeline: 'Tomorrow',
            languageDetected: 'hinglish',
            summary: 'High-intent buyer for 2 BHK in Bandra with ₹90 Lakh budget.',
            nextAction: 'Confirm site visit tomorrow via WhatsApp.'
          }
        })
        .expect(201);

      expect(completeRes.body.data.billedPaise).toBe('640');
      expect(completeRes.body.data.qualification.temperature).toBe(LeadTemperature.HOT);
      expect(completeRes.body.data.qualification.score).toBe(92);

      const orgAfter = await prisma.organization.findUnique({
        where: { id: 'org-alpha-1' }
      });
      expect(BigInt(orgAfter.walletBalancePaise)).toBe(balanceBefore - 640n);

      // Verify /api/v1/app/leads returns the qualified lead + Portal DTO alignment
      const leadsRes = await request(app.getHttpServer())
        .get('/api/v1/app/leads')
        .query({ temperature: 'HOT' })
        .set('Cookie', [`talknex_access=${alphaCookie}`])
        .expect(200);
      expect(leadsRes.body.data.items.length).toBeGreaterThanOrEqual(1);
      expect(leadsRes.body.data.items[0].score).toBe(92);
      expect(leadsRes.body.data.items[0]).toHaveProperty('callerNumber');
      expect(leadsRes.body.data.items[0].callRecord).toBeDefined();
      expect(leadsRes.body.data.items[0].callRecord).toHaveProperty('callerNumber');

      // Agent-only transcript without USER speech must score COLD <= 15 (never HOT)
      const agentOnlyCallId = crypto.randomUUID();
      const agentOnlyRes = await request(app.getHttpServer())
        .post('/api/v1/internal/voice/calls/completed')
        .set('X-TalkNex-Internal-Secret', INTERNAL_SECRET)
        .send({
          callRecordId: agentOnlyCallId,
          organizationId: 'org-alpha-1',
          agentId: agent.id,
          livekitRoomName: 'room-agent-only-1',
          channel: VoiceChannel.PSTN_SIP,
          durationSeconds: 12,
          turns: [
            {
              turnIndex: 1,
              speaker: 'AGENT',
              text: 'Namaste! Would you like to book a site visit for ₹90 lakh 2 BHK?'
            }
          ]
        })
        .expect(201);
      expect(agentOnlyRes.body.data.qualification.temperature).toBe(LeadTemperature.COLD);
      expect(agentOnlyRes.body.data.qualification.score).toBeLessThanOrEqual(15);
      expect(agentOnlyRes.body.data.qualification.summary).toContain('No customer response recorded');

      const leadQualId = leadsRes.body.data.items[0].id;

      // Cross-tenant CRM sync must fail 404 for Org Beta
      await request(app.getHttpServer())
        .post(`/api/v1/app/leads/${leadQualId}/sync-crm`)
        .set('Cookie', [`talknex_access=${betaCookie}`, `talknex_csrf=${betaCsrf}`])
        .set('X-CSRF-Token', betaCsrf)
        .expect(404);

      // Org Alpha CRM sync queues delivery
      const syncRes = await request(app.getHttpServer())
        .post(`/api/v1/app/leads/${leadQualId}/sync-crm`)
        .set('Cookie', [`talknex_access=${alphaCookie}`, `talknex_csrf=${alphaCsrf}`])
        .set('X-CSRF-Token', alphaCsrf)
        .expect(201);
      expect(syncRes.body.data.crmSyncStatus).toBe('QUEUED');

      // Verify /api/v1/app/calls, /api/v1/app/overview, and /api/v1/app/settings
      const callsRes = await request(app.getHttpServer())
        .get('/api/v1/app/calls')
        .set('Cookie', [`talknex_access=${alphaCookie}`])
        .expect(200);
      expect(callsRes.body.data.items.length).toBeGreaterThanOrEqual(1);

      const overviewRes = await request(app.getHttpServer())
        .get('/api/v1/app/overview')
        .set('Cookie', [`talknex_access=${alphaCookie}`])
        .expect(200);
      expect(overviewRes.body.data.kpis.hotLeads).toBeGreaterThanOrEqual(1);
      expect(Array.isArray(overviewRes.body.data.urgentQueue)).toBe(true);
      expect(Array.isArray(overviewRes.body.data.callVolumeTrend)).toBe(true);
      expect(overviewRes.body.data.callVolumeTrend.length).toBe(7);

      const settingsRes = await request(app.getHttpServer())
        .patch('/api/v1/app/settings')
        .set('Cookie', [`talknex_access=${alphaCookie}`, `talknex_csrf=${alphaCsrf}`])
        .set('X-CSRF-Token', alphaCsrf)
        .send({
          organizationName: 'Emperor Demo Realty Updated',
          phone: '+919820099988',
          traiWindowStartIst: '09:30',
          traiWindowEndIst: '20:30',
          dndScrubbingEnabled: true
        })
        .expect(200);
      expect(settingsRes.body.data.phone).toBe('+919820099988');
      expect(settingsRes.body.data.organizationName).toBe('Emperor Demo Realty Updated');
      expect(settingsRes.body.data.traiWindowStartIst).toBe('09:30');
      expect(settingsRes.body.data.traiWindowEndIst).toBe('20:30');
      expect(settingsRes.body.data.dndScrubbingEnabled).toBe(true);

      // Internal voice tool hooks: book-appointment & send-whatsapp-brochure
      const apptRes = await request(app.getHttpServer())
        .post('/api/v1/internal/voice/tools/book-appointment')
        .set('X-TalkNex-Internal-Secret', INTERNAL_SECRET)
        .send({
          callRecordId,
          organizationId: 'org-alpha-1',
          customerName: 'Rohan Verma',
          phoneNumber: '+919876543210',
          preferredSlot: 'Tomorrow 4:00 PM'
        })
        .expect(201);
      expect(apptRes.body.data.booked).toBe(true);

      const brochureRes = await request(app.getHttpServer())
        .post('/api/v1/internal/voice/tools/send-whatsapp-brochure')
        .set('X-TalkNex-Internal-Secret', INTERNAL_SECRET)
        .send({
          callRecordId,
          organizationId: 'org-alpha-1',
          phoneNumber: '+919876543210'
        })
        .expect(201);
      expect(brochureRes.body.data.sent).toBe(true);

      // Verify CRM webhook delivery was queued
      const deliveries = await prisma.webhookDelivery.findMany({
        where: { organizationId: 'org-alpha-1', eventType: 'lead.qualified' }
      });
      expect(deliveries.length).toBeGreaterThanOrEqual(1);
      expect(deliveries[0].status).toBe(WebhookDeliveryStatus.PENDING);
    });

    it('enforces PSTN SIP REFER vs WhatsApp WebRTC Inbox transfer split (never bridges WhatsApp to PSTN)', async () => {
      // 1. PSTN_SIP -> SIP_REFER
      const pstnTransfer = await request(app.getHttpServer())
        .post('/api/v1/internal/voice/tools/transfer-human')
        .set('X-TalkNex-Internal-Secret', INTERNAL_SECRET)
        .send({
          callRecordId: 'call-pstn-transfer-1',
          organizationId: 'org-alpha-1',
          roomName: 'room-pstn-1',
          channel: VoiceChannel.PSTN_SIP,
          targetPhone: '+919820012345',
          reason: 'Needs senior loan specialist'
        })
        .expect(201);

      expect(pstnTransfer.body.data.transferMode).toBe('SIP_REFER');
      expect(pstnTransfer.body.data.transferUri).toBe('tel:+919820012345');

      // 1b. PSTN_SIP with sipReferExecuted=true -> skips duplicate SIP REFER and logs audit
      const pstnAlreadyExecuted = await request(app.getHttpServer())
        .post('/api/v1/internal/voice/tools/transfer-human')
        .set('X-TalkNex-Internal-Secret', INTERNAL_SECRET)
        .send({
          callRecordId: 'call-pstn-transfer-2',
          organizationId: 'org-alpha-1',
          roomName: 'room-pstn-2',
          channel: VoiceChannel.PSTN_SIP,
          targetPhone: '+919820012345',
          sipReferExecuted: true,
          reason: 'Voice engine already executed SIP REFER'
        })
        .expect(201);
      expect(pstnAlreadyExecuted.body.data.transferMode).toBe('SIP_REFER');
      expect(pstnAlreadyExecuted.body.data.sipReferExecuted).toBe(true);

      // 2. WHATSAPP -> WEBRTC_INBOX (never SIP_REFER!)
      const waCallId = 'call-wa-transfer-1';
      const waTransfer = await request(app.getHttpServer())
        .post('/api/v1/internal/voice/tools/transfer-human')
        .set('X-TalkNex-Internal-Secret', INTERNAL_SECRET)
        .send({
          callRecordId: waCallId,
          organizationId: 'org-alpha-1',
          roomName: 'wa-room-transfer-1',
          channel: VoiceChannel.WHATSAPP,
          reason: 'Customer wants live advisor on WhatsApp call'
        })
        .expect(201);

      expect(waTransfer.body.data.transferMode).toBe('WEBRTC_INBOX');
      expect(waTransfer.body.data.inboxUrl).toBe('/app/inbox');

      // Portal advisor sees transfer in /api/v1/app/inbox/transfers (with agentName & summary) and accepts it
      const inboxList = await request(app.getHttpServer())
        .get('/api/v1/app/inbox/transfers')
        .set('Cookie', [`talknex_access=${alphaCookie}`])
        .expect(200);
      const waAlert = inboxList.body.data.find((a: any) => a.callRecordId === waCallId);
      expect(waAlert).toBeDefined();
      expect(waAlert).toHaveProperty('agentName');
      expect(waAlert.summary).toContain('live advisor');

      const acceptRes = await request(app.getHttpServer())
        .post(`/api/v1/app/inbox/transfers/${waCallId}/accept`)
        .set('Cookie', [`talknex_access=${alphaCookie}`, `talknex_csrf=${alphaCsrf}`])
        .set('X-CSRF-Token', alphaCsrf)
        .expect(201);

      expect(acceptRes.body.data.roomName).toBe('wa-room-transfer-1');
      expect(acceptRes.body.data.transferMode).toBe('WEBRTC_INBOX');
    });
  });
});
