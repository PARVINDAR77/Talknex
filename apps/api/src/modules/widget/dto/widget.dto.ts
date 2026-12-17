import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  MaxLength,
  ValidateNested
} from 'class-validator';

export class WidgetChatMessageDto {
  @ApiProperty({ enum: ['user', 'assistant'] })
  @IsIn(['user', 'assistant'])
  role: 'user' | 'assistant';

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @Length(1, 1000)
  content: string;
}

export class WidgetChatDto {
  @ApiProperty({ example: 'What are EmperorNexus pricing plans?' })
  @IsString()
  @IsNotEmpty()
  @Length(1, 2000)
  message: string;

  @ApiPropertyOptional({ type: [WidgetChatMessageDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => WidgetChatMessageDto)
  history?: WidgetChatMessageDto[];

  @ApiPropertyOptional({ example: 'Karan' })
  @IsOptional()
  @IsString()
  @Length(1, 100)
  visitorName?: string;

  @ApiPropertyOptional({ example: '+919825011001' })
  @IsOptional()
  @IsString()
  @Matches(/^(\+?[1-9]\d{9,14}|0?[6-9]\d{9}|[\d\s\-()+]{10,20})$/, {
    message: 'Enter a valid phone number'
  })
  visitorPhone?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  agentId?: string;
}

export class WidgetVoiceTokenDto {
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

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  agentId?: string;
}

export class WidgetCallNowDto {
  @ApiProperty({ example: 'Karan Patel' })
  @IsString()
  @IsNotEmpty()
  @Length(2, 100)
  name: string;

  @ApiProperty({ example: '+919825011001' })
  @IsString()
  @IsNotEmpty()
  @Matches(/^(\+?[1-9]\d{9,14}|0?[6-9]\d{9}|[\d\s\-()+]{10,20})$/, {
    message: 'Enter a valid mobile number with country code'
  })
  phone: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  topic?: string;

  @ApiPropertyOptional({ enum: ['WHATSAPP', 'PSTN_SIP'] })
  @IsOptional()
  @IsIn(['WHATSAPP', 'PSTN_SIP'])
  preferredChannel?: 'WHATSAPP' | 'PSTN_SIP';

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  agentId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(4, 128)
  idempotencyKey?: string;
}

export class UpsertWebsiteWidgetDto {
  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsUUID()
  defaultAgentId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  enabled?: boolean;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsString({ each: true })
  allowedOrigins?: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  allowAnyOrigin?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(2, 80)
  brandTitle?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(5, 400)
  welcomeMessage?: string;

  @ApiPropertyOptional({ example: '#963DFF' })
  @IsOptional()
  @IsString()
  @Matches(/^#[0-9A-Fa-f]{6}$/, {
    message: 'Accent color must be a valid 6-digit hex color'
  })
  accentColor?: string;

  @ApiPropertyOptional({ enum: ['left', 'right'] })
  @IsOptional()
  @IsIn(['left', 'right'])
  position?: 'left' | 'right';

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  enableVoiceCall?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  enableAiChat?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  enableCallNow?: boolean;
}
