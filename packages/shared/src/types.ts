import {
  ContentStatus,
  MenuLocation,
  PlanSlug,
  IntegrationStatus,
  IntegrationCategory,
  LeadStatus,
  BookingStatus,
  OrganizationStatus,
  OrgMemberRole,
  ProviderCategory,
  ProviderHealthStatus,
  TelephonyProviderType,
  SubscriptionStatus,
  BillingCycle,
  TransactionType,
  TransactionStatus,
  CallStatus,
  AdminRoleType,
  UserRole,
  AuthProvider,
  VoiceChannel,
  CampaignStatus,
  CampaignLeadStatus,
  KnowledgeSourceType,
  KnowledgeDocStatus,
  LeadTemperature,
  LedgerEntryType,
  WebhookDeliveryStatus,
  CallNowStatus,
  BrandAssetType
} from './enums';

export interface WebsitePageModel {
  id: string;
  slug: string;
  title: string;
  description?: string | null;
  metaTitle?: string | null;
  metaDescription?: string | null;
  status: ContentStatus;
  publishedAt?: Date | string | null;
  sections?: PageSectionModel[];
}

export interface PageSectionModel {
  id: string;
  pageId: string;
  sectionKey: string;
  heading: string;
  subheading?: string | null;
  content: Record<string, unknown>;
  orderIndex: number;
  isActive: boolean;
}

export interface NavigationItemModel {
  id: string;
  label: string;
  href: string;
  parentId?: string | null;
  orderIndex: number;
  menuLocation: MenuLocation;
  isActive: boolean;
  children?: NavigationItemModel[];
}

export interface PricingPlanModel {
  id: string;
  slug: PlanSlug | string;
  name: string;
  tagline: string;
  monthlyPriceInr: number;
  yearlyPriceInr: number;
  callMinutesIncluded: number;
  voiceAgentsLimit: number;
  isPopular: boolean;
  ctaText: string;
  ctaHref: string;
  displayOrder: number;
  isActive: boolean;
  features?: PlanFeatureAssignmentModel[];
}

export interface PricingFeatureModel {
  id: string;
  category: string;
  name: string;
  description?: string | null;
  orderIndex: number;
}

export interface PlanFeatureAssignmentModel {
  id: string;
  planId: string;
  featureId: string;
  isIncluded: boolean;
  valueText?: string | null;
  feature?: PricingFeatureModel;
}

export interface BlogCategoryModel {
  id: string;
  name: string;
  slug: string;
  description?: string | null;
  postCount?: number;
}

export interface AuthorModel {
  id: string;
  name: string;
  slug: string;
  title: string;
  bio?: string | null;
  avatarUrl?: string | null;
}

export interface BlogPostModel {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  content: string;
  coverImageUrl?: string | null;
  readingTimeMinutes: number;
  authorId: string;
  categoryId: string;
  status: ContentStatus;
  publishedAt: Date | string;
  author?: AuthorModel;
  category?: BlogCategoryModel;
}

export interface SampleDialogueTurn {
  speaker: 'Customer' | 'AI Agent';
  time: string;
  text: string;
  language: string;
}

export interface UseCaseModel {
  id: string;
  slug: string;
  title: string;
  industry: string;
  summary: string;
  problemStatement: string;
  solutionOverview: string;
  sampleDialogue: SampleDialogueTurn[];
  benefits: string[];
  orderIndex: number;
  isActive: boolean;
}

export interface IntegrationModel {
  id: string;
  slug: string;
  name: string;
  category: IntegrationCategory | string;
  description: string;
  status: IntegrationStatus;
  logoUrl?: string | null;
  capabilities: string[];
  connectionGuide: string;
  orderIndex: number;
}

export interface FaqModel {
  id: string;
  question: string;
  answer: string;
  category: string;
  orderIndex: number;
  isFeatured: boolean;
}

export interface ContactEnquiryModel {
  id: string;
  name: string;
  email: string;
  phone: string;
  company: string;
  industry: string;
  message: string;
  sourcePage?: string | null;
  utmParams?: Record<string, string> | null;
  status: LeadStatus;
  ipAddress?: string | null;
  createdAt: Date | string;
}

export interface DemoBookingModel {
  id: string;
  name: string;
  email: string;
  phone: string;
  company: string;
  industry: string;
  preferredDate: string;
  preferredTime: string;
  timeZone: string;
  requirements?: string | null;
  status: BookingStatus;
  createdAt: Date | string;
}

export interface NewsletterSubscriberModel {
  id: string;
  email: string;
  isActive: boolean;
  subscribedAt: Date | string;
  unsubscribedAt?: Date | string | null;
}

export interface WebsiteSettingModel {
  id: string;
  brandName: string;
  companyName: string;
  tagline: string;
  supportEmail: string;
  salesEmail: string;
  contactPhone: string;
  address: string;
  socialLinks: Record<string, string>;
}

// ==========================================
// TALKNEX MULTI-TENANT & SUPER ADMIN MODELS
// ==========================================

export interface UserModel {
  id: string;
  email: string;
  name: string;
  role: UserRole | string;
  adminRole?: AdminRoleType | string | null;
  authProvider?: AuthProvider | string;
  isActive?: boolean;
  createdAt: Date | string;
  updatedAt: Date | string;
  status?: 'ACTIVE' | 'INACTIVE' | 'LOCKED';
  lastLoginAt?: Date | string | null;
}

export interface OrganizationModel {
  id: string;
  name: string;
  slug: string;
  businessEmail: string;
  phone?: string | null;
  industry: string;
  status: OrganizationStatus;
  planId?: string | null;
  planName?: string;
  walletBalancePaise?: string;
  reservedPaise?: string;
  walletBalanceInr: number;
  usersCount?: number;
  calls30d?: number;
  createdAt: Date | string;
  updatedAt: Date | string;
  members?: OrganizationMemberModel[];
}

export interface OrganizationMemberModel {
  id: string;
  organizationId: string;
  userId: string;
  role: OrgMemberRole;
  user?: UserModel;
  createdAt: Date | string;
}

export interface AiProviderModel {
  id: string;
  name: string;
  category: ProviderCategory;
  adapterId: string;
  endpointUrl?: string | null;
  apiKeyMasked: string;
  supportedModels: string[];
  supportedLanguages: string[];
  status: ProviderHealthStatus;
  priority: number;
  latencyMs: number;
  errorRatePercent: number;
  usageSharePercent: number;
  estimatedCostPerUnit: number;
  isActive: boolean;
  createdAt: Date | string;
  updatedAt: Date | string;
}

export interface TelephonyProviderModel {
  id: string;
  name: string;
  providerType: TelephonyProviderType;
  sipTrunkEndpoint?: string | null;
  phoneNumbers: string[];
  concurrencyLimit: number;
  activeChannels: number;
  status: ProviderHealthStatus;
  isActive: boolean;
  createdAt: Date | string;
  updatedAt: Date | string;
}

export interface SubscriptionModel {
  id: string;
  organizationId: string;
  organizationName?: string;
  planId: string;
  planName?: string;
  status: SubscriptionStatus;
  billingCycle: BillingCycle;
  currentPeriodStart: Date | string;
  currentPeriodEnd: Date | string;
  autoRenew: boolean;
  amountInr?: number;
  createdAt: Date | string;
  updatedAt: Date | string;
}

export interface TransactionModel {
  id: string;
  organizationId: string;
  organizationName?: string;
  referenceId: string;
  amountPaise?: string;
  amountInr: number;
  type: TransactionType;
  status: TransactionStatus;
  paymentMethod: string;
  description?: string | null;
  invoiceUrl?: string | null;
  createdAt: Date | string;
}

export interface AuditLogModel {
  id: string;
  action: string;
  entityType: string;
  entityId: string;
  actorId?: string | null;
  actorName?: string | null;
  actorEmail?: string | null;
  payload?: unknown;
  createdAt: Date | string;
}

export interface PlatformHealthMetric {
  name: string;
  status: 'operational' | 'degraded' | 'down';
  description: string;
  uptimePercent: number;
  latencyMs?: number;
}

export interface OverviewDashboardData {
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
  callTrend: Array<{
    date: string;
    totalCalls: number;
    callMinutes: number;
  }>;
  subscriptionDistribution: Array<{
    planName: string;
    percentage: number;
    count: number;
    color: string;
  }>;
  platformHealth: {
    uptime: string;
    services: PlatformHealthMetric[];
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
    type: 'org' | 'plan' | 'payment' | 'provider' | 'lead';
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

// ==========================================
// TALKNEX VOICE AI, RAG & TELEPHONY MODELS
// ==========================================

export type VoiceMicSensitivity = 'HIGH' | 'NORMAL' | 'NOISY_OFFICE';

export interface VoiceAgentVoiceConfig {
  pitchHz: number;
  speedPercent: number;
  micSensitivity: VoiceMicSensitivity;
  speechMinRms: number;
  bargeInMinRms: number;
  silenceEndMs: number;
  incompleteHoldMs: number;
}

export const DEFAULT_VOICE_AGENT_CONFIG: VoiceAgentVoiceConfig = {
  pitchHz: 2,
  speedPercent: 18,
  micSensitivity: 'NORMAL',
  speechMinRms: 85,
  bargeInMinRms: 240,
  silenceEndMs: 700,
  incompleteHoldMs: 1600
};

export function normalizeVoiceAgentConfig(raw: unknown): VoiceAgentVoiceConfig {
  const obj = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const rawSens = String(obj.micSensitivity || 'NORMAL').toUpperCase();
  const micSensitivity: VoiceMicSensitivity =
    rawSens === 'HIGH' || rawSens === 'NOISY_OFFICE' ? rawSens : 'NORMAL';
  const defaultSpeechRms = micSensitivity === 'HIGH' ? 55 : micSensitivity === 'NOISY_OFFICE' ? 135 : 85;
  const defaultBargeRms = micSensitivity === 'HIGH' ? 170 : micSensitivity === 'NOISY_OFFICE' ? 340 : 240;

  const clampNum = (v: unknown, fallback: number, min: number, max: number) => {
    const n = Number(v);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(min, Math.min(max, Math.round(n)));
  };

  return {
    pitchHz: clampNum(obj.pitchHz, DEFAULT_VOICE_AGENT_CONFIG.pitchHz, -12, 12),
    speedPercent: clampNum(obj.speedPercent, DEFAULT_VOICE_AGENT_CONFIG.speedPercent, -20, 35),
    micSensitivity,
    speechMinRms: clampNum(obj.speechMinRms, defaultSpeechRms, 40, 700),
    bargeInMinRms: clampNum(obj.bargeInMinRms, defaultBargeRms, 120, 1400),
    silenceEndMs: clampNum(obj.silenceEndMs, DEFAULT_VOICE_AGENT_CONFIG.silenceEndMs, 450, 1400),
    incompleteHoldMs: clampNum(obj.incompleteHoldMs, DEFAULT_VOICE_AGENT_CONFIG.incompleteHoldMs, 600, 2500)
  };
}

export interface VoiceAgentModel {
  id: string;
  organizationId: string;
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
  voiceConfig?: VoiceAgentVoiceConfig;
  creditMultiplierBps: number;
  allowWhatsAppTransfer: boolean;
  transferPhoneNumber?: string | null;
  isActive: boolean;
  createdAt: Date | string;
  updatedAt: Date | string;
}

export interface KnowledgeDocumentModel {
  id: string;
  organizationId: string;
  agentId?: string | null;
  title: string;
  sourceType: KnowledgeSourceType;
  sourceUrl?: string | null;
  storageKey?: string | null;
  status: KnowledgeDocStatus;
  chunkCount: number;
  errorMessage?: string | null;
  createdAt: Date | string;
  updatedAt: Date | string;
}

export interface SipTrunkPoolModel {
  id: string;
  name: string;
  providerType: TelephonyProviderType;
  livekitTrunkId?: string | null;
  sipHost: string;
  sipPort: number;
  callerIdPrefix: string;
  phoneNumbers: string[];
  maxChannels: number;
  priority: number;
  isActive: boolean;
  organizationId?: string | null;
  createdAt: Date | string;
  updatedAt: Date | string;
}

export interface WhatsAppChannelConfigModel {
  id: string;
  organizationId: string;
  wabaId: string;
  phoneNumberId: string;
  displayPhoneNumber: string;
  callPermissionTemplateName?: string | null;
  missedCallTemplateName?: string | null;
  callingEnabled: boolean;
  livekitSipTrunkId?: string | null;
  isActive: boolean;
  createdAt: Date | string;
  updatedAt: Date | string;
}

export interface CampaignModel {
  id: string;
  organizationId: string;
  agentId: string;
  agentName?: string;
  name: string;
  channel: VoiceChannel;
  enableWhatsAppFallback: boolean;
  status: CampaignStatus;
  traiWindowStartIst: string;
  traiWindowEndIst: string;
  maxConcurrency: number;
  maxRetries: number;
  totalLeads: number;
  completedLeads: number;
  scheduledAt?: Date | string | null;
  createdAt: Date | string;
  updatedAt: Date | string;
}

export interface CampaignLeadModel {
  id: string;
  organizationId: string;
  campaignId: string;
  name: string;
  phoneNumber: string;
  email?: string | null;
  customFields?: Record<string, unknown> | null;
  dndChecked: boolean;
  isDndBlocked: boolean;
  optedOut: boolean;
  status: CampaignLeadStatus;
  attempts: number;
  lastAttemptAt?: Date | string | null;
  nextRetryAt?: Date | string | null;
  createdAt: Date | string;
  updatedAt: Date | string;
}

export interface CallTranscriptTurnModel {
  id: string;
  callRecordId: string;
  organizationId: string;
  turnIndex: number;
  speaker: 'USER' | 'AGENT' | 'SYSTEM' | string;
  text: string;
  language?: string | null;
  vadMs?: number | null;
  sttMs?: number | null;
  ragMs?: number | null;
  llmTtftMs?: number | null;
  ttsTtfbMs?: number | null;
  createdAt: Date | string;
}

export interface LeadQualificationModel {
  id: string;
  organizationId: string;
  callRecordId: string;
  campaignLeadId?: string | null;
  temperature: LeadTemperature;
  score: number;
  budget?: string | null;
  authority?: string | null;
  need?: string | null;
  timeline?: string | null;
  languageDetected?: string | null;
  summary: string;
  nextAction: string;
  extractedData: Record<string, unknown>;
  crmSyncStatus: string;
  createdAt: Date | string;
  updatedAt: Date | string;
}

export interface CallRecordModel {
  id: string;
  organizationId: string;
  agentId?: string | null;
  campaignId?: string | null;
  campaignLeadId?: string | null;
  livekitRoomName?: string | null;
  callerNumber: string;
  agentName: string;
  direction: string;
  channel: VoiceChannel;
  durationSeconds: number;
  status: CallStatus;
  sttProvider?: string | null;
  ttsProvider?: string | null;
  llmProvider?: string | null;
  recordingS3Key?: string | null;
  recordingUrl?: string | null;
  amdResult?: string | null;
  endedReason?: string | null;
  latencyP50Ms?: number | null;
  costPaise: string;
  billedPaise: string;
  costInr: number;
  billedInr: number;
  startedAt?: Date | string | null;
  endedAt?: Date | string | null;
  createdAt: Date | string;
  turns?: CallTranscriptTurnModel[];
  qualification?: LeadQualificationModel | null;
}

export interface WalletLedgerEntryModel {
  id: string;
  organizationId: string;
  journalGroupId: string;
  accountCode: string;
  idempotencyKey: string;
  entryType: LedgerEntryType;
  deltaPaise: string;
  balanceAfterPaise: string;
  deltaInr: number;
  balanceAfterInr: number;
  callRecordId?: string | null;
  transactionId?: string | null;
  multiplierBps: number;
  description: string;
  createdAt: Date | string;
}

export interface WebhookEndpointModel {
  id: string;
  organizationId: string;
  name: string;
  url: string;
  events: string[];
  isActive: boolean;
  createdAt: Date | string;
  updatedAt: Date | string;
}

export interface WebhookDeliveryModel {
  id: string;
  organizationId: string;
  endpointId: string;
  eventType: string;
  payload: Record<string, unknown>;
  status: WebhookDeliveryStatus;
  attempts: number;
  lastHttpStatus?: number | null;
  lastError?: string | null;
  nextRetryAt?: Date | string | null;
  deliveredAt?: Date | string | null;
  createdAt: Date | string;
}

export interface BrandMediaAttachment {
  assetKey: BrandAssetType | string;
  mediaType: 'image' | 'document';
  mediaUrl: string;
  caption: string;
  filename?: string;
}

export interface WebsiteWidgetConfigModel {
  id: string;
  organizationId: string;
  defaultAgentId?: string | null;
  publicKey: string;
  enabled: boolean;
  allowedOrigins: string[];
  allowAnyOrigin: boolean;
  brandTitle: string;
  welcomeMessage: string;
  accentColor: string;
  position: 'left' | 'right' | string;
  enableVoiceCall: boolean;
  enableAiChat: boolean;
  enableCallNow: boolean;
  createdAt: Date | string;
  updatedAt: Date | string;
}

export interface CallNowRequestModel {
  id: string;
  organizationId: string;
  agentId?: string | null;
  visitorName: string;
  phoneNormalized: string;
  topic?: string | null;
  source: string;
  sourceOrigin?: string | null;
  idempotencyKey?: string | null;
  status: CallNowStatus | string;
  preferredChannel: string;
  whatsappMessageId?: string | null;
  whatsappReplyText?: string | null;
  callRecordId?: string | null;
  errorReason?: string | null;
  expiresAt: Date | string;
  confirmedAt?: Date | string | null;
  declinedAt?: Date | string | null;
  callInitiatedAt?: Date | string | null;
  createdAt: Date | string;
  updatedAt: Date | string;
}
