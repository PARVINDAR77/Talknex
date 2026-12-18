'use client';

import type {
  CallRecordModel,
  CampaignModel,
  KnowledgeDocumentModel,
  LeadQualificationModel,
  VoiceAgentModel,
  WebhookEndpointModel,
  WhatsAppChannelConfigModel
} from '@talknex/shared';
import type {
  CreateCampaignDto,
  CreateKnowledgeTextDto,
  CreateVoiceAgentDto,
  CreateVoiceTokenDto,
  CreateWebhookEndpointDto,
  CrawlKnowledgeUrlDto,
  ImportCampaignLeadsDto,
  ManageWebsiteWidgetResponse,
  TopupWalletDto,
  UpdateVoiceAgentDto,
  UpsertWebsiteWidgetConfigDto,
  UpsertWhatsAppConfigDto,
  VoiceTokenResponse,
  WalletSummaryResponse
} from '@talknex/contracts';
import { API_BASE, apiFetch } from './client';

export interface PortalUrgentAction {
  id: string;
  type?: string;
  severity: 'warning' | 'info' | 'critical' | 'high' | 'medium';
  title: string;
  description?: string;
  href: string;
  actionLabel?: string;
}

export interface PortalCallSummary {
  totalSessions: number;
  completedCalls: number;
  callbacksScheduled: number;
  totalDurationSeconds: number;
  avgLatencyMs: number;
}

export interface PortalCallRecord extends CallRecordModel {
  callerLabel?: string | null;
  campaignLead?: {
    id: string;
    name: string;
    phoneNumber: string;
    status: string;
    nextRetryAt?: string | null;
    customFields?: Record<string, unknown> | null;
  } | null;
}

export interface PortalOverviewData {
  kpis: {
    activeAgents: number;
    runningCampaigns: number;
    hotLeads: number;
    totalCalls: number;
    totalQualifiedLeads?: number;
    callbacksScheduled?: number;
    totalTalkMinutes?: number;
    avgLatencyMs?: number;
    walletBalanceInr: number;
    availableInr?: number;
    walletBalancePaise?: string;
    pendingTransfers: number;
  };
  callVolumeTrend?: Array<{
    date: string;
    totalCalls: number;
    qualifiedLeads: number;
  }>;
  urgentQueue?: PortalUrgentAction[];
  urgentActions?: PortalUrgentAction[];
  recentCalls: PortalCallRecord[];
}

export interface InboxTransferItem {
  id?: string;
  callRecordId: string;
  organizationId?: string;
  roomName?: string;
  livekitRoomName?: string;
  callerNumber: string;
  agentName?: string | null;
  channel: string;
  summary?: string | null;
  reason?: string | null;
  status: string;
  requestedAt?: string;
  createdAt?: string;
}

export interface QualifiedLeadItem extends LeadQualificationModel {
  callRecord?: PortalCallRecord | null;
  leadName?: string | null;
  phoneNumber?: string | null;
  phoneVerified?: boolean;
  companyName?: string | null;
  serviceInterest?: string | null;
  preferredSlot?: string | null;
  callbackLabelIst?: string | null;
  callbackScheduledAt?: string | null;
  callbackReason?: string | null;
  endedReason?: string | null;
  callCreatedAt?: string | Date | null;
  callDurationSeconds?: number | null;
  channel?: string | null;
  recordingUrl?: string | null;
  turns?: Array<{
    id: string;
    speaker: string;
    text: string;
    language?: string | null;
    turnIndex?: number;
    llmTtftMs?: number | null;
    createdAt?: string;
  }> | null;
  callerName?: string | null;
  callerNumber?: string | null;
  agentName?: string | null;
}

export interface PortalSettingsData {
  name?: string;
  organizationName?: string;
  businessEmail: string;
  phone?: string | null;
  industry: string;
  traiWindowStartIst?: string;
  traiWindowEndIst?: string;
  dndScrubbingEnabled?: boolean;
}

export interface PortalTeamMember {
  id: string;
  userId: string;
  role: 'OWNER' | 'ADMIN' | 'MEMBER' | 'BILLING';
  name: string;
  email: string;
  isActive: boolean;
  lastLoginAt?: string | null;
  joinedAt: string;
}

export interface PortalActiveProviders {
  stt: Array<{ adapterId: string; name: string; latencyMs: number; supportedLanguages: string[] }>;
  llm: Array<{ adapterId: string; name: string; latencyMs: number; supportedModels: string[] }>;
  tts: Array<{ adapterId: string; name: string; latencyMs: number; supportedModels: string[] }>;
}

export interface PortalCampaignLead {
  id: string;
  name: string;
  phoneNumber: string;
  email?: string | null;
  status: string;
  attempts: number;
  dndChecked: boolean;
  isDndBlocked: boolean;
  optedOut: boolean;
  lastAttemptAt?: string | null;
}

export interface PortalWebhookDelivery {
  id: string;
  endpointId: string;
  eventType: string;
  status: 'PENDING' | 'DELIVERED' | 'RETRYING' | 'DLQ';
  attempts: number;
  lastHttpStatus?: number | null;
  lastError?: string | null;
  deliveredAt?: string | null;
  createdAt: string;
}

export interface ConvozaBridgeConfigData {
  configured: boolean;
  enabled: boolean;
  organizationId: string;
  convozaBaseUrl: string;
  convozaOrgId: string;
  defaultPhoneNumberId: string | null;
  syncCallSummaries: boolean;
  routeBrochureViaConvoza: boolean;
  hasBridgeSecret: boolean;
  lastVerifiedAt: string | null;
  generatedBridgeSecret?: string;
}

export interface UpsertConvozaBridgePayload {
  enabled?: boolean;
  convozaBaseUrl?: string;
  convozaOrgId?: string;
  bridgeSecret?: string;
  generateSecret?: boolean;
  defaultPhoneNumberId?: string | null;
  syncCallSummaries?: boolean;
  routeBrochureViaConvoza?: boolean;
}

export interface PortalWalletSummary extends WalletSummaryResponse {
  subscription?: {
    id: string;
    planName: string;
    planSlug: string;
    monthlyPriceInr: number;
    callMinutesIncluded: number;
    minutesUsedThisPeriod: number;
    voiceAgentsLimit: number;
    activeAgentsCount: number;
    billingCycle: string;
    status: string;
    currentPeriodEnd: string;
  } | null;
}

export const portalApi = {
  getOverview(): Promise<PortalOverviewData> {
    return apiFetch<PortalOverviewData>('/app/overview');
  },

  // Voice Agents
  listAgents(): Promise<VoiceAgentModel[]> {
    return apiFetch<VoiceAgentModel[]>('/app/agents');
  },
  createAgent(dto: CreateVoiceAgentDto): Promise<VoiceAgentModel> {
    return apiFetch<VoiceAgentModel>('/app/agents', {
      method: 'POST',
      body: JSON.stringify(dto)
    });
  },
  updateAgent(id: string, dto: UpdateVoiceAgentDto): Promise<VoiceAgentModel> {
    return apiFetch<VoiceAgentModel>(`/app/agents/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(dto)
    });
  },
  deleteAgent(id: string): Promise<{ deleted: boolean }> {
    return apiFetch<{ deleted: boolean }>(`/app/agents/${encodeURIComponent(id)}`, {
      method: 'DELETE'
    });
  },
  createAgentTestToken(id: string): Promise<VoiceTokenResponse> {
    return apiFetch<VoiceTokenResponse>(`/app/agents/${encodeURIComponent(id)}/test-token`, {
      method: 'POST',
      body: JSON.stringify({})
    });
  },
  simulateAgentCall(
    id: string,
    body?: { callerName?: string; callerNumber?: string; channel?: 'PSTN_SIP' | 'WHATSAPP' | 'WEB_WEBRTC' }
  ): Promise<{
    callRecord: CallRecordModel;
    qualification: LeadQualificationModel;
    debitedInr: number;
  }> {
    return apiFetch(`/app/agents/${encodeURIComponent(id)}/simulate-call`, {
      method: 'POST',
      body: JSON.stringify(body || {})
    });
  },
  async listActiveProviders(): Promise<PortalActiveProviders> {
    const raw = await apiFetch<
      Array<{
        adapterId: string;
        name: string;
        category: 'STT' | 'LLM' | 'TTS';
        latencyMs: number;
        supportedModels?: string[];
        supportedLanguages?: string[];
      }>
    >('/app/providers');
    const arr = Array.isArray(raw) ? raw : [];
    return {
      stt: arr
        .filter((p) => p.category === 'STT')
        .map((p) => ({
          adapterId: p.adapterId,
          name: p.name,
          latencyMs: p.latencyMs,
          supportedLanguages: Array.isArray(p.supportedLanguages) ? p.supportedLanguages : []
        })),
      llm: arr
        .filter((p) => p.category === 'LLM')
        .map((p) => ({
          adapterId: p.adapterId,
          name: p.name,
          latencyMs: p.latencyMs,
          supportedModels: Array.isArray(p.supportedModels) ? p.supportedModels : []
        })),
      tts: arr
        .filter((p) => p.category === 'TTS')
        .map((p) => ({
          adapterId: p.adapterId,
          name: p.name,
          latencyMs: p.latencyMs,
          supportedModels: Array.isArray(p.supportedModels) ? p.supportedModels : []
        }))
    };
  },
  createPublicVoiceToken(dto: CreateVoiceTokenDto & { voiceId?: string }): Promise<
    VoiceTokenResponse & {
      callRecordId?: string;
      dispatched?: boolean;
      industry?: string;
      greetingMessage?: string | null;
      activeProviders?: { stt: string; llm: string; tts: string };
    }
  > {
    return apiFetch('/voice/token', {
      method: 'POST',
      body: JSON.stringify(dto)
    });
  },
  getVoicePreviewUrl(voiceId: string, language: string): string {
    return `${API_BASE}/api/v1/voice/preview?voiceId=${encodeURIComponent(voiceId)}&language=${encodeURIComponent(language)}`;
  },
  listShowcaseAgents(industry?: string): Promise<{
    sandboxMode: boolean;
    activeStack: { stt: string; llm: string; tts: string };
    total: number;
    items: Array<{
      id: string;
      name: string;
      industry: string;
      organizationName: string;
      organizationSlug: string | null;
      languagePrimary: string;
      supportedLanguages: string[];
      greetingMessage: string;
      voiceId: string;
      sampleQuestions: string[];
      knowledgeTopics: string[];
    }>;
  }> {
    const qs = industry && industry !== 'ALL' ? `?industry=${encodeURIComponent(industry)}` : '';
    return apiFetch(`/voice/showcase-agents${qs}`);
  },
  showcaseChat(dto: {
    agentId: string;
    messages: Array<{ role: 'user' | 'assistant'; content: string }>;
    callerName?: string;
    language?: string;
  }): Promise<{
    answer: string;
    agentName: string;
    industry: string;
    organizationName: string;
    providerName: string;
    model: string;
    latencyMs: number;
    knowledgeSources: string[];
  }> {
    return apiFetch('/voice/showcase-chat', {
      method: 'POST',
      body: JSON.stringify(dto)
    });
  },

  // Knowledge Base
  listKnowledge(agentId?: string): Promise<KnowledgeDocumentModel[]> {
    const qs = agentId ? `?agentId=${encodeURIComponent(agentId)}` : '';
    return apiFetch<KnowledgeDocumentModel[]>(`/app/knowledge${qs}`);
  },
  uploadKnowledgeFile(file: File, title?: string, agentId?: string): Promise<KnowledgeDocumentModel> {
    const form = new FormData();
    form.append('file', file);
    if (title) form.append('title', title);
    if (agentId) form.append('agentId', agentId);
    return apiFetch<KnowledgeDocumentModel>('/app/knowledge/upload', {
      method: 'POST',
      body: form
    });
  },
  submitKnowledgeUrl(dto: CrawlKnowledgeUrlDto): Promise<KnowledgeDocumentModel> {
    return apiFetch<KnowledgeDocumentModel>('/app/knowledge/url', {
      method: 'POST',
      body: JSON.stringify(dto)
    });
  },
  createKnowledgeFaqOrText(dto: CreateKnowledgeTextDto): Promise<KnowledgeDocumentModel> {
    return apiFetch<KnowledgeDocumentModel>('/app/knowledge/faq', {
      method: 'POST',
      body: JSON.stringify(dto)
    });
  },
  deleteKnowledge(id: string): Promise<{ deleted: boolean }> {
    return apiFetch<{ deleted: boolean }>(`/app/knowledge/${encodeURIComponent(id)}`, {
      method: 'DELETE'
    });
  },

  // Campaigns
  listCampaigns(status?: string): Promise<CampaignModel[]> {
    const qs = status && status !== 'ALL' ? `?status=${encodeURIComponent(status)}` : '';
    return apiFetch<CampaignModel[]>(`/app/campaigns${qs}`);
  },
  createCampaign(dto: CreateCampaignDto): Promise<CampaignModel> {
    return apiFetch<CampaignModel>('/app/campaigns', {
      method: 'POST',
      body: JSON.stringify(dto)
    });
  },
  importCampaignLeads(campaignId: string, dto: ImportCampaignLeadsDto): Promise<{ imported: number; dndBlocked: number }> {
    return apiFetch<{ imported: number; dndBlocked: number }>(
      `/app/campaigns/${encodeURIComponent(campaignId)}/leads/import`,
      {
        method: 'POST',
        body: JSON.stringify(dto)
      }
    );
  },
  startCampaign(campaignId: string): Promise<CampaignModel> {
    return apiFetch<CampaignModel>(`/app/campaigns/${encodeURIComponent(campaignId)}/start`, {
      method: 'POST',
      body: JSON.stringify({})
    });
  },
  pauseCampaign(campaignId: string): Promise<CampaignModel> {
    return apiFetch<CampaignModel>(`/app/campaigns/${encodeURIComponent(campaignId)}/pause`, {
      method: 'POST',
      body: JSON.stringify({})
    });
  },
  listCampaignLeads(
    campaignId: string,
    page = 1,
    limit = 30
  ): Promise<{ items: PortalCampaignLead[]; total: number; page: number; limit: number }> {
    return apiFetch(
      `/app/campaigns/${encodeURIComponent(campaignId)}/leads?page=${page}&limit=${limit}`
    );
  },
  deleteCampaign(campaignId: string): Promise<{ success: boolean }> {
    return apiFetch(`/app/campaigns/${encodeURIComponent(campaignId)}`, {
      method: 'DELETE'
    });
  },

  // Qualified Leads
  listLeads(params?: { temperature?: string; search?: string; page?: number; limit?: number }): Promise<{
    items: QualifiedLeadItem[];
    total: number;
    page: number;
    limit: number;
  }> {
    const qs = new URLSearchParams();
    if (params?.temperature && params.temperature !== 'ALL') qs.set('temperature', params.temperature);
    if (params?.search) qs.set('search', params.search);
    if (params?.page) qs.set('page', String(params.page));
    if (params?.limit) qs.set('limit', String(params.limit));
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiFetch(`/app/leads${suffix}`);
  },
  syncLeadToCrm(leadId: string): Promise<{ queued: boolean; crmSyncStatus: string }> {
    return apiFetch(`/app/leads/${encodeURIComponent(leadId)}/sync-crm`, {
      method: 'POST',
      body: JSON.stringify({})
    });
  },

  // Call Logs
  listCalls(params?: {
    channel?: string;
    status?: string;
    endedReason?: string;
    search?: string;
    page?: number;
    limit?: number;
  }): Promise<{
    items: PortalCallRecord[];
    total: number;
    page: number;
    limit: number;
    summary?: PortalCallSummary;
  }> {
    const qs = new URLSearchParams();
    if (params?.channel && params.channel !== 'ALL') qs.set('channel', params.channel);
    if (params?.status && params.status !== 'ALL') qs.set('status', params.status);
    if (params?.endedReason && params.endedReason !== 'ALL') qs.set('endedReason', params.endedReason);
    if (params?.search) qs.set('search', params.search);
    if (params?.page) qs.set('page', String(params.page));
    if (params?.limit) qs.set('limit', String(params.limit));
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiFetch(`/app/calls${suffix}`);
  },

  // Live Inbox (WhatsApp WebRTC Transfers)
  listInboxTransfers(): Promise<InboxTransferItem[]> {
    return apiFetch<InboxTransferItem[]>('/app/inbox/transfers');
  },
  getInboxStreamUrl(): string {
    return `${API_BASE}/api/v1/app/inbox/stream`;
  },
  acceptInboxTransfer(callId: string): Promise<VoiceTokenResponse> {
    return apiFetch<VoiceTokenResponse>(`/app/inbox/transfers/${encodeURIComponent(callId)}/accept`, {
      method: 'POST',
      body: JSON.stringify({})
    });
  },

  // Integrations & Website Embed Widget
  getWidgetConfig(): Promise<ManageWebsiteWidgetResponse> {
    return apiFetch<ManageWebsiteWidgetResponse>('/app/widget');
  },
  updateWidgetConfig(dto: UpsertWebsiteWidgetConfigDto): Promise<ManageWebsiteWidgetResponse> {
    return apiFetch<ManageWebsiteWidgetResponse>('/app/widget', {
      method: 'PUT',
      body: JSON.stringify(dto)
    });
  },
  rotateWidgetKey(): Promise<ManageWebsiteWidgetResponse> {
    return apiFetch<ManageWebsiteWidgetResponse>('/app/widget/rotate-key', {
      method: 'POST',
      body: JSON.stringify({})
    });
  },
  getConvozaBridgeConfig(): Promise<ConvozaBridgeConfigData> {
    return apiFetch<ConvozaBridgeConfigData>('/app/integrations/convoza');
  },
  upsertConvozaBridgeConfig(dto: UpsertConvozaBridgePayload): Promise<ConvozaBridgeConfigData> {
    return apiFetch<ConvozaBridgeConfigData>('/app/integrations/convoza', {
      method: 'PUT',
      body: JSON.stringify(dto)
    });
  },
  getWhatsAppConfig(): Promise<WhatsAppChannelConfigModel | null> {
    return apiFetch<WhatsAppChannelConfigModel | null>('/app/integrations/whatsapp');
  },
  upsertWhatsAppConfig(dto: UpsertWhatsAppConfigDto): Promise<WhatsAppChannelConfigModel> {
    return apiFetch<WhatsAppChannelConfigModel>('/app/integrations/whatsapp', {
      method: 'PUT',
      body: JSON.stringify(dto)
    });
  },
  listWebhookEndpoints(): Promise<WebhookEndpointModel[]> {
    return apiFetch<WebhookEndpointModel[]>('/app/integrations/webhooks');
  },
  createWebhookEndpoint(dto: CreateWebhookEndpointDto): Promise<WebhookEndpointModel> {
    return apiFetch<WebhookEndpointModel>('/app/integrations/webhooks', {
      method: 'POST',
      body: JSON.stringify(dto)
    });
  },
  deleteWebhookEndpoint(id: string): Promise<{ deleted: boolean }> {
    return apiFetch<{ deleted: boolean }>(`/app/integrations/webhooks/${encodeURIComponent(id)}`, {
      method: 'DELETE'
    });
  },
  listWebhookDeliveries(params?: { status?: string; page?: number; limit?: number }): Promise<{
    items: PortalWebhookDelivery[];
    total: number;
    page: number;
    limit: number;
  }> {
    const qs = new URLSearchParams();
    if (params?.status && params.status !== 'ALL') qs.set('status', params.status);
    if (params?.page) qs.set('page', String(params.page));
    if (params?.limit) qs.set('limit', String(params.limit));
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiFetch(`/app/integrations/webhooks/deliveries${suffix}`);
  },
  retryWebhookDelivery(deliveryId: string): Promise<PortalWebhookDelivery> {
    return apiFetch<PortalWebhookDelivery>(
      `/app/integrations/webhooks/deliveries/${encodeURIComponent(deliveryId)}/retry`,
      { method: 'POST', body: JSON.stringify({}) }
    );
  },

  // Team Members
  listTeamMembers(): Promise<PortalTeamMember[]> {
    return apiFetch<PortalTeamMember[]>('/app/team');
  },
  inviteTeamMember(body: {
    name: string;
    email: string;
    password: string;
    role: 'ADMIN' | 'MEMBER' | 'BILLING';
  }): Promise<PortalTeamMember> {
    return apiFetch<PortalTeamMember>('/app/team', {
      method: 'POST',
      body: JSON.stringify(body)
    });
  },
  updateTeamMember(
    memberId: string,
    body: { role?: 'OWNER' | 'ADMIN' | 'MEMBER' | 'BILLING'; isActive?: boolean }
  ): Promise<PortalTeamMember> {
    return apiFetch<PortalTeamMember>(`/app/team/${encodeURIComponent(memberId)}`, {
      method: 'PATCH',
      body: JSON.stringify(body)
    });
  },
  removeTeamMember(memberId: string): Promise<{ success: boolean }> {
    return apiFetch<{ success: boolean }>(`/app/team/${encodeURIComponent(memberId)}`, {
      method: 'DELETE'
    });
  },

  // Wallet & Usage
  getWalletSummary(): Promise<PortalWalletSummary> {
    return apiFetch<PortalWalletSummary>('/app/wallet');
  },
  listWalletLedger(page = 1, limit = 20): Promise<{
    items: WalletSummaryResponse['recentEntries'];
    total: number;
  }> {
    return apiFetch(`/app/wallet/ledger?page=${page}&limit=${limit}`);
  },
  topupWallet(dto: TopupWalletDto): Promise<WalletSummaryResponse> {
    return apiFetch<WalletSummaryResponse>('/app/wallet/topup', {
      method: 'POST',
      body: JSON.stringify(dto)
    });
  },

  // Settings
  getSettings(): Promise<PortalSettingsData> {
    return apiFetch<PortalSettingsData>('/app/settings');
  },
  updateSettings(
    dto: Partial<PortalSettingsData> & { currentPassword?: string; newPassword?: string }
  ): Promise<PortalSettingsData> {
    const resolvedName = (dto.name ?? dto.organizationName)?.trim();
    const resolvedIndustry = dto.industry?.trim();
    const resolvedEmail = dto.businessEmail?.trim();
    const resolvedPhone = dto.phone?.trim();
    const resolvedTraiStart = dto.traiWindowStartIst?.trim();
    const resolvedTraiEnd = dto.traiWindowEndIst?.trim();
    const cleanPayload: {
      name?: string;
      organizationName?: string;
      industry?: string;
      businessEmail?: string;
      phone?: string;
      traiWindowStartIst?: string;
      traiWindowEndIst?: string;
      dndScrubbingEnabled?: boolean;
      currentPassword?: string;
      newPassword?: string;
    } = {
      ...(resolvedName ? { name: resolvedName, organizationName: resolvedName } : {}),
      ...(resolvedIndustry ? { industry: resolvedIndustry } : {}),
      ...(resolvedEmail ? { businessEmail: resolvedEmail } : {}),
      ...(resolvedPhone ? { phone: resolvedPhone } : {}),
      ...(resolvedTraiStart ? { traiWindowStartIst: resolvedTraiStart } : {}),
      ...(resolvedTraiEnd ? { traiWindowEndIst: resolvedTraiEnd } : {}),
      ...(typeof dto.dndScrubbingEnabled === 'boolean'
        ? { dndScrubbingEnabled: dto.dndScrubbingEnabled }
        : {}),
      ...(dto.currentPassword && dto.newPassword
        ? { currentPassword: dto.currentPassword, newPassword: dto.newPassword }
        : {})
    };
    return apiFetch<PortalSettingsData>('/app/settings', {
      method: 'PATCH',
      body: JSON.stringify(cleanPayload)
    });
  },

  // Live External Lookups (Shopify, WooCommerce, Custom Business Systems)
  listAgentTools(agentId?: string): Promise<AgentApiToolItem[]> {
    const qs = agentId ? `?agentId=${encodeURIComponent(agentId)}` : '';
    return apiFetch<AgentApiToolItem[]>(`/app/agent-tools${qs}`);
  },
  createAgentTool(dto: {
    agentId?: string | null;
    name?: string;
    displayName?: string;
    description?: string;
    presetType?: 'CUSTOM_REST' | 'SHOPIFY_ORDER_LOOKUP' | 'WOOCOMMERCE_ORDER_LOOKUP';
    storeDomain?: string;
    httpMethod?: 'GET' | 'POST';
    endpointUrl?: string;
    authType?: 'NONE' | 'BEARER' | 'API_KEY_HEADER' | 'BASIC';
    authHeaderName?: string;
    authSecret?: string;
    responseFields?: string[];
    requireVerifiedPhone?: boolean;
    timeoutMs?: number;
    isActive?: boolean;
  }): Promise<AgentApiToolItem> {
    return apiFetch<AgentApiToolItem>('/app/agent-tools', {
      method: 'POST',
      body: JSON.stringify(dto)
    });
  },
  updateAgentTool(
    id: string,
    dto: Partial<{
      displayName: string;
      description: string;
      endpointUrl: string;
      authType: 'NONE' | 'BEARER' | 'API_KEY_HEADER' | 'BASIC';
      authHeaderName: string | null;
      authSecret: string;
      responseFields: string[];
      requireVerifiedPhone: boolean;
      timeoutMs: number;
      isActive: boolean;
    }>
  ): Promise<AgentApiToolItem> {
    return apiFetch<AgentApiToolItem>(`/app/agent-tools/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(dto)
    });
  },
  deleteAgentTool(id: string): Promise<{ deleted: true; id: string }> {
    return apiFetch<{ deleted: true; id: string }>(`/app/agent-tools/${encodeURIComponent(id)}`, {
      method: 'DELETE'
    });
  },
  testAgentTool(
    id: string,
    dto: { arguments?: Record<string, unknown>; callerPhone?: string }
  ): Promise<AgentApiToolTestResult> {
    return apiFetch<AgentApiToolTestResult>(`/app/agent-tools/${encodeURIComponent(id)}/test`, {
      method: 'POST',
      body: JSON.stringify(dto)
    });
  }
};

export interface AgentApiToolItem {
  id: string;
  organizationId: string;
  agentId: string | null;
  name: string;
  displayName: string;
  description: string;
  presetType: 'CUSTOM_REST' | 'SHOPIFY_ORDER_LOOKUP' | 'WOOCOMMERCE_ORDER_LOOKUP';
  httpMethod: 'GET' | 'POST';
  endpointUrl: string;
  authType: 'NONE' | 'BEARER' | 'API_KEY_HEADER' | 'BASIC';
  authHeaderName: string | null;
  hasAuthSecret: boolean;
  parametersSchema: Record<string, unknown>;
  responseFields: string[];
  requireVerifiedPhone: boolean;
  timeoutMs: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AgentApiToolTestResult {
  ok: boolean;
  toolName: string;
  displayName: string;
  statusCode: number | null;
  durationMs: number;
  data?: Record<string, unknown>;
  summaryText: string;
  error?: string;
}
