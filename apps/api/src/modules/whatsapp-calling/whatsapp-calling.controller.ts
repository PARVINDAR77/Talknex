import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Post,
  Query,
  RawBodyRequest,
  Req,
  Res
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request, Response } from 'express';
import { Public, RawResponse, SkipCsrf } from '../../common/decorators/auth.decorators';
import { WhatsAppCallingService } from './whatsapp-calling.service';

@ApiTags('Meta WhatsApp Calling Webhooks')
@Controller('webhooks/whatsapp/calls')
export class WhatsAppCallingController {
  constructor(private readonly whatsAppService: WhatsAppCallingService) {}

  @Public()
  @SkipCsrf()
  @RawResponse()
  @Get()
  @ApiOperation({ summary: 'Verify Meta WhatsApp webhook subscription challenge' })
  async verifyWebhook(
    @Query('hub.mode') mode: string,
    @Query('hub.verify_token') verifyToken: string,
    @Query('hub.challenge') challenge: string,
    @Res() res: Response
  ) {
    const verifiedChallenge = await this.whatsAppService.verifyWebhookChallenge(
      mode,
      verifyToken,
      challenge
    );
    return res.status(HttpStatus.OK).type('text/plain').send(verifiedChallenge);
  }

  @Public()
  @SkipCsrf()
  @Post()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Receive signed Meta WhatsApp Business Calling webhook events' })
  async receiveWebhook(
    @Req() req: RawBodyRequest<Request>,
    @Headers('x-hub-signature-256') signature: string | undefined,
    @Body() payload: Record<string, any>
  ) {
    return this.whatsAppService.verifyAndProcessWebhook(
      req.rawBody,
      signature,
      payload
    );
  }
}
