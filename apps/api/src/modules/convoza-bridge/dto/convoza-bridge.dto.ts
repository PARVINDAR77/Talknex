import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength
} from 'class-validator';

export class UpsertConvozaBridgeDto {
  @ApiPropertyOptional({ description: 'Enable or disable the bidirectional CONVOZA bridge' })
  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  @ApiPropertyOptional({
    example: 'https://convoza.emperorsmartsolutions.com',
    description: 'Public base URL of the paired CONVOZA instance'
  })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  convozaBaseUrl?: string;

  @ApiPropertyOptional({ description: 'Target CONVOZA organization ID' })
  @IsOptional()
  @IsString()
  @MaxLength(160)
  convozaOrgId?: string;

  @ApiPropertyOptional({ description: 'Shared HMAC signing secret (leave empty to keep existing)' })
  @IsOptional()
  @IsString()
  @MaxLength(512)
  bridgeSecret?: string;

  @ApiPropertyOptional({
    description: 'When true, generates a new 256-bit shared pairing key and returns it once'
  })
  @IsOptional()
  @IsBoolean()
  generateSecret?: boolean;

  @ApiPropertyOptional({ description: 'Optional default CONVOZA WhatsApp Phone Number ID' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  defaultPhoneNumberId?: string | null;

  @ApiPropertyOptional({ description: 'Automatically push AI call summaries to CONVOZA inbox' })
  @IsOptional()
  @IsBoolean()
  syncCallSummaries?: boolean;

  @ApiPropertyOptional({
    description: 'Route WhatsApp brochure and missed-call templates through CONVOZA'
  })
  @IsOptional()
  @IsBoolean()
  routeBrochureViaConvoza?: boolean;
}

export class TriggerConvozaCallDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  convozaOrgId: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(160)
  conversationId?: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  contactPhone: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(160)
  contactName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(160)
  agentId?: string;

  @ApiPropertyOptional({ enum: ['PSTN_SIP', 'WHATSAPP'] })
  @IsOptional()
  @IsIn(['PSTN_SIP', 'WHATSAPP'])
  channel?: 'PSTN_SIP' | 'WHATSAPP';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(4000)
  conversationContext?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}

export interface ConvozaCallSummaryExtractedDetails {
  customerName?: string | null;
  company?: string | null;
  email?: string | null;
  budget?: string | null;
  authority?: string | null;
  need?: string | null;
  timeline?: string | null;
  languageDetected?: string | null;
}

export interface ConvozaCallSummaryTranscriptTurn {
  turnIndex: number;
  speaker: string;
  text: string;
  language?: string | null;
  createdAt?: string;
}

export interface ConvozaCallSummaryPayload {
  callRecordId: string;
  sessionId?: string;
  contactPhone: string;
  contactName?: string;
  agentName: string;
  channel: string;
  status: string;
  durationSeconds: number;
  summary: string;
  temperature: string;
  score: number;
  nextAction: string;
  recordingUrl?: string | null;
  endedReason?: string | null;
  extractedDetails?: ConvozaCallSummaryExtractedDetails;
  transcriptTurns?: ConvozaCallSummaryTranscriptTurn[];
}

export interface SendConvozaTemplateParams {
  contactPhone: string;
  contactName?: string;
  templateName: string;
  bodyParams?: string[];
  bodyText?: string;
  buttons?: Array<{ id: string; title: string }>;
  callRecordId?: string;
}

export interface SendConvozaMediaParams {
  contactPhone: string;
  contactName?: string;
  mediaType: 'image' | 'document';
  mediaUrl: string;
  caption?: string;
  filename?: string;
  assetKey?: string;
  callRecordId?: string;
}

export interface InitiateConvozaWhatsAppCallParams {
  contactPhone: string;
  contactName?: string;
  sessionId: string;
  callRecordId: string;
  sdpOffer: string;
  agentId: string;
  callNowRequestId?: string;
}

export class WhatsAppCallOfferDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  convozaOrgId: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(160)
  conversationId?: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  contactPhone: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(160)
  contactName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(160)
  agentId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(4000)
  conversationContext?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}

export class WhatsAppCallAnswerDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  convozaOrgId: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  sessionId: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(160)
  metaCallId?: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  sdpAnswer: string;
}

export class WhatsAppCallInboundAcceptDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  convozaOrgId: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(160)
  conversationId?: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  metaCallId: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  contactPhone: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(160)
  contactName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(160)
  agentId?: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  sdpOffer: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(4000)
  conversationContext?: string;
}

export class WhatsAppCallTerminateDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  convozaOrgId: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(160)
  sessionId: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(160)
  metaCallId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(64)
  reason?: string;
}
