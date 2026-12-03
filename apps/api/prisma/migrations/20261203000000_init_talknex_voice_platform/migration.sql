-- TalkNex PostgreSQL 17 + pgvector Initial Production Migration
-- Idempotent DDL for fresh bootstrap & upgrade safety

CREATE EXTENSION IF NOT EXISTS vector;

-- Enums (idempotent creation)
DO $$ BEGIN CREATE TYPE "ContentStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'ARCHIVED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "MenuLocation" AS ENUM ('HEADER', 'FOOTER_PRODUCT', 'FOOTER_USE_CASES', 'FOOTER_RESOURCES', 'FOOTER_COMPANY'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "IntegrationStatus" AS ENUM ('AVAILABLE', 'BETA', 'PLANNED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "LeadStatus" AS ENUM ('NEW', 'IN_REVIEW', 'CONTACTED', 'QUALIFIED', 'CLOSED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "BookingStatus" AS ENUM ('CONFIRMED', 'RESCHEDULED', 'COMPLETED', 'CANCELLED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "UserRole" AS ENUM ('SUPER_ADMIN', 'ADMIN', 'EDITOR', 'VIEWER', 'CUSTOMER'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "AuthProvider" AS ENUM ('LOCAL', 'GOOGLE'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "AdminRoleType" AS ENUM ('SUPER_ADMIN', 'PLATFORM_ADMIN', 'FINANCE_ADMIN', 'TECHNICAL_ADMIN', 'SUPPORT_ADMIN', 'CONTENT_ADMIN', 'COMPLIANCE_ADMIN', 'READONLY_AUDITOR'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "OrganizationStatus" AS ENUM ('ACTIVE', 'SUSPENDED', 'PENDING'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "OrgMemberRole" AS ENUM ('OWNER', 'ADMIN', 'MEMBER', 'BILLING'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "ProviderCategory" AS ENUM ('STT', 'TTS', 'LLM'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "ProviderHealthStatus" AS ENUM ('HEALTHY', 'DEGRADED', 'DOWN', 'TESTING'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "TelephonyProviderType" AS ENUM ('EXOTEL', 'TATATELE', 'AIRTEL', 'TWILIO', 'SIP_CUSTOM'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "SubscriptionStatus" AS ENUM ('TRIAL', 'ACTIVE', 'PAST_DUE', 'SUSPENDED', 'CANCELLED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "BillingCycle" AS ENUM ('MONTHLY', 'YEARLY'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "TransactionType" AS ENUM ('SUBSCRIPTION', 'WALLET_TOPUP', 'USAGE_CHARGE', 'REFUND'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "TransactionStatus" AS ENUM ('PENDING', 'SUCCESS', 'FAILED', 'REFUNDED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "CallStatus" AS ENUM ('COMPLETED', 'FAILED', 'BUSY', 'NO_ANSWER', 'IN_PROGRESS'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "VoiceChannel" AS ENUM ('PSTN_SIP', 'WHATSAPP', 'WEB_WEBRTC'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "CampaignStatus" AS ENUM ('DRAFT', 'SCHEDULED', 'RUNNING', 'PAUSED', 'COMPLETED', 'CANCELLED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "CampaignLeadStatus" AS ENUM ('PENDING', 'QUEUED', 'DIALING', 'CONNECTED', 'COMPLETED', 'NO_ANSWER', 'BUSY', 'FAILED', 'DND_BLOCKED', 'OPTED_OUT'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "KnowledgeSourceType" AS ENUM ('PDF', 'DOCX', 'TEXT', 'URL', 'FAQ'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "KnowledgeDocStatus" AS ENUM ('PENDING', 'PROCESSING', 'READY', 'FAILED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "LeadTemperature" AS ENUM ('HOT', 'WARM', 'COLD'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "LedgerEntryType" AS ENUM ('TOPUP_CREDIT', 'CALL_DEBIT', 'CALL_RESERVE_HOLD', 'CALL_RESERVE_RELEASE', 'SUBSCRIPTION_CREDIT', 'REFUND_CREDIT', 'MANUAL_ADJUSTMENT'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE "WebhookDeliveryStatus" AS ENUM ('PENDING', 'DELIVERED', 'RETRYING', 'DLQ'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Users & Sessions
CREATE TABLE IF NOT EXISTS "users" (
  "id" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "password_hash" TEXT NOT NULL,
  "role" "UserRole" NOT NULL DEFAULT 'CUSTOMER',
  "admin_role" "AdminRoleType",
  "auth_provider" "AuthProvider" NOT NULL DEFAULT 'LOCAL',
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "token_version" INTEGER NOT NULL DEFAULT 1,
  "last_login_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "users_email_key" ON "users"("email");
CREATE INDEX IF NOT EXISTS "users_role_is_active_idx" ON "users"("role", "is_active");

CREATE TABLE IF NOT EXISTS "user_sessions" (
  "id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "organization_id" TEXT,
  "family_id" TEXT NOT NULL,
  "refresh_token_hash" TEXT NOT NULL,
  "replaced_by_id" TEXT,
  "revoked_at" TIMESTAMP(3),
  "expires_at" TIMESTAMP(3) NOT NULL,
  "ip_address" TEXT,
  "user_agent" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "user_sessions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "user_sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "user_sessions_refresh_token_hash_key" ON "user_sessions"("refresh_token_hash");
CREATE INDEX IF NOT EXISTS "user_sessions_user_id_idx" ON "user_sessions"("user_id");
CREATE INDEX IF NOT EXISTS "user_sessions_family_id_idx" ON "user_sessions"("family_id");
CREATE INDEX IF NOT EXISTS "user_sessions_expires_at_idx" ON "user_sessions"("expires_at");

-- Public Website & CMS Tables
CREATE TABLE IF NOT EXISTS "website_pages" (
  "id" TEXT NOT NULL,
  "slug" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT,
  "meta_title" TEXT,
  "meta_description" TEXT,
  "status" "ContentStatus" NOT NULL DEFAULT 'PUBLISHED',
  "published_at" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "website_pages_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "website_pages_slug_key" ON "website_pages"("slug");

CREATE TABLE IF NOT EXISTS "page_sections" (
  "id" TEXT NOT NULL,
  "page_id" TEXT NOT NULL,
  "section_key" TEXT NOT NULL,
  "heading" TEXT NOT NULL,
  "subheading" TEXT,
  "content" JSONB NOT NULL,
  "order_index" INTEGER NOT NULL DEFAULT 0,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "page_sections_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "page_sections_page_id_fkey" FOREIGN KEY ("page_id") REFERENCES "website_pages"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "page_sections_page_id_section_key_idx" ON "page_sections"("page_id", "section_key");

CREATE TABLE IF NOT EXISTS "navigation_items" (
  "id" TEXT NOT NULL,
  "label" TEXT NOT NULL,
  "href" TEXT NOT NULL,
  "parent_id" TEXT,
  "order_index" INTEGER NOT NULL DEFAULT 0,
  "menu_location" "MenuLocation" NOT NULL DEFAULT 'HEADER',
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "navigation_items_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "navigation_items_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "navigation_items"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "navigation_items_menu_location_order_index_idx" ON "navigation_items"("menu_location", "order_index");

CREATE TABLE IF NOT EXISTS "pricing_plans" (
  "id" TEXT NOT NULL,
  "slug" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "tagline" TEXT NOT NULL,
  "monthly_price_inr" INTEGER NOT NULL,
  "yearly_price_inr" INTEGER NOT NULL,
  "call_minutes_included" INTEGER NOT NULL,
  "voice_agents_limit" INTEGER NOT NULL,
  "is_popular" BOOLEAN NOT NULL DEFAULT false,
  "cta_text" TEXT NOT NULL DEFAULT 'Start Free Trial',
  "cta_href" TEXT NOT NULL DEFAULT '/register',
  "display_order" INTEGER NOT NULL DEFAULT 0,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "pricing_plans_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "pricing_plans_slug_key" ON "pricing_plans"("slug");
CREATE INDEX IF NOT EXISTS "pricing_plans_slug_is_active_idx" ON "pricing_plans"("slug", "is_active");

CREATE TABLE IF NOT EXISTS "pricing_features" (
  "id" TEXT NOT NULL,
  "category" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT,
  "order_index" INTEGER NOT NULL DEFAULT 0,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "pricing_features_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "plan_feature_assignments" (
  "id" TEXT NOT NULL,
  "plan_id" TEXT NOT NULL,
  "feature_id" TEXT NOT NULL,
  "is_included" BOOLEAN NOT NULL DEFAULT true,
  "value_text" TEXT,
  CONSTRAINT "plan_feature_assignments_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "plan_feature_assignments_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "pricing_plans"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "plan_feature_assignments_feature_id_fkey" FOREIGN KEY ("feature_id") REFERENCES "pricing_features"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "plan_feature_assignments_plan_id_feature_id_key" ON "plan_feature_assignments"("plan_id", "feature_id");

CREATE TABLE IF NOT EXISTS "blog_categories" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "slug" TEXT NOT NULL,
  "description" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "blog_categories_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "blog_categories_slug_key" ON "blog_categories"("slug");

CREATE TABLE IF NOT EXISTS "authors" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "slug" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "bio" TEXT,
  "avatar_url" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "authors_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "authors_slug_key" ON "authors"("slug");

CREATE TABLE IF NOT EXISTS "blog_posts" (
  "id" TEXT NOT NULL,
  "slug" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "excerpt" TEXT NOT NULL,
  "content" TEXT NOT NULL,
  "cover_image_url" TEXT,
  "reading_time_minutes" INTEGER NOT NULL DEFAULT 5,
  "author_id" TEXT NOT NULL,
  "category_id" TEXT NOT NULL,
  "status" "ContentStatus" NOT NULL DEFAULT 'PUBLISHED',
  "published_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "blog_posts_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "blog_posts_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "authors"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "blog_posts_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "blog_categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "blog_posts_slug_key" ON "blog_posts"("slug");
CREATE INDEX IF NOT EXISTS "blog_posts_slug_status_idx" ON "blog_posts"("slug", "status");
CREATE INDEX IF NOT EXISTS "blog_posts_category_id_idx" ON "blog_posts"("category_id");

CREATE TABLE IF NOT EXISTS "use_cases" (
  "id" TEXT NOT NULL,
  "slug" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "industry" TEXT NOT NULL,
  "summary" TEXT NOT NULL,
  "problem_statement" TEXT NOT NULL,
  "solution_overview" TEXT NOT NULL,
  "sample_dialogue" JSONB NOT NULL,
  "benefits" JSONB NOT NULL,
  "order_index" INTEGER NOT NULL DEFAULT 0,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "use_cases_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "use_cases_slug_key" ON "use_cases"("slug");
CREATE INDEX IF NOT EXISTS "use_cases_slug_is_active_idx" ON "use_cases"("slug", "is_active");

CREATE TABLE IF NOT EXISTS "integrations" (
  "id" TEXT NOT NULL,
  "slug" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "category" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "status" "IntegrationStatus" NOT NULL DEFAULT 'AVAILABLE',
  "logo_url" TEXT,
  "capabilities" JSONB NOT NULL,
  "connection_guide" TEXT NOT NULL,
  "order_index" INTEGER NOT NULL DEFAULT 0,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "integrations_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "integrations_slug_key" ON "integrations"("slug");

CREATE TABLE IF NOT EXISTS "faqs" (
  "id" TEXT NOT NULL,
  "question" TEXT NOT NULL,
  "answer" TEXT NOT NULL,
  "category" TEXT NOT NULL DEFAULT 'General',
  "order_index" INTEGER NOT NULL DEFAULT 0,
  "is_featured" BOOLEAN NOT NULL DEFAULT false,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "faqs_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "faqs_category_order_index_idx" ON "faqs"("category", "order_index");

CREATE TABLE IF NOT EXISTS "contact_enquiries" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "phone" TEXT NOT NULL,
  "company" TEXT NOT NULL,
  "industry" TEXT NOT NULL,
  "message" TEXT NOT NULL,
  "source_page" TEXT,
  "utm_params" JSONB,
  "status" "LeadStatus" NOT NULL DEFAULT 'NEW',
  "ip_address" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "contact_enquiries_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "contact_enquiries_email_idx" ON "contact_enquiries"("email");
CREATE INDEX IF NOT EXISTS "contact_enquiries_created_at_idx" ON "contact_enquiries"("created_at");

CREATE TABLE IF NOT EXISTS "demo_bookings" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "phone" TEXT NOT NULL,
  "company" TEXT NOT NULL,
  "industry" TEXT NOT NULL,
  "preferred_date" TIMESTAMP(3) NOT NULL,
  "preferred_time" TEXT NOT NULL,
  "time_zone" TEXT NOT NULL DEFAULT 'Asia/Kolkata',
  "requirements" TEXT,
  "status" "BookingStatus" NOT NULL DEFAULT 'CONFIRMED',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "demo_bookings_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "demo_bookings_email_idx" ON "demo_bookings"("email");
CREATE INDEX IF NOT EXISTS "demo_bookings_preferred_date_idx" ON "demo_bookings"("preferred_date");

CREATE TABLE IF NOT EXISTS "newsletter_subscribers" (
  "id" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "subscribed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "unsubscribed_at" TIMESTAMP(3),
  CONSTRAINT "newsletter_subscribers_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "newsletter_subscribers_email_key" ON "newsletter_subscribers"("email");

CREATE TABLE IF NOT EXISTS "website_settings" (
  "id" TEXT NOT NULL,
  "brand_name" TEXT NOT NULL,
  "company_name" TEXT NOT NULL,
  "tagline" TEXT NOT NULL,
  "support_email" TEXT NOT NULL,
  "sales_email" TEXT NOT NULL,
  "contact_phone" TEXT NOT NULL,
  "address" TEXT NOT NULL,
  "social_links" JSONB NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "website_settings_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "audit_logs" (
  "id" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "entity_type" TEXT NOT NULL,
  "entity_id" TEXT NOT NULL,
  "actor_id" TEXT,
  "actor_name" TEXT,
  "actor_email" TEXT,
  "payload" JSONB,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "audit_logs_entity_type_entity_id_idx" ON "audit_logs"("entity_type", "entity_id");
CREATE INDEX IF NOT EXISTS "audit_logs_created_at_idx" ON "audit_logs"("created_at");

-- Multi-Tenant Organizations, Billing & Double-Entry Wallet
CREATE TABLE IF NOT EXISTS "organizations" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "slug" TEXT NOT NULL,
  "business_email" TEXT NOT NULL,
  "phone" TEXT,
  "industry" TEXT NOT NULL,
  "status" "OrganizationStatus" NOT NULL DEFAULT 'ACTIVE',
  "plan_id" TEXT,
  "wallet_balance_paise" BIGINT NOT NULL DEFAULT 0,
  "reserved_paise" BIGINT NOT NULL DEFAULT 0,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "organizations_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "organizations_slug_key" ON "organizations"("slug");
CREATE INDEX IF NOT EXISTS "organizations_status_idx" ON "organizations"("status");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_org_wallet_non_negative'
  ) THEN
    ALTER TABLE "organizations"
      ADD CONSTRAINT "chk_org_wallet_non_negative"
      CHECK ("wallet_balance_paise" >= 0 AND "reserved_paise" >= 0 AND "reserved_paise" <= "wallet_balance_paise");
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "organization_members" (
  "id" TEXT NOT NULL,
  "organization_id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "role" "OrgMemberRole" NOT NULL DEFAULT 'MEMBER',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "organization_members_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "organization_members_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "organization_members_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "organization_members_organization_id_user_id_key" ON "organization_members"("organization_id", "user_id");

CREATE TABLE IF NOT EXISTS "ai_providers" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "category" "ProviderCategory" NOT NULL,
  "adapter_id" TEXT NOT NULL,
  "endpoint_url" TEXT,
  "api_key_masked" TEXT NOT NULL,
  "supported_models" JSONB NOT NULL,
  "supported_languages" JSONB NOT NULL,
  "status" "ProviderHealthStatus" NOT NULL DEFAULT 'HEALTHY',
  "priority" INTEGER NOT NULL DEFAULT 1,
  "latency_ms" INTEGER NOT NULL DEFAULT 120,
  "error_rate_percent" DOUBLE PRECISION NOT NULL DEFAULT 0.0,
  "usage_share_percent" DOUBLE PRECISION NOT NULL DEFAULT 0.0,
  "estimated_cost_per_unit" DOUBLE PRECISION NOT NULL DEFAULT 0.0,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ai_providers_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "ai_providers_adapter_id_key" ON "ai_providers"("adapter_id");
CREATE INDEX IF NOT EXISTS "ai_providers_category_is_active_idx" ON "ai_providers"("category", "is_active");

CREATE TABLE IF NOT EXISTS "telephony_providers" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "provider_type" "TelephonyProviderType" NOT NULL,
  "sip_trunk_endpoint" TEXT,
  "phone_numbers" JSONB NOT NULL,
  "concurrency_limit" INTEGER NOT NULL DEFAULT 100,
  "active_channels" INTEGER NOT NULL DEFAULT 0,
  "status" "ProviderHealthStatus" NOT NULL DEFAULT 'HEALTHY',
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "telephony_providers_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "subscriptions" (
  "id" TEXT NOT NULL,
  "organization_id" TEXT NOT NULL,
  "plan_id" TEXT NOT NULL,
  "status" "SubscriptionStatus" NOT NULL DEFAULT 'ACTIVE',
  "billing_cycle" "BillingCycle" NOT NULL DEFAULT 'MONTHLY',
  "current_period_start" TIMESTAMP(3) NOT NULL,
  "current_period_end" TIMESTAMP(3) NOT NULL,
  "auto_renew" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "subscriptions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "subscriptions_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "subscriptions_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "pricing_plans"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "subscriptions_organization_id_status_idx" ON "subscriptions"("organization_id", "status");

CREATE TABLE IF NOT EXISTS "transactions" (
  "id" TEXT NOT NULL,
  "organization_id" TEXT NOT NULL,
  "reference_id" TEXT NOT NULL,
  "amount_paise" BIGINT NOT NULL,
  "type" "TransactionType" NOT NULL,
  "status" "TransactionStatus" NOT NULL DEFAULT 'SUCCESS',
  "payment_method" TEXT NOT NULL,
  "description" TEXT,
  "invoice_url" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "transactions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "transactions_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "transactions_reference_id_key" ON "transactions"("reference_id");
CREATE INDEX IF NOT EXISTS "transactions_organization_id_created_at_idx" ON "transactions"("organization_id", "created_at");

CREATE TABLE IF NOT EXISTS "wallet_ledger_entries" (
  "id" TEXT NOT NULL,
  "organization_id" TEXT NOT NULL,
  "journal_group_id" TEXT NOT NULL,
  "account_code" TEXT NOT NULL,
  "idempotency_key" TEXT NOT NULL,
  "entry_type" "LedgerEntryType" NOT NULL,
  "delta_paise" BIGINT NOT NULL,
  "balance_after_paise" BIGINT NOT NULL,
  "call_record_id" TEXT,
  "transaction_id" TEXT,
  "multiplier_bps" INTEGER NOT NULL DEFAULT 100,
  "description" TEXT NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "wallet_ledger_entries_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "wallet_ledger_entries_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "wallet_ledger_entries_journal_group_id_account_code_key" ON "wallet_ledger_entries"("journal_group_id", "account_code");
CREATE UNIQUE INDEX IF NOT EXISTS "wallet_ledger_entries_idempotency_key_account_code_key" ON "wallet_ledger_entries"("idempotency_key", "account_code");
CREATE INDEX IF NOT EXISTS "wallet_ledger_entries_organization_id_created_at_idx" ON "wallet_ledger_entries"("organization_id", "created_at");
CREATE INDEX IF NOT EXISTS "wallet_ledger_entries_journal_group_id_idx" ON "wallet_ledger_entries"("journal_group_id");

-- Voice Agents, Hybrid RAG Knowledge, Telephony & Campaigns
CREATE TABLE IF NOT EXISTS "voice_agents" (
  "id" TEXT NOT NULL,
  "organization_id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "industry" TEXT NOT NULL,
  "language_primary" TEXT NOT NULL DEFAULT 'hi-IN',
  "supported_languages" JSONB NOT NULL,
  "system_prompt" TEXT NOT NULL,
  "greeting_message" TEXT NOT NULL,
  "stt_provider" TEXT NOT NULL DEFAULT 'sarvam',
  "llm_provider" TEXT NOT NULL DEFAULT 'gemini_flash',
  "tts_provider" TEXT NOT NULL DEFAULT 'azure_neural',
  "voice_id" TEXT NOT NULL DEFAULT 'hi-IN-SwaraNeural',
  "credit_multiplier_bps" INTEGER NOT NULL DEFAULT 100,
  "allow_whatsapp_transfer" BOOLEAN NOT NULL DEFAULT true,
  "transfer_phone_number" TEXT,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "voice_agents_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "voice_agents_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "voice_agents_organization_id_is_active_idx" ON "voice_agents"("organization_id", "is_active");

CREATE TABLE IF NOT EXISTS "knowledge_documents" (
  "id" TEXT NOT NULL,
  "organization_id" TEXT NOT NULL,
  "agent_id" TEXT,
  "title" TEXT NOT NULL,
  "source_type" "KnowledgeSourceType" NOT NULL,
  "source_url" TEXT,
  "storage_key" TEXT,
  "status" "KnowledgeDocStatus" NOT NULL DEFAULT 'PENDING',
  "chunk_count" INTEGER NOT NULL DEFAULT 0,
  "error_message" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "knowledge_documents_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "knowledge_documents_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "knowledge_documents_agent_id_fkey" FOREIGN KEY ("agent_id") REFERENCES "voice_agents"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "knowledge_documents_organization_id_status_idx" ON "knowledge_documents"("organization_id", "status");

CREATE TABLE IF NOT EXISTS "knowledge_chunks" (
  "id" TEXT NOT NULL,
  "organization_id" TEXT NOT NULL,
  "agent_id" TEXT,
  "document_id" TEXT NOT NULL,
  "chunk_index" INTEGER NOT NULL,
  "content" TEXT NOT NULL,
  "metadata" JSONB,
  "embedding" vector(1536),
  "search_vector" tsvector GENERATED ALWAYS AS (to_tsvector('simple', "content")) STORED,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "knowledge_chunks_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "knowledge_chunks_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "knowledge_chunks_agent_id_fkey" FOREIGN KEY ("agent_id") REFERENCES "voice_agents"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "knowledge_chunks_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "knowledge_documents"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "knowledge_chunks_organization_id_agent_id_idx" ON "knowledge_chunks"("organization_id", "agent_id");
CREATE INDEX IF NOT EXISTS "knowledge_chunks_document_id_chunk_index_idx" ON "knowledge_chunks"("document_id", "chunk_index");
CREATE INDEX IF NOT EXISTS "idx_knowledge_chunks_embedding_hnsw" ON "knowledge_chunks" USING hnsw ("embedding" vector_cosine_ops);
CREATE INDEX IF NOT EXISTS "idx_knowledge_chunks_fts" ON "knowledge_chunks" USING gin ("search_vector");

CREATE TABLE IF NOT EXISTS "sip_trunk_pools" (
  "id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "provider_type" "TelephonyProviderType" NOT NULL,
  "livekit_trunk_id" TEXT,
  "sip_host" TEXT NOT NULL,
  "sip_port" INTEGER NOT NULL DEFAULT 5060,
  "caller_id_prefix" TEXT NOT NULL DEFAULT '140',
  "phone_numbers" JSONB NOT NULL,
  "max_channels" INTEGER NOT NULL DEFAULT 30,
  "priority" INTEGER NOT NULL DEFAULT 1,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "organization_id" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "sip_trunk_pools_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "sip_trunk_pools_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "sip_trunk_pools_is_active_priority_idx" ON "sip_trunk_pools"("is_active", "priority");

CREATE TABLE IF NOT EXISTS "whatsapp_channel_configs" (
  "id" TEXT NOT NULL,
  "organization_id" TEXT NOT NULL,
  "waba_id" TEXT NOT NULL,
  "phone_number_id" TEXT NOT NULL,
  "display_phone_number" TEXT NOT NULL,
  "access_token_encrypted" TEXT NOT NULL,
  "app_secret_encrypted" TEXT NOT NULL,
  "verify_token_hash" TEXT NOT NULL,
  "call_permission_template_name" TEXT,
  "missed_call_template_name" TEXT,
  "calling_enabled" BOOLEAN NOT NULL DEFAULT false,
  "livekit_sip_trunk_id" TEXT,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "whatsapp_channel_configs_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "whatsapp_channel_configs_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "whatsapp_channel_configs_organization_id_key" ON "whatsapp_channel_configs"("organization_id");

CREATE TABLE IF NOT EXISTS "campaigns" (
  "id" TEXT NOT NULL,
  "organization_id" TEXT NOT NULL,
  "agent_id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "channel" "VoiceChannel" NOT NULL DEFAULT 'PSTN_SIP',
  "enable_whatsapp_fallback" BOOLEAN NOT NULL DEFAULT true,
  "status" "CampaignStatus" NOT NULL DEFAULT 'DRAFT',
  "trai_window_start_ist" TEXT NOT NULL DEFAULT '09:00',
  "trai_window_end_ist" TEXT NOT NULL DEFAULT '21:00',
  "max_concurrency" INTEGER NOT NULL DEFAULT 10,
  "max_retries" INTEGER NOT NULL DEFAULT 2,
  "total_leads" INTEGER NOT NULL DEFAULT 0,
  "completed_leads" INTEGER NOT NULL DEFAULT 0,
  "scheduled_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "campaigns_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "campaigns_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "campaigns_agent_id_fkey" FOREIGN KEY ("agent_id") REFERENCES "voice_agents"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "campaigns_organization_id_status_idx" ON "campaigns"("organization_id", "status");

CREATE TABLE IF NOT EXISTS "campaign_leads" (
  "id" TEXT NOT NULL,
  "organization_id" TEXT NOT NULL,
  "campaign_id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "phone_number" TEXT NOT NULL,
  "email" TEXT,
  "custom_fields" JSONB,
  "dnd_checked" BOOLEAN NOT NULL DEFAULT false,
  "is_dnd_blocked" BOOLEAN NOT NULL DEFAULT false,
  "opted_out" BOOLEAN NOT NULL DEFAULT false,
  "status" "CampaignLeadStatus" NOT NULL DEFAULT 'PENDING',
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "last_attempt_at" TIMESTAMP(3),
  "next_retry_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "campaign_leads_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "campaign_leads_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "campaign_leads_campaign_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "campaigns"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "campaign_leads_campaign_id_status_idx" ON "campaign_leads"("campaign_id", "status");
CREATE INDEX IF NOT EXISTS "campaign_leads_organization_id_phone_number_idx" ON "campaign_leads"("organization_id", "phone_number");

CREATE TABLE IF NOT EXISTS "call_records" (
  "id" TEXT NOT NULL,
  "organization_id" TEXT NOT NULL,
  "agent_id" TEXT,
  "campaign_id" TEXT,
  "campaign_lead_id" TEXT,
  "livekit_room_name" TEXT,
  "caller_number" TEXT NOT NULL,
  "agent_name" TEXT NOT NULL,
  "direction" TEXT NOT NULL DEFAULT 'outbound',
  "channel" "VoiceChannel" NOT NULL DEFAULT 'PSTN_SIP',
  "duration_seconds" INTEGER NOT NULL DEFAULT 0,
  "status" "CallStatus" NOT NULL DEFAULT 'COMPLETED',
  "stt_provider" TEXT,
  "tts_provider" TEXT,
  "llm_provider" TEXT,
  "recording_s3_key" TEXT,
  "recording_url" TEXT,
  "amd_result" TEXT,
  "ended_reason" TEXT,
  "latency_p50_ms" INTEGER,
  "cost_paise" BIGINT NOT NULL DEFAULT 0,
  "billed_paise" BIGINT NOT NULL DEFAULT 0,
  "started_at" TIMESTAMP(3),
  "ended_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "call_records_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "call_records_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "call_records_agent_id_fkey" FOREIGN KEY ("agent_id") REFERENCES "voice_agents"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "call_records_campaign_id_fkey" FOREIGN KEY ("campaign_id") REFERENCES "campaigns"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "call_records_campaign_lead_id_fkey" FOREIGN KEY ("campaign_lead_id") REFERENCES "campaign_leads"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "call_records_organization_id_created_at_idx" ON "call_records"("organization_id", "created_at");
CREATE INDEX IF NOT EXISTS "call_records_livekit_room_name_idx" ON "call_records"("livekit_room_name");

CREATE TABLE IF NOT EXISTS "call_transcript_turns" (
  "id" TEXT NOT NULL,
  "call_record_id" TEXT NOT NULL,
  "organization_id" TEXT NOT NULL,
  "turn_index" INTEGER NOT NULL,
  "speaker" TEXT NOT NULL,
  "text" TEXT NOT NULL,
  "language" TEXT,
  "vad_ms" INTEGER,
  "stt_ms" INTEGER,
  "rag_ms" INTEGER,
  "llm_ttft_ms" INTEGER,
  "tts_ttfb_ms" INTEGER,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "call_transcript_turns_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "call_transcript_turns_call_record_id_fkey" FOREIGN KEY ("call_record_id") REFERENCES "call_records"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "call_transcript_turns_call_record_id_turn_index_idx" ON "call_transcript_turns"("call_record_id", "turn_index");

CREATE TABLE IF NOT EXISTS "lead_qualifications" (
  "id" TEXT NOT NULL,
  "organization_id" TEXT NOT NULL,
  "call_record_id" TEXT NOT NULL,
  "campaign_lead_id" TEXT,
  "temperature" "LeadTemperature" NOT NULL,
  "score" INTEGER NOT NULL,
  "budget" TEXT,
  "authority" TEXT,
  "need" TEXT,
  "timeline" TEXT,
  "language_detected" TEXT,
  "summary" TEXT NOT NULL,
  "next_action" TEXT NOT NULL,
  "extracted_data" JSONB NOT NULL,
  "crm_sync_status" TEXT NOT NULL DEFAULT 'PENDING',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "lead_qualifications_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "lead_qualifications_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "lead_qualifications_call_record_id_fkey" FOREIGN KEY ("call_record_id") REFERENCES "call_records"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "lead_qualifications_campaign_lead_id_fkey" FOREIGN KEY ("campaign_lead_id") REFERENCES "campaign_leads"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "lead_qualifications_call_record_id_key" ON "lead_qualifications"("call_record_id");
CREATE INDEX IF NOT EXISTS "lead_qualifications_organization_id_temperature_created_at_idx" ON "lead_qualifications"("organization_id", "temperature", "created_at");

CREATE TABLE IF NOT EXISTS "webhook_endpoints" (
  "id" TEXT NOT NULL,
  "organization_id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "url" TEXT NOT NULL,
  "secret_encrypted" TEXT NOT NULL,
  "events" JSONB NOT NULL,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "webhook_endpoints_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "webhook_endpoints_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "webhook_endpoints_organization_id_is_active_idx" ON "webhook_endpoints"("organization_id", "is_active");

CREATE TABLE IF NOT EXISTS "webhook_deliveries" (
  "id" TEXT NOT NULL,
  "organization_id" TEXT NOT NULL,
  "endpoint_id" TEXT NOT NULL,
  "event_type" TEXT NOT NULL,
  "payload" JSONB NOT NULL,
  "status" "WebhookDeliveryStatus" NOT NULL DEFAULT 'PENDING',
  "attempts" INTEGER NOT NULL DEFAULT 0,
  "last_http_status" INTEGER,
  "last_error" TEXT,
  "next_retry_at" TIMESTAMP(3),
  "delivered_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "webhook_deliveries_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "webhook_deliveries_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "webhook_deliveries_endpoint_id_fkey" FOREIGN KEY ("endpoint_id") REFERENCES "webhook_endpoints"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "webhook_deliveries_organization_id_status_idx" ON "webhook_deliveries"("organization_id", "status");

CREATE TABLE IF NOT EXISTS "usage_metrics" (
  "id" TEXT NOT NULL,
  "date" TIMESTAMP(3) NOT NULL,
  "calls_count" INTEGER NOT NULL DEFAULT 0,
  "call_minutes" INTEGER NOT NULL DEFAULT 0,
  "stt_minutes" INTEGER NOT NULL DEFAULT 0,
  "tts_characters" BIGINT NOT NULL DEFAULT 0,
  "llm_tokens" BIGINT NOT NULL DEFAULT 0,
  "revenue_paise" BIGINT NOT NULL DEFAULT 0,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "usage_metrics_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "usage_metrics_date_key" ON "usage_metrics"("date");
