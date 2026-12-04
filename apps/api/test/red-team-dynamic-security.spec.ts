import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/infrastructure/database/prisma.service';
import { configureApp } from '../src/common/app-config';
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

describe('ESS Security Fortress (12-Vector Red-Team) & 100% Dynamic Telemetry Suite', () => {
  let app: INestApplication;
  let prisma: InMemoryPrismaService;

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    delete process.env.TRUST_PROXY_HOPS;
    process.env.CORS_ORIGIN = 'http://localhost:3000,https://talknex.emperorsmartsolutions.com';
    process.env.JWT_ACCESS_SECRET = 'test_redteam_jwt_access_secret_min_32_chars';
    process.env.ENCRYPTION_KEY =
      '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
    process.env.INTERNAL_SERVICE_SECRET = 'test_redteam_internal_metrics_secret_32ch';
    process.env.RATE_LIMIT_TTL = '60';
    process.env.RATE_LIMIT_MAX = '120';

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
  });

  afterAll(async () => {
    await app.close();
  });

  it('Vector 1 & 2: enforces progressive login lockout & rate-limit headers even under X-Forwarded-For spoofing', async () => {
    let lastRes: request.Response | null = null;
    for (let i = 1; i <= 6; i++) {
      lastRes = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .set('X-Forwarded-For', `198.51.100.${i}`)
        .send({ email: 'lockout-probe@talknex.com', password: 'WrongPassword#123' });
    }
    expect(lastRes).not.toBeNull();
    expect(lastRes!.status).toBe(429);
    expect(lastRes!.headers['x-ratelimit-limit']).toBeDefined();
    expect(lastRes!.headers['x-ratelimit-remaining']).toBeDefined();
  });

  it('Vector 3: rejects alg:none JWT, immediately revokes access on org suspension across JWT + refresh + /me', async () => {
    // alg:none forged JWT
    const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
    const payload = Buffer.from(JSON.stringify({ sub: 'user_super', role: 'SUPER_ADMIN' })).toString('base64url');
    await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${header}.${payload}.`)
      .expect(401);

    // Login as Super Admin & Customer (beta)
    const adminLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'admin@talknex.com', password: 'TalkNexAdmin#2026!' })
      .expect(200);
    const adminAccess = extractCookie(adminLogin.headers['set-cookie'], 'talknex_access')!;
    const adminCsrf = extractCookie(adminLogin.headers['set-cookie'], 'talknex_csrf')!;

    const custLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'beta@talknex.com', password: 'TalkNexClient#2026!' })
      .expect(200);
    const custAccess = extractCookie(custLogin.headers['set-cookie'], 'talknex_access')!;
    const custRefresh = extractCookie(custLogin.headers['set-cookie'], 'talknex_refresh')!;
    const betaOrgId = custLogin.body.data.organization.id as string;

    // Suspend beta org via Super Admin
    await request(app.getHttpServer())
      .patch(`/api/v1/admin/organizations/${betaOrgId}/status`)
      .set('Cookie', [`talknex_access=${adminAccess}`, `talknex_csrf=${adminCsrf}`])
      .set('X-CSRF-Token', adminCsrf)
      .send({ status: 'SUSPENDED' })
      .expect(200);

    // Active JWT is immediately blocked (403)
    await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Cookie', [`talknex_access=${custAccess}`])
      .expect(403);

    // Refresh token is also blocked (401 revoked or 403 suspended)
    const refreshRes = await request(app.getHttpServer())
      .post('/api/v1/auth/refresh')
      .set('Cookie', [`talknex_refresh=${custRefresh}`]);
    expect([401, 403]).toContain(refreshRes.status);

    // Restore ACTIVE for clean state
    await request(app.getHttpServer())
      .patch(`/api/v1/admin/organizations/${betaOrgId}/status`)
      .set('Cookie', [`talknex_access=${adminAccess}`, `talknex_csrf=${adminCsrf}`])
      .set('X-CSRF-Token', adminCsrf)
      .send({ status: 'ACTIVE' })
      .expect(200);
  });

  it('Vector 5 & 6: blocks BFLA on Admin CMS and rejects mass-assignment unknown fields (400)', async () => {
    const custLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'client@talknex.com', password: 'TalkNexClient#2026!' })
      .expect(200);
    const custAccess = extractCookie(custLogin.headers['set-cookie'], 'talknex_access')!;

    // Customer cannot access Admin CMS
    await request(app.getHttpServer())
      .get('/api/v1/admin/cms/pages')
      .set('Cookie', [`talknex_access=${custAccess}`])
      .expect(403);

    // Mass assignment rejected on register
    await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        name: 'Attacker',
        email: 'attacker@example.com',
        password: 'StrongPassword#2026',
        organizationName: 'Evil Corp',
        industry: 'Tech',
        role: 'SUPER_ADMIN',
        isAdmin: true
      })
      .expect(400);

    // Mass assignment rejected on Admin CMS FAQ creation
    const adminLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'admin@talknex.com', password: 'TalkNexAdmin#2026!' })
      .expect(200);
    const adminAccess = extractCookie(adminLogin.headers['set-cookie'], 'talknex_access')!;
    const adminCsrf = extractCookie(adminLogin.headers['set-cookie'], 'talknex_csrf')!;

    await request(app.getHttpServer())
      .post('/api/v1/admin/cms/faqs')
      .set('Cookie', [`talknex_access=${adminAccess}`, `talknex_csrf=${adminCsrf}`])
      .set('X-CSRF-Token', adminCsrf)
      .send({
        question: 'Valid question text?',
        answer: 'Valid answer text here.',
        injectedForbiddenProp: 'hacked'
      })
      .expect(400);
  });

  it('Vector 7 & 8: enforces strict security headers, blocks cross-origin CSRF mutations, and locks /health/metrics', async () => {
    // Public /health returns security headers & no x-powered-by
    const healthRes = await request(app.getHttpServer()).get('/api/v1/health').expect(200);
    expect(healthRes.headers['x-powered-by']).toBeUndefined();
    expect(healthRes.headers['x-content-type-options']).toBe('nosniff');
    expect(healthRes.headers['x-frame-options']).toBe('DENY');
    expect(healthRes.headers['content-security-policy']).toContain("default-src 'none'");
    expect(healthRes.headers['permissions-policy']).toContain('camera=()');

    // Public /health/metrics MUST return 401
    await request(app.getHttpServer()).get('/api/v1/health/metrics').expect(401);

    // /health/metrics with valid INTERNAL_SERVICE_SECRET returns 200 Prometheus text
    const metricsRes = await request(app.getHttpServer())
      .get('/api/v1/health/metrics')
      .set('Authorization', `Bearer ${process.env.INTERNAL_SERVICE_SECRET}`)
      .expect(200);
    expect(metricsRes.text).toContain('talknex_calls_total');

    // Cookie mutation with spoofed cross-site Origin MUST be blocked 403 even with matching CSRF token
    const adminLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'admin@talknex.com', password: 'TalkNexAdmin#2026!' })
      .expect(200);
    const adminAccess = extractCookie(adminLogin.headers['set-cookie'], 'talknex_access')!;
    const adminCsrf = extractCookie(adminLogin.headers['set-cookie'], 'talknex_csrf')!;

    await request(app.getHttpServer())
      .post('/api/v1/admin/cms/revalidate')
      .set('Origin', 'https://evil-attacker.example')
      .set('Cookie', [`talknex_access=${adminAccess}`, `talknex_csrf=${adminCsrf}`])
      .set('X-CSRF-Token', adminCsrf)
      .send({})
      .expect(403);
  });

  it('100% Dynamic Telemetry & CMS Loop: /public/platform-stats returns honest null latency when 0 calls and CMS section edits propagate immediately', async () => {
    const statsRes = await request(app.getHttpServer())
      .get('/api/v1/public/platform-stats')
      .expect(200);
    expect(statsRes.body.data.totalCallsHandled).toBe(0);
    expect(statsRes.body.data.measuredAvgLatencyMs).toBeNull();
    expect(typeof statsRes.body.data.activePlansCount).toBe('number');

    const adminLogin = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'admin@talknex.com', password: 'TalkNexAdmin#2026!' })
      .expect(200);
    const adminAccess = extractCookie(adminLogin.headers['set-cookie'], 'talknex_access')!;
    const adminCsrf = extractCookie(adminLogin.headers['set-cookie'], 'talknex_csrf')!;

    // Create a dynamic CMS page & section
    const pageRes = await request(app.getHttpServer())
      .post('/api/v1/admin/cms/pages')
      .set('Cookie', [`talknex_access=${adminAccess}`, `talknex_csrf=${adminCsrf}`])
      .set('X-CSRF-Token', adminCsrf)
      .send({ slug: 'live-proof-page', title: 'Live Proof Page' })
      .expect(201);
    const pageId = pageRes.body.data.id as string;

    const secRes = await request(app.getHttpServer())
      .post(`/api/v1/admin/cms/pages/${pageId}/sections`)
      .set('Cookie', [`talknex_access=${adminAccess}`, `talknex_csrf=${adminCsrf}`])
      .set('X-CSRF-Token', adminCsrf)
      .send({
        sectionKey: 'hero',
        heading: 'Initial Dynamic Heading',
        subheading: 'live from db',
        content: { eyebrow: 'Verified' }
      })
      .expect(201);
    const sectionId = secRes.body.data.id as string;

    // Update section heading
    await request(app.getHttpServer())
      .patch(`/api/v1/admin/cms/pages/${pageId}/sections/${sectionId}`)
      .set('Cookie', [`talknex_access=${adminAccess}`, `talknex_csrf=${adminCsrf}`])
      .set('X-CSRF-Token', adminCsrf)
      .send({ heading: 'Updated Live Heading From Super Admin' })
      .expect(200);

    // Public GET /pages/live-proof-page reflects the exact DB update immediately
    const pubPage = await request(app.getHttpServer())
      .get('/api/v1/pages/live-proof-page')
      .expect(200);
    expect(pubPage.body.data.sections[0].heading).toBe('Updated Live Heading From Super Admin');
  });
});
