export enum ContentStatus {
  DRAFT = 'DRAFT',
  PUBLISHED = 'PUBLISHED',
  ARCHIVED = 'ARCHIVED'
}

export enum MenuLocation {
  HEADER = 'HEADER',
  FOOTER_PRODUCT = 'FOOTER_PRODUCT',
  FOOTER_USE_CASES = 'FOOTER_USE_CASES',
  FOOTER_RESOURCES = 'FOOTER_RESOURCES',
  FOOTER_COMPANY = 'FOOTER_COMPANY'
}

export enum PlanSlug {
  STARTER = 'starter',
  GROWTH = 'growth',
  BUSINESS = 'business',
  SCALE = 'scale',
  ENTERPRISE = 'enterprise'
}

export enum IntegrationStatus {
  AVAILABLE = 'AVAILABLE',
  BETA = 'BETA',
  PLANNED = 'PLANNED'
}

export enum IntegrationCategory {
  CRM = 'CRM',
  CALENDAR = 'CALENDAR',
  ADS = 'ADS',
  ECOMMERCE = 'ECOMMERCE',
  MESSAGING = 'MESSAGING',
  WEBHOOKS = 'WEBHOOKS'
}

export enum LeadStatus {
  NEW = 'NEW',
  IN_REVIEW = 'IN_REVIEW',
  CONTACTED = 'CONTACTED',
  QUALIFIED = 'QUALIFIED',
  CLOSED = 'CLOSED'
}

export enum BookingStatus {
  CONFIRMED = 'CONFIRMED',
  RESCHEDULED = 'RESCHEDULED',
  COMPLETED = 'COMPLETED',
  CANCELLED = 'CANCELLED'
}

export enum UserRole {
  SUPER_ADMIN = 'SUPER_ADMIN',
  ADMIN = 'ADMIN',
  EDITOR = 'EDITOR',
  VIEWER = 'VIEWER',
  CUSTOMER = 'CUSTOMER'
}

export enum AuthProvider {
  LOCAL = 'LOCAL',
  GOOGLE = 'GOOGLE'
}

export enum OrganizationStatus {
  ACTIVE = 'ACTIVE',
  SUSPENDED = 'SUSPENDED',
  PENDING = 'PENDING'
}

export enum OrgMemberRole {
  OWNER = 'OWNER',
  ADMIN = 'ADMIN',
  MEMBER = 'MEMBER',
  BILLING = 'BILLING'
}

export enum ProviderCategory {
  STT = 'STT',
  TTS = 'TTS',
  LLM = 'LLM'
}

export enum ProviderHealthStatus {
  HEALTHY = 'HEALTHY',
  DEGRADED = 'DEGRADED',
  DOWN = 'DOWN',
  TESTING = 'TESTING'
}

export enum TelephonyProviderType {
  EXOTEL = 'EXOTEL',
  TATATELE = 'TATATELE',
  AIRTEL = 'AIRTEL',
  TWILIO = 'TWILIO',
  SIP_CUSTOM = 'SIP_CUSTOM'
}

export enum SubscriptionStatus {
  TRIAL = 'TRIAL',
  ACTIVE = 'ACTIVE',
  PAST_DUE = 'PAST_DUE',
  SUSPENDED = 'SUSPENDED',
  CANCELLED = 'CANCELLED'
}

export enum BillingCycle {
  MONTHLY = 'MONTHLY',
  YEARLY = 'YEARLY'
}

export enum TransactionType {
  SUBSCRIPTION = 'SUBSCRIPTION',
  WALLET_TOPUP = 'WALLET_TOPUP',
  USAGE_CHARGE = 'USAGE_CHARGE',
  REFUND = 'REFUND'
}

export enum TransactionStatus {
  PENDING = 'PENDING',
  SUCCESS = 'SUCCESS',
  FAILED = 'FAILED',
  REFUNDED = 'REFUNDED'
}

export enum CallStatus {
  COMPLETED = 'COMPLETED',
  FAILED = 'FAILED',
  BUSY = 'BUSY',
  NO_ANSWER = 'NO_ANSWER',
  IN_PROGRESS = 'IN_PROGRESS'
}

export enum AdminRoleType {
  SUPER_ADMIN = 'SUPER_ADMIN',
  PLATFORM_ADMIN = 'PLATFORM_ADMIN',
  FINANCE_ADMIN = 'FINANCE_ADMIN',
  TECHNICAL_ADMIN = 'TECHNICAL_ADMIN',
  SUPPORT_ADMIN = 'SUPPORT_ADMIN',
  CONTENT_ADMIN = 'CONTENT_ADMIN',
  COMPLIANCE_ADMIN = 'COMPLIANCE_ADMIN',
  READONLY_AUDITOR = 'READONLY_AUDITOR'
}

export enum VoiceChannel {
  PSTN_SIP = 'PSTN_SIP',
  WHATSAPP = 'WHATSAPP',
  WEB_WEBRTC = 'WEB_WEBRTC'
}

export enum CampaignStatus {
  DRAFT = 'DRAFT',
  SCHEDULED = 'SCHEDULED',
  RUNNING = 'RUNNING',
  PAUSED = 'PAUSED',
  COMPLETED = 'COMPLETED',
  CANCELLED = 'CANCELLED'
}

export enum CampaignLeadStatus {
  PENDING = 'PENDING',
  QUEUED = 'QUEUED',
  DIALING = 'DIALING',
  CONNECTED = 'CONNECTED',
  COMPLETED = 'COMPLETED',
  NO_ANSWER = 'NO_ANSWER',
  BUSY = 'BUSY',
  FAILED = 'FAILED',
  DND_BLOCKED = 'DND_BLOCKED',
  OPTED_OUT = 'OPTED_OUT'
}

export enum KnowledgeSourceType {
  PDF = 'PDF',
  DOCX = 'DOCX',
  TEXT = 'TEXT',
  URL = 'URL',
  FAQ = 'FAQ'
}

export enum KnowledgeDocStatus {
  PENDING = 'PENDING',
  PROCESSING = 'PROCESSING',
  READY = 'READY',
  FAILED = 'FAILED'
}

export enum LeadTemperature {
  HOT = 'HOT',
  WARM = 'WARM',
  COLD = 'COLD'
}

export enum LedgerEntryType {
  TOPUP_CREDIT = 'TOPUP_CREDIT',
  CALL_DEBIT = 'CALL_DEBIT',
  CALL_RESERVE_HOLD = 'CALL_RESERVE_HOLD',
  CALL_RESERVE_RELEASE = 'CALL_RESERVE_RELEASE',
  SUBSCRIPTION_CREDIT = 'SUBSCRIPTION_CREDIT',
  REFUND_CREDIT = 'REFUND_CREDIT',
  MANUAL_ADJUSTMENT = 'MANUAL_ADJUSTMENT'
}

export enum WebhookDeliveryStatus {
  PENDING = 'PENDING',
  DELIVERED = 'DELIVERED',
  RETRYING = 'RETRYING',
  DLQ = 'DLQ'
}

export enum CallNowStatus {
  PENDING_WHATSAPP_PERMISSION = 'PENDING_WHATSAPP_PERMISSION',
  CONFIRMED = 'CONFIRMED',
  CALL_INITIATED = 'CALL_INITIATED',
  DECLINED = 'DECLINED',
  EXPIRED = 'EXPIRED',
  CALL_FAILED = 'CALL_FAILED'
}

export enum BrandAssetType {
  PLAN_BROCHURE = 'plan_brochure',
  PLAN_BROCHURE_PDF = 'plan_brochure_pdf',
  FEATURE_VOICE_CALLS = 'feature_voice_calls',
  FEATURE_AI_CHAT = 'feature_ai_chat',
  FEATURE_SCRIPT_API = 'feature_script_api',
  SETUP_SCRIPT_EMBED = 'setup_script_embed',
  SETUP_CALL_NOW = 'setup_call_now',
  ALL_FEATURES = 'all_features',
  ALL_SETUP_GUIDES = 'all_setup_guides'
}
