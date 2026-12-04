import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import * as crypto from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/infrastructure/database/prisma.service';
import { CacheService } from '../src/infrastructure/cache/cache.service';
import { EncryptionService } from '../src/infrastructure/crypto/encryption.service';
import { WalletService } from '../src/modules/wallet/wallet.service';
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

describe('TalkNex Security, Auth, Cache & Concurrent Wallet Test Suite', () => {
  let app: INestApplication;
  let prisma: InMemoryPrismaService;
  let walletService: WalletService;
  let encryptionService: EncryptionService;
  let cacheService: CacheService;

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    delete process.env.TRUST_PROXY_HOPS;
    process.env.CORS_ORIGIN = 'http://localhost:3000,https://talknex.com';
    process.env.JWT_ACCESS_SECRET = 'test_jwt_access_secret_at_least_32_chars_long';
    process.env.ENCRYPTION_KEY =
      '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
    process.env.RAZORPAY_KEY_SECRET = 'rzp_test_secret_key_12345';
    process.env.VOICE_SANDBOX_MODE = 'false';
    process.env.RATE_LIMIT_TTL = '60';
    process.env.RATE_LIMIT_MAX = '100';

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

    walletService = moduleFixture.get<WalletService>(WalletService);
    encryptionService = moduleFixture.get<EncryptionService>(EncryptionService);
    cacheService = moduleFixture.get<CacheService>(CacheService);
  });

  afterAll(async () => {
    await app.close();
  });

  describe('1. LocalStoreService Removal & Static Invariants', () => {
    it('local-store.service.ts is deleted and cache.service.ts uses SCAN (not KEYS *)', () => {
      const localStorePath = path.resolve(
        __dirname,
        '../src/infrastructure/database/local-store.service.ts'
      );
      expect(fs.existsSync(localStorePath)).toBe(false);

      const cacheCode = fs.readFileSync(
        path.resolve(__dirname, '../src/infrastructure/cache/cache.service.ts'),
        'utf8'
      );
      expect(cacheCode).toContain('.scan(');
      expect(cacheCode).not.toContain('redisClient.keys');
      expect(cacheCode).toContain('maxEntries = 1000');

      const adminGuardCode = fs.readFileSync(
        path.resolve(__dirname, '../src/modules/admin/guards/admin-auth.guard.ts'),
        'utf8'
      );
      expect(adminGuardCode).not.toContain('talknex_super_admin_secret_2026');
    });
  });

  describe('2. Unauthenticated, Role & Cross-Tenant Access Control', () => {
    it('rejects unauthenticated requests to /api/v1/admin/* and /api/v1/app/* with 401', async () => {
      await request(app.getHttpServer()).get('/api/v1/admin/overview').expect(401);
      await request(app.getHttpServer()).get('/api/v1/admin/organizations').expect(401);
      await request(app.getHttpServer()).get('/api/v1/app/wallet').expect(401);
      await request(app.getHttpServer()).get('/api/v1/auth/me').expect(401);
    });

    it('rejects CUSTOMER role on /api/v1/admin/* with 403 and enforces PermissionsGuard', async () => {
      const clientLogin = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ email: 'client@talknex.com', password: 'TalkNexClient#2026!' })
        .expect(200);

      const clientAccess = extractCookie(clientLogin.headers['set-cookie'], 'talknex_access');
      expect(clientAccess).toBeTruthy();

      await request(app.getHttpServer())
        .get('/api/v1/admin/overview')
        .set('Cookie', [`talknex_access=${clientAccess}`])
        .expect(403);

      const financeLogin = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ email: 'finance@talknex.com', password: 'TalkNexAdmin#2026!' })
        .expect(200);

      const financeAccess = extractCookie(financeLogin.headers['set-cookie'], 'talknex_access');
      await request(app.getHttpServer())
        .get('/api/v1/admin/billing/transactions')
        .set('Cookie', [`talknex_access=${financeAccess}`])
        .expect(200);

      await request(app.getHttpServer())
        .get('/api/v1/admin/users')
        .set('Cookie', [`talknex_access=${financeAccess}`])
        .expect(403);
    });

    it('enforces MEMBER role 403 on wallet billing mutations and rejects spoofed organizationId', async () => {
      const memberLogin = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ email: 'member@talknex.com', password: 'TalkNexClient#2026!' })
        .expect(200);

      const memberAccess = extractCookie(memberLogin.headers['set-cookie'], 'talknex_access')!;
      const memberCsrf = extractCookie(memberLogin.headers['set-cookie'], 'talknex_csrf')!;

      await request(app.getHttpServer())
        .post('/api/v1/app/wallet/topup/order')
        .set('Cookie', [`talknex_access=${memberAccess}`, `talknex_csrf=${memberCsrf}`])
        .set('X-CSRF-Token', memberCsrf)
        .send({ amountInr: 500 })
        .expect(403);

      const loginAlpha = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ email: 'client@talknex.com', password: 'TalkNexClient#2026!' })
        .expect(200);

      const accessAlpha = extractCookie(loginAlpha.headers['set-cookie'], 'talknex_access')!;
      const csrfAlpha = extractCookie(loginAlpha.headers['set-cookie'], 'talknex_csrf')!;

      const walletRes = await request(app.getHttpServer())
        .get('/api/v1/app/wallet')
        .set('Cookie', [`talknex_access=${accessAlpha}`])
        .expect(200);

      expect(walletRes.body.data.organizationId).toBe('org-alpha-1');

      // Spoofed organizationId property rejected by strict ValidationPipe (forbidNonWhitelisted: true)
      await request(app.getHttpServer())
        .post('/api/v1/app/wallet/topup/order')
        .set('Cookie', [`talknex_access=${accessAlpha}`, `talknex_csrf=${csrfAlpha}`])
        .set('X-CSRF-Token', csrfAlpha)
        .send({ amountInr: 500, organizationId: 'org-beta-2' })
        .expect(400);
    });
  });

  describe('3. Strict CORS, CSRF, Razorpay Order-Binding & Refresh Token Rotation', () => {
    it('rejects foreign Origin headers with 403 and allows configured CORS_ORIGIN', async () => {
      await request(app.getHttpServer())
        .get('/api/v1/health')
        .set('Origin', 'https://evil-attacker.example')
        .expect(403);

      const okRes = await request(app.getHttpServer())
        .get('/api/v1/health')
        .set('Origin', 'http://localhost:3000')
        .expect(200);

      expect(okRes.headers['access-control-allow-origin']).toBe('http://localhost:3000');
    });

    it('enforces CSRF, server-stored Razorpay order amount-binding, and 409 replay protection', async () => {
      const loginRes = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ email: 'client@talknex.com', password: 'TalkNexClient#2026!' })
        .expect(200);

      const access = extractCookie(loginRes.headers['set-cookie'], 'talknex_access')!;
      const csrf = extractCookie(loginRes.headers['set-cookie'], 'talknex_csrf')!;

      // Mutation without X-CSRF-Token fails 403
      await request(app.getHttpServer())
        .post('/api/v1/app/wallet/topup/order')
        .set('Cookie', [`talknex_access=${access}`, `talknex_csrf=${csrf}`])
        .send({ amountInr: 500 })
        .expect(403);

      // Step 1: Create authoritative server order for ₹500
      const orderRes = await request(app.getHttpServer())
        .post('/api/v1/app/wallet/topup/order')
        .set('Cookie', [`talknex_access=${access}`, `talknex_csrf=${csrf}`])
        .set('X-CSRF-Token', csrf)
        .send({ amountInr: 500 })
        .expect(201);

      const orderId = orderRes.body.data.orderId;
      expect(orderId).toBeTruthy();
      expect(orderRes.body.data.amountPaise).toBe('50000');

      const paymentId = 'pay_valid_001';
      const sig = crypto
        .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET!)
        .update(`${orderId}|${paymentId}`)
        .digest('hex');

      // Step 2: Tampering amountInr (₹5000 vs ₹500 order) fails 400
      await request(app.getHttpServer())
        .post('/api/v1/app/wallet/topup')
        .set('Cookie', [`talknex_access=${access}`, `talknex_csrf=${csrf}`])
        .set('X-CSRF-Token', csrf)
        .set('X-Razorpay-Signature', sig)
        .send({
          amountInr: 5000,
          idempotencyKey: 'rzp-tamper-amt-001',
          razorpayOrderId: orderId,
          razorpayPaymentId: paymentId
        })
        .expect(400);

      // Step 3: Valid Razorpay order + payment + HMAC succeeds (201)
      const topupRes = await request(app.getHttpServer())
        .post('/api/v1/app/wallet/topup')
        .set('Cookie', [`talknex_access=${access}`, `talknex_csrf=${csrf}`])
        .set('X-CSRF-Token', csrf)
        .set('X-Razorpay-Signature', sig)
        .send({
          amountInr: 500,
          idempotencyKey: 'rzp-valid-sig-001',
          razorpayOrderId: orderId,
          razorpayPaymentId: paymentId
        })
        .expect(201);

      expect(topupRes.body.data.walletBalancePaise).toBe('550000');

      // Step 4: Replaying same paymentId with a new idempotencyKey returns 409 Conflict
      await request(app.getHttpServer())
        .post('/api/v1/app/wallet/topup')
        .set('Cookie', [`talknex_access=${access}`, `talknex_csrf=${csrf}`])
        .set('X-CSRF-Token', csrf)
        .set('X-Razorpay-Signature', sig)
        .send({
          amountInr: 500,
          idempotencyKey: 'rzp-replay-sig-002',
          razorpayOrderId: orderId,
          razorpayPaymentId: paymentId
        })
        .expect(409);
    });

    it('rotates refresh tokens and revokes entire session family on token reuse', async () => {
      const loginRes = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ email: 'beta@talknex.com', password: 'TalkNexClient#2026!' })
        .expect(200);

      const refresh1 = extractCookie(loginRes.headers['set-cookie'], 'talknex_refresh');
      expect(refresh1).toBeTruthy();

      const refreshRes = await request(app.getHttpServer())
        .post('/api/v1/auth/refresh')
        .set('Cookie', [`talknex_refresh=${refresh1}`])
        .expect(200);

      const refresh2 = extractCookie(refreshRes.headers['set-cookie'], 'talknex_refresh');
      expect(refresh2).toBeTruthy();
      expect(refresh2).not.toBe(refresh1);

      await request(app.getHttpServer())
        .post('/api/v1/auth/refresh')
        .set('Cookie', [`talknex_refresh=${refresh1}`])
        .expect(401);

      await request(app.getHttpServer())
        .post('/api/v1/auth/refresh')
        .set('Cookie', [`talknex_refresh=${refresh2}`])
        .expect(401);
    });
  });

  describe('4. Concurrent Wallet Deductions, Holds & Zero-Debit Idempotency', () => {
    it('50 parallel deductions on a funded account never produce negative balance or double-spend', async () => {
      const org = await prisma.organization.create({
        data: {
          id: 'org-concurrency-test',
          name: 'Concurrency Test Org',
          slug: 'concurrency-test-org',
          businessEmail: 'conc@talknex.com',
          industry: 'SaaS',
          status: 'ACTIVE',
          walletBalancePaise: 10000n,
          reservedPaise: 0n
        }
      });

      const attempts = Array.from({ length: 50 }, (_, idx) =>
        walletService
          .debitCallUsage({
            organizationId: org.id,
            amountPaise: 500n,
            idempotencyKey: `parallel-debit-${idx}`,
            multiplierBps: 100,
            description: `Parallel call ${idx}`
          })
          .then((res) => ({ ok: true as const, res }))
          .catch((err) => ({ ok: false as const, err }))
      );

      const results = await Promise.all(attempts);
      expect(results.filter((r) => r.ok).length).toBe(20);
      expect(results.filter((r) => !r.ok).length).toBe(30);

      const updatedOrg = await prisma.organization.findUnique({ where: { id: org.id } });
      expect(updatedOrg.walletBalancePaise).toBe(0n);

      const entries = await prisma.walletLedgerEntry.findMany({
        where: { organizationId: org.id }
      });
      const sumAll = entries.reduce((acc: bigint, e: any) => acc + BigInt(e.deltaPaise), 0n);
      expect(sumAll).toBe(0n);

      const retry = await walletService.debitCallUsage({
        organizationId: org.id,
        amountPaise: 500n,
        idempotencyKey: 'parallel-debit-0',
        multiplierBps: 100,
        description: 'Retry call 0'
      });
      expect(retry.deduplicated).toBe(true);
    });

    it('concurrent reserve holds + overrun settlement preserves reservedPaise <= walletBalancePaise & zero-debit is idempotent', async () => {
      const org = await prisma.organization.create({
        data: {
          id: 'org-hold-invariant-test',
          name: 'Hold Invariant Org',
          slug: 'hold-invariant-org',
          businessEmail: 'hold@talknex.com',
          industry: 'SaaS',
          status: 'ACTIVE',
          walletBalancePaise: 1000n,
          reservedPaise: 0n
        }
      });

      await Promise.all([
        walletService.reserveCallFunds({
          organizationId: org.id,
          amountPaise: 500n,
          idempotencyKey: 'hold-c1',
          callRecordId: 'call-1',
          description: 'Hold call 1'
        }),
        walletService.reserveCallFunds({
          organizationId: org.id,
          amountPaise: 500n,
          idempotencyKey: 'hold-c2',
          callRecordId: 'call-2',
          description: 'Hold call 2'
        })
      ]);

      // Call 1 overruns (800n billed > 500n hold) while Call 2 still holds 500n
      await walletService.settleCallReservation({
        organizationId: org.id,
        reservedAmountPaise: 500n,
        actualBilledPaise: 800n,
        idempotencyKey: 'settle-c1',
        callRecordId: 'call-1',
        description: 'Settle call 1'
      });

      const midOrg = await prisma.organization.findUnique({ where: { id: org.id } });
      expect(midOrg.walletBalancePaise).toBe(500n);
      expect(midOrg.reservedPaise).toBe(500n);
      expect(midOrg.reservedPaise <= midOrg.walletBalancePaise).toBe(true);

      // Call 2 settles with 0n billed (unanswered/cancelled), then replayed -> must NOT release twice
      const firstZero = await walletService.settleCallReservation({
        organizationId: org.id,
        reservedAmountPaise: 500n,
        actualBilledPaise: 0n,
        idempotencyKey: 'settle-c2',
        callRecordId: 'call-2',
        description: 'Settle call 2 zero'
      });
      expect(firstZero.deduplicated).toBe(false);

      const secondZero = await walletService.settleCallReservation({
        organizationId: org.id,
        reservedAmountPaise: 500n,
        actualBilledPaise: 0n,
        idempotencyKey: 'settle-c2-replay',
        callRecordId: 'call-2',
        description: 'Settle call 2 replay'
      });
      expect(secondZero.deduplicated).toBe(true);

      const finalOrg = await prisma.organization.findUnique({ where: { id: org.id } });
      expect(finalOrg.reservedPaise).toBe(0n);
      expect(finalOrg.walletBalancePaise).toBe(500n);
    });
  });

  describe('5. Admin DTO Validation, Ledger Credit, Health & Prometheus Metrics', () => {
    it('validates admin payloads with 400, writes double-entry ledger on org creation, and exposes Prometheus metrics', async () => {
      const adminLogin = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ email: 'admin@talknex.com', password: 'TalkNexAdmin#2026!' })
        .expect(200);

      const adminAccess = extractCookie(adminLogin.headers['set-cookie'], 'talknex_access')!;
      const adminCsrf = extractCookie(adminLogin.headers['set-cookie'], 'talknex_csrf')!;

      // Empty {} body rejected with 400 BadRequest (never 500)
      await request(app.getHttpServer())
        .post('/api/v1/admin/organizations')
        .set('Cookie', [`talknex_access=${adminAccess}`, `talknex_csrf=${adminCsrf}`])
        .set('X-CSRF-Token', adminCsrf)
        .send({})
        .expect(400);

      // Negative walletBalanceInr rejected with 400
      await request(app.getHttpServer())
        .post('/api/v1/admin/organizations')
        .set('Cookie', [`talknex_access=${adminAccess}`, `talknex_csrf=${adminCsrf}`])
        .set('X-CSRF-Token', adminCsrf)
        .send({
          name: 'Negative Wallet Org',
          businessEmail: 'neg@talknex.com',
          industry: 'SaaS',
          walletBalanceInr: -500
        })
        .expect(400);

      // Creating org with initial balance writes balanced WalletLedgerEntry rows
      const orgCreateRes = await request(app.getHttpServer())
        .post('/api/v1/admin/organizations')
        .set('Cookie', [`talknex_access=${adminAccess}`, `talknex_csrf=${adminCsrf}`])
        .set('X-CSRF-Token', adminCsrf)
        .send({
          name: 'Ledger Credited Org',
          businessEmail: 'ledger@talknex.com',
          industry: 'Finance',
          walletBalanceInr: 1000
        })
        .expect(201);

      expect(orgCreateRes.body.data.walletBalancePaise).toBe('100000');
      const ledgerRows = await prisma.walletLedgerEntry.findMany({
        where: { organizationId: orgCreateRes.body.data.id }
      });
      expect(ledgerRows.length).toBe(2);
      expect(ledgerRows.reduce((s: bigint, r: any) => s + BigInt(r.deltaPaise), 0n)).toBe(0n);

      // Real health & Prometheus metrics
      const healthRes = await request(app.getHttpServer())
        .get('/api/v1/admin/health')
        .set('Cookie', [`talknex_access=${adminAccess}`])
        .expect(200);
      expect(healthRes.body.data.services.length).toBeGreaterThanOrEqual(3);

      // Unauthenticated /health/metrics must be rejected (401)
      await request(app.getHttpServer()).get('/api/v1/health/metrics').expect(401);

      const metricsRes = await request(app.getHttpServer())
        .get('/api/v1/health/metrics')
        .set('Cookie', [`talknex_access=${adminAccess}`])
        .expect(200);
      expect(metricsRes.text).toContain('talknex_sip_trunk_active_channels{');
      expect(metricsRes.text).toContain('talknex_calls_active{channel="WHATSAPP"}');
      expect(metricsRes.text).toContain('talknex_calls_total{channel="PSTN_SIP",status="COMPLETED"}');
      expect(metricsRes.text).toContain('talknex_billing_revenue_paise_total');
      expect(metricsRes.text).toContain('talknex_billing_estimated_cost_paise_total{component="total"}');
      expect(metricsRes.text).toContain('talknex_billing_minutes_total{');
    });
  });

  describe('6. Distributed Rate Limiter (Per-IP Spray + XFF Spoof Shield)', () => {
    it('blocks IP-spray across distinct emails and ignores spoofed X-Forwarded-For when TRUST_PROXY_HOPS=0', async () => {
      const statuses: number[] = [];
      for (let i = 0; i < 15; i++) {
        const res = await request(app.getHttpServer())
          .post('/api/v1/auth/login')
          .set('X-Forwarded-For', `198.51.100.${i + 1}`)
          .send({ email: `ip-spray-${i}@talknex.com`, password: 'WrongPassword#123' });
        statuses.push(res.status);
      }
      expect(statuses.some((s) => s === 429)).toBe(true);
    });
  });

  describe('7. Bounded LRU Cache & AES-256-GCM Encryption', () => {
    it('enforces maxEntries = 1000 on bounded LRU memory cache and supports pattern scan', async () => {
      for (let i = 0; i < 1050; i++) {
        await cacheService.set(`lru:test:${i}`, { i }, 60);
      }
      expect(cacheService.getMemorySize()).toBeLessThanOrEqual(cacheService.getMaxEntries());
      const removed = await cacheService.invalidatePattern('lru:test:*');
      expect(removed).toBeGreaterThan(0);
      expect(await cacheService.get('lru:test:1049')).toBeNull();
    });

    it('encrypts and decrypts secrets with AES-256-GCM and rejects tampered ciphertext', () => {
      const secret = 'EAAG_whatsapp_live_token_secret_123';
      const encrypted = encryptionService.encrypt(secret);
      expect(encrypted.startsWith('v1:')).toBe(true);
      expect(encryptionService.decrypt(encrypted)).toBe(secret);

      const tampered = encrypted.slice(0, -4) + 'AAAA';
      expect(() => encryptionService.decrypt(tampered)).toThrow();
    });
  });
});
