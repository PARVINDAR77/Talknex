import {
  Controller,
  Get,
  Post,
  Body,
  Query,
  Req,
  Headers,
  UseGuards,
  ForbiddenException
} from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { ConfigService } from '@nestjs/config';
import { Request } from 'express';
import * as crypto from 'node:crypto';
import { WalletService } from './wallet.service';
import {
  CreateTopupOrderRequestDto,
  TopupWalletRequestDto
} from './dto/wallet.dto';
import { TenantAuthGuard, TenantContext } from '../auth/guards/tenant-auth.guard';
import { LedgerEntryType, OrgMemberRole } from '@talknex/shared';

const BILLING_ROLES = new Set<string>([
  OrgMemberRole.OWNER,
  OrgMemberRole.ADMIN,
  OrgMemberRole.BILLING
]);

@ApiTags('Client Portal - Wallet & Billing')
@Controller('app/wallet')
@UseGuards(TenantAuthGuard)
export class WalletController {
  constructor(
    private readonly walletService: WalletService,
    private readonly configService: ConfigService
  ) {}

  private assertBillingRole(tenant: TenantContext): void {
    if (!BILLING_ROLES.has(tenant.membershipRole)) {
      throw new ForbiddenException(
        'Insufficient workspace permissions: OWNER, ADMIN, or BILLING role required'
      );
    }
  }

  @Get()
  @ApiOperation({
    summary: 'Get workspace wallet balance, reserved hold, and recent ledger entries'
  })
  async getWallet(@Req() req: Request) {
    const tenant = (req as any).tenant as TenantContext;
    return this.walletService.getWalletSummary(tenant.organizationId);
  }

  @Get('ledger')
  @ApiOperation({ summary: 'List paginated double-entry wallet ledger entries' })
  async listLedger(
    @Req() req: Request,
    @Query('page') page?: number,
    @Query('limit') limit?: number
  ) {
    const tenant = (req as any).tenant as TenantContext;
    return this.walletService.listLedger(tenant.organizationId, page, limit);
  }

  @Post('topup/order')
  @ApiOperation({
    summary: 'Create authoritative server-side pending top-up order before payment capture'
  })
  async createTopupOrder(
    @Req() req: Request,
    @Body() dto: CreateTopupOrderRequestDto
  ) {
    const tenant = (req as any).tenant as TenantContext;
    this.assertBillingRole(tenant);

    const isProd = this.configService.get<string>('NODE_ENV', 'development') === 'production';
    const allowProdSandbox =
      this.configService.get<string>('ALLOW_PROD_SANDBOX_BILLING', 'false') === 'true';
    const isSandbox =
      this.configService.get<string>('VOICE_SANDBOX_MODE', 'false') === 'true' &&
      (!isProd || allowProdSandbox);
    const amountPaise = BigInt(Math.round(dto.amountInr * 100));

    return this.walletService.createTopupOrder({
      organizationId: tenant.organizationId,
      amountPaise,
      paymentMethod: isSandbox ? 'SANDBOX' : 'RAZORPAY',
      description: dto.description
    });
  }

  @Post('topup')
  @ApiOperation({
    summary: 'Credit wallet via verified Razorpay order+payment HMAC or sandbox mode'
  })
  async topup(
    @Req() req: Request,
    @Body() dto: TopupWalletRequestDto,
    @Headers('x-razorpay-signature') razorpayHeaderSig?: string
  ) {
    const tenant = (req as any).tenant as TenantContext;
    this.assertBillingRole(tenant);

    const isProd = this.configService.get<string>('NODE_ENV', 'development') === 'production';
    const allowProdSandbox =
      this.configService.get<string>('ALLOW_PROD_SANDBOX_BILLING', 'false') === 'true';
    const isSandbox =
      this.configService.get<string>('VOICE_SANDBOX_MODE', 'false') === 'true' &&
      (!isProd || allowProdSandbox);
    const amountPaise = BigInt(Math.round(dto.amountInr * 100));

    if (!isSandbox) {
      const signature = razorpayHeaderSig || dto.razorpaySignature;
      const keySecret = this.configService.get<string>('RAZORPAY_KEY_SECRET')?.trim();

      if (!signature || !dto.razorpayOrderId || !dto.razorpayPaymentId || !keySecret) {
        throw new ForbiddenException(
          'Missing Razorpay order, payment ID, or X-Razorpay-Signature verification'
        );
      }

      const expected = crypto
        .createHmac('sha256', keySecret)
        .update(`${dto.razorpayOrderId}|${dto.razorpayPaymentId}`)
        .digest('hex');
      const a = Buffer.from(expected, 'utf8');
      const b = Buffer.from(signature, 'utf8');
      const verified = a.length === b.length && crypto.timingSafeEqual(a, b);

      if (!verified) {
        throw new ForbiddenException('Invalid Razorpay HMAC signature');
      }

      return this.walletService.completeVerifiedTopup({
        organizationId: tenant.organizationId,
        expectedAmountPaise: amountPaise,
        idempotencyKey: dto.idempotencyKey,
        razorpayOrderId: dto.razorpayOrderId,
        razorpayPaymentId: dto.razorpayPaymentId,
        description: dto.description
      });
    }

    return this.walletService.creditWallet({
      organizationId: tenant.organizationId,
      amountPaise,
      entryType: LedgerEntryType.TOPUP_CREDIT,
      idempotencyKey: dto.idempotencyKey,
      paymentMethod: dto.paymentMethod || 'SANDBOX',
      referenceId: dto.razorpayPaymentId || `topup_${dto.idempotencyKey}`,
      description:
        dto.description ||
        `Wallet top-up of ₹${dto.amountInr.toLocaleString('en-IN')}`
    });
  }
}
