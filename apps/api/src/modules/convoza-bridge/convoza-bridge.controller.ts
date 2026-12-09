import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Put,
  RawBodyRequest,
  Req,
  UseGuards
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { Public, RawResponse, SkipCsrf } from '../../common/decorators/auth.decorators';
import { TenantAuthGuard, TenantContext } from '../auth/guards/tenant-auth.guard';
import { ConvozaBridgeService } from './convoza-bridge.service';
import { UpsertConvozaBridgeDto } from './dto/convoza-bridge.dto';

@ApiTags('Client Portal (/api/v1/app) — CONVOZA Bridge')
@Controller('app/integrations/convoza')
@UseGuards(TenantAuthGuard)
export class ConvozaBridgePortalController {
  constructor(private readonly bridgeService: ConvozaBridgeService) {}

  private orgId(req: Request): string {
    return ((req as any).tenant as TenantContext).organizationId;
  }

  @Get()
  @ApiOperation({ summary: 'Get tenant CONVOZA WhatsApp Bridge pairing configuration' })
  async getConfig(@Req() req: Request) {
    return this.bridgeService.getPortalConfig(this.orgId(req));
  }

  @Put()
  @ApiOperation({ summary: 'Create or update tenant CONVOZA WhatsApp Bridge pairing configuration' })
  async upsertConfig(@Req() req: Request, @Body() dto: UpsertConvozaBridgeDto) {
    return this.bridgeService.upsertPortalConfig(this.orgId(req), dto);
  }
}

@ApiTags('CONVOZA <-> TalkNex Signed Bridge')
@Controller('integrations/convoza')
@Public()
@SkipCsrf()
export class ConvozaBridgeController {
  constructor(private readonly bridgeService: ConvozaBridgeService) {}

  @Post('ping')
  @HttpCode(HttpStatus.OK)
  @RawResponse()
  @ApiOperation({ summary: 'Verify signed CONVOZA pairing handshake and list active TalkNex voice agents' })
  async ping(
    @Req() req: RawBodyRequest<Request>,
    @Body() body: Record<string, unknown>
  ) {
    return this.bridgeService.handlePing(req.headers, req.rawBody, body);
  }

  @Post('trigger-call')
  @HttpCode(HttpStatus.OK)
  @RawResponse()
  @ApiOperation({ summary: 'Initiate an outbound AI voice call requested by a paired CONVOZA workspace' })
  async triggerCall(
    @Req() req: RawBodyRequest<Request>,
    @Body() body: Record<string, any>
  ) {
    return this.bridgeService.handleTriggerCall(req.headers, req.rawBody, body);
  }

  @Post('whatsapp-call/offer')
  @HttpCode(HttpStatus.OK)
  @RawResponse()
  @ApiOperation({ summary: 'Create an outbound native Meta WhatsApp WebRTC SDP offer via TalkNex Voice Engine' })
  async whatsappCallOffer(
    @Req() req: RawBodyRequest<Request>,
    @Body() body: Record<string, any>
  ) {
    return this.bridgeService.handleWhatsAppCallOffer(req.headers, req.rawBody, body);
  }

  @Post('whatsapp-call/answer')
  @HttpCode(HttpStatus.OK)
  @RawResponse()
  @ApiOperation({ summary: 'Apply Meta WhatsApp WebRTC SDP answer to an active outbound AI voice session' })
  async whatsappCallAnswer(
    @Req() req: RawBodyRequest<Request>,
    @Body() body: Record<string, any>
  ) {
    return this.bridgeService.handleWhatsAppCallAnswer(req.headers, req.rawBody, body);
  }

  @Post('whatsapp-call/inbound-accept')
  @HttpCode(HttpStatus.OK)
  @RawResponse()
  @ApiOperation({ summary: 'Accept an inbound Meta WhatsApp WebRTC SDP offer and return AI agent SDP answer' })
  async whatsappCallInboundAccept(
    @Req() req: RawBodyRequest<Request>,
    @Body() body: Record<string, any>
  ) {
    return this.bridgeService.handleWhatsAppCallInboundAccept(req.headers, req.rawBody, body);
  }

  @Post('whatsapp-call/terminate')
  @HttpCode(HttpStatus.OK)
  @RawResponse()
  @ApiOperation({ summary: 'Terminate an active native WhatsApp WebRTC AI call session and finalize transcript' })
  async whatsappCallTerminate(
    @Req() req: RawBodyRequest<Request>,
    @Body() body: Record<string, any>
  ) {
    return this.bridgeService.handleWhatsAppCallTerminate(req.headers, req.rawBody, body);
  }
}
