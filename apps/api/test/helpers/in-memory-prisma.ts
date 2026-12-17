import * as crypto from 'node:crypto';
import * as argon2 from 'argon2';

function matchValue(recordVal: any, cond: any): boolean {
  if (cond === undefined) return true;
  if (cond === null) return recordVal === null || recordVal === undefined;
  if (typeof cond !== 'object' || cond instanceof Date) {
    return recordVal === cond;
  }
  if ('contains' in cond) {
    const str = String(recordVal ?? '');
    const needle = String(cond.contains ?? '');
    return cond.mode === 'insensitive'
      ? str.toLowerCase().includes(needle.toLowerCase())
      : str.includes(needle);
  }
  if ('startsWith' in cond) {
    return String(recordVal ?? '').startsWith(String(cond.startsWith));
  }
  if ('not' in cond) {
    return recordVal !== cond.not;
  }
  if ('in' in cond && Array.isArray(cond.in)) {
    return cond.in.includes(recordVal);
  }
  if ('notIn' in cond && Array.isArray(cond.notIn)) {
    return !cond.notIn.includes(recordVal);
  }
  if ('gte' in cond && recordVal < cond.gte) return false;
  if ('lte' in cond && recordVal > cond.lte) return false;
  if ('gt' in cond && recordVal <= cond.gt) return false;
  if ('lt' in cond && recordVal >= cond.lt) return false;
  return true;
}

function matchesWhere(row: Record<string, any>, where?: Record<string, any>): boolean {
  if (!where) return true;
  for (const [key, cond] of Object.entries(where)) {
    if (cond === undefined) continue;
    if (key === 'OR' && Array.isArray(cond)) {
      if (!cond.some((sub) => matchesWhere(row, sub))) return false;
      continue;
    }
    if (key === 'AND' && Array.isArray(cond)) {
      if (!cond.every((sub) => matchesWhere(row, sub))) return false;
      continue;
    }
    if (key === 'category' && cond && typeof cond === 'object' && 'slug' in cond) {
      if (row.category?.slug !== cond.slug) return false;
      continue;
    }
    if (key === 'organization' && cond && typeof cond === 'object' && 'name' in cond) {
      if (!matchValue(row.organization?.name, cond.name)) return false;
      continue;
    }
    if (!matchValue(row[key], cond)) return false;
  }
  return true;
}

function applySelect(row: any, select?: Record<string, any>): any {
  if (!row || !select) return row ? { ...row } : null;
  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(select)) {
    if (v) out[k] = row[k];
  }
  return out;
}

export class InMemoryPrismaService {
  private readonly tables = new Map<string, any[]>();
  private readonly rowLocks = new Map<string, Promise<void>>();
  private activeTxLocks: string[] = [];

  constructor() {
    this.seedDefaults();
  }

  private getTable(name: string): any[] {
    let arr = this.tables.get(name);
    if (!arr) {
      arr = [];
      this.tables.set(name, arr);
    }
    return arr;
  }

  async $connect() {}
  async $disconnect() {}

  private async acquireLock(lockKey: string): Promise<() => void> {
    const prev = this.rowLocks.get(lockKey) ?? Promise.resolve();
    let release!: () => void;
    const next = new Promise<void>((resolve) => {
      release = resolve;
    });
    const chained = prev.then(() => next);
    this.rowLocks.set(lockKey, chained);
    await prev;
    return () => {
      release();
    };
  }

  async $queryRaw(strings: TemplateStringsArray, ...values: any[]): Promise<any[]> {
    const sql = strings.join(' ').trim();
    if (sql.includes('SELECT 1')) {
      return [{ '?column?': 1 }];
    }
    if (sql.includes('FOR UPDATE') && values.length > 0) {
      const orgId = String(values[0]);
      const lockKey = `org:${orgId}`;
      const release = await this.acquireLock(lockKey);
      this.activeTxLocks.push(lockKey);
      // Store release callback on current instance stack
      this.pendingReleases.push(release);
      const org = this.getTable('organization').find((o) => o.id === orgId);
      return org
        ? [
            {
              wallet_balance_paise: org.walletBalancePaise,
              reserved_paise: org.reservedPaise
            }
          ]
        : [];
    }
    return [];
  }

  async $executeRaw(strings: TemplateStringsArray, ...values: any[]): Promise<number> {
    const sql = strings.join(' ').trim();
    if (sql.includes('UPDATE knowledge_chunks') && sql.includes('embedding') && values.length >= 2) {
      const vectorLiteral = values[0];
      const chunkId = String(values[1]);
      const chunk = this.getTable('knowledgeChunk').find((c) => c.id === chunkId);
      if (chunk) {
        chunk.embedding = vectorLiteral;
        return 1;
      }
      return 0;
    }
    return 0;
  }

  private pendingReleases: Array<() => void> = [];
  private txMutex: Promise<void> = Promise.resolve();

  async $transaction<T>(fn: (tx: this) => Promise<T>): Promise<T> {
    // Wait for prior exclusive row lock only when needed via $queryRaw FOR UPDATE,
    // while allowing concurrent callers to enter $transaction in parallel and contend at FOR UPDATE.
    const releases: Array<() => void> = [];
    const txProxy = new Proxy(this, {
      get: (target, prop, receiver) => {
        if (prop === '$queryRaw') {
          return async (strings: TemplateStringsArray, ...values: any[]) => {
            const sql = strings.join(' ').trim();
            if (sql.includes('FOR UPDATE') && values.length > 0) {
              const lockKey = `org:${String(values[0])}`;
              const rel = await target.acquireLock(lockKey);
              releases.push(rel);
              const org = target.getTable('organization').find((o) => o.id === String(values[0]));
              return org
                ? [
                    {
                      wallet_balance_paise: org.walletBalancePaise,
                      reserved_paise: org.reservedPaise
                    }
                  ]
                : [];
            }
            return target.$queryRaw(strings, ...values);
          };
        }
        return Reflect.get(target, prop, receiver);
      }
    });

    try {
      return await fn(txProxy);
    } finally {
      for (const rel of releases) {
        rel();
      }
    }
  }

  private createDelegate(tableName: string, relationResolver?: (row: any, include?: any) => any) {
    const getRows = () => this.getTable(tableName);

    return {
      count: async ({ where }: any = {}) =>
        getRows().filter((r) => matchesWhere(r, where)).length,

      findMany: async ({ where, skip = 0, take, orderBy, include, select }: any = {}) => {
        let rows = getRows()
          .map((r) => (relationResolver ? relationResolver(r, include) : { ...r }))
          .filter((r) => matchesWhere(r, where));

        if (orderBy) {
          const orders = Array.isArray(orderBy) ? orderBy : [orderBy];
          rows.sort((a, b) => {
            for (const ord of orders) {
              const [field, dir] = Object.entries(ord)[0] as [string, any];
              if (typeof dir === 'object') continue;
              const av = a[field];
              const bv = b[field];
              if (av < bv) return dir === 'desc' ? 1 : -1;
              if (av > bv) return dir === 'desc' ? -1 : 1;
            }
            return 0;
          });
        }

        if (skip) rows = rows.slice(skip);
        if (take !== undefined) rows = rows.slice(0, take);
        return rows.map((r) => (select ? applySelect(r, select) : r));
      },

      findFirst: async ({ where, include, select, orderBy }: any = {}) => {
        const list = await this.createDelegate(tableName, relationResolver).findMany({
          where,
          include,
          select,
          orderBy,
          take: 1
        });
        return list[0] ?? null;
      },

      findUnique: async ({ where, include, select }: any = {}) => {
        const rows = getRows();
        const found = rows.find((r) => {
          for (const [k, v] of Object.entries(where || {})) {
            if (v && typeof v === 'object' && !Array.isArray(v)) {
              for (const [subK, subV] of Object.entries(v)) {
                if (r[k === 'idempotencyKey_accountCode' ? subK : subK] !== subV) {
                  return false;
                }
              }
            } else if (r[k] !== v) {
              return false;
            }
          }
          return true;
        });
        if (!found) return null;
        const resolved = relationResolver ? relationResolver(found, include) : { ...found };
        return select ? applySelect(resolved, select) : resolved;
      },

      create: async ({ data, include, select }: any) => {
        const now = new Date();
        if (tableName === 'transaction' && data.referenceId) {
          const dup = getRows().find((r) => r.referenceId === data.referenceId);
          if (dup) {
            const err: any = new Error(`Unique constraint failed on referenceId: ${data.referenceId}`);
            err.code = 'P2002';
            throw err;
          }
        }
        if (tableName === 'websiteWidgetConfig') {
          const dupOrg = getRows().find((r) => r.organizationId === data.organizationId);
          const dupKey = getRows().find((r) => r.publicKey === data.publicKey);
          if (dupOrg || dupKey) {
            const err: any = new Error('Unique constraint failed on websiteWidgetConfig');
            err.code = 'P2002';
            throw err;
          }
        }
        if (tableName === 'callNowRequest' && data.idempotencyKey != null) {
          const dupIdem = getRows().find(
            (r) =>
              r.organizationId === data.organizationId &&
              r.idempotencyKey === data.idempotencyKey
          );
          if (dupIdem) {
            const err: any = new Error('Unique constraint failed on callNowRequest');
            err.code = 'P2002';
            throw err;
          }
        }
        const row = {
          id: data.id || crypto.randomUUID(),
          createdAt: data.createdAt || now,
          updatedAt: data.updatedAt || now,
          ...data
        };
        getRows().push(row);
        const resolved = relationResolver ? relationResolver(row, include) : { ...row };
        return select ? applySelect(resolved, select) : resolved;
      },

      update: async ({ where, data, include, select }: any) => {
        const rows = getRows();
        const idx = rows.findIndex((r) => matchesWhere(r, where));
        if (idx < 0) throw new Error(`Record not found in ${tableName}`);
        const patch: Record<string, any> = {};
        for (const [k, v] of Object.entries(data || {})) {
          if (v && typeof v === 'object' && 'increment' in v && typeof (v as any).increment === 'number') {
            patch[k] = Number(rows[idx][k] ?? 0) + Number((v as any).increment);
          } else {
            patch[k] = v;
          }
        }
        rows[idx] = { ...rows[idx], ...patch, updatedAt: new Date() };
        const resolved = relationResolver ? relationResolver(rows[idx], include) : { ...rows[idx] };
        return select ? applySelect(resolved, select) : resolved;
      },

      updateMany: async ({ where, data }: any) => {
        const rows = getRows();
        let count = 0;
        for (let i = 0; i < rows.length; i++) {
          if (matchesWhere(rows[i], where)) {
            rows[i] = { ...rows[i], ...data, updatedAt: new Date() };
            count++;
          }
        }
        return { count };
      },

      upsert: async ({ where, update, create, include }: any) => {
        const existing = await this.createDelegate(tableName, relationResolver).findUnique({ where });
        if (existing) {
          return this.createDelegate(tableName, relationResolver).update({ where, data: update, include });
        }
        return this.createDelegate(tableName, relationResolver).create({ data: create, include });
      },

      delete: async ({ where }: any) => {
        const rows = getRows();
        const idx = rows.findIndex((r) => matchesWhere(r, where));
        if (idx < 0) throw new Error(`Record not found in ${tableName}`);
        const [removed] = rows.splice(idx, 1);
        return removed;
      },

      deleteMany: async ({ where }: any = {}) => {
        const rows = getRows();
        let count = 0;
        for (let i = rows.length - 1; i >= 0; i--) {
          if (matchesWhere(rows[i], where)) {
            rows.splice(i, 1);
            count++;
          }
        }
        return { count };
      },

      aggregate: async ({ where, _sum, _count, _avg }: any = {}) => {
        const rows = getRows().filter((r) => matchesWhere(r, where));
        const sum: Record<string, any> = {};
        const count: Record<string, any> = {};
        const avg: Record<string, any> = {};
        if (_sum) {
          for (const field of Object.keys(_sum)) {
            const first = rows[0]?.[field];
            if (typeof first === 'bigint') {
              sum[field] = rows.reduce((acc, r) => acc + BigInt(r[field] ?? 0), 0n);
            } else {
              sum[field] = rows.reduce((acc, r) => acc + Number(r[field] ?? 0), 0);
            }
          }
        }
        if (_count) {
          for (const field of Object.keys(_count)) {
            count[field] = rows.filter((r) => r[field] !== null && r[field] !== undefined).length;
          }
        }
        if (_avg) {
          for (const field of Object.keys(_avg)) {
            const nums = rows
              .map((r) => r[field])
              .filter((v) => typeof v === 'number' && Number.isFinite(v));
            avg[field] =
              nums.length > 0 ? nums.reduce((a, b) => a + b, 0) / nums.length : null;
          }
        }
        return { _sum: sum, _count: count, _avg: avg };
      }
    };
  }

  user = this.createDelegate('user', (row, include) => {
    const out = { ...row };
    if (include?.organizationMemberships) {
      out.organizationMemberships = this.getTable('organizationMember')
        .filter((m) => m.userId === row.id)
        .map((m) => ({
          ...m,
          organization: this.getTable('organization').find((o) => o.id === m.organizationId) ?? null
        }));
    }
    return out;
  });

  userSession = this.createDelegate('userSession', (row, include) => {
    const out = { ...row };
    if (include?.user) {
      const u = this.getTable('user').find((usr) => usr.id === row.userId);
      if (u) {
        out.user = {
          ...u,
          organizationMemberships: this.getTable('organizationMember')
            .filter((m) => m.userId === u.id)
            .map((m) => ({
              ...m,
              organization:
                this.getTable('organization').find((o) => o.id === m.organizationId) ?? null
            }))
        };
      }
    }
    return out;
  });

  organization = this.createDelegate('organization', (row, include) => {
    const out = { ...row };
    if (include?._count) {
      out._count = {
        members: this.getTable('organizationMember').filter((m) => m.organizationId === row.id).length,
        callRecords: this.getTable('callRecord').filter((c) => c.organizationId === row.id).length
      };
    }
    return out;
  });

  organizationMember = this.createDelegate('organizationMember', (row, include) => {
    const out = { ...row };
    if (include?.organization) {
      out.organization =
        this.getTable('organization').find((o) => o.id === row.organizationId) ?? null;
    }
    return out;
  });

  walletLedgerEntry = this.createDelegate('walletLedgerEntry');
  transaction = this.createDelegate('transaction', (row, include) => {
    const out = { ...row };
    if (include?.organization) {
      out.organization =
        this.getTable('organization').find((o) => o.id === row.organizationId) ?? null;
    }
    return out;
  });
  pricingPlan = this.createDelegate('pricingPlan', (row, include) => {
    const out = { ...row };
    if (include?.featureAssignments) {
      out.featureAssignments = this.getTable('planFeatureAssignment')
        .filter((fa) => fa.planId === row.id)
        .map((fa) => ({
          ...fa,
          feature: this.getTable('pricingFeature').find((f) => f.id === fa.featureId) ?? null
        }));
    }
    if (include?._count) {
      out._count = {
        subscriptions: this.getTable('subscription').filter((s) => s.planId === row.id).length
      };
    }
    return out;
  });
  pricingFeature = this.createDelegate('pricingFeature');
  planFeatureAssignment = this.createDelegate('planFeatureAssignment');
  blogCategory = this.createDelegate('blogCategory', (row, include) => {
    const out = { ...row };
    if (include?._count) {
      out._count = {
        posts: this.getTable('blogPost').filter((p) => p.categoryId === row.id && p.status === 'PUBLISHED').length
      };
    }
    return out;
  });
  author = this.createDelegate('author');
  blogPost = this.createDelegate('blogPost', (row, include) => {
    const out = { ...row };
    if (include?.author) {
      out.author = this.getTable('author').find((a) => a.id === row.authorId) ?? null;
    }
    if (include?.category || true) {
      out.category = this.getTable('blogCategory').find((c) => c.id === row.categoryId) ?? null;
    }
    return out;
  });
  useCase = this.createDelegate('useCase');
  integration = this.createDelegate('integration');
  faq = this.createDelegate('faq');
  websitePage = this.createDelegate('websitePage', (row, include) => {
    const out = { ...row };
    if (include?.sections) {
      out.sections = this.getTable('pageSection').filter((s) => s.pageId === row.id && s.isActive);
    }
    return out;
  });
  pageSection = this.createDelegate('pageSection');
  navigationItem = this.createDelegate('navigationItem');
  websiteSetting = this.createDelegate('websiteSetting');
  contactEnquiry = this.createDelegate('contactEnquiry');
  demoBooking = this.createDelegate('demoBooking');
  newsletterSubscriber = this.createDelegate('newsletterSubscriber');
  auditLog = this.createDelegate('auditLog');
  aiProvider = this.createDelegate('aiProvider');
  telephonyProvider = this.createDelegate('telephonyProvider');
  subscription = this.createDelegate('subscription');
  voiceAgent = this.createDelegate('voiceAgent');
  knowledgeDocument = this.createDelegate('knowledgeDocument', (row, include) => {
    const out = { ...row };
    if (include?.agent) {
      out.agent = row.agentId
        ? this.getTable('voiceAgent').find((a) => a.id === row.agentId) ?? null
        : null;
    }
    if (include?.chunks) {
      out.chunks = this.getTable('knowledgeChunk').filter((c) => c.documentId === row.id);
    }
    return out;
  });
  knowledgeChunk = this.createDelegate('knowledgeChunk');
  sipTrunkPool = this.createDelegate('sipTrunkPool');
  whatsAppChannelConfig = this.createDelegate('whatsAppChannelConfig');
  convozaBridgeConfig = this.createDelegate('convozaBridgeConfig');
  campaign = this.createDelegate('campaign', (row, include) => {
    const out = { ...row };
    if (include?.agent) {
      out.agent = this.getTable('voiceAgent').find((a) => a.id === row.agentId) ?? null;
    }
    if (include?.leads) {
      out.leads = this.getTable('campaignLead').filter((l) => l.campaignId === row.id);
    }
    return out;
  });
  campaignLead = this.createDelegate('campaignLead', (row, include) => {
    const out = { ...row };
    if (include?.campaign) {
      out.campaign = this.getTable('campaign').find((c) => c.id === row.campaignId) ?? null;
    }
    return out;
  });
  callRecord = this.createDelegate('callRecord', (row, include) => {
    const out = { ...row };
    if (include?.turns) {
      out.turns = this.getTable('callTranscriptTurn')
        .filter((t) => t.callRecordId === row.id)
        .sort((a, b) => a.turnIndex - b.turnIndex);
    }
    if (include?.qualification) {
      out.qualification =
        this.getTable('leadQualification').find((q) => q.callRecordId === row.id) ?? null;
    }
    if (include?.agent) {
      out.agent = row.agentId
        ? this.getTable('voiceAgent').find((a) => a.id === row.agentId) ?? null
        : null;
    }
    return out;
  });
  callTranscriptTurn = this.createDelegate('callTranscriptTurn');
  leadQualification = this.createDelegate('leadQualification', (row, include) => {
    const out = { ...row };
    if (include?.callRecord) {
      const cr = this.getTable('callRecord').find((c) => c.id === row.callRecordId) ?? null;
      if (cr) {
        out.callRecord = {
          ...cr,
          turns: this.getTable('callTranscriptTurn')
            .filter((t) => t.callRecordId === cr.id)
            .sort((a, b) => a.turnIndex - b.turnIndex)
        };
      } else {
        out.callRecord = null;
      }
    }
    if (include?.campaignLead) {
      out.campaignLead = row.campaignLeadId
        ? this.getTable('campaignLead').find((l) => l.id === row.campaignLeadId) ?? null
        : null;
    }
    return out;
  });
  webhookEndpoint = this.createDelegate('webhookEndpoint');
  webhookDelivery = this.createDelegate('webhookDelivery', (row, include) => {
    const out = { ...row };
    if (include?.endpoint) {
      out.endpoint = this.getTable('webhookEndpoint').find((e) => e.id === row.endpointId) ?? null;
    }
    return out;
  });
  usageMetric = this.createDelegate('usageMetric');
  providerUsageEvent = this.createDelegate('providerUsageEvent');
  agentApiTool = this.createDelegate('agentApiTool');
  agentApiToolLog = this.createDelegate('agentApiToolLog');
  websiteWidgetConfig = this.createDelegate('websiteWidgetConfig');
  callNowRequest = this.createDelegate('callNowRequest');

  async seedTestUsers(): Promise<void> {
    const adminHash = await argon2.hash('TalkNexAdmin#2026!', {
      type: argon2.argon2id,
      memoryCost: 19456,
      timeCost: 2,
      parallelism: 1
    });
    const clientHash = await argon2.hash('TalkNexClient#2026!', {
      type: argon2.argon2id,
      memoryCost: 19456,
      timeCost: 2,
      parallelism: 1
    });

    const orgA = await this.organization.create({
      data: {
        id: 'org-alpha-1',
        name: 'Emperor Demo Realty',
        slug: 'emperor-demo-realty',
        businessEmail: 'client@talknex.com',
        industry: 'Real Estate',
        status: 'ACTIVE',
        walletBalancePaise: 500000n,
        reservedPaise: 0n
      }
    });

    const orgB = await this.organization.create({
      data: {
        id: 'org-beta-2',
        name: 'Beta Healthcare',
        slug: 'beta-healthcare',
        businessEmail: 'beta@talknex.com',
        industry: 'Healthcare',
        status: 'ACTIVE',
        walletBalancePaise: 100000n,
        reservedPaise: 0n
      }
    });

    const adminUser = await this.user.create({
      data: {
        id: 'user-super-admin',
        email: 'admin@talknex.com',
        name: 'Super Admin',
        passwordHash: adminHash,
        role: 'SUPER_ADMIN',
        adminRole: 'SUPER_ADMIN',
        authProvider: 'LOCAL',
        isActive: true,
        tokenVersion: 1
      }
    });

    const financeAdmin = await this.user.create({
      data: {
        id: 'user-finance-admin',
        email: 'finance@talknex.com',
        name: 'Finance Admin',
        passwordHash: adminHash,
        role: 'ADMIN',
        adminRole: 'FINANCE_ADMIN',
        authProvider: 'LOCAL',
        isActive: true,
        tokenVersion: 1
      }
    });

    const clientUser = await this.user.create({
      data: {
        id: 'user-client-alpha',
        email: 'client@talknex.com',
        name: 'Aarav Mehta',
        passwordHash: clientHash,
        role: 'CUSTOMER',
        adminRole: null,
        authProvider: 'LOCAL',
        isActive: true,
        tokenVersion: 1
      }
    });

    const clientBeta = await this.user.create({
      data: {
        id: 'user-client-beta',
        email: 'beta@talknex.com',
        name: 'Riya Shah',
        passwordHash: clientHash,
        role: 'CUSTOMER',
        adminRole: null,
        authProvider: 'LOCAL',
        isActive: true,
        tokenVersion: 1
      }
    });

    const clientMember = await this.user.create({
      data: {
        id: 'user-client-member',
        email: 'member@talknex.com',
        name: 'Readonly Member',
        passwordHash: clientHash,
        role: 'CUSTOMER',
        adminRole: null,
        authProvider: 'LOCAL',
        isActive: true,
        tokenVersion: 1
      }
    });

    await this.organizationMember.create({
      data: { organizationId: orgA.id, userId: clientUser.id, role: 'OWNER' }
    });
    await this.organizationMember.create({
      data: { organizationId: orgA.id, userId: clientMember.id, role: 'MEMBER' }
    });
    await this.organizationMember.create({
      data: { organizationId: orgB.id, userId: clientBeta.id, role: 'OWNER' }
    });
    await this.organizationMember.create({
      data: { organizationId: orgA.id, userId: adminUser.id, role: 'ADMIN' }
    });
    await this.organizationMember.create({
      data: { organizationId: orgA.id, userId: financeAdmin.id, role: 'BILLING' }
    });
  }

  private seedDefaults() {
    this.getTable('websiteSetting').push({
      id: 'default-settings',
      brandName: 'EmperorNexus',
      companyName: 'EmperorNexus',
      tagline: 'Unified AI Voice Calls, AI Chat & 1-Line Website Automation Platform.',
      supportEmail: 'support@emperornexus.com',
      salesEmail: 'sales@emperornexus.com',
      contactPhone: '+91 63591 20081',
      address: 'EmperorNexus, Ahmedabad & Mumbai, India',
      socialLinks: { linkedin: 'https://linkedin.com/company/emperornexus' }
    });

    this.getTable('navigationItem').push(
      { id: 'nav-1', label: 'Product', href: '/product', menuLocation: 'HEADER', orderIndex: 1, isActive: true },
      { id: 'nav-2', label: 'Pricing', href: '/pricing', menuLocation: 'HEADER', orderIndex: 2, isActive: true },
      { id: 'nav-3', label: 'AI Voice Agents', href: '/product/ai-voice-agents', menuLocation: 'FOOTER_PRODUCT', orderIndex: 1, isActive: true },
      { id: 'nav-4', label: 'Real Estate', href: '/use-cases/real-estate', menuLocation: 'FOOTER_USE_CASES', orderIndex: 1, isActive: true },
      { id: 'nav-5', label: 'Blog', href: '/blog', menuLocation: 'FOOTER_RESOURCES', orderIndex: 1, isActive: true },
      { id: 'nav-6', label: 'Privacy Policy', href: '/privacy-policy', menuLocation: 'FOOTER_COMPANY', orderIndex: 1, isActive: true }
    );

    this.getTable('pricingPlan').push(
      { id: 'plan-1', slug: 'starter', name: 'Starter', tagline: 'For small teams', monthlyPriceInr: 2999, yearlyPriceInr: 28790, callMinutesIncluded: 750, voiceAgentsLimit: 2, isPopular: false, ctaText: 'Get Started', ctaHref: '/register', displayOrder: 1, isActive: true },
      { id: 'plan-2', slug: 'growth', name: 'Growth', tagline: 'Most popular', monthlyPriceInr: 7999, yearlyPriceInr: 76790, callMinutesIncluded: 2500, voiceAgentsLimit: 5, isPopular: true, ctaText: 'Start Free Trial', ctaHref: '/register', displayOrder: 2, isActive: true },
      { id: 'plan-3', slug: 'business', name: 'Business', tagline: 'For scaling ops', monthlyPriceInr: 19999, yearlyPriceInr: 191990, callMinutesIncluded: 7500, voiceAgentsLimit: 15, isPopular: false, ctaText: 'Get Started', ctaHref: '/register', displayOrder: 3, isActive: true },
      { id: 'plan-4', slug: 'scale', name: 'Scale', tagline: 'High volume', monthlyPriceInr: 49999, yearlyPriceInr: 479990, callMinutesIncluded: 22000, voiceAgentsLimit: 100, isPopular: false, ctaText: 'Scale Now', ctaHref: '/register', displayOrder: 4, isActive: true },
      { id: 'plan-5', slug: 'enterprise', name: 'Enterprise', tagline: 'Custom SLAs', monthlyPriceInr: 0, yearlyPriceInr: 0, callMinutesIncluded: 0, voiceAgentsLimit: 0, isPopular: false, ctaText: 'Talk to Sales', ctaHref: '/contact', displayOrder: 5, isActive: true }
    );

    const industries = [
      { slug: 'real-estate', title: 'Real Estate Lead Qualification', industry: 'Real Estate' },
      { slug: 'healthcare', title: 'Healthcare Patient Appointments', industry: 'Healthcare' },
      { slug: 'education', title: 'Education Admissions Counseling', industry: 'Education' },
      { slug: 'ecommerce', title: 'E-commerce COD Verification', industry: 'E-commerce' },
      { slug: 'automotive', title: 'Automotive Test Drive Leads', industry: 'Automotive' },
      { slug: 'manufacturing', title: 'Manufacturing Dealer Updates', industry: 'Manufacturing' },
      { slug: 'hospitality', title: 'Hospitality Reservations', industry: 'Hospitality' }
    ];
    industries.forEach((u, idx) => {
      this.getTable('useCase').push({
        id: `uc-${idx + 1}`,
        slug: u.slug,
        title: u.title,
        industry: u.industry,
        summary: `${u.industry} automated voice workflows`,
        problemStatement: 'Slow callbacks',
        solutionOverview: 'Instant AI voice response',
        sampleDialogue: [{ speaker: 'Customer', time: '00:00:05', text: 'नमस्ते', language: 'Hindi' }],
        benefits: ['Instant callback'],
        orderIndex: idx + 1,
        isActive: true
      });
    });

    const integSlugs = ['hubspot', 'salesforce', 'zoho-crm', 'google-calendar', 'calendly', 'whatsapp-business', 'meta-lead-ads', 'shopify', 'webhooks'];
    integSlugs.forEach((slug, idx) => {
      this.getTable('integration').push({
        id: `int-${idx + 1}`,
        slug,
        name: slug.toUpperCase(),
        category: 'CRM',
        description: `${slug} integration`,
        status: 'AVAILABLE',
        capabilities: ['Sync'],
        connectionGuide: 'Connect via OAuth',
        orderIndex: idx + 1
      });
    });

    this.getTable('author').push({ id: 'auth-1', slug: 'emperor-ai', name: 'Emperor AI Team', title: 'Research' });
    this.getTable('blogCategory').push({ id: 'cat-1', slug: 'technology', name: 'Technology' });
    [1, 2, 3].forEach((n) => {
      this.getTable('blogPost').push({
        id: `post-${n}`,
        slug: `voice-ai-article-${n}`,
        title: `Voice AI Article ${n}`,
        excerpt: 'Sub-500ms voice agents',
        content: 'Real-time voice AI for Real Estate and enterprise',
        readingTimeMinutes: 5,
        authorId: 'auth-1',
        categoryId: 'cat-1',
        status: 'PUBLISHED',
        publishedAt: new Date()
      });
    });

    [
      'What is EmperorNexus?',
      'Does it support Hindi and Gujarati?',
      'Can I use my existing phone number?',
      'How is it different from IVR?',
      'Is it compliant with TRAI rules?'
    ].forEach((q, idx) => {
      this.getTable('faq').push({
        id: `faq-${idx + 1}`,
        question: q,
        answer: 'Yes, fully supported.',
        category: 'General',
        orderIndex: idx + 1,
        isFeatured: true
      });
    });

    this.getTable('sipTrunkPool').push({
      id: 'sip-pool-tata-mumbai-1',
      name: 'Tata Tele 30-Ch Mumbai',
      providerType: 'TATATELE',
      livekitTrunkId: 'lk_trunk_tata_sandbox_1',
      sipHost: 'sip.tatatelebusiness.com',
      sipPort: 5060,
      callerIdPrefix: '140',
      phoneNumbers: ['+911408800101', '+911408800102'],
      maxChannels: 30,
      priority: 1,
      isActive: true,
      organizationId: null,
      createdAt: new Date(),
      updatedAt: new Date()
    });
  }
}
