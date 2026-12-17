import * as crypto from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/common/app-config';
import { EncryptionService } from '../src/infrastructure/crypto/encryption.service';
import { PrismaService } from '../src/infrastructure/database/prisma.service';
import { ConvozaBridgeService } from '../src/modules/convoza-bridge/convoza-bridge.service';
import { ConvozaChatBrainService } from '../src/modules/convoza-bridge/convoza-chat-brain.service';
import { classifyWhatsAppCallPermissionReply } from '../src/modules/call-now/call-now.service';
import { WhatsAppCallingService } from '../src/modules/whatsapp-calling/whatsapp-calling.service';
import {
  EMPERORNEXUS_KNOWLEDGE_DOCS,
  EMPERORNEXUS_SYSTEM_PROMPT
} from '../prisma/seed-ess-sales-agent';
import { InMemoryPrismaService } from './helpers/in-memory-prisma';

function extractCookie(setCookies: string[] | string | undefined, name: string): string | null {
  const list = Array.isArray(setCookies) ? setCookies : setCookies ? [setCookies] : [];
  for (const raw of list) {
    if (raw.startsWith(`${name}=`)) {
      return raw.split(';')[0].slice(name.length + 1);
    }
  }
  return null;
}

describe('EmperorNexus Website Embed Widget, Call Now WhatsApp Permission & Flagship Assets Suite', () => {
  let app: INestApplication;
  let prisma: InMemoryPrismaService;
  let encryptionService: EncryptionService;
  let whatsAppService: WhatsAppCallingService;
  let convozaBridgeService: ConvozaBridgeService;
  let chatBrainService: ConvozaChatBrainService;

  let flagshipOrgId: string;
  let flagshipAgentId: string;
  let widgetKey: string;
  const BRIDGE_SECRET = 'bridge_secret_test_key_min_32_characters_long';
  const CONVOZA_ORG_ID = 'convoza-org-flagship-1';

  function signConvozaWebhook(bodyObj: Record<string, unknown>) {
    const rawBody = JSON.stringify(bodyObj);
    const timestamp = String(Date.now());
    const nonce = crypto.randomBytes(16).toString('hex');
    const sigHex = crypto
      .createHmac('sha256', BRIDGE_SECRET)
      .update(`${timestamp}.${nonce}.${rawBody}`)
      .digest('hex');

    return {
      headers: {
        'content-type': 'application/json',
        'x-ess-bridge-org': flagshipOrgId,
        'x-ess-timestamp': timestamp,
        'x-ess-nonce': nonce,
        'x-ess-bridge-signature': `sha256=${sigHex}`
      },
      rawBody,
      bodyObj
    };
  }

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    delete process.env.TRUST_PROXY_HOPS;
    process.env.CORS_ORIGIN = 'http://localhost:3000,https://emperornexus.com';
    process.env.NEXT_PUBLIC_SITE_URL = 'https://emperornexus.com';
    process.env.JWT_ACCESS_SECRET = 'test_widget_callnow_jwt_secret_min_32_chars';
    process.env.ENCRYPTION_KEY =
      '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
    process.env.INTERNAL_SERVICE_SECRET = 'test_widget_callnow_internal_secret_32ch';
    process.env.VOICE_SANDBOX_MODE = 'true';
    process.env.RATE_LIMIT_TTL = '60';
    process.env.RATE_LIMIT_MAX = '500';

    prisma = new InMemoryPrismaService();
    await prisma.seedTestUsers();

    // Seed flagship EmperorNexus org, agent, knowledge chunk, and widget config
    const flagshipOrg = await prisma.organization.create({
      data: {
        id: 'org-emperornexus-flagship',
        name: 'EmperorNexus',
        slug: 'emperor-nexus',
        businessEmail: 'sales@emperornexus.com',
        phone: '+91 63591 20081',
        industry: 'AI Voice, Chat & Automation SaaS',
        status: 'ACTIVE',
        walletBalancePaise: 5000000n,
        reservedPaise: 0n
      }
    });
    flagshipOrgId = flagshipOrg.id;

    const flagshipAgent = await prisma.voiceAgent.create({
      data: {
        id: 'agent-riya-emperornexus',
        organizationId: flagshipOrgId,
        name: 'Riya — EmperorNexus AI Consultant',
        industry: 'AI Voice, Chat & Automation SaaS',
        languagePrimary: 'hi-IN',
        supportedLanguages: ['hi-IN', 'en-IN', 'gu-IN'],
        systemPrompt: EMPERORNEXUS_SYSTEM_PROMPT,
        greetingMessage:
          'नमस्ते! मैं रिया बोल रही हूँ EmperorNexus से। क्या आप AI Voice Calls, AI Chat और website script के बारे में जानना चाहेंगे?',
        sttProvider: 'sarvam',
        llmProvider: 'groq',
        ttsProvider: 'sarvam_bulbul',
        voiceId: 'priya',
        isPublicShowcase: true,
        isActive: true
      }
    });
    flagshipAgentId = flagshipAgent.id;

    const widgetCfg = await prisma.websiteWidgetConfig.create({
      data: {
        organizationId: flagshipOrgId,
        defaultAgentId: flagshipAgentId,
        publicKey: 'enx_pub_emperornexus_flagship',
        enabled: true,
        allowedOrigins: ['https://external-client.example', 'https://emperornexus.com'],
        allowAnyOrigin: false,
        brandTitle: 'EmperorNexus AI',
        welcomeMessage: 'Hi! Ask a question, start a voice call, or request a callback.',
        accentColor: '#963DFF',
        position: 'right',
        enableVoiceCall: true,
        enableAiChat: true,
        enableCallNow: true
      }
    });
    widgetKey = widgetCfg.publicKey;

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule]
    })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .compile();

    app = moduleFixture.createNestApplication({ rawBody: true });
    configureApp(app);
    await app.init();

    encryptionService = app.get(EncryptionService);
    whatsAppService = app.get(WhatsAppCallingService);
    convozaBridgeService = app.get(ConvozaBridgeService);
    chatBrainService = app.get(ConvozaChatBrainService);

    await prisma.convozaBridgeConfig.create({
      data: {
        organizationId: flagshipOrgId,
        enabled: true,
        convozaBaseUrl: 'https://convoza.emperorsmartsolutions.com',
        convozaOrgId: CONVOZA_ORG_ID,
        encryptedBridgeSecret: encryptionService.encrypt(BRIDGE_SECRET),
        defaultPhoneNumberId: 'wa_phone_flagship_1',
        syncCallSummaries: true,
        routeBrochureViaConvoza: true
      }
    });
  });

  afterAll(async () => {
    await app.close();
  });

  describe('Widget Auth, Origin Allowlist, CORS & Portal Management', () => {
    it('returns 401 for missing or invalid widget key, and rejects query ?key= on POST', async () => {
      await request(app.getHttpServer()).get('/api/v1/widget/config').expect(401);

      await request(app.getHttpServer())
        .get('/api/v1/widget/config')
        .set('X-Widget-Key', 'enx_pub_does_not_exist')
        .set('Origin', 'https://external-client.example')
        .expect(401);

      // Query param key is disallowed on POST mutations (must use X-Widget-Key header)
      await request(app.getHttpServer())
        .post(`/api/v1/widget/chat?key=${widgetKey}`)
        .set('Origin', 'https://external-client.example')
        .send({ message: 'Hello' })
        .expect(401);
    });

    it('enforces Case A & Case B origin rules (403 on mismatch/empty/missing-origin, 200 on allowlisted origin)', async () => {
      // Unallowlisted Origin -> 403
      await request(app.getHttpServer())
        .get('/api/v1/widget/config')
        .set('X-Widget-Key', widgetKey)
        .set('Origin', 'https://unauthorized-site.example')
        .expect(403);

      // Unallowlisted Referer -> 403
      await request(app.getHttpServer())
        .get('/api/v1/widget/config')
        .set('X-Widget-Key', widgetKey)
        .set('Referer', 'https://unauthorized-site.example/pricing')
        .expect(403);

      // Valid Origin + mismatched Referer -> 403 (both headers must be allowlisted)
      await request(app.getHttpServer())
        .get('/api/v1/widget/config')
        .set('X-Widget-Key', widgetKey)
        .set('Origin', 'https://external-client.example')
        .set('Referer', 'https://unauthorized-site.example/embed')
        .expect(403);

      // Missing Origin & Referer when allowAnyOrigin === false -> 403
      await request(app.getHttpServer())
        .get('/api/v1/widget/config')
        .set('X-Widget-Key', widgetKey)
        .expect(403);

      // Allowlisted Origin + query key on GET -> 200 + CORP cross-origin + CORS header
      const res = await request(app.getHttpServer())
        .get(`/api/v1/widget/config?key=${widgetKey}`)
        .set('Origin', 'https://external-client.example')
        .expect(200);

      expect(res.headers['access-control-allow-origin']).toBe('https://external-client.example');
      expect(res.headers['access-control-allow-credentials']).toBeUndefined();
      expect(res.headers['cross-origin-resource-policy']).toBe('cross-origin');
      expect(res.body.data.publicKey).toBe(widgetKey);
      expect(res.body.data.organizationName).toBe('EmperorNexus');
      expect(res.body.data.defaultAgent.name).toBe('Riya — EmperorNexus AI Consultant');
      expect(res.body.data.defaultAgent.systemPrompt).toBeUndefined();
    });

    it('blocks non-widget cross-origin CORS requests while allowing widget preflight', async () => {
      await request(app.getHttpServer())
        .options('/api/v1/widget/chat')
        .set('Origin', 'https://any-customer-site.example')
        .set('Access-Control-Request-Method', 'POST')
        .set('Access-Control-Request-Headers', 'Content-Type, X-Widget-Key')
        .expect(204);

      await request(app.getHttpServer())
        .get('/api/v1/auth/me')
        .set('Origin', 'https://evil-attacker.example')
        .expect(403);
    });

    it('rejects disabled widget (403) and empty allowedOrigins when Origin is present (403), then allows headless when allowAnyOrigin=true', async () => {
      await prisma.websiteWidgetConfig.update({
        where: { organizationId: flagshipOrgId },
        data: { enabled: false }
      });

      await request(app.getHttpServer())
        .get('/api/v1/widget/config')
        .set('X-Widget-Key', widgetKey)
        .set('Origin', 'https://external-client.example')
        .expect(403);

      // Host-header spoofing must NOT bypass empty allowedOrigins when allowAnyOrigin=false
      await request(app.getHttpServer())
        .get('/api/v1/widget/config')
        .set('X-Widget-Key', widgetKey)
        .set('Host', 'attacker.example')
        .set('Origin', 'https://attacker.example')
        .expect(403);

      // Re-enable with empty allowedOrigins and allowAnyOrigin=false -> 403 for unknown origin
      await prisma.websiteWidgetConfig.update({
        where: { organizationId: flagshipOrgId },
        data: { enabled: true, allowedOrigins: [], allowAnyOrigin: false }
      });

      await request(app.getHttpServer())
        .get('/api/v1/widget/config')
        .set('X-Widget-Key', widgetKey)
        .set('Origin', 'https://external-client.example')
        .expect(403);

      // Host-header spoofing must NOT bypass empty allowedOrigins when allowAnyOrigin=false
      await request(app.getHttpServer())
        .get('/api/v1/widget/config')
        .set('X-Widget-Key', widgetKey)
        .set('Host', 'attacker.example')
        .set('Origin', 'https://attacker.example')
        .expect(403);

      // allowAnyOrigin=true allows headless call with X-Widget-Key header
      await prisma.websiteWidgetConfig.update({
        where: { organizationId: flagshipOrgId },
        data: { allowAnyOrigin: true }
      });

      await request(app.getHttpServer())
        .get('/api/v1/widget/config')
        .set('X-Widget-Key', widgetKey)
        .expect(200);

      // Restore strict allowlist for remaining tests
      await prisma.websiteWidgetConfig.update({
        where: { organizationId: flagshipOrgId },
        data: {
          allowAnyOrigin: false,
          allowedOrigins: ['https://external-client.example', 'https://emperornexus.com']
        }
      });
    });

    it('handles POST /widget/chat and POST /widget/voice-token for allowlisted origin', async () => {
      const chatRes = await request(app.getHttpServer())
        .post('/api/v1/widget/chat')
        .set('X-Widget-Key', widgetKey)
        .set('Origin', 'https://external-client.example')
        .send({
          message: 'Tell me about EmperorNexus pricing plans',
          visitorName: 'Meera'
        })
        .expect(201);

      expect(chatRes.body.data.agentName).toBe('Riya — EmperorNexus AI Consultant');
      expect(typeof chatRes.body.data.reply).toBe('string');
      expect(chatRes.body.data.reply.length).toBeGreaterThan(10);

      const voiceRes = await request(app.getHttpServer())
        .post('/api/v1/widget/voice-token')
        .set('X-Widget-Key', widgetKey)
        .set('Origin', 'https://external-client.example')
        .send({ callerName: 'Meera', language: 'en-IN' })
        .expect(201);

      expect(voiceRes.body.data.sandboxMode).toBe(true);
      expect(voiceRes.body.data.agentName).toBe('Riya — EmperorNexus AI Consultant');
      expect(voiceRes.body.data.roomName).toMatch(/^emperornexus-web-/);
    });

    it('lets authenticated portal tenant manage /app/widget and rotate widget key', async () => {
      const loginRes = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ email: 'client@talknex.com', password: 'TalkNexClient#2026!', portal: 'customer' })
        .expect(200);
      const rawSetCookies = loginRes.headers['set-cookie'];
      const cookieList = Array.isArray(rawSetCookies)
        ? rawSetCookies
        : rawSetCookies
          ? [String(rawSetCookies)]
          : [];
      const csrf = extractCookie(cookieList, 'talknex_csrf') || '';
      const cookies = cookieList.map((c) => c.split(';')[0]).join('; ');

      const getRes = await request(app.getHttpServer())
        .get('/api/v1/app/widget')
        .set('Cookie', cookies)
        .expect(200);

      expect(getRes.body.data.config.publicKey).toMatch(/^enx_pub_/);
      expect(getRes.body.data.embedSnippet).toContain('https://emperornexus.com/embed/widget.js');

      const oldKey = getRes.body.data.config.publicKey;

      const putRes = await request(app.getHttpServer())
        .put('/api/v1/app/widget')
        .set('Cookie', cookies)
        .set('X-CSRF-Token', csrf)
        .send({
          allowedOrigins: ['https://alpha-shop.in'],
          brandTitle: 'Alpha Support AI',
          accentColor: '#963DFF',
          position: 'left'
        })
        .expect(200);

      expect(putRes.body.data.config.allowedOrigins).toEqual(['https://alpha-shop.in']);
      expect(putRes.body.data.config.brandTitle).toBe('Alpha Support AI');
      expect(putRes.body.data.config.position).toBe('left');

      const rotateRes = await request(app.getHttpServer())
        .post('/api/v1/app/widget/rotate-key')
        .set('Cookie', cookies)
        .set('X-CSRF-Token', csrf)
        .expect(201);

      const newKey = rotateRes.body.data.config.publicKey;
      expect(newKey).toMatch(/^enx_pub_/);
      expect(newKey).not.toBe(oldKey);

      // Old key is immediately rejected, new key works
      await request(app.getHttpServer())
        .get('/api/v1/widget/config')
        .set('X-Widget-Key', oldKey)
        .set('Origin', 'https://alpha-shop.in')
        .expect(401);

      await request(app.getHttpServer())
        .get('/api/v1/widget/config')
        .set('X-Widget-Key', newKey)
        .set('Origin', 'https://alpha-shop.in')
        .expect(200);
    });
  });

  describe('"Call Now" WhatsApp Permission Flow (Positive, Negative, Ambiguous, Expired, Concurrency & Fallback)', () => {
    it('sends WhatsApp Hi permission with 0 calls before confirmation, then starts exactly 1 voice call on YES reply', async () => {
      const greetingSpy = jest
        .spyOn(whatsAppService, 'sendCallNowPermissionGreeting')
        .mockResolvedValue({
          sent: true,
          sandbox: true,
          messageId: 'wamid.perm.001',
          routedViaConvoza: false,
          templateName: 'call_now_permission_request',
          greetingText: 'Hi Karan!'
        });

      const callsBefore = await prisma.callRecord.count({ where: { organizationId: flagshipOrgId } });

      const submitRes = await request(app.getHttpServer())
        .post('/api/v1/public/call-now')
        .send({
          name: 'Karan Patel',
          phone: '9825011001',
          topic: 'Interested in Growth Plan',
          preferredChannel: 'WHATSAPP',
          idempotencyKey: 'callnow-idem-001'
        })
        .expect(201);

      expect(submitRes.body.data.status).toBe('PENDING_WHATSAPP_PERMISSION');
      expect(submitRes.body.data.whatsappSent).toBe(true);
      expect(submitRes.body.data.deduplicated).toBe(false);
      expect(greetingSpy).toHaveBeenCalledTimes(1);

      // CRITICAL INVARIANT: ZERO voice calls before WhatsApp confirmation!
      const callsAfterSubmit = await prisma.callRecord.count({
        where: { organizationId: flagshipOrgId }
      });
      expect(callsAfterSubmit).toBe(callsBefore);

      // Non-PII status check via public GET
      const statusRes = await request(app.getHttpServer())
        .get(`/api/v1/public/call-now/${submitRes.body.data.requestId}`)
        .expect(200);
      expect(statusRes.body.data.status).toBe('PENDING_WHATSAPP_PERMISSION');
      expect(statusRes.body.data.visitorName).toBeUndefined();
      expect(statusRes.body.data.phoneNormalized).toBeUndefined();
      expect(statusRes.body.data.topic).toBeUndefined();

      // Duplicate submission within active window returns deduplicated=true without second WhatsApp message
      const dupSubmit = await request(app.getHttpServer())
        .post('/api/v1/public/call-now')
        .send({
          name: 'Karan Patel',
          phone: '+91 98250 11001',
          idempotencyKey: 'callnow-idem-002'
        })
        .expect(201);
      expect(dupSubmit.body.data.deduplicated).toBe(true);
      expect(dupSubmit.body.data.requestId).toBe(submitRes.body.data.requestId);
      expect(greetingSpy).toHaveBeenCalledTimes(1);

      // Ambiguous reply ("What are your prices?") keeps PENDING and places 0 calls
      const ambigSigned = signConvozaWebhook({
        convozaOrgId: CONVOZA_ORG_ID,
        contactPhone: '+919825011001',
        messageText: 'What are your prices?'
      });
      const ambigRes = await request(app.getHttpServer())
        .post('/api/v1/integrations/convoza/whatsapp-reply')
        .set(ambigSigned.headers)
        .send(ambigSigned.bodyObj)
        .expect(200);
      expect(ambigRes.body.handled).toBe(false);
      expect(ambigRes.body.status).toBe('PENDING_WHATSAPP_PERMISSION');
      expect(ambigRes.body.callInitiated).toBe(false);
      expect(
        await prisma.callRecord.count({ where: { organizationId: flagshipOrgId } })
      ).toBe(callsBefore);

      // Concurrent duplicate YES webhooks -> strictly ONE CallRecord created!
      const yes1 = signConvozaWebhook({
        convozaOrgId: CONVOZA_ORG_ID,
        contactPhone: '+919825011001',
        messageText: 'YES, call me now'
      });
      const yes2 = signConvozaWebhook({
        convozaOrgId: CONVOZA_ORG_ID,
        contactPhone: '+919825011001',
        messageText: 'Yes'
      });

      const [r1, r2] = await Promise.all([
        request(app.getHttpServer())
          .post('/api/v1/integrations/convoza/whatsapp-reply')
          .set(yes1.headers)
          .send(yes1.bodyObj),
        request(app.getHttpServer())
          .post('/api/v1/integrations/convoza/whatsapp-reply')
          .set(yes2.headers)
          .send(yes2.bodyObj)
      ]);

      expect(r1.status).toBe(200);
      expect(r2.status).toBe(200);
      const initiatedCount = [r1.body, r2.body].filter((b) => b.callInitiated === true).length;
      expect(initiatedCount).toBe(1);

      const callsAfterConfirm = await prisma.callRecord.count({
        where: { organizationId: flagshipOrgId }
      });
      expect(callsAfterConfirm).toBe(callsBefore + 1);

      const finalStatus = await request(app.getHttpServer())
        .get(`/api/v1/public/call-now/${submitRes.body.data.requestId}`)
        .expect(200);
      expect(finalStatus.body.data.status).toBe('CALL_INITIATED');
      expect(finalStatus.body.data.callRecordId).toBeTruthy();

      greetingSpy.mockRestore();
    });

    it('marks DECLINED on NO reply and enforces 120s per-phone cooldown without placing any voice call', async () => {
      const greetingSpy = jest
        .spyOn(whatsAppService, 'sendCallNowPermissionGreeting')
        .mockResolvedValue({
          sent: true,
          sandbox: true,
          messageId: 'wamid.perm.002',
          routedViaConvoza: false,
          templateName: 'call_now_permission_request',
          greetingText: 'Hi!'
        });

      const callsBefore = await prisma.callRecord.count({ where: { organizationId: flagshipOrgId } });

      const widgetCallNow = await request(app.getHttpServer())
        .post('/api/v1/widget/call-now')
        .set('X-Widget-Key', widgetKey)
        .set('Origin', 'https://external-client.example')
        .send({
          name: 'Sneha Joshi',
          phone: '+919825022002',
          topic: 'Product demo'
        })
        .expect(201);

      // Zero PII on widget status endpoint
      const widgetStatus = await request(app.getHttpServer())
        .get(`/api/v1/widget/call-now/${widgetCallNow.body.data.requestId}`)
        .set('X-Widget-Key', widgetKey)
        .set('Origin', 'https://external-client.example')
        .expect(200);
      expect(widgetStatus.body.data.status).toBe('PENDING_WHATSAPP_PERMISSION');
      expect(widgetStatus.body.data.visitorName).toBeUndefined();
      expect(widgetStatus.body.data.phoneNormalized).toBeUndefined();

      // Visitor replies "Not now"
      const noSigned = signConvozaWebhook({
        convozaOrgId: CONVOZA_ORG_ID,
        contactPhone: '+919825022002',
        messageText: 'Not now'
      });
      const declineRes = await request(app.getHttpServer())
        .post('/api/v1/integrations/convoza/whatsapp-reply')
        .set(noSigned.headers)
        .send(noSigned.bodyObj)
        .expect(200);
      expect(declineRes.body.status).toBe('DECLINED');
      expect(declineRes.body.callInitiated).toBe(false);

      expect(
        await prisma.callRecord.count({ where: { organizationId: flagshipOrgId } })
      ).toBe(callsBefore);

      // Subsequent submission for same phone within 120s cooldown hits 429
      await request(app.getHttpServer())
        .post('/api/v1/widget/call-now')
        .set('X-Widget-Key', widgetKey)
        .set('Origin', 'https://external-client.example')
        .send({
          name: 'Sneha Joshi',
          phone: '+919825022002'
        })
        .expect(429);

      greetingSpy.mockRestore();
    });

    it('marks EXPIRED when permission window elapsed and places 0 calls', async () => {
      const greetingSpy = jest
        .spyOn(whatsAppService, 'sendCallNowPermissionGreeting')
        .mockResolvedValue({
          sent: true,
          sandbox: true,
          messageId: 'wamid.perm.003',
          routedViaConvoza: false,
          templateName: 'call_now_permission_request',
          greetingText: 'Hi!'
        });

      const subRes = await request(app.getHttpServer())
        .post('/api/v1/public/call-now')
        .send({
          name: 'Vikram Desai',
          phone: '+919825033003'
        })
        .expect(201);

      // Force expiry in DB
      await prisma.callNowRequest.update({
        where: { id: subRes.body.data.requestId },
        data: { expiresAt: new Date(Date.now() - 60_000) }
      });

      const callsBefore = await prisma.callRecord.count({ where: { organizationId: flagshipOrgId } });

      const yesExpired = signConvozaWebhook({
        convozaOrgId: CONVOZA_ORG_ID,
        contactPhone: '+919825033003',
        messageText: 'YES'
      });
      const expRes = await request(app.getHttpServer())
        .post('/api/v1/integrations/convoza/whatsapp-reply')
        .set(yesExpired.headers)
        .send(yesExpired.bodyObj)
        .expect(200);

      expect(expRes.body.status).toBe('EXPIRED');
      expect(expRes.body.callInitiated).toBe(false);
      expect(
        await prisma.callRecord.count({ where: { organizationId: flagshipOrgId } })
      ).toBe(callsBefore);

      greetingSpy.mockRestore();
    });

    it('falls back to Graph/sandbox dispatch when CONVOZA bridge returns routedViaConvoza=true with sent=false', async () => {
      const bridgeSpy = jest
        .spyOn(convozaBridgeService, 'sendTemplateViaConvoza')
        .mockResolvedValue({ routedViaConvoza: true, sent: false, wamid: '' });

      const res = await whatsAppService.sendCallNowPermissionGreeting({
        organizationId: flagshipOrgId,
        toNumber: '+919825044004',
        visitorName: 'Rohan',
        brandName: 'EmperorNexus'
      });

      expect(bridgeSpy).toHaveBeenCalledTimes(1);
      expect(res.sent).toBe(true);
      expect(res.sandbox).toBe(true);
      expect(res.routedViaConvoza).toBe(false);
      expect(res.messageId).toMatch(/^wamid\.sandbox\./);

      bridgeSpy.mockRestore();
    });

    it('classifies Hindi and Gujarati Unicode permission replies accurately without falling back to AMBIGUOUS', () => {
      expect(classifyWhatsAppCallPermissionReply({ messageText: 'हाँ' })).toBe('CONFIRM');
      expect(classifyWhatsAppCallPermissionReply({ messageText: 'जी' })).toBe('CONFIRM');
      expect(classifyWhatsAppCallPermissionReply({ messageText: 'હા' })).toBe('CONFIRM');
      expect(classifyWhatsAppCallPermissionReply({ messageText: 'ચોક્કસ' })).toBe('CONFIRM');

      expect(classifyWhatsAppCallPermissionReply({ messageText: 'नहीं' })).toBe('DECLINE');
      expect(classifyWhatsAppCallPermissionReply({ messageText: 'मत' })).toBe('DECLINE');
      expect(classifyWhatsAppCallPermissionReply({ messageText: 'નહીં' })).toBe('DECLINE');
      expect(classifyWhatsAppCallPermissionReply({ messageText: 'ના' })).toBe('DECLINE');

      expect(classifyWhatsAppCallPermissionReply({ messageText: 'What are your prices?' })).toBe(
        'AMBIGUOUS'
      );
    });

    it('rejects invalid phone numbers (+0001234567 and 1234567890) with 400 Bad Request on public & widget Call Now', async () => {
      for (const badPhone of ['+0001234567', '1234567890']) {
        await request(app.getHttpServer())
          .post('/api/v1/public/call-now')
          .send({ name: 'Test User', phone: badPhone })
          .expect(400);

        await request(app.getHttpServer())
          .post('/api/v1/widget/call-now')
          .set('X-Widget-Key', widgetKey)
          .set('Origin', 'https://external-client.example')
          .send({ name: 'Test User', phone: badPhone })
          .expect(400);
      }
    });
  });

  describe('Flagship EmperorNexus AI Sales Agent & Branded WhatsApp Assets', () => {
    it('rebrands flagship sales agent & knowledge docs to EmperorNexus with zero ESS sales positioning', () => {
      expect(EMPERORNEXUS_SYSTEM_PROMPT).toContain('EmperorNexus');
      expect(EMPERORNEXUS_SYSTEM_PROMPT).toContain('emperornexus.com');
      expect(EMPERORNEXUS_SYSTEM_PROMPT).not.toMatch(/Emperor Smart Solutions/i);

      expect(EMPERORNEXUS_KNOWLEDGE_DOCS).toHaveLength(6);
      for (const doc of EMPERORNEXUS_KNOWLEDGE_DOCS) {
        expect(doc.title).not.toMatch(/Emperor Smart Solutions/i);
        expect(doc.content).not.toMatch(/Emperor Smart Solutions/i);
      }
      expect(EMPERORNEXUS_KNOWLEDGE_DOCS.map((d) => d.content).join(' ')).toContain(
        'send_whatsapp_brochure'
      );
    });

    it('dispatches branded EmperorNexus plan brochure, feature cards & setup guides via internal voice tool', async () => {
      const mediaSpy = jest
        .spyOn(convozaBridgeService, 'sendMediaViaConvoza')
        .mockResolvedValue({ routedViaConvoza: true, sent: true, wamid: 'wamid.convoza.media.1' });

      const resBrochure = await request(app.getHttpServer())
        .post('/api/v1/internal/voice/tools/send-whatsapp-brochure')
        .set('X-TalkNex-Internal-Secret', process.env.INTERNAL_SERVICE_SECRET || '')
        .send({
          callRecordId: 'call-flagship-1',
          organizationId: flagshipOrgId,
          agentId: flagshipAgentId,
          phoneNumber: '+919825011001',
          assetType: 'plan_brochure'
        })
        .expect(201);

      expect(resBrochure.body.data.sent).toBe(true);
      expect(resBrochure.body.data.assetsDispatched[0].mediaUrl).toBe(
        'https://emperornexus.com/brand/emperornexus-plan-brochure.png'
      );

      const resSetup = await request(app.getHttpServer())
        .post('/api/v1/internal/voice/tools/send-whatsapp-brochure')
        .set('X-TalkNex-Internal-Secret', process.env.INTERNAL_SERVICE_SECRET || '')
        .send({
          callRecordId: 'call-flagship-1',
          organizationId: flagshipOrgId,
          agentId: flagshipAgentId,
          phoneNumber: '+919825011001',
          assetType: 'all_setup_guides'
        })
        .expect(201);

      expect(resSetup.body.data.assetsDispatched).toHaveLength(2);
      expect(resSetup.body.data.assetsDispatched.map((a: any) => a.assetKey)).toEqual([
        'setup_script_embed',
        'setup_call_now'
      ]);

      mediaSpy.mockRestore();
    });

    it('intercepts send_whatsapp_brochure inside ConvozaChatBrainService, attaches media & dispatches on WhatsApp', async () => {
      const llmSpy = jest
        .spyOn(chatBrainService as any, 'invokeChatCompletion')
        .mockResolvedValueOnce({
          content: '',
          toolCalls: [
            {
              id: 'tc_brochure_1',
              name: 'send_whatsapp_brochure',
              arguments: JSON.stringify({
                asset_type: 'all_features',
                caption: 'Here are the EmperorNexus platform feature cards!'
              })
            }
          ]
        })
        .mockResolvedValueOnce({
          content:
            'I have shared all 3 EmperorNexus feature cards on your WhatsApp! Would you like our pricing brochure too?',
          toolCalls: []
        });

      const candidatesSpy = jest
        .spyOn(chatBrainService as any, 'resolveLlmCandidates')
        .mockResolvedValue([{ key: 'mock', url: 'https://mock', apiKey: 'k', model: 'm' }]);

      const mediaSpy = jest
        .spyOn(convozaBridgeService, 'sendMediaViaConvoza')
        .mockResolvedValue({ routedViaConvoza: true, sent: true, wamid: 'wamid.chat.media' });

      const reply = await chatBrainService.generateUnifiedChatReply(flagshipOrgId, {
        message: 'Please send me your feature cards on WhatsApp',
        agentId: flagshipAgentId,
        contactPhone: '+919825011001',
        contactName: 'Karan'
      });

      expect(reply.agentName).toBe('Riya — EmperorNexus AI Consultant');
      expect(reply.toolsExecuted).toHaveLength(1);
      expect(reply.toolsExecuted[0].toolName).toBe('send_whatsapp_brochure');
      expect(reply.mediaAttachments).toHaveLength(3);
      expect(reply.mediaAttachments?.map((a) => a.assetKey)).toEqual([
        'feature_voice_calls',
        'feature_ai_chat',
        'feature_script_api'
      ]);
      expect(mediaSpy).toHaveBeenCalledTimes(3);

      llmSpy.mockRestore();
      candidatesSpy.mockRestore();
      mediaSpy.mockRestore();
    });
  });
});
