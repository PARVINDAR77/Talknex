import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/infrastructure/database/prisma.service';
import { configureApp } from '../src/common/app-config';
import { InMemoryPrismaService } from './helpers/in-memory-prisma';
import { AdminAiProvidersService } from '../src/modules/admin/services/admin-ai-providers.service';

function extractCookie(setCookies: string[] | string | undefined, name: string): string | null {
  const list = Array.isArray(setCookies) ? setCookies : setCookies ? [setCookies] : [];
  for (const raw of list) {
    if (raw.startsWith(`${name}=`)) {
      return raw.split(';')[0].slice(name.length + 1);
    }
  }
  return null;
}

async function login(app: INestApplication, email: string, password: string) {
  const res = await request(app.getHttpServer())
    .post('/api/v1/auth/login')
    .send({ email, password });
  expect(res.status).toBe(200);
  const cookies = res.headers['set-cookie'];
  const csrfToken = extractCookie(cookies, 'talknex_csrf') || '';
  const cookieHeader = Array.isArray(cookies)
    ? cookies.map((c: string) => c.split(';')[0]).join('; ')
    : String(cookies || '');
  return { cookieHeader, csrfToken };
}

describe('AI Provider Key Vault, Quota Auto-Failover & Voice Showcase Attribution', () => {
  let app: INestApplication;
  let prisma: InMemoryPrismaService;
  let providersService: AdminAiProvidersService;

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    delete process.env.TRUST_PROXY_HOPS;
    process.env.CORS_ORIGIN = 'http://localhost:3000,https://talknex.emperorsmartsolutions.com';
    process.env.JWT_ACCESS_SECRET = 'test_voice_studio_jwt_access_secret_min_32_chars';
    process.env.ENCRYPTION_KEY =
      '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
    process.env.INTERNAL_SERVICE_SECRET = 'test_voice_studio_internal_secret_32ch';
    process.env.RATE_LIMIT_TTL = '60';
    process.env.RATE_LIMIT_MAX = '200';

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
    providersService = app.get(AdminAiProvidersService);
  });

  afterAll(async () => {
    await app.close();
  });

  it('encrypts raw API keys at rest, never leaks apiKeyEncrypted, and supports 1-click set-default + quota auto-failover', async () => {
    const admin = await login(app, 'admin@talknex.com', 'TalkNexAdmin#2026!');

    const createPrimary = await request(app.getHttpServer())
      .post('/api/v1/admin/ai-providers')
      .set('Cookie', admin.cookieHeader)
      .set('X-CSRF-Token', admin.csrfToken)
      .send({
        name: 'Groq Free Tier',
        category: 'LLM',
        adapterId: 'groq_llama3',
        endpointUrl: 'https://api.groq.com/openai/v1',
        apiKey: 'gsk_test_secret_key_9988',
        accountEmail: 'karanmack5356@gmail.com',
        unitType: 'tokens',
        creditLimitUnits: 100000,
        creditLimitInr: 100,
        estimatedCostPerUnit: 0.05,
        isDefault: true,
        autoFailover: true,
        supportedModels: ['openai/gpt-oss-20b']
      });
    expect(createPrimary.status).toBe(201);
    const primaryData = createPrimary.body.data ?? createPrimary.body;
    expect(primaryData.apiKeyEncrypted).toBeUndefined();
    expect(primaryData.apiKeyMasked).toBe('****9988');
    expect(primaryData.hasEncryptedKey).toBe(true);
    expect(primaryData.isDefault).toBe(true);
    expect(primaryData.quotaStatus).toBe('OK');

    const createFallback = await request(app.getHttpServer())
      .post('/api/v1/admin/ai-providers')
      .set('Cookie', admin.cookieHeader)
      .set('X-CSRF-Token', admin.csrfToken)
      .send({
        name: 'Gemini 2.5 Flash Backup',
        category: 'LLM',
        adapterId: 'gemini_flash',
        endpointUrl: 'https://generativelanguage.googleapis.com/v1beta',
        apiKey: 'AIzaSyTestFallbackKey4422',
        accountEmail: 'karanmack5356@gmail.com',
        unitType: 'tokens',
        creditLimitUnits: 500000,
        creditLimitInr: 500,
        estimatedCostPerUnit: 0.03,
        isDefault: false,
        autoFailover: true,
        priority: 2,
        supportedModels: ['gemini-2.5-flash']
      });
    expect(createFallback.status).toBe(201);
    const fallbackData = createFallback.body.data ?? createFallback.body;
    expect(fallbackData.apiKeyEncrypted).toBeUndefined();

    const runtimeBefore = await request(app.getHttpServer())
      .get('/api/v1/internal/voice/runtime-providers')
      .set('X-TalkNex-Internal-Secret', process.env.INTERNAL_SERVICE_SECRET || '');
    expect(runtimeBefore.status).toBe(200);
    const runtimeBeforeData = runtimeBefore.body.data ?? runtimeBefore.body;
    expect(runtimeBeforeData.llm[0].adapterId).toBe('groq_llama3');
    expect(runtimeBeforeData.llm[0].apiKey).toBe('gsk_test_secret_key_9988');
    expect(runtimeBeforeData.llm[1].adapterId).toBe('gemini_flash');

    // Exhaust Groq quota -> autoFailover promotes Gemini ahead of Groq
    await prisma.aiProvider.update({
      where: { id: primaryData.id },
      data: { usedUnits: 120000, usedCostInr: 105 }
    });

    const runtimeAfterExhaustion = await providersService.getRuntimeProvidersForVoiceEngine();
    expect(runtimeAfterExhaustion.llm[0].adapterId).toBe('gemini_flash');
    expect(runtimeAfterExhaustion.llm[1].adapterId).toBe('groq_llama3');
    expect(runtimeAfterExhaustion.llm[1].quotaExhausted).toBe(true);

    // Reset usage & 1-click set-default
    const resetRes = await request(app.getHttpServer())
      .post(`/api/v1/admin/ai-providers/${primaryData.id}/reset-usage`)
      .set('Cookie', admin.cookieHeader)
      .set('X-CSRF-Token', admin.csrfToken);
    expect(resetRes.status).toBe(201);
    const resetData = resetRes.body.data ?? resetRes.body;
    expect(resetData.usedUnits).toBe(0);
    expect(resetData.quotaStatus).toBe('OK');

    const switchRes = await request(app.getHttpServer())
      .post(`/api/v1/admin/ai-providers/${fallbackData.id}/set-default`)
      .set('Cookie', admin.cookieHeader)
      .set('X-CSRF-Token', admin.csrfToken);
    expect(switchRes.status).toBe(201);
    const switchData = switchRes.body.data ?? switchRes.body;
    expect(switchData.isDefault).toBe(true);
    expect(switchData.priority).toBe(1);
  });

  it('lists public showcase agents without leaking systemPrompt and tracks per-user/org usage attribution', async () => {
    const admin = await login(app, 'admin@talknex.com', 'TalkNexAdmin#2026!');
    const client = await login(app, 'client@talknex.com', 'TalkNexClient#2026!');

    const showcaseAgent = await prisma.voiceAgent.create({
      data: {
        organizationId: 'org-alpha-1',
        name: 'Aarohi — Real Estate Advisor',
        industry: 'Real Estate',
        languagePrimary: 'hi-IN',
        supportedLanguages: ['hi-IN', 'en-IN'],
        systemPrompt: 'SECRET_INTERNAL_PROMPT_DO_NOT_LEAK',
        greetingMessage: 'Namaste! Welcome to Skyline Estates.',
        voiceId: 'anushka',
        sttProvider: 'deepgram_nova2',
        llmProvider: 'groq_llama3',
        ttsProvider: 'sarvam_tts',
        isActive: true,
        isPublicShowcase: true,
        sampleQuestions: ['What is the price of 3 BHK in Wakad?']
      }
    });

    await prisma.knowledgeDocument.create({
      data: {
        organizationId: 'org-alpha-1',
        title: 'Skyline Heights Price Sheet',
        sourceType: 'TEXT',
        status: 'READY'
      }
    });

    const listRes = await request(app.getHttpServer()).get('/api/v1/voice/showcase-agents');
    expect(listRes.status).toBe(200);
    const listData = listRes.body.data ?? listRes.body;
    expect(listData.total).toBeGreaterThanOrEqual(1);
    const found = listData.items.find((a: any) => a.id === showcaseAgent.id);
    expect(found).toBeDefined();
    expect(found.systemPrompt).toBeUndefined();
    expect(found.sampleQuestions).toContain('What is the price of 3 BHK in Wakad?');
    expect(found.knowledgeTopics).toContain('Skyline Heights Price Sheet');

    const tokenRes = await request(app.getHttpServer())
      .post('/api/v1/voice/token')
      .send({ agentId: showcaseAgent.id, callerName: 'Karan Demo Tester', language: 'hi-IN' });
    expect(tokenRes.status).toBe(201);
    const tokenData = tokenRes.body.data ?? tokenRes.body;
    expect(tokenData.agentName).toBe('Aarohi — Real Estate Advisor');
    expect(tokenData.callRecordId).toBeTruthy();

    const completeRes = await request(app.getHttpServer())
      .post('/api/v1/internal/voice/calls/completed')
      .set('X-TalkNex-Internal-Secret', process.env.INTERNAL_SERVICE_SECRET || '')
      .send({
        callRecordId: tokenData.callRecordId,
        organizationId: 'org-alpha-1',
        agentId: showcaseAgent.id,
        livekitRoomName: tokenData.roomName,
        channel: 'WEB_WEBRTC',
        durationSeconds: 95,
        sttProvider: 'deepgram_nova2',
        llmProvider: 'groq_llama3',
        ttsProvider: 'sarvam_tts',
        callerLabel: 'Karan Demo Tester',
        turns: [
          { turnIndex: 0, speaker: 'AGENT', text: 'Namaste! Welcome to Skyline Estates.' },
          { turnIndex: 1, speaker: 'USER', text: '3 BHK ka price kya hai? Site visit book karna hai.' }
        ],
        providerUsage: {
          sttAdapter: 'deepgram_nova2',
          sttSeconds: 95,
          llmAdapter: 'groq_llama3',
          llmInputTokens: 600,
          llmOutputTokens: 250,
          ttsAdapter: 'sarvam_tts',
          ttsCharacters: 180
        }
      });
    expect(completeRes.status).toBe(201);

    const attrRes = await request(app.getHttpServer())
      .get('/api/v1/admin/analytics/usage-attribution')
      .set('Cookie', admin.cookieHeader);
    expect(attrRes.status).toBe(200);
    const attrData = attrRes.body.data ?? attrRes.body;
    expect(attrData.providerLimits.length).toBeGreaterThanOrEqual(2);
    expect(attrData.byOrganization.some((o: any) => o.organizationId === 'org-alpha-1')).toBe(true);
    expect(attrData.byUser.some((u: any) => u.displayName === 'Karan Demo Tester')).toBe(true);
    expect(attrData.byAgent.some((a: any) => a.agentId === showcaseAgent.id && a.calls >= 1)).toBe(true);

    const forbiddenRes = await request(app.getHttpServer())
      .get('/api/v1/admin/analytics/usage-attribution')
      .set('Cookie', client.cookieHeader);
    expect(forbiddenRes.status).toBe(403);

    // Grounded showcase-chat uses that industry's KnowledgeChunk data & logs attribution
    await prisma.knowledgeChunk.create({
      data: {
        organizationId: 'org-alpha-1',
        documentId: 'doc-skyline',
        chunkIndex: 0,
        content: '3 BHK flat on SG Highway starts at ₹1.15 Cr with 1,850 sq ft carpet area and RERA PR/GJ/1234.'
      }
    });

    const chatRes = await request(app.getHttpServer())
      .post('/api/v1/voice/showcase-chat')
      .send({
        agentId: showcaseAgent.id,
        callerName: 'Karan Studio Tester',
        language: 'hi-IN',
        messages: [{ role: 'user', content: '3 BHK ka rate aur carpet area kya hai?' }]
      });
    expect(chatRes.status).toBe(201);
    const chatData = chatRes.body.data ?? chatRes.body;
    expect(chatData.answer).toContain('1.15 Cr');
    expect(chatData.agentName).toBe('Aarohi — Real Estate Advisor');

    // Internal schedule-callback tool persists CampaignLead.nextRetryAt + AuditLog cleanly
    const cbTargetIso = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();
    const cbRes = await request(app.getHttpServer())
      .post('/api/v1/internal/voice/tools/schedule-callback')
      .set('X-TalkNex-Internal-Secret', process.env.INTERNAL_SERVICE_SECRET || '')
      .send({
        callRecordId: tokenData.callRecordId,
        organizationId: 'org-alpha-1',
        agentId: showcaseAgent.id,
        customerName: 'Karan Demo Tester',
        phoneNumber: '+919825011001',
        scheduledForIso: cbTargetIso,
        scheduledLabelIst: 'today at 6:30 PM IST',
        delayMinutes: 120,
        reason: 'Caller busy — asked to call back after 2 hours',
        channel: 'WEB_WEBRTC'
      });
    expect(cbRes.status).toBe(201);
    const cbData = cbRes.body.data ?? cbRes.body;
    expect(cbData.scheduled).toBe(true);
    expect(cbData.scheduledLabelIst).toBe('today at 6:30 PM IST');
  });

  it('strictly isolates Super Admin (/admin/auth) and Customer (/auth) dual-session cookies in the same browser', async () => {
    // 1. Customer login UI rejects Super Admin accounts with 403
    const adminBlockedOnCustomerLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({
        email: 'admin@talknex.com',
        password: 'TalkNexAdmin#2026!',
        portal: 'customer'
      });
    expect(adminBlockedOnCustomerLogin.status).toBe(403);

    // 2. Admin login endpoint rejects Customer accounts with 403
    const customerBlockedOnAdminLogin = await request(app.getHttpServer())
      .post('/api/v1/admin/auth/login')
      .send({
        email: 'client@talknex.com',
        password: 'TalkNexClient#2026!'
      });
    expect(customerBlockedOnAdminLogin.status).toBe(403);

    // 3. Log into BOTH Super Admin (/admin/auth/login) AND Customer (/auth/login) simultaneously
    const adminLoginRes = await request(app.getHttpServer())
      .post('/api/v1/admin/auth/login')
      .send({
        email: 'admin@talknex.com',
        password: 'TalkNexAdmin#2026!'
      });
    expect(adminLoginRes.status).toBe(200);
    const adminCookies = adminLoginRes.headers['set-cookie'];
    const adminAccess = extractCookie(adminCookies, 'talknex_admin_access');
    const adminCsrf = extractCookie(adminCookies, 'talknex_admin_csrf');
    expect(adminAccess).toBeTruthy();
    expect(adminCsrf).toBeTruthy();
    expect(extractCookie(adminCookies, 'talknex_access')).toBeNull();

    const customerLoginRes = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({
        email: 'client@talknex.com',
        password: 'TalkNexClient#2026!',
        portal: 'customer'
      });
    expect(customerLoginRes.status).toBe(200);
    const custCookies = customerLoginRes.headers['set-cookie'];
    const custAccess = extractCookie(custCookies, 'talknex_access');
    const custCsrf = extractCookie(custCookies, 'talknex_csrf');
    expect(custAccess).toBeTruthy();
    expect(custCsrf).toBeTruthy();

    // 4. Send BOTH cookies in the exact same browser cookie jar -> each route resolves its own isolated identity!
    const combinedJar = `talknex_admin_access=${adminAccess}; talknex_admin_csrf=${adminCsrf}; talknex_access=${custAccess}; talknex_csrf=${custCsrf}`;

    const adminMe = await request(app.getHttpServer())
      .get('/api/v1/admin/auth/me')
      .set('Cookie', combinedJar);
    expect(adminMe.status).toBe(200);
    const adminMeData = adminMe.body.data ?? adminMe.body;
    expect(adminMeData.user.email).toBe('admin@talknex.com');

    const custMe = await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Cookie', combinedJar);
    expect(custMe.status).toBe(200);
    const custMeData = custMe.body.data ?? custMe.body;
    expect(custMeData.user.email).toBe('client@talknex.com');

    // 5. Super Admin cookie alone CANNOT access /api/v1/app/overview or show up in /api/v1/auth/me!
    const adminOnlyJar = `talknex_admin_access=${adminAccess}; talknex_admin_csrf=${adminCsrf}`;
    const publicCustomerMeWithAdminOnly = await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Cookie', adminOnlyJar);
    expect(publicCustomerMeWithAdminOnly.status).toBe(401);

    const appCallsRes = await request(app.getHttpServer())
      .get('/api/v1/app/calls')
      .set('Cookie', combinedJar);
    expect(appCallsRes.status).toBe(200);
    const appCallsData = appCallsRes.body.data ?? appCallsRes.body;
    expect(appCallsData.summary).toBeDefined();
    expect(typeof appCallsData.summary.totalSessions).toBe('number');
  });
});
