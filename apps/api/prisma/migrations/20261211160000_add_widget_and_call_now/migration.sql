-- Strictly additive migration for EmperorNexus Website Embed Widget & Call Now WhatsApp Permission Flow
-- Preserves knowledge_chunks.search_vector and all existing tables/columns untouched.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'CallNowStatus') THEN
    CREATE TYPE "CallNowStatus" AS ENUM (
      'PENDING_WHATSAPP_PERMISSION',
      'CONFIRMED',
      'CALL_INITIATED',
      'DECLINED',
      'EXPIRED',
      'CALL_FAILED'
    );
  END IF;
END
$$;

CREATE TABLE IF NOT EXISTS "website_widget_configs" (
  "id" TEXT NOT NULL,
  "organization_id" TEXT NOT NULL,
  "default_agent_id" TEXT,
  "public_key" TEXT NOT NULL,
  "enabled" BOOLEAN NOT NULL DEFAULT true,
  "allowed_origins" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "allow_any_origin" BOOLEAN NOT NULL DEFAULT false,
  "brand_title" TEXT NOT NULL DEFAULT 'EmperorNexus AI',
  "welcome_message" TEXT NOT NULL DEFAULT 'Hi! Ask a question, start a voice call, or request a callback on WhatsApp.',
  "accent_color" TEXT NOT NULL DEFAULT '#963DFF',
  "position" TEXT NOT NULL DEFAULT 'right',
  "enable_voice_call" BOOLEAN NOT NULL DEFAULT true,
  "enable_ai_chat" BOOLEAN NOT NULL DEFAULT true,
  "enable_call_now" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "website_widget_configs_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "website_widget_configs_organization_id_fkey"
    FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "website_widget_configs_default_agent_id_fkey"
    FOREIGN KEY ("default_agent_id") REFERENCES "voice_agents"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "website_widget_configs_organization_id_key"
  ON "website_widget_configs"("organization_id");

CREATE UNIQUE INDEX IF NOT EXISTS "website_widget_configs_public_key_key"
  ON "website_widget_configs"("public_key");

CREATE INDEX IF NOT EXISTS "website_widget_configs_public_key_enabled_idx"
  ON "website_widget_configs"("public_key", "enabled");

CREATE TABLE IF NOT EXISTS "call_now_requests" (
  "id" TEXT NOT NULL,
  "organization_id" TEXT NOT NULL,
  "agent_id" TEXT,
  "visitor_name" TEXT NOT NULL,
  "phone_normalized" TEXT NOT NULL,
  "topic" TEXT,
  "source" TEXT NOT NULL DEFAULT 'WEBSITE',
  "source_origin" TEXT,
  "idempotency_key" TEXT,
  "status" "CallNowStatus" NOT NULL DEFAULT 'PENDING_WHATSAPP_PERMISSION',
  "preferred_channel" TEXT NOT NULL DEFAULT 'WHATSAPP',
  "whatsapp_message_id" TEXT,
  "whatsapp_reply_text" TEXT,
  "call_record_id" TEXT,
  "error_reason" TEXT,
  "expires_at" TIMESTAMP(3) NOT NULL,
  "confirmed_at" TIMESTAMP(3),
  "declined_at" TIMESTAMP(3),
  "call_initiated_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "call_now_requests_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "call_now_requests_organization_id_fkey"
    FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "call_now_requests_agent_id_fkey"
    FOREIGN KEY ("agent_id") REFERENCES "voice_agents"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "call_now_requests_organization_id_idempotency_key_key"
  ON "call_now_requests"("organization_id", "idempotency_key");

CREATE INDEX IF NOT EXISTS "call_now_requests_organization_id_phone_normalized_status_idx"
  ON "call_now_requests"("organization_id", "phone_normalized", "status");

CREATE INDEX IF NOT EXISTS "call_now_requests_status_expires_at_idx"
  ON "call_now_requests"("status", "expires_at");
