import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsEmail,
  IsEnum,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  IsUrl,
  Length,
  Matches,
  Max,
  Min,
  ValidateNested
} from 'class-validator';
import { CampaignStatus, OrgMemberRole, VoiceChannel } from '@talknex/shared';

export class CreateAgentRequestDto {
  @ApiProperty()
  @IsString()
  @Length(2, 100)
  name: string;

  @ApiProperty()
  @IsString()
  @Length(2, 100)
  industry: string;

  @ApiProperty({ default: 'hi-IN' })
  @IsString()
  @Length(2, 20)
  languagePrimary: string;

  @ApiProperty({ type: [String] })
  @IsArray()
  @IsString({ each: true })
  supportedLanguages: string[];

  @ApiProperty()
  @IsString()
  @Length(20, 8000)
  systemPrompt: string;

  @ApiProperty()
  @IsString()
  @Length(5, 500)
  greetingMessage: string;

  @ApiProperty({ enum: ['sarvam', 'deepgram', 'groq_whisper', 'sandbox'] })
  @IsIn(['sarvam', 'deepgram', 'groq_whisper', 'sandbox'])
  sttProvider: string;

  @ApiProperty({
    enum: ['groq', 'gemini_flash', 'openai_gpt4o_mini', 'gemini_live', 'openai_realtime', 'sandbox']
  })
  @IsIn(['groq', 'gemini_flash', 'openai_gpt4o_mini', 'gemini_live', 'openai_realtime', 'sandbox'])
  llmProvider: string;

  @ApiProperty({ enum: ['edge_neural', 'azure_neural', 'sarvam_bulbul', 'cartesia', 'elevenlabs', 'sandbox'] })
  @IsIn(['edge_neural', 'azure_neural', 'sarvam_bulbul', 'cartesia', 'elevenlabs', 'sandbox'])
  ttsProvider: string;

  @ApiProperty()
  @IsString()
  @Length(1, 120)
  voiceId: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  voiceConfig?: Record<string, unknown>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  allowWhatsAppTransfer?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Matches(/^(\+?[1-9]\d{9,14}|[6-9]\d{9})$/, {
    message: 'Enter a valid phone number'
  })
  transferPhoneNumber?: string;
}

export class UpdateAgentRequestDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(2, 100)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(2, 100)
  industry?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(2, 20)
  languagePrimary?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  supportedLanguages?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(20, 8000)
  systemPrompt?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(5, 500)
  greetingMessage?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsIn(['sarvam', 'deepgram', 'groq_whisper', 'sandbox'])
  sttProvider?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsIn(['groq', 'gemini_flash', 'openai_gpt4o_mini', 'gemini_live', 'openai_realtime', 'sandbox'])
  llmProvider?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsIn(['edge_neural', 'azure_neural', 'sarvam_bulbul', 'cartesia', 'elevenlabs', 'sandbox'])
  ttsProvider?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(1, 120)
  voiceId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  voiceConfig?: Record<string, unknown>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  allowWhatsAppTransfer?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  transferPhoneNumber?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class FaqPairDto {
  @ApiProperty()
  @IsString()
  @Length(3, 500)
  question: string;

  @ApiProperty()
  @IsString()
  @Length(3, 2000)
  answer: string;
}

export class CreateKnowledgeTextRequestDto {
  @ApiProperty()
  @IsString()
  @Length(2, 200)
  title: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  agentId?: string;

  @ApiPropertyOptional({ enum: ['TEXT', 'FAQ'] })
  @IsOptional()
  @IsIn(['TEXT', 'FAQ'])
  sourceType?: 'TEXT' | 'FAQ';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(1, 100000)
  content?: string;

  @ApiPropertyOptional({ type: [FaqPairDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => FaqPairDto)
  faqPairs?: FaqPairDto[];
}

export class CrawlKnowledgeUrlRequestDto {
  @ApiProperty()
  @IsString()
  @Length(2, 200)
  title: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  agentId?: string;

  @ApiProperty()
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true, require_tld: false })
  url: string;
}

export class UploadKnowledgeBodyDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(1, 200)
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  agentId?: string;
}

export class CreateCampaignRequestDto {
  @ApiProperty()
  @IsString()
  @Length(2, 150)
  name: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  agentId: string;

  @ApiPropertyOptional({ enum: VoiceChannel })
  @IsOptional()
  @IsEnum(VoiceChannel)
  channel?: VoiceChannel;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  enableWhatsAppFallback?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/)
  traiWindowStartIst?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/)
  traiWindowEndIst?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  maxConcurrency?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(5)
  maxRetries?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  scheduledAt?: string;
}

export class UpdateCampaignRequestDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(2, 150)
  name?: string;

  @ApiPropertyOptional({ enum: VoiceChannel })
  @IsOptional()
  @IsEnum(VoiceChannel)
  channel?: VoiceChannel;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  enableWhatsAppFallback?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  maxConcurrency?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEnum(CampaignStatus)
  status?: CampaignStatus;
}

export class ImportLeadItemDto {
  @ApiProperty()
  @IsString()
  @Length(1, 120)
  name: string;

  @ApiProperty()
  @IsString()
  @Matches(/^(\+?[1-9]\d{9,14}|[6-9]\d{9})$/)
  phoneNumber: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEmail()
  email?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  customFields?: Record<string, unknown>;
}

export class ImportCampaignLeadsBodyDto {
  @ApiPropertyOptional({ type: [ImportLeadItemDto] })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ImportLeadItemDto)
  leads?: ImportLeadItemDto[];
}

export class UpsertWhatsAppConfigRequestDto {
  @ApiProperty()
  @IsString()
  @Length(4, 100)
  wabaId: string;

  @ApiProperty()
  @IsString()
  @Length(4, 100)
  phoneNumberId: string;

  @ApiProperty()
  @IsString()
  @Matches(/^(\+?[1-9]\d{9,14}|[6-9]\d{9})$/)
  displayPhoneNumber: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(10, 2048)
  accessToken?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(8, 512)
  appSecret?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(8, 256)
  verifyToken?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(2, 120)
  callPermissionTemplateName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(2, 120)
  missedCallTemplateName?: string;

  @ApiProperty()
  @IsBoolean()
  callingEnabled: boolean;
}

export class CreateWebhookEndpointRequestDto {
  @ApiProperty()
  @IsString()
  @Length(2, 120)
  name: string;

  @ApiProperty()
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true, require_tld: false })
  url: string;

  @ApiProperty({ type: [String] })
  @IsArray()
  @IsString({ each: true })
  events: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(12, 256)
  secret?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class UpdateOrgSettingsRequestDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(2, 150)
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(2, 150)
  organizationName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(2, 100)
  industry?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsEmail()
  businessEmail?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(6, 20)
  phone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/)
  traiWindowStartIst?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d$/)
  traiWindowEndIst?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  dndScrubbingEnabled?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(8, 128)
  currentPassword?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(8, 128)
  @Matches(/[A-Za-z]/, { message: 'Password must contain at least one letter' })
  @Matches(/\d/, { message: 'Password must contain at least one number' })
  newPassword?: string;
}

export class InviteTeamMemberDto {
  @ApiProperty()
  @IsString()
  @Length(2, 100)
  name: string;

  @ApiProperty()
  @IsEmail()
  email: string;

  @ApiProperty()
  @IsString()
  @Length(8, 128)
  password: string;

  @ApiPropertyOptional({ enum: OrgMemberRole })
  @IsOptional()
  @IsEnum(OrgMemberRole)
  role?: OrgMemberRole;
}

export class UpdateTeamMemberDto {
  @ApiPropertyOptional({ enum: OrgMemberRole })
  @IsOptional()
  @IsEnum(OrgMemberRole)
  role?: OrgMemberRole;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class SimulateAgentCallDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  callerName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  callerNumber?: string;

  @ApiPropertyOptional({ enum: VoiceChannel })
  @IsOptional()
  @IsEnum(VoiceChannel)
  channel?: VoiceChannel;
}
