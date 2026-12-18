import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  MaxLength
} from 'class-validator';

export class CreateCallNowDto {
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

  @ApiPropertyOptional({ example: 'Interested in AI Voice + Website Script pricing' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  topic?: string;

  @ApiPropertyOptional({ enum: ['WHATSAPP', 'PSTN_SIP'], default: 'WHATSAPP' })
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

export class ConvozaWhatsAppReplyDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(160)
  convozaOrgId?: string;

  @ApiProperty()
  @IsString()
  @IsNotEmpty()
  @MaxLength(40)
  contactPhone: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  messageText?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  interactiveReplyId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(160)
  interactiveReplyTitle?: string;

  @ApiPropertyOptional({ enum: ['accept', 'reject'] })
  @IsOptional()
  @IsIn(['accept', 'reject'])
  callPermissionResponse?: 'accept' | 'reject';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(160)
  whatsappMessageId?: string;
}
