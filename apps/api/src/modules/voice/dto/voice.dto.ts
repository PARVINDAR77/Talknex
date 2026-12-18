import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  Length,
  Matches,
  Max,
  Min,
  ValidateNested
} from 'class-validator';
import { Type } from 'class-transformer';
import { LeadTemperature, VoiceChannel } from '@talknex/shared';

export class CreateVoiceTokenRequestDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  agentId?: string;

  @ApiPropertyOptional({ enum: VoiceChannel })
  @IsOptional()
  @IsEnum(VoiceChannel)
  channel?: VoiceChannel;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(1, 80)
  callerName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(2, 20)
  language?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Matches(/^[a-z0-9_-]{2,32}$/i)
  voiceId?: string;
}

export class ShowcaseChatMessageDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  role: 'user' | 'assistant';

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @Length(1, 1200)
  content: string;
}

export class ShowcaseChatRequestDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  agentId: string;

  @ApiProperty({ type: [ShowcaseChatMessageDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ShowcaseChatMessageDto)
  messages: ShowcaseChatMessageDto[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(1, 80)
  callerName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(2, 20)
  language?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Matches(/^[a-z0-9_-]{2,32}$/i)
  voiceId?: string;
}

export class VoiceCallStartedRequestDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  callRecordId: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  organizationId: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  agentId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  campaignId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  campaignLeadId?: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  livekitRoomName: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  callerNumber?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  userId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  callerLabel?: string;

  @ApiProperty({ enum: VoiceChannel })
  @IsEnum(VoiceChannel)
  channel: VoiceChannel;
}

export class VoiceTurnRequestDto {
  @ApiProperty()
  @IsInt()
  @Min(0)
  turnIndex: number;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  speaker: 'USER' | 'AGENT' | 'SYSTEM';

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  text: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  language?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  vadMs?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  sttMs?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  ragMs?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  llmTtftMs?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  ttsTtfbMs?: number;
}

export class VoiceQualificationRequestDto {
  @ApiProperty({ enum: LeadTemperature })
  @IsEnum(LeadTemperature)
  temperature: LeadTemperature;

  @ApiProperty()
  @IsInt()
  @Min(0)
  @Max(100)
  score: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  budget?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  authority?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  need?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  timeline?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  languageDetected?: string | null;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  summary: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  nextAction: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  extractedData?: Record<string, unknown>;
}

export class VoiceCallCompletedRequestDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  callRecordId: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  organizationId: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  agentId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  campaignId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  campaignLeadId?: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  livekitRoomName: string;

  @ApiProperty({ enum: VoiceChannel })
  @IsEnum(VoiceChannel)
  channel: VoiceChannel;

  @ApiProperty()
  @IsInt()
  @Min(0)
  durationSeconds: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  sttProvider?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  llmProvider?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  ttsProvider?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  amdResult?: 'HUMAN' | 'MACHINE' | 'UNKNOWN';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  endedReason?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  latencyP50Ms?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  recordingS3Key?: string;

  @ApiProperty({ type: [VoiceTurnRequestDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => VoiceTurnRequestDto)
  turns: VoiceTurnRequestDto[];

  @ApiPropertyOptional({ type: VoiceQualificationRequestDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => VoiceQualificationRequestDto)
  qualification?: VoiceQualificationRequestDto;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  userId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  callerLabel?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  providerUsage?: {
    sttAdapter?: string;
    sttSeconds?: number;
    llmAdapter?: string;
    llmInputTokens?: number;
    llmOutputTokens?: number;
    ttsAdapter?: string;
    ttsCharacters?: number;
    fallbackUsed?: boolean;
    fallbackReason?: string;
  };
}

export class BookAppointmentToolDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  callRecordId: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  organizationId: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  agentId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  campaignLeadId?: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  customerName: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  phoneNumber?: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  preferredSlot: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notes?: string;
}

export class CaptureQualifiedLeadToolDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  callRecordId: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  organizationId: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  agentId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  campaignId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  campaignLeadId?: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @Length(1, 120)
  customerName: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @Length(8, 24)
  phoneNumber: string;

  @ApiProperty()
  @IsBoolean()
  phoneConfirmed: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  companyName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  serviceInterest?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  budgetRange?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  timeline?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  preferredSlot?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  projectSummary?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  leadTemperature?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  channel?: string;
}

export class SendWhatsAppBrochureToolDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  callRecordId: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  organizationId: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  agentId?: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  phoneNumber: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  templateName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(2, 64)
  assetType?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(1, 500)
  caption?: string;
}

export class ScheduleCallbackToolDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  callRecordId: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  organizationId: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  agentId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  campaignId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  campaignLeadId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  customerName?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  phoneNumber?: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  scheduledForIso: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  scheduledLabelIst: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  delayMinutes?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  reason?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  channel?: string;
}

export class TransferHumanToolDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  callRecordId: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  organizationId: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  roomName: string;

  @ApiProperty({ enum: VoiceChannel })
  @IsEnum(VoiceChannel)
  channel: VoiceChannel;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  participantIdentity?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  transferMode?: 'SIP_REFER' | 'WEBRTC_INBOX';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  targetPhone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  reason?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  sipReferExecuted?: boolean;
}

export class WhatsAppTerminateMetaRequestDto {
  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  organizationId: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  sessionId: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  callRecordId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  reason?: string;
}

export { TransferHumanToolDto as TransferHumanRequestDto };
