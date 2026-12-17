import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Put,
  Req,
  UseGuards
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Request } from 'express';
import { Public, SkipCsrf } from '../../common/decorators/auth.decorators';
import { getTrustedClientIp } from '../../common/guards/throttler.guard';
import { TenantAuthGuard, TenantContext } from '../auth/guards/tenant-auth.guard';
import { WidgetAuthGuard } from './guards/widget-auth.guard';
import { WidgetService } from './widget.service';
import {
  UpsertWebsiteWidgetDto,
  WidgetCallNowDto,
  WidgetChatDto,
  WidgetVoiceTokenDto
} from './dto/widget.dto';

@ApiTags('Public Website Embed Widget API (/api/v1/widget)')
@Public()
@SkipCsrf()
@UseGuards(WidgetAuthGuard)
@Controller('widget')
export class WidgetPublicController {
  constructor(private readonly widgetService: WidgetService) {}

  @Get('config')
  @Throttle({ default: { limit: 60, ttl: 60000 } })
  @ApiOperation({ summary: 'Fetch public embed widget configuration for the authenticated key' })
  async getConfig(@Req() req: Request) {
    return this.widgetService.getPublicConfig((req as any).widgetConfig);
  }

  @Post('chat')
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  @ApiOperation({ summary: 'Send an AI chat turn from the embedded website widget' })
  async chat(@Req() req: Request, @Body() dto: WidgetChatDto) {
    return this.widgetService.handleChat((req as any).widgetConfig, dto);
  }

  @Post('voice-token')
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @ApiOperation({ summary: 'Create a tenant-scoped LiveKit voice token for the website widget' })
  async voiceToken(@Req() req: Request, @Body() dto: WidgetVoiceTokenDto) {
    const clientIp = getTrustedClientIp(req);
    return this.widgetService.createVoiceToken((req as any).widgetConfig, dto, clientIp);
  }

  @Post('call-now')
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @ApiOperation({
    summary:
      'Submit a Call Now request from the website widget — sends WhatsApp Hi permission first'
  })
  async callNow(@Req() req: Request, @Body() dto: WidgetCallNowDto) {
    return this.widgetService.createCallNow(
      (req as any).widgetConfig,
      dto,
      (req as any).widgetOrigin ?? null
    );
  }

  @Get('call-now/:requestId')
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  @ApiOperation({ summary: 'Poll non-PII Call Now status from the website widget' })
  async getCallNowStatus(@Req() req: Request, @Param('requestId') requestId: string) {
    return this.widgetService.getCallNowStatus((req as any).widgetConfig, requestId);
  }
}

@ApiTags('Client Portal (/api/v1/app) — Website Embed & API')
@Controller('app/widget')
@UseGuards(TenantAuthGuard)
export class WidgetPortalController {
  constructor(private readonly widgetService: WidgetService) {}

  private orgId(req: Request): string {
    return ((req as any).tenant as TenantContext).organizationId;
  }

  @Get()
  @ApiOperation({ summary: 'Get workspace website embed script configuration & snippet' })
  async getPortalWidget(@Req() req: Request) {
    return this.widgetService.getPortalConfig(this.orgId(req));
  }

  @Put()
  @ApiOperation({ summary: 'Update workspace website embed script settings and allowed origins' })
  async updatePortalWidget(@Req() req: Request, @Body() dto: UpsertWebsiteWidgetDto) {
    return this.widgetService.upsertPortalConfig(this.orgId(req), dto);
  }

  @Post('rotate-key')
  @ApiOperation({ summary: 'Rotate public widget key (enx_pub_...)' })
  async rotateKey(@Req() req: Request) {
    return this.widgetService.rotatePublicKey(this.orgId(req));
  }
}
