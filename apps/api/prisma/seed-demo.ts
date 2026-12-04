import {
  PrismaClient,
  UserRole,
  AdminRoleType,
  AuthProvider,
  OrganizationStatus,
  OrgMemberRole,
  TelephonyProviderType,
  ProviderHealthStatus,
  SubscriptionStatus,
  BillingCycle,
  TransactionType,
  TransactionStatus,
  LedgerEntryType,
  KnowledgeSourceType,
  KnowledgeDocStatus,
  VoiceChannel,
  CampaignStatus,
  CampaignLeadStatus,
  CallStatus,
  LeadTemperature,
  LeadStatus,
  BookingStatus,
  WebhookDeliveryStatus
} from '@prisma/client';
import * as argon2 from 'argon2';
import * as crypto from 'node:crypto';
import Redis from 'ioredis';
import {
  DEMO_CALL_ROOM_PREFIX,
  DEMO_LEAD_EMAIL_SUFFIX,
  DEMO_TX_REF_PREFIX
} from './demo-manifest';

const prisma = new PrismaClient();

function parseEncryptionKey(raw?: string): Buffer {
  if (raw) {
    const trimmed = raw.trim();
    if (/^[0-9a-fA-F]{64}$/.test(trimmed)) return Buffer.from(trimmed, 'hex');
    const b64 = Buffer.from(trimmed, 'base64');
    if (b64.length === 32) return b64;
    const utf8 = Buffer.from(trimmed, 'utf8');
    if (utf8.length === 32) return utf8;
  }
  return crypto.createHash('sha256').update('talknex-demo-seed-key').digest();
}

function encryptSecret(plaintext: string): string {
  const key = parseEncryptionKey(process.env.ENCRYPTION_KEY);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `v1:${iv.toString('base64')}:${authTag.toString('base64')}:${ciphertext.toString('base64')}`;
}

function buildDeterministicVectorLiteral(text: string, dims = 1536): string {
  const vec = new Float64Array(dims);
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    const idx = (code * 31 + i * 17) % dims;
    vec[idx] += ((code % 23) + 1) / 23;
  }
  let norm = 0;
  for (let i = 0; i < dims; i += 1) norm += vec[i] * vec[i];
  const mag = Math.sqrt(norm) || 1;
  const parts: string[] = new Array(dims);
  for (let i = 0; i < dims; i += 1) parts[i] = (vec[i] / mag).toFixed(6);
  return `[${parts.join(',')}]`;
}

async function flushCachePatterns() {
  const host = process.env.REDIS_HOST || '127.0.0.1';
  const port = Number(process.env.REDIS_PORT || 6379);
  const password = process.env.REDIS_PASSWORD || undefined;
  const redis = new Redis({
    host,
    port,
    password,
    maxRetriesPerRequest: 1,
    connectTimeout: 3000,
    lazyConnect: true
  });
  try {
    await redis.connect();
    for (const pattern of ['admin:*', 'portal:*']) {
      let cursor = '0';
      do {
        const [nextCursor, keys] = await redis.scan(cursor, 'MATCH', pattern, 'COUNT', 100);
        cursor = nextCursor;
        if (keys.length > 0) await redis.del(...keys);
      } while (cursor !== '0');
    }
    console.log('✓ Cleared Redis admin:* and portal:* cache keys');
  } catch (err) {
    console.warn(
      '⚠ Redis cache clear skipped:',
      err instanceof Error ? err.message : String(err)
    );
  } finally {
    redis.disconnect();
  }
}

async function ensureDoubleEntryTopup(params: {
  organizationId: string;
  referenceId: string;
  idempotencyKey: string;
  amountPaise: bigint;
  paymentMethod: string;
  description: string;
  createdAt: Date;
}) {
  const walletAccount = `ORG_WALLET:${params.organizationId}`;
  const existingLedger = await prisma.walletLedgerEntry.findUnique({
    where: {
      idempotencyKey_accountCode: {
        idempotencyKey: params.idempotencyKey,
        accountCode: walletAccount
      }
    }
  });
  if (existingLedger) return;

  const org = await prisma.organization.findUnique({ where: { id: params.organizationId } });
  if (!org) return;

  const nextBalance = BigInt(org.walletBalancePaise) + params.amountPaise;

  const txRow = await prisma.transaction.upsert({
    where: { referenceId: params.referenceId },
    update: {},
    create: {
      organizationId: params.organizationId,
      referenceId: params.referenceId,
      amountPaise: params.amountPaise,
      type: TransactionType.WALLET_TOPUP,
      status: TransactionStatus.SUCCESS,
      paymentMethod: params.paymentMethod,
      description: params.description,
      createdAt: params.createdAt
    }
  });

  await prisma.organization.update({
    where: { id: params.organizationId },
    data: { walletBalancePaise: nextBalance }
  });

  const journalGroupId = `demo-journal-${params.idempotencyKey}`;
  await prisma.walletLedgerEntry.createMany({
    data: [
      {
        organizationId: params.organizationId,
        journalGroupId,
        accountCode: walletAccount,
        idempotencyKey: params.idempotencyKey,
        entryType: LedgerEntryType.TOPUP_CREDIT,
        deltaPaise: params.amountPaise,
        balanceAfterPaise: nextBalance,
        transactionId: txRow.id,
        multiplierBps: 100,
        description: params.description,
        createdAt: params.createdAt
      },
      {
        organizationId: params.organizationId,
        journalGroupId,
        accountCode: 'GATEWAY_CLEARING',
        idempotencyKey: params.idempotencyKey,
        entryType: LedgerEntryType.TOPUP_CREDIT,
        deltaPaise: -params.amountPaise,
        balanceAfterPaise: 0n,
        transactionId: txRow.id,
        multiplierBps: 100,
        description: `Counter-entry: ${params.description}`,
        createdAt: params.createdAt
      }
    ],
    skipDuplicates: true
  });
}

async function ensureDoubleEntryCallDebit(params: {
  organizationId: string;
  callRecordId: string;
  idempotencyKey: string;
  billedPaise: bigint;
  description: string;
  createdAt: Date;
}) {
  const walletAccount = `ORG_WALLET:${params.organizationId}`;
  const existingLedger = await prisma.walletLedgerEntry.findUnique({
    where: {
      idempotencyKey_accountCode: {
        idempotencyKey: params.idempotencyKey,
        accountCode: walletAccount
      }
    }
  });
  if (existingLedger) return;

  const org = await prisma.organization.findUnique({ where: { id: params.organizationId } });
  if (!org) return;
  const current = BigInt(org.walletBalancePaise);
  if (current < params.billedPaise) return;

  const nextBalance = current - params.billedPaise;
  await prisma.organization.update({
    where: { id: params.organizationId },
    data: { walletBalancePaise: nextBalance }
  });

  const journalGroupId = `demo-call-journal-${params.idempotencyKey}`;
  await prisma.walletLedgerEntry.createMany({
    data: [
      {
        organizationId: params.organizationId,
        journalGroupId,
        accountCode: walletAccount,
        idempotencyKey: params.idempotencyKey,
        entryType: LedgerEntryType.CALL_DEBIT,
        deltaPaise: -params.billedPaise,
        balanceAfterPaise: nextBalance,
        callRecordId: params.callRecordId,
        multiplierBps: 100,
        description: params.description,
        createdAt: params.createdAt
      },
      {
        organizationId: params.organizationId,
        journalGroupId,
        accountCode: 'PLATFORM_REVENUE',
        idempotencyKey: params.idempotencyKey,
        entryType: LedgerEntryType.CALL_DEBIT,
        deltaPaise: params.billedPaise,
        balanceAfterPaise: 0n,
        callRecordId: params.callRecordId,
        multiplierBps: 100,
        description: `Platform revenue: ${params.description}`,
        createdAt: params.createdAt
      }
    ],
    skipDuplicates: true
  });
}

async function main() {
  console.log('Seeding TalkNex full end-to-end demo showcase data...');

  const isProd = process.env.NODE_ENV === 'production';
  const demoPassword =
    process.env.SEED_DEMO_PASSWORD ||
    process.env.SEED_CLIENT_PASSWORD ||
    (isProd ? '' : 'TalkNexDemo#2026!');

  if (!demoPassword) {
    throw new Error(
      'SEED_DEMO_PASSWORD (or SEED_CLIENT_PASSWORD) must be set when NODE_ENV=production'
    );
  }

  const demoHash = await argon2.hash(demoPassword, {
    type: argon2.argon2id,
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1
  });

  // Ensure Super Admin exists (never overwrite existing Super Admin password unless creating fresh)
  let superAdmin = await prisma.user.findUnique({ where: { email: 'admin@talknex.com' } });
  if (!superAdmin) {
    const adminPwd = process.env.SEED_ADMIN_PASSWORD || (isProd ? '' : 'TalkNexAdmin#2026!');
    if (!adminPwd) {
      throw new Error('admin@talknex.com does not exist and SEED_ADMIN_PASSWORD is not set');
    }
    const adminHash = await argon2.hash(adminPwd, {
      type: argon2.argon2id,
      memoryCost: 19456,
      timeCost: 2,
      parallelism: 1
    });
    superAdmin = await prisma.user.create({
      data: {
        email: 'admin@talknex.com',
        name: 'Parvindar Singh (Super Admin)',
        passwordHash: adminHash,
        role: UserRole.SUPER_ADMIN,
        adminRole: AdminRoleType.SUPER_ADMIN,
        authProvider: AuthProvider.LOCAL,
        isActive: true
      }
    });
  }

  // 1. Lookup Pricing Plans (ensure seed.ts has created them)
  const [starterPlan, growthPlan, businessPlan] = await Promise.all([
    prisma.pricingPlan.findUnique({ where: { slug: 'starter' } }),
    prisma.pricingPlan.findUnique({ where: { slug: 'growth' } }),
    prisma.pricingPlan.findUnique({ where: { slug: 'business' } })
  ]);

  if (!starterPlan || !growthPlan || !businessPlan) {
    throw new Error(
      'Base pricing plans (starter, growth, business) are missing. Run `npm run db:seed` first.'
    );
  }

  // 2. Telephony Carriers & SIP Trunk Pools (platform infrastructure)
  const carriers = [
    {
      name: 'Tata Teleservices SIP Primary',
      providerType: TelephonyProviderType.TATATELE,
      sipTrunkEndpoint: 'sip.tatatelebusiness.com:5060',
      phoneNumbers: ['+911408800100', '+912248900100', '+912248900101'],
      concurrencyLimit: 60,
      activeChannels: 4,
      status: ProviderHealthStatus.HEALTHY,
      isActive: true
    },
    {
      name: 'Airtel Enterprise Voice Backup',
      providerType: TelephonyProviderType.AIRTEL,
      sipTrunkEndpoint: 'sip.airtelbusiness.in:5060',
      phoneNumbers: ['+911409911200', '+911145600200'],
      concurrencyLimit: 30,
      activeChannels: 1,
      status: ProviderHealthStatus.HEALTHY,
      isActive: true
    }
  ];

  for (const c of carriers) {
    const existing = await prisma.telephonyProvider.findFirst({ where: { name: c.name } });
    if (!existing) {
      await prisma.telephonyProvider.create({ data: c });
    }
  }

  const sipPools = [
    {
      name: 'Tata Tele 30-Ch Mumbai',
      providerType: TelephonyProviderType.TATATELE,
      sipHost: 'sip.tatatelebusiness.com',
      sipPort: 5060,
      callerIdPrefix: '140',
      phoneNumbers: ['+911408800100', '+912248900100'],
      maxChannels: 30,
      priority: 1,
      isActive: true
    },
    {
      name: 'Airtel 30-Ch Failover Delhi',
      providerType: TelephonyProviderType.AIRTEL,
      sipHost: 'sip.airtelbusiness.in',
      sipPort: 5060,
      callerIdPrefix: '140',
      phoneNumbers: ['+911409911200', '+911145600200'],
      maxChannels: 30,
      priority: 2,
      isActive: true
    }
  ];

  for (const p of sipPools) {
    const existing = await prisma.sipTrunkPool.findFirst({ where: { name: p.name } });
    if (!existing) {
      await prisma.sipTrunkPool.create({ data: p });
    }
  }

  // 3. Demo Users (1 Ops Admin + 4 Customer Users across 3 Organizations)
  const opsAdmin = await prisma.user.upsert({
    where: { email: 'ops@demo.talknex.com' },
    update: {
      name: 'Riya Deshmukh (Platform Ops)',
      role: UserRole.ADMIN,
      adminRole: AdminRoleType.PLATFORM_ADMIN,
      passwordHash: demoHash,
      isActive: true
    },
    create: {
      email: 'ops@demo.talknex.com',
      name: 'Riya Deshmukh (Platform Ops)',
      passwordHash: demoHash,
      role: UserRole.ADMIN,
      adminRole: AdminRoleType.PLATFORM_ADMIN,
      authProvider: AuthProvider.LOCAL,
      isActive: true
    }
  });

  const userEmperorOwner = await prisma.user.upsert({
    where: { email: 'client@talknex.com' },
    update: {
      name: 'Aarav Mehta',
      role: UserRole.CUSTOMER,
      passwordHash: demoHash,
      isActive: true
    },
    create: {
      email: 'client@talknex.com',
      name: 'Aarav Mehta',
      passwordHash: demoHash,
      role: UserRole.CUSTOMER,
      authProvider: AuthProvider.LOCAL,
      isActive: true
    }
  });

  const userEmperorAdmin = await prisma.user.upsert({
    where: { email: 'priya@emperor-realty-demo.in' },
    update: {
      name: 'Priya Nair',
      role: UserRole.CUSTOMER,
      passwordHash: demoHash,
      isActive: true
    },
    create: {
      email: 'priya@emperor-realty-demo.in',
      name: 'Priya Nair',
      passwordHash: demoHash,
      role: UserRole.CUSTOMER,
      authProvider: AuthProvider.LOCAL,
      isActive: true
    }
  });

  const userSwiftcartOwner = await prisma.user.upsert({
    where: { email: 'aarav@swiftcart-demo.in' },
    update: {
      name: 'Kabir Verma',
      role: UserRole.CUSTOMER,
      passwordHash: demoHash,
      isActive: true
    },
    create: {
      email: 'aarav@swiftcart-demo.in',
      name: 'Kabir Verma',
      passwordHash: demoHash,
      role: UserRole.CUSTOMER,
      authProvider: AuthProvider.LOCAL,
      isActive: true
    }
  });

  const userCareplusOwner = await prisma.user.upsert({
    where: { email: 'dr.meera@careplus-demo.in' },
    update: {
      name: 'Dr. Meera Patel',
      role: UserRole.CUSTOMER,
      passwordHash: demoHash,
      isActive: true
    },
    create: {
      email: 'dr.meera@careplus-demo.in',
      name: 'Dr. Meera Patel',
      passwordHash: demoHash,
      role: UserRole.CUSTOMER,
      authProvider: AuthProvider.LOCAL,
      isActive: true
    }
  });

  // 4. Three Distinct Demo Customer Organizations
  const orgEmperor = await prisma.organization.upsert({
    where: { slug: 'emperor-demo-realty' },
    update: {
      name: 'Emperor Demo Realty',
      businessEmail: 'client@talknex.com',
      phone: '+919876543210',
      industry: 'Real Estate',
      status: OrganizationStatus.ACTIVE,
      planId: growthPlan.id
    },
    create: {
      name: 'Emperor Demo Realty',
      slug: 'emperor-demo-realty',
      businessEmail: 'client@talknex.com',
      phone: '+919876543210',
      industry: 'Real Estate',
      status: OrganizationStatus.ACTIVE,
      planId: growthPlan.id,
      walletBalancePaise: 0n,
      reservedPaise: 0n
    }
  });

  const orgSwiftcart = await prisma.organization.upsert({
    where: { slug: 'swiftcart-d2c-demo' },
    update: {
      name: 'SwiftCart D2C Demo',
      businessEmail: 'aarav@swiftcart-demo.in',
      phone: '+919811223344',
      industry: 'E-commerce & Retail',
      status: OrganizationStatus.ACTIVE,
      planId: businessPlan.id
    },
    create: {
      name: 'SwiftCart D2C Demo',
      slug: 'swiftcart-d2c-demo',
      businessEmail: 'aarav@swiftcart-demo.in',
      phone: '+919811223344',
      industry: 'E-commerce & Retail',
      status: OrganizationStatus.ACTIVE,
      planId: businessPlan.id,
      walletBalancePaise: 0n,
      reservedPaise: 0n
    }
  });

  const orgCareplus = await prisma.organization.upsert({
    where: { slug: 'careplus-clinics-demo' },
    update: {
      name: 'CarePlus Clinics Demo',
      businessEmail: 'dr.meera@careplus-demo.in',
      phone: '+919825011223',
      industry: 'Healthcare',
      status: OrganizationStatus.ACTIVE,
      planId: starterPlan.id
    },
    create: {
      name: 'CarePlus Clinics Demo',
      slug: 'careplus-clinics-demo',
      businessEmail: 'dr.meera@careplus-demo.in',
      phone: '+919825011223',
      industry: 'Healthcare',
      status: OrganizationStatus.ACTIVE,
      planId: starterPlan.id,
      walletBalancePaise: 0n,
      reservedPaise: 0n
    }
  });

  // Memberships
  const memberships = [
    { organizationId: orgEmperor.id, userId: userEmperorOwner.id, role: OrgMemberRole.OWNER },
    { organizationId: orgEmperor.id, userId: userEmperorAdmin.id, role: OrgMemberRole.ADMIN },
    { organizationId: orgSwiftcart.id, userId: userSwiftcartOwner.id, role: OrgMemberRole.OWNER },
    { organizationId: orgCareplus.id, userId: userCareplusOwner.id, role: OrgMemberRole.OWNER }
  ];
  for (const m of memberships) {
    await prisma.organizationMember.upsert({
      where: { organizationId_userId: { organizationId: m.organizationId, userId: m.userId } },
      update: { role: m.role },
      create: m
    });
  }

  // Subscriptions
  const now = new Date();
  const dayMs = 24 * 60 * 60 * 1000;
  const subDefs = [
    {
      organizationId: orgEmperor.id,
      planId: growthPlan.id,
      status: SubscriptionStatus.ACTIVE,
      billingCycle: BillingCycle.MONTHLY,
      currentPeriodStart: new Date(now.getTime() - 10 * dayMs),
      currentPeriodEnd: new Date(now.getTime() + 20 * dayMs)
    },
    {
      organizationId: orgSwiftcart.id,
      planId: businessPlan.id,
      status: SubscriptionStatus.ACTIVE,
      billingCycle: BillingCycle.YEARLY,
      currentPeriodStart: new Date(now.getTime() - 40 * dayMs),
      currentPeriodEnd: new Date(now.getTime() + 325 * dayMs)
    },
    {
      organizationId: orgCareplus.id,
      planId: starterPlan.id,
      status: SubscriptionStatus.TRIAL,
      billingCycle: BillingCycle.MONTHLY,
      currentPeriodStart: new Date(now.getTime() - 4 * dayMs),
      currentPeriodEnd: new Date(now.getTime() + 10 * dayMs)
    }
  ];

  for (const s of subDefs) {
    const existing = await prisma.subscription.findFirst({
      where: { organizationId: s.organizationId }
    });
    if (!existing) {
      await prisma.subscription.create({ data: { ...s, autoRenew: true } });
    }
  }

  // 5. Wallet Top-Ups & Subscription Invoices (double-entry balanced!)
  await ensureDoubleEntryTopup({
    organizationId: orgEmperor.id,
    referenceId: `${DEMO_TX_REF_PREFIX}EMPEROR_TOPUP_01`,
    idempotencyKey: 'demo-emperor-topup-01',
    amountPaise: 1000000n, // ₹10,000
    paymentMethod: 'RAZORPAY_UPI',
    description: 'Wallet recharge via Razorpay UPI (₹10,000.00)',
    createdAt: new Date(now.getTime() - 6 * dayMs)
  });
  await ensureDoubleEntryTopup({
    organizationId: orgEmperor.id,
    referenceId: `${DEMO_TX_REF_PREFIX}EMPEROR_TOPUP_02`,
    idempotencyKey: 'demo-emperor-topup-02',
    amountPaise: 500000n, // ₹5,000
    paymentMethod: 'RAZORPAY_CARD',
    description: 'Campaign wallet top-up (₹5,000.00)',
    createdAt: new Date(now.getTime() - 2 * dayMs)
  });

  await ensureDoubleEntryTopup({
    organizationId: orgSwiftcart.id,
    referenceId: `${DEMO_TX_REF_PREFIX}SWIFTCART_TOPUP_01`,
    idempotencyKey: 'demo-swiftcart-topup-01',
    amountPaise: 2500000n, // ₹25,000
    paymentMethod: 'RAZORPAY_NETBANKING',
    description: 'Festival COD confirmation wallet credit (₹25,000.00)',
    createdAt: new Date(now.getTime() - 5 * dayMs)
  });

  await ensureDoubleEntryTopup({
    organizationId: orgCareplus.id,
    referenceId: `${DEMO_TX_REF_PREFIX}CAREPLUS_TOPUP_01`,
    idempotencyKey: 'demo-careplus-topup-01',
    amountPaise: 450000n, // ₹4,500
    paymentMethod: 'RAZORPAY_UPI',
    description: 'OPD appointment calling credits (₹4,500.00)',
    createdAt: new Date(now.getTime() - 3 * dayMs)
  });

  // Subscription invoice records
  const subTransactions = [
    {
      organizationId: orgEmperor.id,
      referenceId: `${DEMO_TX_REF_PREFIX}EMPEROR_SUB_GROWTH`,
      amountPaise: 799900n,
      type: TransactionType.SUBSCRIPTION,
      status: TransactionStatus.SUCCESS,
      paymentMethod: 'RAZORPAY_AUTOPAY',
      description: 'Growth Plan — Monthly Subscription (₹7,999)',
      createdAt: new Date(now.getTime() - 10 * dayMs)
    },
    {
      organizationId: orgSwiftcart.id,
      referenceId: `${DEMO_TX_REF_PREFIX}SWIFTCART_SUB_BIZ`,
      amountPaise: 1999900n,
      type: TransactionType.SUBSCRIPTION,
      status: TransactionStatus.SUCCESS,
      paymentMethod: 'RAZORPAY_CORP_CARD',
      description: 'Business Plan — Monthly Cycle Invoice (₹19,999)',
      createdAt: new Date(now.getTime() - 8 * dayMs)
    },
    {
      organizationId: orgCareplus.id,
      referenceId: `${DEMO_TX_REF_PREFIX}CAREPLUS_SUB_STARTER`,
      amountPaise: 299900n,
      type: TransactionType.SUBSCRIPTION,
      status: TransactionStatus.SUCCESS,
      paymentMethod: 'RAZORPAY_UPI',
      description: 'Starter Plan — Initial Invoice (₹2,999)',
      createdAt: new Date(now.getTime() - 4 * dayMs)
    },
    {
      organizationId: orgSwiftcart.id,
      referenceId: `${DEMO_TX_REF_PREFIX}SWIFTCART_REFUND_TEST`,
      amountPaise: 150000n,
      type: TransactionType.WALLET_TOPUP,
      status: TransactionStatus.REFUNDED,
      paymentMethod: 'RAZORPAY_CARD',
      description: 'Duplicate top-up reversal (₹1,500)',
      createdAt: new Date(now.getTime() - 4 * dayMs)
    }
  ];
  for (const txItem of subTransactions) {
    await prisma.transaction.upsert({
      where: { referenceId: txItem.referenceId },
      update: {},
      create: txItem
    });
  }

  // 6. Voice Agents (5 across 3 organizations)
  const agentSpecs = [
    {
      key: 'emperor-sales',
      organizationId: orgEmperor.id,
      name: 'Aarohi — Real Estate Qualifier',
      industry: 'Real Estate',
      languagePrimary: 'hi-IN',
      supportedLanguages: ['hi-IN', 'en-IN', 'gu-IN'],
      systemPrompt:
        'You are Aarohi, a warm and concise property advisor for Emperor Demo Realty in Powai, Mumbai. Match caller language (Hindi, Hinglish, or English), confirm 2 BHK / 3 BHK interest, budget range, and schedule physical site visits.',
      greetingMessage:
        'नमस्ते! मैं आरोही बोल रही हूँ Emperor Demo Realty से। क्या आप हमारे Powai रेजिडेंशियल प्रोजेक्ट के बारे में जानकारी लेना चाहेंगे?',
      sttProvider: 'sarvam',
      llmProvider: 'gemini_flash',
      ttsProvider: 'azure_neural',
      voiceId: 'hi-IN-SwaraNeural',
      transferPhoneNumber: '+919876543210'
    },
    {
      key: 'emperor-guj',
      organizationId: orgEmperor.id,
      name: 'Kavya — Gujarati NRI Property Desk',
      industry: 'Real Estate',
      languagePrimary: 'gu-IN',
      supportedLanguages: ['gu-IN', 'en-IN', 'hi-IN'],
      systemPrompt:
        'You are Kavya, assisting Gujarati and NRI buyers exploring luxury 3 BHK lake-view apartments in Mumbai. Speak fluent Gujarati or English, explain 20:80 payment plans, and arrange virtual walkthroughs.',
      greetingMessage:
        'નમસ્તે! હું કાવ્યા બોલું છું Emperor Demo Realty માંથી. શું તમે અમારા નવા 3 BHK પ્રોજેક્ટ વિશે માહિતી મેળવવા માંગો છો?',
      sttProvider: 'sarvam',
      llmProvider: 'groq',
      ttsProvider: 'sarvam_bulbul',
      voiceId: 'gu-IN-DhwaniNeural',
      transferPhoneNumber: '+919876543211'
    },
    {
      key: 'swiftcart-cod',
      organizationId: orgSwiftcart.id,
      name: 'Rohan — COD Order Verifier',
      industry: 'E-commerce & Retail',
      languagePrimary: 'hi-IN',
      supportedLanguages: ['hi-IN', 'en-IN'],
      systemPrompt:
        'You are Rohan from SwiftCart D2C. Confirm Cash-on-Delivery orders politely, verify shipping pin code and delivery availability, and offer instant prepaid UPI discount if interested.',
      greetingMessage:
        'नमस्ते! मैं रोहन बोल रहा हूँ SwiftCart से। आपके कैश ऑन डिलीवरी ऑर्डर की पुष्टि के लिए कॉल किया है।',
      sttProvider: 'sarvam',
      llmProvider: 'groq',
      ttsProvider: 'azure_neural',
      voiceId: 'hi-IN-MadhurNeural',
      transferPhoneNumber: '+919811223344'
    },
    {
      key: 'swiftcart-support',
      organizationId: orgSwiftcart.id,
      name: 'Ananya — Order & Returns Concierge',
      industry: 'E-commerce & Retail',
      languagePrimary: 'en-IN',
      supportedLanguages: ['en-IN', 'hi-IN'],
      systemPrompt:
        'You are Ananya, an inbound WhatsApp & phone support assistant for SwiftCart D2C. Help shoppers track shipments, exchange sizes, and resolve delivery questions concisely.',
      greetingMessage:
        'Hi! This is Ananya from SwiftCart Support. How can I help with your recent order today?',
      sttProvider: 'deepgram',
      llmProvider: 'gemini_flash',
      ttsProvider: 'cartesia',
      voiceId: 'en-IN-NeerjaNeural',
      transferPhoneNumber: '+919811223345'
    },
    {
      key: 'careplus-opd',
      organizationId: orgCareplus.id,
      name: 'Diya — Clinic Appointment Desk',
      industry: 'Healthcare',
      languagePrimary: 'gu-IN',
      supportedLanguages: ['gu-IN', 'hi-IN', 'en-IN'],
      systemPrompt:
        'You are Diya from CarePlus Multispecialty Clinics in Ahmedabad. Confirm outpatient appointments, remind patients about fasting guidelines for lab tests, and offer rescheduling slots empathetically.',
      greetingMessage:
        'નમસ્તે! હું દિયા બોલું છું CarePlus Clinics માંથી. તમારી આવતીકાલની એપોઇન્ટમેન્ટ કન્ફર્મ કરવા માટે કોલ કર્યો છે.',
      sttProvider: 'sarvam',
      llmProvider: 'gemini_flash',
      ttsProvider: 'azure_neural',
      voiceId: 'gu-IN-DhwaniNeural',
      transferPhoneNumber: '+919825011223'
    }
  ];

  const agentsByKey: Record<string, any> = {};
  for (const spec of agentSpecs) {
    let agent = await prisma.voiceAgent.findFirst({
      where: { organizationId: spec.organizationId, name: spec.name }
    });
    if (!agent) {
      const { key: _k, ...data } = spec;
      agent = await prisma.voiceAgent.create({
        data: {
          ...data,
          creditMultiplierBps: 100,
          allowWhatsAppTransfer: true,
          isActive: true
        }
      });
    }
    agentsByKey[spec.key] = agent;
  }

  // 7. Knowledge Documents + pgvector Chunks (6 docs across 3 orgs)
  const docSpecs = [
    {
      organizationId: orgEmperor.id,
      agentId: agentsByKey['emperor-sales'].id,
      title: 'Emperor Skyline Residences — Powai Brochure',
      chunks: [
        'Emperor Skyline Residences in Powai, Mumbai offers 2 BHK (840 sq ft, ₹1.45 Cr onwards) and 3 BHK (1,180 sq ft, ₹2.10 Cr onwards) lake-view homes.',
        'Site visits run daily 10:00 AM to 7:00 PM IST with dedicated chauffeur pickup on weekends.',
        'Flexible 20:80 builder subvention plan and zero floor-rise charges on confirmed bookings this month.'
      ]
    },
    {
      organizationId: orgEmperor.id,
      agentId: agentsByKey['emperor-guj'].id,
      title: 'NRI Home Loan & RERA Compliance Guide',
      chunks: [
        'MahaRERA Registration P51800048921. Approved by HDFC, SBI, and ICICI Bank for NRI home loans up to 80% LTV.',
        'Virtual 3D walkthroughs can be booked over WhatsApp video with senior relationship managers.'
      ]
    },
    {
      organizationId: orgSwiftcart.id,
      agentId: agentsByKey['swiftcart-cod'].id,
      title: 'SwiftCart COD Verification & Prepaid Upgrade Policy',
      chunks: [
        'All Cash-on-Delivery orders above ₹999 receive an automated confirmation call within 5 minutes of checkout.',
        'Buyers switching from COD to instant UPI receive a flat ₹100 cashback and priority next-day dispatch.'
      ]
    },
    {
      organizationId: orgSwiftcart.id,
      agentId: agentsByKey['swiftcart-support'].id,
      title: '7-Day Hassle-Free Exchange & Return Handbook',
      chunks: [
        'Unused apparel and footwear qualify for free doorstep pickup and size exchange within 7 days of delivery.',
        'Refunds for prepaid orders process within 24 hours to original UPI or card.'
      ]
    },
    {
      organizationId: orgCareplus.id,
      agentId: agentsByKey['careplus-opd'].id,
      title: 'CarePlus OPD Timings & Lab Preparation Checklist',
      chunks: [
        'Morning OPD runs 9:00 AM to 1:30 PM and Evening OPD 5:00 PM to 8:30 PM Monday to Saturday at Satellite Road, Ahmedabad.',
        'Full-body lipid and fasting blood sugar tests require 10 hours overnight fasting; plain water is allowed.'
      ]
    },
    {
      organizationId: orgCareplus.id,
      agentId: agentsByKey['careplus-opd'].id,
      title: 'Specialist Doctors Directory',
      chunks: [
        'Dr. Meera Patel (Cardiology, Mon-Sat), Dr. Vivek Joshi (Orthopedics, Tue-Sat), Dr. Nidhi Shah (Pediatrics, Mon-Fri).'
      ]
    }
  ];

  for (const d of docSpecs) {
    const existingDoc = await prisma.knowledgeDocument.findFirst({
      where: { organizationId: d.organizationId, title: d.title }
    });
    if (!existingDoc) {
      const doc = await prisma.knowledgeDocument.create({
        data: {
          organizationId: d.organizationId,
          agentId: d.agentId,
          title: d.title,
          sourceType: KnowledgeSourceType.TEXT,
          status: KnowledgeDocStatus.READY,
          chunkCount: d.chunks.length
        }
      });
      for (let i = 0; i < d.chunks.length; i += 1) {
        const chunk = await prisma.knowledgeChunk.create({
          data: {
            organizationId: d.organizationId,
            agentId: d.agentId,
            documentId: doc.id,
            chunkIndex: i,
            content: d.chunks[i],
            metadata: { demoSeed: true, part: i + 1 }
          }
        });
        const vec = buildDeterministicVectorLiteral(d.chunks[i]);
        await prisma.$executeRawUnsafe(
          'UPDATE "knowledge_chunks" SET "embedding" = $1::vector WHERE "id" = $2',
          vec,
          chunk.id
        );
      }
    }
  }

  // 8. Campaigns & 24 Leads
  const campaignSpecs = [
    {
      key: 'emp-powai',
      organizationId: orgEmperor.id,
      agentId: agentsByKey['emperor-sales'].id,
      name: 'Powai Launch — Weekend Site Visit Drive',
      channel: VoiceChannel.PSTN_SIP,
      status: CampaignStatus.RUNNING,
      leads: [
        { name: 'Rohan Sharma', phone: '+919820012345', status: CampaignLeadStatus.COMPLETED, attempts: 1 },
        { name: 'Sneha Kulkarni', phone: '+919820012346', status: CampaignLeadStatus.COMPLETED, attempts: 1 },
        { name: 'Vikramaditya Joshi', phone: '+919820012347', status: CampaignLeadStatus.COMPLETED, attempts: 2 },
        { name: 'Neha Agarwal', phone: '+919820012348', status: CampaignLeadStatus.PENDING, attempts: 0 },
        { name: 'Harshvardhan Rao', phone: '+919820012349', status: CampaignLeadStatus.NO_ANSWER, attempts: 2 },
        { name: 'Karan Malhotra', phone: '+919820012350', status: CampaignLeadStatus.DND_BLOCKED, attempts: 0, dnd: true }
      ]
    },
    {
      key: 'emp-nri',
      organizationId: orgEmperor.id,
      agentId: agentsByKey['emperor-guj'].id,
      name: 'Gujarat & NRI Luxury 3 BHK WhatsApp Outreach',
      channel: VoiceChannel.WHATSAPP,
      status: CampaignStatus.COMPLETED,
      leads: [
        { name: 'Bhavesh Patel', phone: '+919825112201', status: CampaignLeadStatus.COMPLETED, attempts: 1 },
        { name: 'Komal Desai', phone: '+919825112202', status: CampaignLeadStatus.COMPLETED, attempts: 1 },
        { name: 'Pratik Shah', phone: '+919825112203', status: CampaignLeadStatus.COMPLETED, attempts: 1 },
        { name: 'Jignesh Parekh', phone: '+919825112204', status: CampaignLeadStatus.BUSY, attempts: 2 }
      ]
    },
    {
      key: 'swift-cod',
      organizationId: orgSwiftcart.id,
      agentId: agentsByKey['swiftcart-cod'].id,
      name: 'Daily COD Confirmation — North & West Zones',
      channel: VoiceChannel.PSTN_SIP,
      status: CampaignStatus.RUNNING,
      leads: [
        { name: 'Amit Tiwari', phone: '+919811445501', status: CampaignLeadStatus.COMPLETED, attempts: 1 },
        { name: 'Pooja Verma', phone: '+919811445502', status: CampaignLeadStatus.COMPLETED, attempts: 1 },
        { name: 'Deepak Yadav', phone: '+919811445503', status: CampaignLeadStatus.COMPLETED, attempts: 1 },
        { name: 'Ritu Saxena', phone: '+919811445504', status: CampaignLeadStatus.COMPLETED, attempts: 1 },
        { name: 'Manish Gupta', phone: '+919811445505', status: CampaignLeadStatus.PENDING, attempts: 0 },
        { name: 'Anjali Mishra', phone: '+919811445506', status: CampaignLeadStatus.NO_ANSWER, attempts: 1 }
      ]
    },
    {
      key: 'swift-winback',
      organizationId: orgSwiftcart.id,
      agentId: agentsByKey['swiftcart-support'].id,
      name: 'Abandoned Cart WhatsApp Voice Recovery',
      channel: VoiceChannel.WHATSAPP,
      status: CampaignStatus.PAUSED,
      leads: [
        { name: 'Tanvi Kapoor', phone: '+919811667701', status: CampaignLeadStatus.COMPLETED, attempts: 1 },
        { name: 'Nikhil Arora', phone: '+919811667702', status: CampaignLeadStatus.COMPLETED, attempts: 1 },
        { name: 'Shreya Bansal', phone: '+919811667703', status: CampaignLeadStatus.PENDING, attempts: 0 },
        { name: 'Gaurav Khanna', phone: '+919811667704', status: CampaignLeadStatus.PENDING, attempts: 0 }
      ]
    },
    {
      key: 'care-opd',
      organizationId: orgCareplus.id,
      agentId: agentsByKey['careplus-opd'].id,
      name: 'Tomorrow OPD & Fasting Lab Reminders',
      channel: VoiceChannel.PSTN_SIP,
      status: CampaignStatus.COMPLETED,
      leads: [
        { name: 'Rameshbhai Solanki', phone: '+919825889901', status: CampaignLeadStatus.COMPLETED, attempts: 1 },
        { name: 'Hetalben Trivedi', phone: '+919825889902', status: CampaignLeadStatus.COMPLETED, attempts: 1 },
        { name: 'Suresh Mehta', phone: '+919825889903', status: CampaignLeadStatus.COMPLETED, attempts: 1 },
        { name: 'Nisha Bhatt', phone: '+919825889904', status: CampaignLeadStatus.NO_ANSWER, attempts: 2 }
      ]
    }
  ];

  const campaignsByKey: Record<string, any> = {};
  const leadsByPhone: Record<string, any> = {};

  for (const cs of campaignSpecs) {
    let camp = await prisma.campaign.findFirst({
      where: { organizationId: cs.organizationId, name: cs.name }
    });
    const completedCount = cs.leads.filter((l) => l.status === CampaignLeadStatus.COMPLETED).length;
    if (!camp) {
      camp = await prisma.campaign.create({
        data: {
          organizationId: cs.organizationId,
          agentId: cs.agentId,
          name: cs.name,
          channel: cs.channel,
          enableWhatsAppFallback: true,
          status: cs.status,
          traiWindowStartIst: '09:00',
          traiWindowEndIst: '21:00',
          maxConcurrency: 15,
          maxRetries: 2,
          totalLeads: cs.leads.length,
          completedLeads: completedCount
        }
      });
    }
    campaignsByKey[cs.key] = camp;

    for (const l of cs.leads) {
      let lead = await prisma.campaignLead.findFirst({
        where: { campaignId: camp.id, phoneNumber: l.phone }
      });
      if (!lead) {
        lead = await prisma.campaignLead.create({
          data: {
            organizationId: cs.organizationId,
            campaignId: camp.id,
            name: l.name,
            phoneNumber: l.phone,
            email: `${l.name.toLowerCase().replace(/[^a-z0-9]+/g, '.')}${DEMO_LEAD_EMAIL_SUFFIX}`,
            dndChecked: true,
            isDndBlocked: Boolean((l as any).dnd),
            optedOut: false,
            status: l.status,
            attempts: l.attempts,
            lastAttemptAt: l.attempts > 0 ? new Date(now.getTime() - 2 * 3600 * 1000) : null
          }
        });
      }
      leadsByPhone[l.phone] = lead;
    }
  }

  // 9. 18 Realistic Call Records across last 7 days + Transcripts + 12 Lead Qualifications + Call Debits
  const callSpecs = [
    {
      room: `${DEMO_CALL_ROOM_PREFIX}01`,
      org: orgEmperor,
      agent: agentsByKey['emperor-sales'],
      camp: campaignsByKey['emp-powai'],
      phone: '+919820012345',
      channel: VoiceChannel.PSTN_SIP,
      daysAgo: 0,
      duration: 112,
      latency: 410,
      lang: 'hi-IN',
      temp: LeadTemperature.HOT,
      score: 91,
      budget: '₹1.55 Cr',
      need: '2 BHK Lake-View Powai',
      timeline: 'This Saturday 11:30 AM',
      summary: 'High-intent buyer confirmed budget and booked Saturday site visit.',
      nextAction: 'Send Powai site map & brochure on WhatsApp'
    },
    {
      room: `${DEMO_CALL_ROOM_PREFIX}02`,
      org: orgEmperor,
      agent: agentsByKey['emperor-sales'],
      camp: campaignsByKey['emp-powai'],
      phone: '+919820012346',
      channel: VoiceChannel.WHATSAPP,
      daysAgo: 0,
      duration: 94,
      latency: 382,
      lang: 'hi-IN',
      temp: LeadTemperature.HOT,
      score: 86,
      budget: '₹2.15 Cr',
      need: '3 BHK Corner Unit',
      timeline: 'Within 30 days',
      summary: 'Requested floor plan PDF and home loan EMI breakup.',
      nextAction: 'Assign Senior Relationship Manager callback'
    },
    {
      room: `${DEMO_CALL_ROOM_PREFIX}03`,
      org: orgEmperor,
      agent: agentsByKey['emperor-guj'],
      camp: campaignsByKey['emp-nri'],
      phone: '+919825112201',
      channel: VoiceChannel.WHATSAPP,
      daysAgo: 1,
      duration: 145,
      latency: 428,
      lang: 'gu-IN',
      temp: LeadTemperature.HOT,
      score: 94,
      budget: '₹2.30 Cr',
      need: 'NRI Investment 3 BHK',
      timeline: 'Visiting Mumbai next week',
      summary: 'Gujarati NRI buyer interested in 20:80 plan and virtual tour.',
      nextAction: 'Confirm Zoom walkthrough tomorrow 6 PM IST'
    },
    {
      room: `${DEMO_CALL_ROOM_PREFIX}04`,
      org: orgEmperor,
      agent: agentsByKey['emperor-sales'],
      camp: campaignsByKey['emp-powai'],
      phone: '+919820012347',
      channel: VoiceChannel.PSTN_SIP,
      daysAgo: 1,
      duration: 64,
      latency: 440,
      lang: 'en-IN',
      temp: LeadTemperature.WARM,
      score: 68,
      budget: '₹1.30 Cr',
      need: '2 BHK investment',
      timeline: '3-6 months',
      summary: 'Comparing Powai vs Chandivali projects; wants brochure first.',
      nextAction: 'Follow up after 5 days'
    },
    {
      room: `${DEMO_CALL_ROOM_PREFIX}05`,
      org: orgEmperor,
      agent: agentsByKey['emperor-guj'],
      camp: campaignsByKey['emp-nri'],
      phone: '+919825112202',
      channel: VoiceChannel.PSTN_SIP,
      daysAgo: 2,
      duration: 88,
      latency: 398,
      lang: 'gu-IN',
      temp: LeadTemperature.WARM,
      score: 72,
      budget: '₹1.80 Cr',
      need: '2 BHK for family upgrade',
      timeline: '2 months',
      summary: 'Liked metro connectivity; checking with spouse for Sunday visit.',
      nextAction: 'Reminder call Friday afternoon'
    },
    {
      room: `${DEMO_CALL_ROOM_PREFIX}06`,
      org: orgEmperor,
      agent: agentsByKey['emperor-guj'],
      camp: campaignsByKey['emp-nri'],
      phone: '+919825112203',
      channel: VoiceChannel.WEB_WEBRTC,
      daysAgo: 3,
      duration: 52,
      latency: 365,
      lang: 'en-IN',
      temp: LeadTemperature.COLD,
      score: 38,
      budget: 'Under ₹90 L',
      need: '1 BHK rental',
      timeline: 'Just browsing',
      summary: 'Budget below project minimum; politely logged for future launches.',
      nextAction: 'Add to budget-friendly newsletter segment'
    },
    {
      room: `${DEMO_CALL_ROOM_PREFIX}07`,
      org: orgSwiftcart,
      agent: agentsByKey['swiftcart-cod'],
      camp: campaignsByKey['swift-cod'],
      phone: '+919811445501',
      channel: VoiceChannel.PSTN_SIP,
      daysAgo: 0,
      duration: 54,
      latency: 374,
      lang: 'hi-IN',
      temp: LeadTemperature.HOT,
      score: 92,
      budget: '₹2,499 Order',
      need: 'COD Order #SC-8821 Confirmed',
      timeline: 'Immediate dispatch',
      summary: 'Verified Noida Sector 62 delivery address; upgraded to prepaid UPI.',
      nextAction: 'Dispatch via BlueDart Express'
    },
    {
      room: `${DEMO_CALL_ROOM_PREFIX}08`,
      org: orgSwiftcart,
      agent: agentsByKey['swiftcart-cod'],
      camp: campaignsByKey['swift-cod'],
      phone: '+919811445502',
      channel: VoiceChannel.PSTN_SIP,
      daysAgo: 0,
      duration: 48,
      latency: 390,
      lang: 'hi-IN',
      temp: LeadTemperature.HOT,
      score: 89,
      budget: '₹1,849 Order',
      need: 'COD Order #SC-8824 Confirmed',
      timeline: 'Deliver before 6 PM',
      summary: 'Address confirmed; requested evening delivery instruction.',
      nextAction: 'Tag courier note: deliver before 6 PM'
    },
    {
      room: `${DEMO_CALL_ROOM_PREFIX}09`,
      org: orgSwiftcart,
      agent: agentsByKey['swiftcart-cod'],
      camp: campaignsByKey['swift-cod'],
      phone: '+919811445503',
      channel: VoiceChannel.PSTN_SIP,
      daysAgo: 1,
      duration: 62,
      latency: 405,
      lang: 'hi-IN',
      temp: LeadTemperature.WARM,
      score: 64,
      budget: '₹3,199 Order',
      need: 'Reschedule delivery to Monday',
      timeline: 'Monday morning',
      summary: 'Customer traveling over weekend; avoided RTO by holding dispatch 48h.',
      nextAction: 'Hold shipment until Sunday night'
    },
    {
      room: `${DEMO_CALL_ROOM_PREFIX}10`,
      org: orgSwiftcart,
      agent: agentsByKey['swiftcart-support'],
      camp: campaignsByKey['swift-winback'],
      phone: '+919811667701',
      channel: VoiceChannel.WHATSAPP,
      daysAgo: 2,
      duration: 105,
      latency: 358,
      lang: 'en-IN',
      temp: LeadTemperature.HOT,
      score: 85,
      budget: '₹4,299 Cart',
      need: 'Sneakers size UK 8 availability',
      timeline: 'Checkout today',
      summary: 'Confirmed stock & shared 10% prepaid WhatsApp checkout link.',
      nextAction: 'Auto-trigger WhatsApp payment link'
    },
    {
      room: `${DEMO_CALL_ROOM_PREFIX}11`,
      org: orgSwiftcart,
      agent: agentsByKey['swiftcart-support'],
      camp: campaignsByKey['swift-winback'],
      phone: '+919811667702',
      channel: VoiceChannel.WHATSAPP,
      daysAgo: 3,
      duration: 76,
      latency: 370,
      lang: 'en-IN',
      temp: LeadTemperature.WARM,
      score: 61,
      budget: '₹1,599 Cart',
      need: 'Color variant inquiry',
      timeline: 'Weekend purchase',
      summary: 'Asked about olive green restock; opted in for back-in-stock alert.',
      nextAction: 'Queue restock notification'
    },
    {
      room: `${DEMO_CALL_ROOM_PREFIX}12`,
      org: orgSwiftcart,
      agent: agentsByKey['swiftcart-cod'],
      camp: campaignsByKey['swift-cod'],
      phone: '+919811445504',
      channel: VoiceChannel.PSTN_SIP,
      daysAgo: 4,
      duration: 44,
      latency: 418,
      lang: 'hi-IN',
      temp: LeadTemperature.COLD,
      score: 25,
      budget: '₹999 Order',
      need: 'Accidental duplicate order',
      timeline: 'Cancelled pre-dispatch',
      summary: 'Prevented RTO freight loss by cancelling duplicate COD order early.',
      nextAction: 'Mark order #SC-8790 cancelled in Shopify'
    },
    {
      room: `${DEMO_CALL_ROOM_PREFIX}13`,
      org: orgCareplus,
      agent: agentsByKey['careplus-opd'],
      camp: campaignsByKey['care-opd'],
      phone: '+919825889901',
      channel: VoiceChannel.PSTN_SIP,
      daysAgo: 0,
      duration: 82,
      latency: 392,
      lang: 'gu-IN',
      temp: LeadTemperature.HOT,
      score: 90,
      budget: 'OPD + Lipid Panel',
      need: 'Dr. Meera Patel 10:00 AM confirmed',
      timeline: 'Tomorrow 10:00 AM',
      summary: 'Patient confirmed attendance and understood 10-hour fasting prep.',
      nextAction: 'Lock token #04 in clinic schedule'
    },
    {
      room: `${DEMO_CALL_ROOM_PREFIX}14`,
      org: orgCareplus,
      agent: agentsByKey['careplus-opd'],
      camp: campaignsByKey['care-opd'],
      phone: '+919825889902',
      channel: VoiceChannel.WHATSAPP,
      daysAgo: 1,
      duration: 74,
      latency: 386,
      lang: 'gu-IN',
      temp: LeadTemperature.WARM,
      score: 76,
      budget: 'Orthopedic Consult',
      need: 'Moved slot to 5:30 PM evening OPD',
      timeline: 'Tomorrow 5:30 PM',
      summary: 'Rescheduled morning slot to evening OPD without front-desk call.',
      nextAction: 'Send updated SMS token for 5:30 PM'
    },
    {
      room: `${DEMO_CALL_ROOM_PREFIX}15`,
      org: orgCareplus,
      agent: agentsByKey['careplus-opd'],
      camp: campaignsByKey['care-opd'],
      phone: '+919825889903',
      channel: VoiceChannel.PSTN_SIP,
      daysAgo: 2,
      duration: 69,
      latency: 412,
      lang: 'hi-IN',
      temp: null,
      score: 0,
      budget: '',
      need: '',
      timeline: '',
      summary: '',
      nextAction: ''
    },
    {
      room: `${DEMO_CALL_ROOM_PREFIX}16`,
      org: orgSwiftcart,
      agent: agentsByKey['swiftcart-cod'],
      camp: campaignsByKey['swift-cod'],
      phone: '+919811445501',
      channel: VoiceChannel.PSTN_SIP,
      daysAgo: 5,
      duration: 91,
      latency: 404,
      lang: 'hi-IN',
      temp: null,
      score: 0,
      budget: '',
      need: '',
      timeline: '',
      summary: '',
      nextAction: ''
    },
    {
      room: `${DEMO_CALL_ROOM_PREFIX}17`,
      org: orgEmperor,
      agent: agentsByKey['emperor-sales'],
      camp: campaignsByKey['emp-powai'],
      phone: '+919820012345',
      channel: VoiceChannel.PSTN_SIP,
      daysAgo: 5,
      duration: 128,
      latency: 432,
      lang: 'hi-IN',
      temp: null,
      score: 0,
      budget: '',
      need: '',
      timeline: '',
      summary: '',
      nextAction: ''
    },
    {
      room: `${DEMO_CALL_ROOM_PREFIX}18`,
      org: orgCareplus,
      agent: agentsByKey['careplus-opd'],
      camp: campaignsByKey['care-opd'],
      phone: '+919825889904',
      channel: VoiceChannel.PSTN_SIP,
      daysAgo: 6,
      duration: 42,
      latency: 445,
      lang: 'gu-IN',
      temp: null,
      score: 0,
      budget: '',
      need: '',
      timeline: '',
      summary: '',
      nextAction: ''
    }
  ];

  for (const c of callSpecs) {
    const existing = await prisma.callRecord.findFirst({
      where: { livekitRoomName: c.room }
    });
    if (existing) continue;

    const endedAt = new Date(now.getTime() - c.daysAgo * dayMs - 15 * 60 * 1000);
    const startedAt = new Date(endedAt.getTime() - c.duration * 1000);
    const billedMins = Math.max(1, Math.ceil(c.duration / 60));
    const billedPaise = BigInt(billedMins * 320); // ₹3.20/min
    const costPaise = BigInt(billedMins * 112); // ₹1.12/min all-in COGS

    const call = await prisma.callRecord.create({
      data: {
        organizationId: c.org.id,
        agentId: c.agent.id,
        campaignId: c.camp.id,
        campaignLeadId: leadsByPhone[c.phone]?.id ?? null,
        livekitRoomName: c.room,
        callerNumber: c.phone,
        agentName: c.agent.name,
        direction: 'outbound',
        channel: c.channel,
        durationSeconds: c.duration,
        status: CallStatus.COMPLETED,
        sttProvider: c.agent.sttProvider,
        llmProvider: c.agent.llmProvider,
        ttsProvider: c.agent.ttsProvider,
        amdResult: 'HUMAN',
        endedReason: 'COMPLETED',
        latencyP50Ms: c.latency,
        costPaise,
        billedPaise,
        startedAt,
        endedAt,
        createdAt: endedAt
      }
    });

    await ensureDoubleEntryCallDebit({
      organizationId: c.org.id,
      callRecordId: call.id,
      idempotencyKey: `demo-call-debit-${c.room}`,
      billedPaise,
      description: `Call charge (${c.duration}s · ${c.agent.name})`,
      createdAt: endedAt
    });

    await prisma.callTranscriptTurn.createMany({
      data: [
        {
          callRecordId: call.id,
          organizationId: c.org.id,
          turnIndex: 1,
          speaker: 'AGENT',
          text: c.agent.greetingMessage,
          language: c.lang,
          ttsTtfbMs: 112
        },
        {
          callRecordId: call.id,
          organizationId: c.org.id,
          turnIndex: 2,
          speaker: 'USER',
          text:
            c.lang === 'gu-IN'
              ? 'હા જી, મહેરબાની કરીને વિગતો અને ઉપલબ્ધ સમય જણાવો.'
              : c.lang === 'en-IN'
                ? 'Yes, please share the details and available slots.'
                : 'हाँ जी, कृपया पूरी जानकारी और उपलब्ध समय बताइए।',
          language: c.lang,
          vadMs: 56,
          sttMs: 128
        },
        {
          callRecordId: call.id,
          organizationId: c.org.id,
          turnIndex: 3,
          speaker: 'AGENT',
          text:
            c.summary ||
            'धन्यवाद! मैंने आपकी जानकारी नोट कर ली है और पुष्टि विवरण WhatsApp पर भेज दिया है।',
          language: c.lang,
          ragMs: 19,
          llmTtftMs: 146,
          ttsTtfbMs: 108
        }
      ]
    });

    if (c.temp) {
      await prisma.leadQualification.create({
        data: {
          organizationId: c.org.id,
          callRecordId: call.id,
          campaignLeadId: leadsByPhone[c.phone]?.id ?? null,
          temperature: c.temp,
          score: c.score,
          budget: c.budget,
          authority: 'Decision Maker',
          need: c.need,
          timeline: c.timeline,
          languageDetected: c.lang.split('-')[0],
          summary: c.summary,
          nextAction: c.nextAction,
          extractedData: { demoSeed: true, channel: c.channel, language: c.lang },
          crmSyncStatus: c.temp === LeadTemperature.HOT ? 'SYNCED' : 'PENDING',
          createdAt: endedAt
        }
      });
    }
  }

  // 10. WhatsApp Config & Webhook Endpoints + Deliveries (including 1 DLQ for retry demo!)
  const existingWa = await prisma.whatsAppChannelConfig.findUnique({
    where: { organizationId: orgEmperor.id }
  });
  if (!existingWa) {
    await prisma.whatsAppChannelConfig.create({
      data: {
        organizationId: orgEmperor.id,
        wabaId: 'waba_demo_918273645',
        phoneNumberId: 'pnid_demo_546372819',
        displayPhoneNumber: '+91 22 4890 0100',
        accessTokenEncrypted: encryptSecret('demo_meta_whatsapp_sandbox_token'),
        appSecretEncrypted: encryptSecret('demo_meta_app_secret'),
        verifyTokenHash: crypto.createHash('sha256').update('talknex-demo-verify').digest('hex'),
        callPermissionTemplateName: 'site_visit_voice_permission',
        missedCallTemplateName: 'missed_call_whatsapp_callback',
        callingEnabled: true,
        isActive: true
      }
    });
  }

  let whEmperor = await prisma.webhookEndpoint.findFirst({
    where: { organizationId: orgEmperor.id, name: 'Zoho CRM Lead Sync (Demo)' }
  });
  if (!whEmperor) {
    whEmperor = await prisma.webhookEndpoint.create({
      data: {
        organizationId: orgEmperor.id,
        name: 'Zoho CRM Lead Sync (Demo)',
        url: 'https://hooks.emperorsmartsolutions.com/demo/zoho-crm',
        secretEncrypted: encryptSecret('whsec_demo_emperor_zoho_2026'),
        events: ['call.completed', 'lead.qualified'],
        isActive: true
      }
    });
  }

  let whSwift = await prisma.webhookEndpoint.findFirst({
    where: { organizationId: orgSwiftcart.id, name: 'Shopify COD Confirmation Hook (Demo)' }
  });
  if (!whSwift) {
    whSwift = await prisma.webhookEndpoint.create({
      data: {
        organizationId: orgSwiftcart.id,
        name: 'Shopify COD Confirmation Hook (Demo)',
        url: 'https://hooks.emperorsmartsolutions.com/demo/shopify-cod',
        secretEncrypted: encryptSecret('whsec_demo_swiftcart_shopify_2026'),
        events: ['call.completed', 'lead.qualified', 'campaign.completed'],
        isActive: true
      }
    });
  }

  const existingDeliveries = await prisma.webhookDelivery.count({
    where: { endpointId: { in: [whEmperor.id, whSwift.id] } }
  });
  if (existingDeliveries === 0) {
    await prisma.webhookDelivery.createMany({
      data: [
        {
          organizationId: orgEmperor.id,
          endpointId: whEmperor.id,
          eventType: 'lead.qualified',
          payload: { demoSeed: true, lead: 'Rohan Sharma', temperature: 'HOT', score: 91 },
          status: WebhookDeliveryStatus.DELIVERED,
          attempts: 1,
          lastHttpStatus: 200,
          deliveredAt: new Date(now.getTime() - 2 * 3600 * 1000)
        },
        {
          organizationId: orgEmperor.id,
          endpointId: whEmperor.id,
          eventType: 'call.completed',
          payload: { demoSeed: true, room: `${DEMO_CALL_ROOM_PREFIX}02`, durationSeconds: 94 },
          status: WebhookDeliveryStatus.DELIVERED,
          attempts: 1,
          lastHttpStatus: 200,
          deliveredAt: new Date(now.getTime() - 5 * 3600 * 1000)
        },
        {
          organizationId: orgEmperor.id,
          endpointId: whEmperor.id,
          eventType: 'lead.qualified',
          payload: { demoSeed: true, lead: 'Bhavesh Patel', temperature: 'HOT', score: 94 },
          status: WebhookDeliveryStatus.DLQ,
          attempts: 5,
          lastHttpStatus: 503,
          lastError: 'Upstream CRM endpoint returned 503 Service Unavailable (simulated demo item ready for 1-click retry)'
        },
        {
          organizationId: orgSwiftcart.id,
          endpointId: whSwift.id,
          eventType: 'call.completed',
          payload: { demoSeed: true, orderId: 'SC-8821', codConfirmed: true },
          status: WebhookDeliveryStatus.DELIVERED,
          attempts: 1,
          lastHttpStatus: 200,
          deliveredAt: new Date(now.getTime() - 90 * 60 * 1000)
        }
      ]
    });
  }

  // 11. 7 Days of Usage Metrics (computed cleanly from UTC day boundaries)
  for (let d = 6; d >= 0; d -= 1) {
    const dayDate = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - d));
    const dayEnd = new Date(dayDate.getTime() + dayMs);
    const dayCalls = await prisma.callRecord.findMany({
      where: { createdAt: { gte: dayDate, lt: dayEnd } },
      select: { durationSeconds: true, billedPaise: true }
    });
    const callsCount = dayCalls.length;
    const callMinutes = dayCalls.reduce((s, r) => s + Math.max(1, Math.ceil(r.durationSeconds / 60)), 0);
    const revenuePaise = dayCalls.reduce((s, r) => s + BigInt(r.billedPaise), 0n);

    await prisma.usageMetric.upsert({
      where: { date: dayDate },
      update: {
        callsCount,
        callMinutes,
        sttMinutes: callMinutes,
        ttsCharacters: BigInt(callMinutes * 780),
        llmTokens: BigInt(callMinutes * 1450),
        revenuePaise
      },
      create: {
        date: dayDate,
        callsCount,
        callMinutes,
        sttMinutes: callMinutes,
        ttsCharacters: BigInt(callMinutes * 780),
        llmTokens: BigInt(callMinutes * 1450),
        revenuePaise
      }
    });
  }

  // 12. Website Demo Bookings, Contact Enquiries & Newsletter Subscribers (all @demo-lead.talknex.in)
  const demoBookings = [
    {
      name: 'Siddharth Agarwal',
      email: `siddharth.agarwal${DEMO_LEAD_EMAIL_SUFFIX}`,
      phone: '+919820110011',
      company: 'Apex Horizon Developers',
      industry: 'Real Estate',
      preferredDate: new Date(now.getTime() + 1 * dayMs),
      preferredTime: '11:30 AM',
      requirements: 'Need 40 concurrent Hindi + Marathi lines for Pune residential launch.',
      status: BookingStatus.CONFIRMED
    },
    {
      name: 'Meenakshi Iyer',
      email: `meenakshi.iyer${DEMO_LEAD_EMAIL_SUFFIX}`,
      phone: '+919840220022',
      company: 'MedLife Diagnostics',
      industry: 'Healthcare',
      preferredDate: new Date(now.getTime() + 2 * dayMs),
      preferredTime: '03:00 PM',
      requirements: 'Automated lab sample pickup confirmations in Tamil & English.',
      status: BookingStatus.CONFIRMED
    },
    {
      name: 'Rajeshwari Kulkarni',
      email: `rajeshwari.k${DEMO_LEAD_EMAIL_SUFFIX}`,
      phone: '+919822330033',
      company: 'Kulkarni Auto World',
      industry: 'Automotive',
      preferredDate: new Date(now.getTime() - 1 * dayMs),
      preferredTime: '04:30 PM',
      requirements: 'EV test drive booking & 6-month service reminders across 5 showrooms.',
      status: BookingStatus.COMPLETED
    },
    {
      name: 'Devansh Shah',
      email: `devansh.shah${DEMO_LEAD_EMAIL_SUFFIX}`,
      phone: '+919825440044',
      company: 'FabWeave D2C Apparel',
      industry: 'E-commerce & Retail',
      preferredDate: new Date(now.getTime() + 3 * dayMs),
      preferredTime: '12:00 PM',
      requirements: 'Looking to reduce COD RTO from 28% down below 15%.',
      status: BookingStatus.CONFIRMED
    }
  ];
  for (const b of demoBookings) {
    const exists = await prisma.demoBooking.findFirst({ where: { email: b.email } });
    if (!exists) await prisma.demoBooking.create({ data: b });
  }

  const demoEnquiries = [
    {
      name: 'Pranav Kulkarni',
      email: `pranav.kulkarni${DEMO_LEAD_EMAIL_SUFFIX}`,
      phone: '+919823550055',
      company: 'BrightFuture EdTech',
      industry: 'Education',
      message: 'Can TalkNex integrate with LeadSquared CRM for NEET counseling outreach?',
      sourcePage: '/pricing',
      status: LeadStatus.QUALIFIED
    },
    {
      name: 'Farhan Siddiqui',
      email: `farhan.siddiqui${DEMO_LEAD_EMAIL_SUFFIX}`,
      phone: '+919811660066',
      company: 'MetroFin Lending',
      industry: 'Financial Services',
      message: 'Need TRAI 140-series compliant EMI reminder voice agents with human handoff.',
      sourcePage: '/product',
      status: LeadStatus.NEW
    },
    {
      name: 'Ankita Chatterjee',
      email: `ankita.c${DEMO_LEAD_EMAIL_SUFFIX}`,
      phone: '+919830770077',
      company: 'Saffron Suites Hotels',
      industry: 'Hospitality',
      message: 'Interested in 24x7 multilingual room booking concierge on WhatsApp Calling.',
      sourcePage: '/use-cases/hospitality',
      status: LeadStatus.CONTACTED
    },
    {
      name: 'Nitin Bansal',
      email: `nitin.bansal${DEMO_LEAD_EMAIL_SUFFIX}`,
      phone: '+919810880088',
      company: 'Bansal Precision Components',
      industry: 'Manufacturing',
      message: 'Want automated dealer dispatch status lookup over inbound phone line.',
      sourcePage: '/contact',
      status: LeadStatus.IN_REVIEW
    }
  ];
  for (const e of demoEnquiries) {
    const exists = await prisma.contactEnquiry.findFirst({ where: { email: e.email } });
    if (!exists) await prisma.contactEnquiry.create({ data: e });
  }

  const demoSubscribers = [
    `growth.team${DEMO_LEAD_EMAIL_SUFFIX}`,
    `founders${DEMO_LEAD_EMAIL_SUFFIX}`,
    `voice.ops${DEMO_LEAD_EMAIL_SUFFIX}`,
    `sales.desk${DEMO_LEAD_EMAIL_SUFFIX}`
  ];
  for (const email of demoSubscribers) {
    await prisma.newsletterSubscriber.upsert({
      where: { email },
      update: { isActive: true },
      create: { email, isActive: true }
    });
  }

  // 13. Audit Logs (tagged with demoSeed: true so purge-demo wipes them cleanly)
  const existingDemoAudits = await prisma.auditLog.count({
    where: { payload: { path: ['demoSeed'], equals: true } }
  });
  if (existingDemoAudits === 0) {
    await prisma.auditLog.createMany({
      data: [
        {
          action: 'ORGANIZATION_CREATED',
          entityType: 'Organization',
          entityId: orgEmperor.id,
          actorId: superAdmin.id,
          actorName: superAdmin.name,
          actorEmail: superAdmin.email,
          payload: { demoSeed: true, slug: orgEmperor.slug, plan: 'Growth' },
          createdAt: new Date(now.getTime() - 6 * dayMs)
        },
        {
          action: 'ORGANIZATION_CREATED',
          entityType: 'Organization',
          entityId: orgSwiftcart.id,
          actorId: superAdmin.id,
          actorName: superAdmin.name,
          actorEmail: superAdmin.email,
          payload: { demoSeed: true, slug: orgSwiftcart.slug, plan: 'Business' },
          createdAt: new Date(now.getTime() - 5 * dayMs)
        },
        {
          action: 'ORGANIZATION_CREATED',
          entityType: 'Organization',
          entityId: orgCareplus.id,
          actorId: opsAdmin.id,
          actorName: opsAdmin.name,
          actorEmail: opsAdmin.email,
          payload: { demoSeed: true, slug: orgCareplus.slug, plan: 'Starter' },
          createdAt: new Date(now.getTime() - 4 * dayMs)
        },
        {
          action: 'SUBSCRIPTION_ASSIGNED',
          entityType: 'Subscription',
          entityId: orgSwiftcart.id,
          actorId: superAdmin.id,
          actorName: superAdmin.name,
          actorEmail: superAdmin.email,
          payload: { demoSeed: true, plan: 'Business', billingCycle: 'YEARLY' },
          createdAt: new Date(now.getTime() - 4 * dayMs)
        },
        {
          action: 'SIP_TRUNK_POOL_VERIFIED',
          entityType: 'SipTrunkPool',
          entityId: 'tata-30ch-mumbai',
          actorId: opsAdmin.id,
          actorName: opsAdmin.name,
          actorEmail: opsAdmin.email,
          payload: { demoSeed: true, carrier: 'TATATELE', channels: 30 },
          createdAt: new Date(now.getTime() - 3 * dayMs)
        },
        {
          action: 'WALLET_TOPUP_CONFIRMED',
          entityType: 'Organization',
          entityId: orgEmperor.id,
          actorId: userEmperorOwner.id,
          actorName: userEmperorOwner.name,
          actorEmail: userEmperorOwner.email,
          payload: { demoSeed: true, amountInr: 5000, method: 'RAZORPAY_CARD' },
          createdAt: new Date(now.getTime() - 2 * dayMs)
        },
        {
          action: 'CAMPAIGN_LAUNCHED',
          entityType: 'Campaign',
          entityId: campaignsByKey['emp-powai'].id,
          actorId: userEmperorAdmin.id,
          actorName: userEmperorAdmin.name,
          actorEmail: userEmperorAdmin.email,
          payload: { demoSeed: true, campaign: 'Powai Launch — Weekend Site Visit Drive', leads: 6 },
          createdAt: new Date(now.getTime() - 1 * dayMs)
        },
        {
          action: 'TRANSACTION_REFUNDED',
          entityType: 'Transaction',
          entityId: `${DEMO_TX_REF_PREFIX}SWIFTCART_REFUND_TEST`,
          actorId: superAdmin.id,
          actorName: superAdmin.name,
          actorEmail: superAdmin.email,
          payload: { demoSeed: true, amountInr: 1500, reason: 'Duplicate top-up reversal' },
          createdAt: new Date(now.getTime() - 12 * 3600 * 1000)
        }
      ]
    });
  }

  await flushCachePatterns();

  const [orgs, users, agents, campaigns, calls, quals, txs, bookings, enquiries] = await Promise.all([
    prisma.organization.count(),
    prisma.user.count(),
    prisma.voiceAgent.count(),
    prisma.campaign.count(),
    prisma.callRecord.count(),
    prisma.leadQualification.count(),
    prisma.transaction.count(),
    prisma.demoBooking.count(),
    prisma.contactEnquiry.count()
  ]);

  console.log('\n✓ TalkNex full demo showcase seeded successfully!');
  console.log(
    JSON.stringify(
      {
        organizations: orgs,
        users,
        voiceAgents: agents,
        campaigns,
        callRecords: calls,
        qualifiedLeads: quals,
        transactions: txs,
        demoBookings: bookings,
        contactEnquiries: enquiries
      },
      null,
      2
    )
  );
}

main()
  .catch((err) => {
    console.error('Demo seeding failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
