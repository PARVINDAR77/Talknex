import { Body, Controller, Get, Post, Query, Req, Res } from '@nestjs/common';
import { ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Request, Response } from 'express';
import {
  AuthenticatedUser,
  Public,
  SkipCsrf
} from '../../common/decorators/auth.decorators';
import { CreateVoiceTokenRequestDto, ShowcaseChatRequestDto } from './dto/voice.dto';
import { VoiceService } from './voice.service';

@ApiTags('Public Voice Widget')
@Controller('voice')
export class VoiceController {
  constructor(private readonly voiceService: VoiceService) {}

  @Public()
  @Get('showcase-agents')
  @ApiOperation({
    summary: 'List all active public industry showcase voice agents with grounded KB topics and sample questions'
  })
  @ApiQuery({ name: 'industry', required: false })
  async listShowcaseAgents(@Query('industry') industry?: string) {
    return this.voiceService.listShowcaseAgents(industry);
  }

  @Public()
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  @Get('preview')
  @ApiOperation({
    summary: 'Stream a cached 2-second audio preview sample for an allowlisted TalkNex voice'
  })
  @ApiQuery({ name: 'voiceId', required: true })
  @ApiQuery({ name: 'language', required: false })
  async previewVoice(
    @Query('voiceId') voiceId: string,
    @Query('language') language: string | undefined,
    @Res() res: Response
  ) {
    const sample = await this.voiceService.getVoicePreviewAudio(voiceId, language);
    res.setHeader('Content-Type', sample.mimeType);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.setHeader('X-Voice-Preview-Cached', sample.cached ? '1' : '0');
    res.status(200).send(sample.buffer);
  }

  @Public()
  @SkipCsrf()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post('token')
  @ApiOperation({
    summary: 'Issue rate-limited LiveKit WebRTC token (180s guest cap, 600s tenant cap) and dispatch live AI voice agent'
  })
  async createToken(
    @Body() dto: CreateVoiceTokenRequestDto,
    @Req() req: Request
  ) {
    const user = (req as any).user as AuthenticatedUser | undefined;
    const rawIp =
      req.ip ||
      (typeof req.headers['x-forwarded-for'] === 'string'
        ? req.headers['x-forwarded-for'].split(',')[0].trim()
        : 'unknown');
    const maskedIp = rawIp.includes('.')
      ? `${rawIp.split('.').slice(0, 3).join('.')}.xxx`
      : rawIp.slice(0, 12);

    return this.voiceService.createWidgetOrTestToken(dto, {
      organizationId: user?.organizationId ?? undefined,
      userId: user?.id ?? undefined,
      callerLabel: user?.email || dto.callerName?.trim() || `Demo (${maskedIp})`,
      clientIp: rawIp,
      isAuthenticatedTenant: Boolean(user?.id && user?.organizationId)
    });
  }

  @Public()
  @SkipCsrf()
  @Throttle({ default: { limit: 25, ttl: 60000 } })
  @Post('showcase-chat')
  @ApiOperation({
    summary: 'Grounded RAG + active LLM conversational turn for any of the 15 showcase or workspace voice agents'
  })
  async showcaseChat(
    @Body() dto: ShowcaseChatRequestDto,
    @Req() req: Request
  ) {
    const user = (req as any).user as AuthenticatedUser | undefined;
    const rawIp =
      req.ip ||
      (typeof req.headers['x-forwarded-for'] === 'string'
        ? req.headers['x-forwarded-for'].split(',')[0].trim()
        : 'unknown');
    const maskedIp = rawIp.includes('.')
      ? `${rawIp.split('.').slice(0, 3).join('.')}.xxx`
      : rawIp.slice(0, 12);

    return this.voiceService.showcaseChat(dto, {
      organizationId: user?.organizationId ?? undefined,
      userId: user?.id ?? undefined,
      callerLabel: user?.email || dto.callerName?.trim() || `Studio (${maskedIp})`
    });
  }
}
