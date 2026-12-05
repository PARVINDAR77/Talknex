'use client';

import { apiFetch } from './client';

export interface AdminPagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface AdminPaginatedResponse<T> {
  data: T[];
  pagination: AdminPagination;
}

export interface AdminOverviewResponse {
  timeRange: string;
  metrics: {
    totalOrganizations: number;
    organizationsTrendPercent: number;
    totalUsers: number;
    usersTrendPercent: number;
    totalCalls: number;
    callsTrendPercent: number;
    callMinutes: number;
    callMinutesTrendPercent: number;
    totalRevenueInr: number;
    revenueTrendPercent: number;
  };
  operationalCounts: {
    activeAgents: number;
    runningCampaigns: number;
    hotLeads: number;
    pendingDemoBookings: number;
    newContactEnquiries: number;
    sipChannelsTotal: number;
    knowledgeChunks: number;
  };
  callTrend: Array<{ date: string; totalCalls: number; callMinutes: number }>;
  subscriptionDistribution: Array<{
    planName: string;
    count: number;
    percentage: number;
    color: string;
  }>;
  platformHealth: {
    uptime: string;
    services: Array<{
      name: string;
      status: 'operational' | 'degraded' | 'down';
      description: string;
      uptimePercent: number;
      latencyMs: number;
    }>;
  };
  recentOrganizations: Array<{
    id: string;
    name: string;
    plan: string;
    planColor: string;
    users: number;
    calls30d: number;
    status: string;
    statusColor: string;
  }>;
  recentActivities: Array<{
    id: string;
    title: string;
    description: string;
    timeAgo: string;
    type: string;
    iconColor: string;
  }>;
  usageSummary: {
    sttMinutes: number;
    sttTrendPercent: number;
    ttsMinutes: number;
    ttsTrendPercent: number;
    llmTokens: string;
    llmTrendPercent: number;
    storageTb: string;
    storageTrendPercent: number;
  };
  topAiProviders: Array<{
    name: string;
    category: string;
    percentage: number;
    color: string;
  }>;
}

export interface AdminOrganizationItem {
  id: string;
  name: string;
  slug: string;
  businessEmail: string;
  phone?: string | null;
  industry: string;
  status: 'ACTIVE' | 'SUSPENDED' | 'PENDING';
  planId?: string | null;
  planName?: string | null;
  subscriptionStatus?: string | null;
  walletBalancePaise: string;
  reservedPaise: string;
  walletBalanceInr: number;
  membersCount?: number;
  usersCount?: number;
  callsCount?: number;
  calls30d?: number;
  leadsCount?: number;
  agentsCount?: number;
  campaignsCount?: number;
  ownerEmail?: string | null;
  ownerName?: string | null;
  primaryAgentName?: string | null;
  createdAt: string;
}

export interface AdminOrganizationDetail extends AdminOrganizationItem {
  knowledgeDocsCount: number;
  members: Array<{
    id: string;
    role: string;
    user: {
      id: string;
      email: string;
      name: string;
      role: string;
      isActive: boolean;
      lastLoginAt?: string | null;
      createdAt: string;
    };
  }>;
  subscriptions: Array<{
    id: string;
    status: string;
    billingCycle: string;
    currentPeriodStart: string;
    currentPeriodEnd: string;
    autoRenew: boolean;
    plan?: { id: string; name: string; monthlyPriceInr: number };
  }>;
  voiceAgents: Array<{
    id: string;
    name: string;
    industry: string;
    languagePrimary: string;
    sttProvider: string;
    llmProvider: string;
    ttsProvider: string;
    isActive: boolean;
  }>;
  campaigns: Array<{
    id: string;
    name: string;
    channel: string;
    status: string;
    totalLeads: number;
    completedLeads: number;
  }>;
  sipTrunkPools: Array<{ id: string; name: string; maxChannels: number; isActive: boolean }>;
  whatsAppConfig?: {
    id: string;
    displayPhoneNumber: string;
    callingEnabled: boolean;
    isActive: boolean;
  } | null;
  recentLedger: Array<{
    id: string;
    entryType: string;
    deltaInr: number;
    balanceAfterInr: number;
    description: string;
    createdAt: string;
  }>;
}

export interface AdminUserItem {
  id: string;
  email: string;
  name: string;
  role: 'SUPER_ADMIN' | 'ADMIN' | 'EDITOR' | 'VIEWER' | 'CUSTOMER';
  adminRole?: string | null;
  authProvider: string;
  isActive: boolean;
  lastLoginAt?: string | null;
  createdAt: string;
  organizationMemberships?: Array<{
    role: string;
    organization: { id: string; name: string; slug: string; status: string };
  }>;
}

export interface AdminPlanItem {
  id: string;
  slug: string;
  name: string;
  tagline: string;
  monthlyPriceInr: number;
  yearlyPriceInr: number;
  callMinutesIncluded: number;
  voiceAgentsLimit: number;
  isPopular: boolean;
  isActive: boolean;
  displayOrder: number;
  _count?: { subscriptions: number };
}

export interface AdminSubscriptionItem {
  id: string;
  organizationId: string;
  planId: string;
  status: 'TRIAL' | 'ACTIVE' | 'PAST_DUE' | 'SUSPENDED' | 'CANCELLED';
  billingCycle: 'MONTHLY' | 'YEARLY';
  currentPeriodStart: string;
  currentPeriodEnd: string;
  autoRenew: boolean;
  organization?: {
    id: string;
    name: string;
    slug: string;
    businessEmail: string;
    status: string;
    walletBalancePaise: string;
  };
  plan?: {
    id: string;
    slug: string;
    name: string;
    monthlyPriceInr: number;
    yearlyPriceInr: number;
    callMinutesIncluded: number;
    voiceAgentsLimit: number;
  };
}

export interface AdminBillingMetrics {
  totalRevenueInr: number;
  totalRevenuePaise: string;
  mrrInr: number;
  arrInr: number;
  activeSubscriptionsCount: number;
  walletBalancesTotalInr?: number;
}

export interface AdminTransactionItem {
  id: string;
  organizationId: string;
  referenceId: string;
  amountPaise: string;
  amountInr?: number;
  type: 'SUBSCRIPTION' | 'WALLET_TOPUP' | 'USAGE_CHARGE' | 'REFUND';
  status: 'PENDING' | 'SUCCESS' | 'FAILED' | 'REFUNDED';
  paymentMethod: string;
  description?: string | null;
  createdAt: string;
  organization?: { id: string; name: string; slug: string };
}

export interface AdminAiProviderItem {
  id: string;
  name: string;
  category: 'STT' | 'LLM' | 'TTS';
  adapterId: string;
  endpointUrl?: string | null;
  apiKeyMasked: string;
  accountEmail?: string | null;
  unitType?: string;
  creditLimitUnits?: number;
  usedUnits?: number;
  remainingUnits?: number | null;
  creditLimitInr?: number;
  usedCostInr?: number;
  remainingInr?: number | null;
  utilizationPercent?: number;
  quotaStatus?: 'OK' | 'WARNING_80' | 'EXHAUSTED' | 'UNLIMITED';
  isDefault?: boolean;
  autoFailover?: boolean;
  hasEncryptedKey?: boolean;
  hasEnvKey?: boolean;
  keyConfigured?: boolean;
  supportedModels: string[];
  supportedLanguages: string[];
  status: 'HEALTHY' | 'DEGRADED' | 'DOWN' | 'TESTING';
  priority: number;
  latencyMs: number;
  errorRatePercent: number;
  usageSharePercent: number;
  estimatedCostPerUnit: number;
  isActive: boolean;
}

export interface AdminUsageAttributionResponse {
  timeRange: string;
  totals: {
    activeProviders: number;
    exhaustedProviders: number;
    totalCalls: number;
    totalMinutes: number;
    totalProviderCostInr: number;
    uniqueActors: number;
  };
  providerLimits: Array<{
    id: string;
    name: string;
    category: 'STT' | 'LLM' | 'TTS';
    adapterId: string;
    accountEmail: string | null;
    unitType: string;
    isDefault: boolean;
    isActive: boolean;
    autoFailover: boolean;
    keyConfigured: boolean;
    apiKeyMasked: string;
    creditLimitUnits: number;
    usedUnits: number;
    remainingUnits: number | null;
    creditLimitInr: number;
    usedCostInr: number;
    remainingInr: number | null;
    utilizationPercent: number;
    quotaStatus: 'OK' | 'WARNING_80' | 'EXHAUSTED' | 'UNLIMITED';
    eventsInPeriod: number;
    fallbackTriggers: number;
    periodUnits: number;
    periodCostInr: number;
  }>;
  byOrganization: Array<{
    organizationId: string;
    organizationName: string;
    industry: string;
    calls: number;
    totalMinutes: number;
    sttMinutes: number;
    llmTokens: number;
    ttsCharacters: number;
    providerCostInr: number;
    billedInr: number;
    lastActivityAt: string | null;
  }>;
  byUser: Array<{
    actorKey: string;
    userId: string | null;
    displayName: string;
    emailOrIp: string;
    actorType: 'REGISTERED_USER' | 'PUBLIC_VISITOR';
    calls: number;
    totalMinutes: number;
    providerCostInr: number;
    industries: string[];
    lastActiveAt: string | null;
  }>;
  byAgent: Array<{
    agentId: string;
    agentName: string;
    industry: string;
    organizationName: string;
    isPublicShowcase: boolean;
    calls: number;
    totalMinutes: number;
    avgLatencyMs: number;
    providerCostInr: number;
  }>;
  recentEvents: Array<{
    id: string;
    providerName: string;
    category: string;
    adapterId: string;
    organizationName: string;
    actor: string;
    agentName: string | null;
    unitsUsed: number;
    unitType: string;
    estimatedCostInr: number;
    isFallback: boolean;
    createdAt: string;
  }>;
}

export interface AdminTelephonyProviderItem {
  id: string;
  name: string;
  providerType: 'EXOTEL' | 'TATATELE' | 'AIRTEL' | 'TWILIO' | 'SIP_CUSTOM';
  sipTrunkEndpoint?: string | null;
  phoneNumbers: string[];
  concurrencyLimit: number;
  activeChannels: number;
  status: 'HEALTHY' | 'DEGRADED' | 'DOWN' | 'TESTING';
  isActive: boolean;
}

export interface AdminSipPoolItem {
  id: string;
  name: string;
  providerType: 'EXOTEL' | 'TATATELE' | 'AIRTEL' | 'TWILIO' | 'SIP_CUSTOM';
  livekitTrunkId?: string | null;
  sipHost: string;
  sipPort: number;
  callerIdPrefix: string;
  phoneNumbers: string[];
  maxChannels: number;
  leasedChannels: number;
  priority: number;
  isActive: boolean;
  organizationId?: string | null;
  organization?: { id: string; name: string; slug: string } | null;
}

export interface AdminAnalyticsResponse {
  timeRange: string;
  summary: {
    totalCalls: number;
    totalMinutes: number;
    avgDurationSeconds: number;
    avgLatencyMs: number;
    p95LatencyMs: number;
    totalCostInr: number;
    totalBilledInr: number;
    grossMarginPercent: number;
    blendedCostPerMinInr: number;
    totalLlmTokens: string;
    totalTranscriptTurns: number;
  };
  leadTemperatures: { HOT: number; WARM: number; COLD: number };
  channelBreakdown: Array<{
    channel: string;
    calls: number;
    minutes: number;
    billedInr: number;
    sharePercent: number;
  }>;
  languageBreakdown: Array<{ language: string; count: number; sharePercent: number }>;
  latencyBreakdown: Array<{ stage: string; ms: number; share: number }>;
  providerEconomics: Array<{
    id: string;
    name: string;
    category: string;
    adapterId: string;
    callsHandled: number;
    estimatedCostInr: number;
    unitRate: number;
    latencyMs: number;
    status: string;
    isActive: boolean;
  }>;
  dailyTrend: Array<{
    date: string;
    callsCount: number;
    callMinutes: number;
    revenueInr: number;
  }>;
}

export interface AdminHealthResponse {
  status: 'healthy' | 'degraded' | 'unhealthy';
  uptimeSeconds: number;
  timestamp: string;
  sandboxMode: boolean;
  activeSipPools: number;
  services: Array<{
    id: string;
    name: string;
    cluster: string;
    status: 'operational' | 'degraded' | 'down';
    latencyMs: number | null;
    detail: string;
  }>;
  system: {
    memoryRssMb: number;
    heapUsedMb: number;
    heapTotalMb: number;
    nodeVersion: string;
    platform: string;
  };
  recentEvents: Array<{
    id: string;
    time: string;
    node: string;
    event: string;
    actor: string;
  }>;
}

export interface AdminDataSummary {
  sandboxMode: boolean;
  counts: {
    organizations: number;
    users: number;
    voiceAgents: number;
    campaigns: number;
    callRecords: number;
    qualifiedLeads: number;
    transactions: number;
    demoBookings: number;
    contactEnquiries: number;
    newsletterSubscribers: number;
    auditLogs: number;
  };
  demoRecordsDetected: {
    demoOrganizations: number;
    demoUsers: number;
    hasDemoData: boolean;
  };
  purgeCommand: string;
  seedDemoCommand: string;
}

function buildQuery(params: Record<string, string | number | undefined>): string {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== '' && v !== 'ALL') {
      qs.set(k, String(v));
    }
  }
  const str = qs.toString();
  return str ? `?${str}` : '';
}

function normalizePaginated<T>(raw: any): AdminPaginatedResponse<T> {
  if (raw && Array.isArray(raw.data) && raw.pagination) {
    return raw as AdminPaginatedResponse<T>;
  }
  const items: T[] = Array.isArray(raw?.items)
    ? raw.items
    : Array.isArray(raw)
    ? raw
    : [];
  const total = Number(raw?.total ?? items.length);
  const page = Number(raw?.page ?? 1);
  const limit = Number(raw?.limit ?? (items.length || 20));
  const totalPages = Number(raw?.totalPages ?? Math.max(1, Math.ceil(total / Math.max(1, limit))));
  return {
    data: items,
    pagination: { page, limit, total, totalPages }
  };
}

export const adminApi = {
  // Overview
  getOverview(timeRange = 'Last 30 Days'): Promise<AdminOverviewResponse> {
    return apiFetch(`/admin/overview${buildQuery({ timeRange })}`);
  },

  // Organizations
  async listOrganizations(params?: {
    search?: string;
    status?: string;
    industry?: string;
    page?: number;
    limit?: number;
  }): Promise<AdminPaginatedResponse<AdminOrganizationItem>> {
    const raw = await apiFetch<any>(`/admin/organizations${buildQuery(params || {})}`);
    return normalizePaginated<AdminOrganizationItem>(raw);
  },
  getOrganization(id: string): Promise<AdminOrganizationDetail> {
    return apiFetch(`/admin/organizations/${encodeURIComponent(id)}`);
  },
  createOrganization(dto: {
    name: string;
    businessEmail: string;
    phone?: string;
    industry: string;
    planId?: string;
    walletBalanceInr?: number;
    ownerName?: string;
    ownerEmail?: string;
    ownerPassword?: string;
  }): Promise<AdminOrganizationDetail> {
    return apiFetch('/admin/organizations', { method: 'POST', body: JSON.stringify(dto) });
  },
  updateOrganization(
    id: string,
    dto: { name?: string; businessEmail?: string; phone?: string; industry?: string; planId?: string }
  ): Promise<AdminOrganizationItem> {
    return apiFetch(`/admin/organizations/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(dto)
    });
  },
  updateOrganizationStatus(id: string, status: 'ACTIVE' | 'SUSPENDED' | 'PENDING') {
    return apiFetch(`/admin/organizations/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status })
    });
  },
  deleteOrganization(id: string) {
    return apiFetch(`/admin/organizations/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },

  // Users & Admins
  async listUsers(params?: {
    search?: string;
    role?: string;
    page?: number;
    limit?: number;
  }): Promise<AdminPaginatedResponse<AdminUserItem>> {
    const raw = await apiFetch<any>(`/admin/users${buildQuery(params || {})}`);
    const norm = normalizePaginated<any>(raw);
    return {
      ...norm,
      data: norm.data.map((u: any) => ({
        ...u,
        organizationMemberships:
          u.organizationMemberships ||
          (Array.isArray(u.organizations)
            ? u.organizations.map((o: any) => ({
                role: o.memberRole || o.role || 'MEMBER',
                organization: { id: o.id, name: o.name, slug: o.slug, status: o.status || 'ACTIVE' }
              }))
            : [])
      }))
    };
  },
  createUser(dto: {
    email: string;
    name: string;
    password?: string;
    role?: string;
    adminRole?: string;
    organizationId?: string;
  }): Promise<AdminUserItem> {
    return apiFetch('/admin/users', { method: 'POST', body: JSON.stringify(dto) });
  },
  updateUser(
    id: string,
    dto: { name?: string; role?: string; adminRole?: string; isActive?: boolean; newPassword?: string }
  ): Promise<AdminUserItem> {
    return apiFetch(`/admin/users/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(dto)
    });
  },
  deleteUser(id: string) {
    return apiFetch(`/admin/users/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },

  // Plans
  listPlans(): Promise<AdminPlanItem[]> {
    return apiFetch('/admin/plans');
  },
  updatePlan(
    id: string,
    dto: {
      name?: string;
      tagline?: string;
      monthlyPriceInr?: number;
      yearlyPriceInr?: number;
      callMinutesIncluded?: number;
      voiceAgentsLimit?: number;
      isPopular?: boolean;
      isActive?: boolean;
    }
  ): Promise<AdminPlanItem> {
    return apiFetch(`/admin/plans/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(dto)
    });
  },

  // Subscriptions
  async listSubscriptions(params?: {
    search?: string;
    status?: string;
    page?: number;
    limit?: number;
  }): Promise<AdminPaginatedResponse<AdminSubscriptionItem>> {
    const raw = await apiFetch<any>(`/admin/subscriptions${buildQuery(params || {})}`);
    const norm = normalizePaginated<any>(raw);
    return {
      ...norm,
      data: norm.data.map((s: any) => ({
        ...s,
        organization: s.organization || {
          id: s.organizationId,
          name: s.organizationName || 'Workspace',
          slug: '',
          businessEmail: s.organizationEmail || '',
          status: s.organizationStatus || 'ACTIVE',
          walletBalancePaise: '0'
        },
        plan: s.plan || {
          id: s.planId,
          slug: s.planSlug || '',
          name: s.planName || 'Plan',
          monthlyPriceInr: s.billingCycle === 'MONTHLY' ? Number(s.amountInr ?? 0) : Math.round(Number(s.amountInr ?? 0) / 12),
          yearlyPriceInr: s.billingCycle === 'YEARLY' ? Number(s.amountInr ?? 0) : Number(s.amountInr ?? 0) * 12,
          callMinutesIncluded: Number(s.minutesLimit ?? 0),
          voiceAgentsLimit: Number(s.voiceAgentsLimit ?? 0)
        }
      }))
    };
  },
  assignSubscription(dto: {
    organizationId: string;
    planId: string;
    billingCycle?: 'MONTHLY' | 'YEARLY';
    status?: 'TRIAL' | 'ACTIVE' | 'PAST_DUE' | 'SUSPENDED' | 'CANCELLED';
    autoRenew?: boolean;
  }): Promise<AdminSubscriptionItem> {
    return apiFetch('/admin/subscriptions', { method: 'POST', body: JSON.stringify(dto) });
  },
  updateSubscription(
    id: string,
    dto: {
      planId?: string;
      billingCycle?: 'MONTHLY' | 'YEARLY';
      status?: 'TRIAL' | 'ACTIVE' | 'PAST_DUE' | 'SUSPENDED' | 'CANCELLED';
      autoRenew?: boolean;
    }
  ): Promise<AdminSubscriptionItem> {
    return apiFetch(`/admin/subscriptions/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(dto)
    });
  },

  // Billing & Wallet Ledger Adjustments
  async getBillingMetrics(): Promise<AdminBillingMetrics> {
    const [raw, subsRes] = await Promise.all([
      apiFetch<any>('/admin/billing/metrics'),
      apiFetch<any>('/admin/subscriptions?status=ACTIVE&limit=100').catch(() => null)
    ]);
    const activeSubs = Array.isArray(subsRes?.items) ? subsRes.items : [];
    const computedMrr = activeSubs.reduce((sum: number, s: any) => {
      const amt = Number(s.amountInr ?? 0);
      return sum + (s.billingCycle === 'YEARLY' ? Math.round(amt / 12) : amt);
    }, 0);
    const mrr = computedMrr || Number(raw?.mrrInr ?? raw?.monthlyRecurringRevenueInr ?? 0);
    return {
      totalRevenueInr: Number(raw?.totalRevenueInr ?? 0),
      totalRevenuePaise: String(raw?.totalRevenuePaise ?? '0'),
      mrrInr: mrr,
      arrInr: mrr * 12,
      activeSubscriptionsCount: activeSubs.length || Number(raw?.activeSubscriptionsCount ?? 0)
    };
  },
  async listTransactions(params?: {
    search?: string;
    status?: string;
    page?: number;
    limit?: number;
  }): Promise<AdminPaginatedResponse<AdminTransactionItem>> {
    const raw = await apiFetch<any>(`/admin/billing/transactions${buildQuery(params || {})}`);
    const norm = normalizePaginated<any>(raw);
    return {
      ...norm,
      data: norm.data.map((tx: any) => ({
        ...tx,
        organization:
          tx.organization ||
          (tx.organizationName
            ? { id: tx.organizationId, name: tx.organizationName, slug: '' }
            : undefined)
      }))
    };
  },
  refundTransaction(id: string, reason?: string) {
    return apiFetch(`/admin/billing/transactions/${encodeURIComponent(id)}/refund`, {
      method: 'POST',
      body: JSON.stringify({ reason })
    });
  },
  adjustOrganizationWallet(dto: {
    organizationId: string;
    deltaPaise: string;
    entryType: 'MANUAL_ADJUSTMENT' | 'TOPUP_CREDIT' | 'REFUND_CREDIT' | 'SUBSCRIPTION_CREDIT';
    idempotencyKey: string;
    description: string;
  }) {
    return apiFetch('/admin/billing/adjust', { method: 'POST', body: JSON.stringify(dto) });
  },

  // AI Providers
  listAiProviders(category?: string): Promise<AdminAiProviderItem[]> {
    return apiFetch(`/admin/ai-providers${buildQuery({ category })}`);
  },
  createAiProvider(dto: {
    name: string;
    category: 'STT' | 'LLM' | 'TTS';
    adapterId: string;
    endpointUrl?: string;
    apiKey?: string;
    apiKeyMasked?: string;
    accountEmail?: string;
    unitType?: string;
    creditLimitUnits?: number;
    creditLimitInr?: number;
    isDefault?: boolean;
    autoFailover?: boolean;
    supportedModels?: string[];
    supportedLanguages?: string[];
    priority?: number;
    estimatedCostPerUnit?: number;
  }): Promise<AdminAiProviderItem> {
    return apiFetch('/admin/ai-providers', { method: 'POST', body: JSON.stringify(dto) });
  },
  updateAiProvider(
    id: string,
    dto: Partial<{
      name: string;
      endpointUrl: string;
      apiKey: string;
      accountEmail: string;
      unitType: string;
      creditLimitUnits: number;
      creditLimitInr: number;
      isDefault: boolean;
      autoFailover: boolean;
      supportedModels: string[];
      supportedLanguages: string[];
      status: string;
      priority: number;
      estimatedCostPerUnit: number;
      isActive: boolean;
    }>
  ): Promise<AdminAiProviderItem> {
    return apiFetch(`/admin/ai-providers/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(dto)
    });
  },
  testAiProvider(
    id: string
  ): Promise<{ success?: boolean; status: string; latencyMs: number; message?: string; keyVerified?: boolean }> {
    return apiFetch(`/admin/ai-providers/${encodeURIComponent(id)}/test-connection`, {
      method: 'POST',
      body: JSON.stringify({})
    });
  },
  setDefaultAiProvider(id: string): Promise<AdminAiProviderItem> {
    return apiFetch(`/admin/ai-providers/${encodeURIComponent(id)}/set-default`, {
      method: 'POST',
      body: JSON.stringify({})
    });
  },
  resetAiProviderUsage(id: string): Promise<AdminAiProviderItem> {
    return apiFetch(`/admin/ai-providers/${encodeURIComponent(id)}/reset-usage`, {
      method: 'POST',
      body: JSON.stringify({})
    });
  },
  getUsageAttribution(timeRange = 'Last 30 Days'): Promise<AdminUsageAttributionResponse> {
    return apiFetch(`/admin/analytics/usage-attribution${buildQuery({ timeRange })}`);
  },

  // Telephony Carriers & SIP Trunk Pools
  listTelephonyProviders(): Promise<AdminTelephonyProviderItem[]> {
    return apiFetch('/admin/telephony-providers');
  },
  createTelephonyProvider(dto: {
    name: string;
    providerType: 'EXOTEL' | 'TATATELE' | 'AIRTEL' | 'TWILIO' | 'SIP_CUSTOM';
    sipTrunkEndpoint?: string;
    phoneNumbers?: string[];
    concurrencyLimit?: number;
    isActive?: boolean;
  }): Promise<AdminTelephonyProviderItem> {
    return apiFetch('/admin/telephony-providers', { method: 'POST', body: JSON.stringify(dto) });
  },
  updateTelephonyProvider(
    id: string,
    dto: Partial<{
      name: string;
      sipTrunkEndpoint: string;
      phoneNumbers: string[];
      concurrencyLimit: number;
      status: string;
      isActive: boolean;
    }>
  ): Promise<AdminTelephonyProviderItem> {
    return apiFetch(`/admin/telephony-providers/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(dto)
    });
  },
  deleteTelephonyProvider(id: string) {
    return apiFetch(`/admin/telephony-providers/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },
  testSipHandshake(id: string): Promise<{ status: string; latencyMs?: number; message?: string }> {
    return apiFetch(`/admin/telephony-providers/${encodeURIComponent(id)}/test-sip`, {
      method: 'POST',
      body: JSON.stringify({})
    });
  },
  listSipPools(): Promise<AdminSipPoolItem[]> {
    return apiFetch('/admin/telephony-providers/sip-pools');
  },
  createSipPool(dto: {
    name: string;
    providerType: 'EXOTEL' | 'TATATELE' | 'AIRTEL' | 'TWILIO' | 'SIP_CUSTOM';
    sipHost: string;
    sipPort?: number;
    callerIdPrefix?: string;
    phoneNumbers?: string[];
    maxChannels?: number;
    priority?: number;
    organizationId?: string;
    isActive?: boolean;
  }): Promise<AdminSipPoolItem> {
    return apiFetch('/admin/telephony-providers/sip-pools', {
      method: 'POST',
      body: JSON.stringify(dto)
    });
  },
  updateSipPool(
    poolId: string,
    dto: Partial<{
      name: string;
      sipHost: string;
      sipPort: number;
      callerIdPrefix: string;
      phoneNumbers: string[];
      maxChannels: number;
      priority: number;
      organizationId: string | null;
      isActive: boolean;
    }>
  ): Promise<AdminSipPoolItem> {
    return apiFetch(`/admin/telephony-providers/sip-pools/${encodeURIComponent(poolId)}`, {
      method: 'PATCH',
      body: JSON.stringify(dto)
    });
  },
  deleteSipPool(poolId: string) {
    return apiFetch(`/admin/telephony-providers/sip-pools/${encodeURIComponent(poolId)}`, {
      method: 'DELETE'
    });
  },

  // Leads, Demo Bookings, Newsletter & Cross-Tenant AI Qualified Leads
  async listDemoBookings(params?: { search?: string; status?: string; page?: number; limit?: number }) {
    const raw = await apiFetch<any>(`/admin/leads/demo-bookings${buildQuery(params || {})}`);
    return normalizePaginated<any>(raw);
  },
  updateDemoBookingStatus(id: string, status: string) {
    return apiFetch(`/admin/leads/demo-bookings/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status })
    });
  },
  async listContactEnquiries(params?: { search?: string; status?: string; page?: number; limit?: number }) {
    const raw = await apiFetch<any>(`/admin/leads/contact-enquiries${buildQuery(params || {})}`);
    return normalizePaginated<any>(raw);
  },
  updateContactEnquiryStatus(id: string, status: string) {
    return apiFetch(`/admin/leads/contact-enquiries/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status })
    });
  },
  async listNewsletterSubscribers(params?: { search?: string; page?: number; limit?: number }) {
    const raw = await apiFetch<any>(`/admin/leads/newsletter${buildQuery(params || {})}`);
    return normalizePaginated<any>(raw);
  },
  async listQualifiedAiLeads(params?: {
    search?: string;
    temperature?: string;
    page?: number;
    limit?: number;
  }) {
    const raw = await apiFetch<any>(`/admin/leads/qualified${buildQuery(params || {})}`);
    return normalizePaginated<any>(raw);
  },

  // CMS
  listCmsPages() {
    return apiFetch<any[]>('/admin/cms/pages');
  },
  createCmsPage(dto: {
    slug: string;
    title: string;
    description?: string;
    metaTitle?: string;
    metaDescription?: string;
  }) {
    return apiFetch('/admin/cms/pages', { method: 'POST', body: JSON.stringify(dto) });
  },
  updateCmsPage(
    id: string,
    dto: Partial<{
      title: string;
      description: string;
      metaTitle: string;
      metaDescription: string;
      status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
    }>
  ) {
    return apiFetch(`/admin/cms/pages/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(dto)
    });
  },
  createCmsPageSection(
    pageId: string,
    dto: {
      sectionKey: string;
      heading: string;
      subheading?: string;
      content: Record<string, unknown>;
      orderIndex?: number;
      isActive?: boolean;
    }
  ) {
    return apiFetch(`/admin/cms/pages/${encodeURIComponent(pageId)}/sections`, {
      method: 'POST',
      body: JSON.stringify(dto)
    });
  },
  updateCmsPageSection(
    pageId: string,
    sectionId: string,
    dto: Partial<{
      heading: string;
      subheading: string;
      content: Record<string, unknown>;
      orderIndex: number;
      isActive: boolean;
    }>
  ) {
    return apiFetch(
      `/admin/cms/pages/${encodeURIComponent(pageId)}/sections/${encodeURIComponent(sectionId)}`,
      { method: 'PATCH', body: JSON.stringify(dto) }
    );
  },
  deleteCmsPageSection(pageId: string, sectionId: string) {
    return apiFetch(
      `/admin/cms/pages/${encodeURIComponent(pageId)}/sections/${encodeURIComponent(sectionId)}`,
      { method: 'DELETE' }
    );
  },
  listCmsNavigation() {
    return apiFetch<any[]>('/admin/cms/navigation');
  },
  createCmsNavigation(dto: {
    label: string;
    href: string;
    menuLocation: string;
    orderIndex?: number;
    isActive?: boolean;
  }) {
    return apiFetch('/admin/cms/navigation', { method: 'POST', body: JSON.stringify(dto) });
  },
  updateCmsNavigation(
    id: string,
    dto: Partial<{
      label: string;
      href: string;
      menuLocation: string;
      orderIndex: number;
      isActive: boolean;
    }>
  ) {
    return apiFetch(`/admin/cms/navigation/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(dto)
    });
  },
  deleteCmsNavigation(id: string) {
    return apiFetch(`/admin/cms/navigation/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },
  listCmsIntegrations() {
    return apiFetch<any[]>('/admin/cms/integrations');
  },
  createCmsIntegration(dto: {
    slug: string;
    name: string;
    category: string;
    description: string;
    status?: string;
    capabilities?: string[];
    connectionGuide: string;
    orderIndex?: number;
  }) {
    return apiFetch('/admin/cms/integrations', { method: 'POST', body: JSON.stringify(dto) });
  },
  updateCmsIntegration(
    id: string,
    dto: Partial<{
      name: string;
      category: string;
      description: string;
      status: string;
      capabilities: string[];
      connectionGuide: string;
      orderIndex: number;
    }>
  ) {
    return apiFetch(`/admin/cms/integrations/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(dto)
    });
  },
  deleteCmsIntegration(id: string) {
    return apiFetch(`/admin/cms/integrations/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },
  listCmsBlog() {
    return apiFetch<any[]>('/admin/cms/blog');
  },
  createBlogPost(dto: {
    title: string;
    slug?: string;
    excerpt: string;
    content: string;
    coverImageUrl?: string;
    readingTimeMinutes?: number;
    status?: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
  }) {
    return apiFetch('/admin/cms/blog', { method: 'POST', body: JSON.stringify(dto) });
  },
  updateBlogPost(
    id: string,
    dto: Partial<{
      title: string;
      excerpt: string;
      content: string;
      readingTimeMinutes: number;
      status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED';
    }>
  ) {
    return apiFetch(`/admin/cms/blog/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(dto)
    });
  },
  deleteBlogPost(id: string) {
    return apiFetch(`/admin/cms/blog/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },
  listCmsFaqs() {
    return apiFetch<any[]>('/admin/cms/faqs');
  },
  createFaq(dto: {
    question: string;
    answer: string;
    category?: string;
    orderIndex?: number;
    isFeatured?: boolean;
  }) {
    return apiFetch('/admin/cms/faqs', { method: 'POST', body: JSON.stringify(dto) });
  },
  updateFaq(
    id: string,
    dto: Partial<{ question: string; answer: string; category: string; isFeatured: boolean }>
  ) {
    return apiFetch(`/admin/cms/faqs/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(dto)
    });
  },
  deleteFaq(id: string) {
    return apiFetch(`/admin/cms/faqs/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },
  listCmsUseCases() {
    return apiFetch<any[]>('/admin/cms/use-cases');
  },
  updateUseCase(
    id: string,
    dto: Partial<{
      title: string;
      industry: string;
      summary: string;
      problemStatement: string;
      solutionOverview: string;
      benefits: string[];
      isActive: boolean;
    }>
  ) {
    return apiFetch(`/admin/cms/use-cases/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(dto)
    });
  },
  revalidateCms() {
    return apiFetch('/admin/cms/revalidate', { method: 'POST', body: JSON.stringify({}) });
  },

  // Analytics & Health
  getAnalytics(timeRange = 'Last 30 Days'): Promise<AdminAnalyticsResponse> {
    return apiFetch(`/admin/analytics${buildQuery({ timeRange })}`);
  },
  getSystemHealth(): Promise<AdminHealthResponse> {
    return apiFetch('/admin/health');
  },

  // Audit Logs
  async listAuditLogs(params?: {
    search?: string;
    entityType?: string;
    page?: number;
    limit?: number;
  }): Promise<AdminPaginatedResponse<any>> {
    const raw = await apiFetch<any>(`/admin/audit-logs${buildQuery(params || {})}`);
    return normalizePaginated<any>(raw);
  },

  // Platform Settings & Data Hygiene Summary
  getSettings(): Promise<any> {
    return apiFetch('/admin/settings');
  },
  updateSettings(dto: Record<string, any>): Promise<any> {
    return apiFetch('/admin/settings', { method: 'PATCH', body: JSON.stringify(dto) });
  },
  async getDataSummary(): Promise<AdminDataSummary> {
    const raw = await apiFetch<any>('/admin/settings/data-summary');
    const c = raw?.counts || {};
    const demoOrgs = Number(c.demoOrganizations ?? raw?.demoRecordsDetected?.demoOrganizations ?? 0);
    return {
      sandboxMode: Boolean(raw?.sandboxMode),
      counts: {
        organizations: Number(c.organizations ?? 0),
        users: Number(c.users ?? 0),
        voiceAgents: Number(c.voiceAgents ?? 0),
        campaigns: Number(c.campaigns ?? 0),
        callRecords: Number(c.callRecords ?? 0),
        qualifiedLeads: Number(c.leadQualifications ?? c.qualifiedLeads ?? 0),
        transactions: Number(c.transactions ?? 0),
        demoBookings: Number(c.demoBookings ?? 0),
        contactEnquiries: Number(c.contactEnquiries ?? 0),
        newsletterSubscribers: Number(c.newsletterSubscribers ?? 0),
        auditLogs: Number(c.auditLogs ?? 0)
      },
      demoRecordsDetected: {
        demoOrganizations: demoOrgs,
        demoUsers: demoOrgs > 0 ? 5 : 0,
        hasDemoData: Boolean(raw?.demoDataLoaded ?? demoOrgs > 0)
      },
      purgeCommand: 'docker compose exec -T api npm run db:purge-demo -- --confirm',
      seedDemoCommand: 'docker compose exec -T api npm run db:seed:demo'
    };
  }
};
