import {
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Length,
  Max,
  Min
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CreateTopupOrderRequestDto {
  @ApiProperty({ example: 5000 })
  @IsNumber()
  @Min(100)
  @Max(500000)
  amountInr: number;

  @ApiPropertyOptional({ example: 'Workspace credit top-up' })
  @IsOptional()
  @IsString()
  @Length(1, 240)
  description?: string;
}

export class TopupWalletRequestDto {
  @ApiProperty({ example: 5000 })
  @IsNumber()
  @Min(100)
  @Max(500000)
  amountInr: number;

  @ApiPropertyOptional({ enum: ['RAZORPAY', 'SANDBOX'] })
  @IsOptional()
  @IsIn(['RAZORPAY', 'SANDBOX'])
  paymentMethod?: 'RAZORPAY' | 'SANDBOX';

  @ApiProperty({ example: 'topup-idem-key-123456' })
  @IsString()
  @IsNotEmpty()
  @Length(8, 128)
  idempotencyKey: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(1, 128)
  razorpayOrderId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(1, 128)
  razorpayPaymentId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(1, 256)
  razorpaySignature?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(1, 240)
  description?: string;
}
