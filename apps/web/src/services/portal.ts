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
  TopupWalletDto,
  UpdateVoiceAgentDto,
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

export interface PortalOverviewData {
  kpis: {
    activeAgents: number;
    runningCampaigns: number;
    hotLeads: number;
    totalCalls: number;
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
  recentCalls: CallRecordModel[];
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
  callRecord?: CallRecordModel | null;
  leadName?: string | null;
  phoneNumber?: string | null;
  callDurationSeconds?: number | null;
  channel?: string | null;
  recordingUrl?: string | null;
  turns?: Array<{
    id: string;
    speaker: string;
    text: string;
    turnIndex?: number;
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
  createPublicVoiceToken(dto: CreateVoiceTokenDto): Promise<VoiceTokenResponse> {
    return apiFetch<VoiceTokenResponse>('/voice/token', {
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
  listCalls(params?: { channel?: string; status?: string; search?: string; page?: number; limit?: number }): Promise<{
    items: CallRecordModel[];
    total: number;
    page: number;
    limit: number;
  }> {
    const qs = new URLSearchParams();
    if (params?.channel && params.channel !== 'ALL') qs.set('channel', params.channel);
    if (params?.status && params.status !== 'ALL') qs.set('status', params.status);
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

  // Integrations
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

  // Wallet & Usage
  getWalletSummary(): Promise<WalletSummaryResponse> {
    return apiFetch<WalletSummaryResponse>('/app/wallet');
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
  }
};
