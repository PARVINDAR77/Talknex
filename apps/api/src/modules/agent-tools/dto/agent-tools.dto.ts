import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength
} from 'class-validator';

export const AGENT_TOOL_PRESETS = [
  'CUSTOM_REST',
  'SHOPIFY_ORDER_LOOKUP',
  'WOOCOMMERCE_ORDER_LOOKUP'
] as const;
export type AgentToolPresetType = (typeof AGENT_TOOL_PRESETS)[number];

export const AGENT_TOOL_METHODS = ['GET', 'POST'] as const;
export type AgentToolHttpMethod = (typeof AGENT_TOOL_METHODS)[number];

export const AGENT_TOOL_AUTH_TYPES = ['NONE', 'BEARER', 'API_KEY_HEADER', 'BASIC'] as const;
export type AgentToolAuthType = (typeof AGENT_TOOL_AUTH_TYPES)[number];

export const AGENT_TOOL_CHANNELS = ['WHATSAPP_CHAT', 'WHATSAPP_VOICE', 'PSTN_VOICE'] as const;
export type AgentToolChannel = (typeof AGENT_TOOL_CHANNELS)[number];

export class CreateAgentApiToolDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  agentId?: string | null;

  @IsOptional()
  @IsString()
  @Matches(/^[a-z][a-z0-9_]{1,47}$/, {
    message: 'Tool name must be lowercase letters, numbers, or underscores (2-48 chars)'
  })
  name?: string;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  displayName?: string;

  @IsOptional()
  @IsString()
  @MinLength(5)
  @MaxLength(500)
  description?: string;

  @IsOptional()
  @IsIn(AGENT_TOOL_PRESETS)
  presetType?: AgentToolPresetType;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  storeDomain?: string;

  @IsOptional()
  @IsIn(AGENT_TOOL_METHODS)
  httpMethod?: AgentToolHttpMethod;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  endpointUrl?: string;

  @IsOptional()
  @IsIn(AGENT_TOOL_AUTH_TYPES)
  authType?: AgentToolAuthType;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  authHeaderName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  authSecret?: string;

  @IsOptional()
  @IsObject()
  parametersSchema?: Record<string, unknown>;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @IsString({ each: true })
  responseFields?: string[];

  @IsOptional()
  @IsBoolean()
  requireVerifiedPhone?: boolean;

  @IsOptional()
  @IsInt()
  @Min(1000)
  @Max(8000)
  timeoutMs?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateAgentApiToolDto {
  @IsOptional()
  @IsString()
  @MaxLength(120)
  agentId?: string | null;

  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  displayName?: string;

  @IsOptional()
  @IsString()
  @MinLength(5)
  @MaxLength(500)
  description?: string;

  @IsOptional()
  @IsIn(AGENT_TOOL_METHODS)
  httpMethod?: AgentToolHttpMethod;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  endpointUrl?: string;

  @IsOptional()
  @IsIn(AGENT_TOOL_AUTH_TYPES)
  authType?: AgentToolAuthType;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  authHeaderName?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  authSecret?: string;

  @IsOptional()
  @IsObject()
  parametersSchema?: Record<string, unknown>;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @IsString({ each: true })
  responseFields?: string[];

  @IsOptional()
  @IsBoolean()
  requireVerifiedPhone?: boolean;

  @IsOptional()
  @IsInt()
  @Min(1000)
  @Max(8000)
  timeoutMs?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class TestAgentApiToolDto {
  @IsOptional()
  @IsObject()
  arguments?: Record<string, unknown>;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  callerPhone?: string;
}

export class ExecuteCustomToolInternalDto {
  @IsString()
  @MinLength(1)
  organizationId!: string;

  @IsOptional()
  @IsString()
  agentId?: string | null;

  @IsString()
  @MinLength(2)
  @MaxLength(64)
  toolName!: string;

  @IsOptional()
  @IsObject()
  arguments?: Record<string, unknown>;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  callerPhone?: string;

  @IsOptional()
  @IsIn(AGENT_TOOL_CHANNELS)
  channel?: AgentToolChannel;
}

