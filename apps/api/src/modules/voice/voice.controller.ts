import { Body, Controller, Post, Req } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Request } from 'express';
import {
  AuthenticatedUser,
  Public,
  SkipCsrf
} from '../../common/decorators/auth.decorators';
import { CreateVoiceTokenRequestDto } from './dto/voice.dto';
import { VoiceService } from './voice.service';

@ApiTags('Public Voice Widget')
@Controller('voice')
export class VoiceController {
  constructor(private readonly voiceService: VoiceService) {}

  @Public()
  @SkipCsrf()
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post('token')
  @ApiOperation({
    summary: 'Issue rate-limited LiveKit WebRTC token (180s guest cap) or sandbox mode payload'
  })
  async createToken(
    @Body() dto: CreateVoiceTokenRequestDto,
    @Req() req: Request
  ) {
    const user = (req as any).user as AuthenticatedUser | undefined;
    return this.voiceService.createWidgetOrTestToken(dto, {
      organizationId: user?.organizationId ?? undefined,
      isAuthenticatedTenant: Boolean(user?.id && user?.organizationId)
    });
  }
}
