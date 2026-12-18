import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  RawBodyRequest,
  Req
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Request } from 'express';
import { Public, RawResponse, SkipCsrf } from '../../common/decorators/auth.decorators';
import { ConvozaBridgeService } from '../convoza-bridge/convoza-bridge.service';
import { CallNowService } from './call-now.service';
import { ConvozaWhatsAppReplyDto, CreateCallNowDto } from './dto/call-now.dto';

@ApiTags('Public Call Now (WhatsApp Permission Flow)')
@Public()
@SkipCsrf()
@Controller('public/call-now')
export class CallNowController {
  constructor(private readonly callNowService: CallNowService) {}

  @Post()
  @Throttle({ default: { limit: 5, ttl: 60000 } })
  @ApiOperation({
    summary:
      'Submit a website Call Now request — sends a WhatsApp Hi permission greeting first without placing a call before confirmation'
  })
  async createCallNow(@Body() dto: CreateCallNowDto, @Req() req: Request) {
    const originHeader = Array.isArray(req.headers['origin'])
      ? req.headers['origin'][0]
      : req.headers['origin'];
    return this.callNowService.createPermissionRequest({
      name: dto.name,
      phone: dto.phone,
      topic: dto.topic,
      preferredChannel: dto.preferredChannel,
      agentId: dto.agentId,
      idempotencyKey: dto.idempotencyKey,
      source: 'WEBSITE',
      sourceOrigin: originHeader ?? null
    });
  }

  @Get(':requestId')
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  @ApiOperation({
    summary: 'Poll non-PII status of a website Call Now permission request'
  })
  async getStatus(@Param('requestId') requestId: string) {
    return this.callNowService.getPublicStatus(requestId);
  }
}

@ApiTags('CONVOZA <-> EmperorNexus Signed Bridge')
@Public()
@SkipCsrf()
@Controller('integrations/convoza')
export class CallNowConvozaController {
  constructor(
    private readonly bridgeService: ConvozaBridgeService,
    private readonly callNowService: CallNowService
  ) {}

  @Post('whatsapp-reply')
  @HttpCode(HttpStatus.OK)
  @RawResponse()
  @ApiOperation({
    summary:
      'Receive HMAC-SHA256 signed inbound WhatsApp reply from CONVOZA to confirm or decline pending Call Now permission'
  })
  async handleWhatsAppReply(
    @Req() req: RawBodyRequest<Request>,
    @Body() body: ConvozaWhatsAppReplyDto
  ) {
    const { organizationId, config } = await this.bridgeService.verifyBridgeRequest(
      req.headers,
      req.rawBody,
      body
    );

    if (body.convozaOrgId && body.convozaOrgId !== config.convozaOrgId) {
      return {
        handled: false,
        reason: 'convoza_org_mismatch',
        callInitiated: false
      };
    }

    return this.callNowService.handleInboundWhatsAppReply({
      organizationId,
      contactPhone: body.contactPhone,
      messageText: body.messageText,
      interactiveReplyId: body.interactiveReplyId,
      interactiveReplyTitle: body.interactiveReplyTitle,
      callPermissionResponse: body.callPermissionResponse,
      whatsappMessageId: body.whatsappMessageId
    });
  }
}
