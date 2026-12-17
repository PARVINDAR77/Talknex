import {
  LeadTemperature,
  LedgerEntryType,
  OrgMemberRole,
  UserRole,
  VoiceAgentVoiceConfig,
  VoiceChannel,
  OrganizationModel,
  UserModel,
  WalletLedgerEntryModel,
  BrandMediaAttachment,
  CallNowStatus,
  WebsiteWidgetConfigModel
} from '@talknex/shared';

export interface ApiResponseMeta {
  requestId: string;
  timestamp: string;
  cached?: boolean;
}

export interface ApiResponse<T> {
  success: boolean;
  statusCode: number;
  message?: string;
  data: T;
  meta: ApiResponseMeta;
}

export interface PaginationMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPrevPage: boolean;
}

export interface PaginatedResponse<T> {
  success: boolean;
  statusCode: number;
  data: T[];
  pagination: PaginationMeta;
  meta: ApiResponseMeta;
}

export interface ApiErrorDetail {
  field?: string;
  constraints?: string[];
  message: string;
}

export interface ApiErrorResponse {
  success: false;
  statusCode: number;
  error: string;
  message: string;
  errors?: ApiErrorDetail[];
  meta: ApiResponseMeta;
}

// ==========================================
// PUBLIC MARKETING & ENQUIRY DTOs
// ==========================================

export interface CreateContactEnquiryDto {
  name: string;
  email: string;
  phone: string;
  company: string;
  industry: string;
  message: string;
  sourcePage?: string;
  utmParams?: Record<string, string>;
  consent: boolean;
  honeypot?: string;
}

export interface CreateDemoBookingDto {
  name: string;
  email: string;
  phone: string;
  company: string;
  industry: string;
  preferredDate: string;
  preferredTime: string;
  timeZone?: string;
  requirements?: string;
  consent: boolean;
  honeypot?: string;
}

export interface SubscribeNewsletterDto {
  email: string;
  sourcePage?: string;
}

export interface SearchResultItem {
  id: string;
  type: 'blog' | 'use_case' | 'faq' | 'integration';
  title: string;
  snippet: string;
  url: string;
}

export interface SearchResultsResponse {
  query: string;
  totalResults: number;
  items: SearchResultItem[];
}

// ==========================================
// AUTHENTICATION & SESSION DTOs
// ==========================================

export interface LoginDto {
  email: string;
  password: string;
}

export interface RegisterDto {
  name: string;
  email: string;
  password: string;
  organizationName: string;
  industry: string;
  phone?: string;
}

export interface AuthSessionResponse {
  user: UserModel & {
    role: UserRole | string;
  };
  organization: OrganizationModel | null;
  membershipRole?: OrgMemberRole | null;
  csrfToken: string;
}

// ==========================================
// WALLET & DOUBLE-ENTRY LEDGER DTOs
// ==========================================

export interface TopupWalletDto {
  amountInr: number;
  paymentMethod?: 'RAZORPAY' | 'SANDBOX';
  idempotencyKey: string;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  razorpaySignature?: string;
  description?: string;
}

export interface WalletSummaryResponse {
  organizationId: string;
  walletBalancePaise: string;
  reservedPaise: string;
  availablePaise: string;
  walletBalanceInr: number;
  reservedInr: number;
  availableInr: number;
  recentEntries: WalletLedgerEntryModel[];
}

export interface AdminWalletAdjustmentDto {
  organizationId: string;
  deltaPaise: string;
  entryType: LedgerEntryType;
  idempotencyKey: string;
  description: string;
}

// ==========================================
// VOICE AGENTS, KNOWLEDGE & CAMPAIGNS DTOs
// ==========================================

export interface CreateVoiceAgentDto {
  name: string;
  industry: string;
  languagePrimary: string;
  supportedLanguages: string[];
  systemPrompt: string;
  greetingMessage: string;
  sttProvider: string;
  llmProvider: string;
  ttsProvider: string;
  voiceId: string;
  voiceConfig?: Partial<VoiceAgentVoiceConfig>;
  allowWhatsAppTransfer?: boolean;
  transferPhoneNumber?: string;
}

export interface UpdateVoiceAgentDto extends Partial<CreateVoiceAgentDto> {
  isActive?: boolean;
}

export interface CreateKnowledgeTextDto {
  title: string;
  agentId?: string;
  sourceType?: 'TEXT' | 'FAQ';
  content: string;
  faqPairs?: Array<{ question: string; answer: string }>;
}

export interface CrawlKnowledgeUrlDto {
  title: string;
  agentId?: string;
  url: string;
}

export interface CreateCampaignDto {
  name: string;
  agentId: string;
  channel: VoiceChannel;
  enableWhatsAppFallback?: boolean;
  traiWindowStartIst?: string;
  traiWindowEndIst?: string;
  maxConcurrency?: number;
  maxRetries?: number;
  scheduledAt?: string;
}

export interface ImportCampaignLeadItem {
  name: string;
  phoneNumber: string;
  email?: string;
  customFields?: Record<string, unknown>;
}

export interface ImportCampaignLeadsDto {
  leads: ImportCampaignLeadItem[];
}

// ==========================================
// LIVEKIT VOICE TOKEN & INTEGRATIONS DTOs
// ==========================================

export interface CreateVoiceTokenDto {
  agentId?: string;
  channel?: VoiceChannel;
  callerName?: string;
  language?: string;
}

export interface VoiceTokenResponse {
  roomName: string;
  token: string | null;
  livekitUrl: string | null;
  sandboxMode: boolean;
  maxDurationSeconds: number;
  agentName: string;
}

export interface UpsertWhatsAppConfigDto {
  wabaId: string;
  phoneNumberId: string;
  displayPhoneNumber: string;
  accessToken?: string;
  appSecret?: string;
  verifyToken?: string;
  callPermissionTemplateName?: string;
  missedCallTemplateName?: string;
  callingEnabled: boolean;
}

export interface CreateWebhookEndpointDto {
  name: string;
  url: string;
  events: string[];
  secret?: string;
  isActive?: boolean;
}

// ==========================================
// VOICE ENGINE INTERNAL POST-CALL CONTRACT
// ==========================================

export interface VoiceEngineTurnPayload {
  turnIndex: number;
  speaker: 'USER' | 'AGENT' | 'SYSTEM';
  text: string;
  language?: string;
  vadMs?: number;
  sttMs?: number;
  ragMs?: number;
  llmTtftMs?: number;
  ttsTtfbMs?: number;
}

export interface VoiceEngineQualificationPayload {
  temperature: LeadTemperature;
  score: number;
  budget?: string | null;
  authority?: string | null;
  need?: string | null;
  timeline?: string | null;
  languageDetected?: string | null;
  summary: string;
  nextAction: string;
  extractedData?: Record<string, unknown>;
}

export interface VoiceEngineCallCompletedDto {
  callRecordId: string;
  organizationId: string;
  agentId?: string;
  campaignId?: string;
  campaignLeadId?: string;
  livekitRoomName: string;
  channel: VoiceChannel;
  durationSeconds: number;
  sttProvider?: string;
  llmProvider?: string;
  ttsProvider?: string;
  amdResult?: 'HUMAN' | 'MACHINE' | 'UNKNOWN';
  endedReason?: string;
  latencyP50Ms?: number;
  recordingS3Key?: string;
  turns: VoiceEngineTurnPayload[];
  qualification?: VoiceEngineQualificationPayload;
}

// ==========================================
// WEBSITE WIDGET & CALL NOW DTOs
// ==========================================

export interface WidgetDefaultAgentSummary {
  id: string;
  name: string;
  languagePrimary: string;
  supportedLanguages: string[];
}

export interface WidgetConfigResponse {
  publicKey: string;
  organizationName: string;
  brandTitle: string;
  welcomeMessage: string;
  accentColor: string;
  position: string;
  enableVoiceCall: boolean;
  enableAiChat: boolean;
  enableCallNow: boolean;
  defaultAgent: WidgetDefaultAgentSummary | null;
}

export interface WidgetChatDto {
  message: string;
  history?: Array<{ role: 'user' | 'assistant'; content: string }>;
  visitorName?: string;
  visitorPhone?: string;
  agentId?: string;
}

export interface WidgetChatResponse {
  reply: string;
  agentId: string;
  agentName: string;
  languageDetected: string;
  matchedSources: string[];
  toolsExecuted: Array<{ toolName: string; ok: boolean; durationMs: number }>;
  latencyMs: number;
  mediaAttachments?: BrandMediaAttachment[];
}

export interface WidgetVoiceTokenDto {
  callerName?: string;
  language?: string;
  voiceId?: string;
  agentId?: string;
}

export interface PublicCallNowDto {
  name: string;
  phone: string;
  topic?: string;
  preferredChannel?: 'WHATSAPP' | 'PSTN_SIP';
  agentId?: string;
  idempotencyKey?: string;
}

export interface CallNowCreatedResponse {
  requestId: string;
  status: CallNowStatus | string;
  preferredChannel: string;
  whatsappSent: boolean;
  deduplicated: boolean;
  createdAt: string;
  expiresAt: string;
  message?: string;
}

export interface CallNowStatusResponse {
  requestId: string;
  status: CallNowStatus | string;
  preferredChannel: string;
  whatsappSent: boolean;
  createdAt: string;
  expiresAt: string;
  callRecordId: string | null;
}

export interface UpsertWebsiteWidgetConfigDto {
  defaultAgentId?: string | null;
  enabled?: boolean;
  allowedOrigins?: string[];
  allowAnyOrigin?: boolean;
  brandTitle?: string;
  welcomeMessage?: string;
  accentColor?: string;
  position?: 'left' | 'right';
  enableVoiceCall?: boolean;
  enableAiChat?: boolean;
  enableCallNow?: boolean;
}

export interface ManageWebsiteWidgetResponse {
  config: WebsiteWidgetConfigModel;
  embedSnippet: string;
  apiBaseUrl: string;
  availableAgents: Array<{
    id: string;
    name: string;
    languagePrimary: string;
    isActive: boolean;
  }>;
}
