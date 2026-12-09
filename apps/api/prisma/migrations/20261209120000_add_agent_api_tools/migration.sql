-- Strictly additive migration for Dynamic Per-Tenant Real-Time External API Tools
-- Preserves knowledge_chunks.search_vector and all existing columns untouched.

CREATE TABLE IF NOT EXISTS "agent_api_tools" (
  "id" TEXT NOT NULL,
  "organization_id" TEXT NOT NULL,
  "agent_id" TEXT,
  "name" TEXT NOT NULL,
  "display_name" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "preset_type" TEXT NOT NULL DEFAULT 'CUSTOM_REST',
  "http_method" TEXT NOT NULL DEFAULT 'GET',
  "endpoint_url" TEXT NOT NULL,
  "auth_type" TEXT NOT NULL DEFAULT 'NONE',
  "auth_header_name" TEXT,
  "encrypted_auth_secret" TEXT,
  "parameters_schema" JSONB NOT NULL DEFAULT '{}'::jsonb,
  "response_fields" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "require_verified_phone" BOOLEAN NOT NULL DEFAULT true,
  "timeout_ms" INTEGER NOT NULL DEFAULT 4000,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "agent_api_tools_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "agent_api_tools_organization_id_fkey"
    FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "agent_api_tools_agent_id_fkey"
    FOREIGN KEY ("agent_id") REFERENCES "voice_agents"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "agent_api_tools_organization_id_name_key"
  ON "agent_api_tools"("organization_id", "name");

CREATE INDEX IF NOT EXISTS "agent_api_tools_organization_id_is_active_idx"
  ON "agent_api_tools"("organization_id", "is_active");

CREATE INDEX IF NOT EXISTS "agent_api_tools_organization_id_agent_id_idx"
  ON "agent_api_tools"("organization_id", "agent_id");

CREATE TABLE IF NOT EXISTS "agent_api_tool_logs" (
  "id" TEXT NOT NULL,
  "organization_id" TEXT NOT NULL,
  "tool_id" TEXT NOT NULL,
  "channel" TEXT NOT NULL,
  "caller_phone_masked" TEXT,
  "status_code" INTEGER,
  "ok" BOOLEAN NOT NULL DEFAULT false,
  "duration_ms" INTEGER NOT NULL DEFAULT 0,
  "error_summary" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "agent_api_tool_logs_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "agent_api_tool_logs_organization_id_fkey"
    FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "agent_api_tool_logs_tool_id_fkey"
    FOREIGN KEY ("tool_id") REFERENCES "agent_api_tools"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "agent_api_tool_logs_organization_id_created_at_idx"
  ON "agent_api_tool_logs"("organization_id", "created_at");

CREATE INDEX IF NOT EXISTS "agent_api_tool_logs_tool_id_created_at_idx"
  ON "agent_api_tool_logs"("tool_id", "created_at");

