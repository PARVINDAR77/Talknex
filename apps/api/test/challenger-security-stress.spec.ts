import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import * as crypto from 'node:crypto';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/infrastructure/database/prisma.service';
import { WalletService } from '../src/modules/wallet/wallet.service';
import { configureApp } from '../src/common/app-config';
import { assertSafePublicUrl } from '../src/modules/webhooks/ssrf.util';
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

describe('Gate 2 Challenger: Security, Concurrency, SSRF & BigInt Probes', () => {
  let app: INestApplication;
  let prisma: InMemoryPrismaService;
  let walletService: WalletService;

  beforeAll(async () => {
    process.env.NODE_ENV = 'test';
    delete process.env.TRUST_PROXY_HOPS;
    process.env.CORS_ORIGIN = 'http://localhost:3000,https://talknex.com';
    process.env.JWT_ACCESS_SECRET = 'test_jwt_access_secret_at_least_32_chars_long';
    process.env.ENCRYPTION_KEY =
      '0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef';
    process.env.INTERNAL_SERVICE_SECRET = 'test_internal_voice_engine_secret_32_chars';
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
  });

  afterAll(async () => {
    await app.close();
  });

  describe('1. CSRF Bypass Probes', () => {
    it('blocks cookie mutations with mismatched/empty CSRF, logout without CSRF, and cookie+Bearer downgrade', async () => {
      const loginRes = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ email: 'client@talknex.com', password: 'TalkNexClient#2026!' })
        .expect(200);

      const access = extractCookie(loginRes.headers['set-cookie'], 'talknex_access')!;
      const csrf = extractCookie(loginRes.headers['set-cookie'], 'talknex_csrf')!;

      // Empty CSRF header
      await request(app.getHttpServer())
        .post('/api/v1/app/agents')
        .set('Cookie', [`talknex_access=${access}`, `talknex_csrf=${csrf}`])
        .set('X-CSRF-Token', '')
        .send({ name: 'Test' })
        .expect(403);

      // Wrong length CSRF header
      await request(app.getHttpServer())
        .post('/api/v1/app/agents')
        .set('Cookie', [`talknex_access=${access}`, `talknex_csrf=${csrf}`])
        .set('X-CSRF-Token', 'short')
        .send({ name: 'Test' })
        .expect(403);

      // Same-length wrong CSRF header
      const tamperedCsrf = (csrf[0] === 'a' ? 'b' : 'a') + csrf.slice(1);
      await request(app.getHttpServer())
        .post('/api/v1/app/agents')
        .set('Cookie', [`talknex_access=${access}`, `talknex_csrf=${csrf}`])
        .set('X-CSRF-Token', tamperedCsrf)
        .send({ name: 'Test' })
        .expect(403);

      // Cookie + Bearer header downgrade attempt without CSRF must still be blocked
      await request(app.getHttpServer())
        .post('/api/v1/app/agents')
        .set('Cookie', [`talknex_access=${access}`, `talknex_csrf=${csrf}`])
        .set('Authorization', `Bearer ${access}`)
        .send({ name: 'Test' })
        .expect(403);

      // Logout without X-CSRF-Token must be blocked
      await request(app.getHttpServer())
        .post('/api/v1/auth/logout')
        .set('Cookie', [`talknex_access=${access}`, `talknex_csrf=${csrf}`])
        .expect(403);
    });
  });

  describe('2. Cross-Family Refresh Token Isolation on Theft Detection', () => {
    it('revokes compromised Family A without revoking independent Family B of same user', async () => {
      const loginA = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ email: 'beta@talknex.com', password: 'TalkNexClient#2026!' })
        .expect(200);
      const loginB = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ email: 'beta@talknex.com', password: 'TalkNexClient#2026!' })
        .expect(200);

      const refreshA1 = extractCookie(loginA.headers['set-cookie'], 'talknex_refresh')!;
      const refreshB1 = extractCookie(loginB.headers['set-cookie'], 'talknex_refresh')!;

      const rotA = await request(app.getHttpServer())
        .post('/api/v1/auth/refresh')
        .set('Cookie', [`talknex_refresh=${refreshA1}`])
        .expect(200);
      const refreshA2 = extractCookie(rotA.headers['set-cookie'], 'talknex_refresh')!;

      // Replay refreshA1 -> revokes Family A
      await request(app.getHttpServer())
        .post('/api/v1/auth/refresh')
        .set('Cookie', [`talknex_refresh=${refreshA1}`])
        .expect(401);

      // refreshA2 is dead
      await request(app.getHttpServer())
        .post('/api/v1/auth/refresh')
        .set('Cookie', [`talknex_refresh=${refreshA2}`])
        .expect(401);

      // Independent Family B remains valid
      await request(app.getHttpServer())
        .post('/api/v1/auth/refresh')
        .set('Cookie', [`talknex_refresh=${refreshB1}`])
        .expect(200);
    });
  });

  describe('3. Non-Sandbox Topup, Server Order Amount-Binding & Razorpay Replay Probe', () => {
    it('requires server order, rejects missing/forged signatures, blocks amount tampering (400), and blocks replay (409)', async () => {
      const loginRes = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ email: 'client@talknex.com', password: 'TalkNexClient#2026!' })
        .expect(200);
      const access = extractCookie(loginRes.headers['set-cookie'], 'talknex_access')!;
      const csrf = extractCookie(loginRes.headers['set-cookie'], 'talknex_csrf')!;

      // Missing signature -> 403
      await request(app.getHttpServer())
        .post('/api/v1/app/wallet/topup')
        .set('Cookie', [`talknex_access=${access}`, `talknex_csrf=${csrf}`])
        .set('X-CSRF-Token', csrf)
        .send({ amountInr: 500, idempotencyKey: 'no-sig-probe-001' })
        .expect(403);

      // Forged signature -> 403
      await request(app.getHttpServer())
        .post('/api/v1/app/wallet/topup')
        .set('Cookie', [`talknex_access=${access}`, `talknex_csrf=${csrf}`])
        .set('X-CSRF-Token', csrf)
        .set('X-Razorpay-Signature', 'deadbeef'.repeat(8))
        .send({
          amountInr: 500,
          idempotencyKey: 'bad-sig-probe-001',
          razorpayOrderId: 'order_probe_1',
          razorpayPaymentId: 'pay_probe_1'
        })
        .expect(403);

      // 1. Create authoritative server-side pending order for ₹500
      const orderRes = await request(app.getHttpServer())
        .post('/api/v1/app/wallet/topup/order')
        .set('Cookie', [`talknex_access=${access}`, `talknex_csrf=${csrf}`])
        .set('X-CSRF-Token', csrf)
        .send({ amountInr: 500 })
        .expect(201);

      const orderId = orderRes.body.data.orderId as string;
      const paymentId = 'pay_replay_probe_1';
      const sig = crypto
        .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET!)
        .update(`${orderId}|${paymentId}`)
        .digest('hex');

      // 2. Tampering amountInr (5000 != 500) even with valid signature must fail 400
      await request(app.getHttpServer())
        .post('/api/v1/app/wallet/topup')
        .set('Cookie', [`talknex_access=${access}`, `talknex_csrf=${csrf}`])
        .set('X-CSRF-Token', csrf)
        .set('X-Razorpay-Signature', sig)
        .send({
          amountInr: 5000,
          idempotencyKey: 'rzp-tamper-amt-1',
          razorpayOrderId: orderId,
          razorpayPaymentId: paymentId
        })
        .expect(400);

      // 3. Unknown orderId even with valid signature must fail 400
      const unknownOrderId = 'order_forged_999';
      const unknownSig = crypto
        .createHmac('sha256', process.env.RAZORPAY_KEY_SECRET!)
        .update(`${unknownOrderId}|pay_unknown_999`)
        .digest('hex');
      await request(app.getHttpServer())
        .post('/api/v1/app/wallet/topup')
        .set('Cookie', [`talknex_access=${access}`, `talknex_csrf=${csrf}`])
        .set('X-CSRF-Token', csrf)
        .set('X-Razorpay-Signature', unknownSig)
        .send({
          amountInr: 500,
          idempotencyKey: 'rzp-unknown-order-1',
          razorpayOrderId: unknownOrderId,
          razorpayPaymentId: 'pay_unknown_999'
        })
        .expect(400);

      // 4. Legitimate capture succeeds 201
      await request(app.getHttpServer())
        .post('/api/v1/app/wallet/topup')
        .set('Cookie', [`talknex_access=${access}`, `talknex_csrf=${csrf}`])
        .set('X-CSRF-Token', csrf)
        .set('X-Razorpay-Signature', sig)
        .send({
          amountInr: 500,
          idempotencyKey: 'rzp-replay-key-1',
          razorpayOrderId: orderId,
          razorpayPaymentId: paymentId
        })
        .expect(201);

      // 5. Replaying the exact same razorpayPaymentId with a new idempotencyKey must fail 409 Conflict
      await request(app.getHttpServer())
        .post('/api/v1/app/wallet/topup')
        .set('Cookie', [`talknex_access=${access}`, `talknex_csrf=${csrf}`])
        .set('X-CSRF-Token', csrf)
        .set('X-Razorpay-Signature', sig)
        .send({
          amountInr: 500,
          idempotencyKey: 'rzp-replay-key-2',
          razorpayOrderId: orderId,
          razorpayPaymentId: paymentId
        })
        .expect(409);
    });
  });

  describe('4. 100 Parallel Wallet Deductions & Multi-Call Hold/Settle Concurrency', () => {
    it('100 parallel deductions never go negative or double-spend', async () => {
      const org = await prisma.organization.create({
        data: {
          id: 'org-stress-100',
          name: 'Stress 100 Org',
          slug: 'stress-100-org',
          businessEmail: 'stress100@talknex.com',
          industry: 'SaaS',
          status: 'ACTIVE',
          walletBalancePaise: 15000n,
          reservedPaise: 0n
        }
      });

      const results = await Promise.all(
        Array.from({ length: 100 }, (_, i) =>
          walletService
            .debitCallUsage({
              organizationId: org.id,
              amountPaise: 500n,
              idempotencyKey: `stress-100-${i}`,
              multiplierBps: 100,
              description: `Stress call ${i}`
            })
            .then(() => true)
            .catch(() => false)
        )
      );

      expect(results.filter(Boolean).length).toBe(30);
      expect(results.filter((r) => !r).length).toBe(70);

      const updated = await prisma.organization.findUnique({ where: { id: org.id } });
      expect(updated.walletBalancePaise).toBe(0n);

      const entries = await prisma.walletLedgerEntry.findMany({
        where: { organizationId: org.id }
      });
      const sum = entries.reduce((acc: bigint, e: any) => acc + BigInt(e.deltaPaise), 0n);
      expect(sum).toBe(0n);
    });

    it('concurrent reserve holds + overrun settlement preserves reservedPaise <= walletBalancePaise (chk_org_wallet_non_negative)', async () => {
      const org = await prisma.organization.create({
        data: {
          id: 'org-hold-settle-chk',
          name: 'Hold Settle Check Org',
          slug: 'hold-settle-check-org',
          businessEmail: 'holdsettle@talknex.com',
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
          idempotencyKey: 'reserve-call-1',
          description: 'Reserve call 1'
        }),
        walletService.reserveCallFunds({
          organizationId: org.id,
          amountPaise: 500n,
          idempotencyKey: 'reserve-call-2',
          description: 'Reserve call 2'
        })
      ]);

      // Call 1 finishes with overrun (800n > its 500n hold) while Call 2 still holds 500n
      const settlement = await walletService.settleCallReservation({
        organizationId: org.id,
        reservedAmountPaise: 500n,
        actualBilledPaise: 800n,
        idempotencyKey: 'settle-call-1',
        description: 'Settle call 1'
      });

      expect(settlement.debitedPaise).toBe('500');
      const after = await prisma.organization.findUnique({ where: { id: org.id } });
      expect(BigInt(after.walletBalancePaise)).toBe(500n);
      expect(BigInt(after.reservedPaise)).toBe(500n);
      expect(BigInt(after.reservedPaise)).toBeLessThanOrEqual(BigInt(after.walletBalancePaise));
    });
  });

  describe('5. BigInt JSON Serialization Across Controllers', () => {
    it('serializes BigInt fields cleanly as strings across internal, portal, and admin endpoints', async () => {
      const adminLogin = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ email: 'admin@talknex.com', password: 'TalkNexAdmin#2026!' })
        .expect(200);
      const adminCookie = extractCookie(adminLogin.headers['set-cookie'], 'talknex_access')!;

      const clientLogin = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ email: 'client@talknex.com', password: 'TalkNexClient#2026!' })
        .expect(200);
      const clientCookie = extractCookie(clientLogin.headers['set-cookie'], 'talknex_access')!;

      const callRecordId = crypto.randomUUID();
      await request(app.getHttpServer())
        .post('/api/v1/internal/voice/calls/started')
        .set('X-TalkNex-Internal-Secret', process.env.INTERNAL_SERVICE_SECRET!)
        .send({
          callRecordId,
          organizationId: 'org-alpha-1',
          livekitRoomName: 'room-bigint-probe',
          channel: 'WEB_WEBRTC',
          callerNumber: 'visitor'
        })
        .expect(201);

      const completedRes = await request(app.getHttpServer())
        .post('/api/v1/internal/voice/calls/completed')
        .set('X-TalkNex-Internal-Secret', process.env.INTERNAL_SERVICE_SECRET!)
        .send({
          callRecordId,
          organizationId: 'org-alpha-1',
          livekitRoomName: 'room-bigint-probe',
          channel: 'WEB_WEBRTC',
          durationSeconds: 60,
          turns: [{ turnIndex: 1, speaker: 'USER', text: 'Hello' }]
        })
        .expect(201);
      expect(typeof completedRes.body.data.billedPaise).toBe('string');

      const [walletRes, ledgerRes, callsRes, overviewRes, orgsRes, txRes] = await Promise.all([
        request(app.getHttpServer())
          .get('/api/v1/app/wallet')
          .set('Cookie', [`talknex_access=${clientCookie}`])
          .expect(200),
        request(app.getHttpServer())
          .get('/api/v1/app/wallet/ledger')
          .set('Cookie', [`talknex_access=${clientCookie}`])
          .expect(200),
        request(app.getHttpServer())
          .get('/api/v1/app/calls')
          .set('Cookie', [`talknex_access=${clientCookie}`])
          .expect(200),
        request(app.getHttpServer())
          .get('/api/v1/admin/overview')
          .set('Cookie', [`talknex_access=${adminCookie}`])
          .expect(200),
        request(app.getHttpServer())
          .get('/api/v1/admin/organizations')
          .set('Cookie', [`talknex_access=${adminCookie}`])
          .expect(200),
        request(app.getHttpServer())
          .get('/api/v1/admin/billing/transactions')
          .set('Cookie', [`talknex_access=${adminCookie}`])
          .expect(200)
      ]);

      expect(typeof walletRes.body.data.walletBalancePaise).toBe('string');
      expect(typeof ledgerRes.body.data.items[0].deltaPaise).toBe('string');
      expect(typeof callsRes.body.data.items[0].billedPaise).toBe('string');
      expect(typeof callsRes.body.data.items[0].costPaise).toBe('string');
      expect(typeof overviewRes.body.data.usageSummary.llmTokens).toBe('string');
      expect(typeof orgsRes.body.data.items[0].walletBalancePaise).toBe('string');
      expect(typeof txRes.body.data.items[0].amountPaise).toBe('string');
    });
  });

  describe('6. SSRF Edge Cases', () => {
    it('blocks ::ffff:127.0.0.1, octal 0177.0.0.1, 169.254.169.254, IPv4-compatible IPv6 & NAT64 while allowing public IPv4-mapped IPv6', async () => {
      const blocked = [
        'http://[::ffff:127.0.0.1]',
        'http://0177.0.0.1',
        'http://169.254.169.254',
        'http://[::127.0.0.1]',
        'http://[::a9fe:a9fe]',
        'http://[64:ff9b::127.0.0.1]'
      ];
      for (const url of blocked) {
        await expect(assertSafePublicUrl(url)).rejects.toThrow();
      }

      // Public IPv4-mapped IPv6 must NOT be false-positived
      await expect(assertSafePublicUrl('https://[::ffff:8.8.8.8]/hook')).resolves.toBeDefined();
    });
  });

  describe('7. X-Forwarded-For Spoofing & Credential Spray Rate Limit Probe', () => {
    it('blocks spraying 15 distinct emails from the same IP on /auth/login with 429', async () => {
      const statuses: number[] = [];
      for (let i = 0; i < 15; i++) {
        const res = await request(app.getHttpServer())
          .post('/api/v1/auth/login')
          .send({ email: `spray-${i}@talknex.com`, password: 'WrongPassword#1' });
        statuses.push(res.status);
      }
      expect(statuses.some((s) => s === 429)).toBe(true);
    });

    it('ignores spoofed X-Forwarded-For headers when TRUST_PROXY_HOPS defaults to 0 and returns 429', async () => {
      const targetEmail = 'xff-spoof-probe@talknex.com';
      const statuses: number[] = [];
      for (let i = 0; i < 15; i++) {
        const res = await request(app.getHttpServer())
          .post('/api/v1/auth/login')
          .set('X-Forwarded-For', `203.0.113.${i + 1}`)
          .send({ email: targetEmail, password: 'WrongPassword#1' });
        statuses.push(res.status);
      }
      expect(statuses.some((s) => s === 429)).toBe(true);
    });
  });
});
