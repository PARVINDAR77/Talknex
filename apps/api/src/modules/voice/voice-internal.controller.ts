import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public, SkipCsrf } from '../../common/decorators/auth.decorators';
import { InternalServiceGuard } from '../auth/guards/internal-service.guard';
import {
  BookAppointmentToolDto,
  CaptureQualifiedLeadToolDto,
  ScheduleCallbackToolDto,
  SendWhatsAppBrochureToolDto,
  TransferHumanToolDto,
  VoiceCallCompletedRequestDto,
  VoiceCallStartedRequestDto,
  WhatsAppTerminateMetaRequestDto
} from './dto/voice.dto';
import { VoiceService } from './voice.service';
import { AgentToolsService } from '../agent-tools/agent-tools.service';
import { ExecuteCustomToolInternalDto } from '../agent-tools/dto/agent-tools.dto';

@ApiTags('Internal Voice Engine Hooks')
@Controller('internal/voice')
@Public()
@SkipCsrf()
@UseGuards(InternalServiceGuard)
export class VoiceInternalController {
  constructor(
    private readonly voiceService: VoiceService,
    private readonly agentToolsService: AgentToolsService
  ) {}

  @Get('agent-config')
  @ApiOperation({ summary: 'Fetch runtime voice agent persona, prompts, and providers' })
  async getAgentConfig(
    @Query('organizationId') organizationId: string,
    @Query('agentId') agentId?: string
  ) {
    return this.voiceService.getInternalAgentConfig(organizationId, agentId);
  }

  @Get('runtime-providers')
  @ApiOperation({ summary: 'Fetch ordered non-exhausted AI providers with decrypted keys for Voice Engine' })
  async getRuntimeProviders() {
    return this.voiceService.getInternalRuntimeProviders();
  }

  @Post('calls/started')
  @ApiOperation({ summary: 'Mark LiveKit voice session as IN_PROGRESS' })
  async callStarted(@Body() dto: VoiceCallStartedRequestDto) {
    return this.voiceService.markCallStarted(dto);
  }

  @Post('calls/completed')
  @ApiOperation({ summary: 'Persist transcript turns and enqueue post-call qualification & billing' })
  async callCompleted(@Body() dto: VoiceCallCompletedRequestDto) {
    return this.voiceService.markCallCompleted(dto);
  }

  @Post('tools/book-appointment')
  @ApiOperation({ summary: 'Book appointment from live voice agent tool call' })
  async bookAppointment(@Body() dto: BookAppointmentToolDto) {
    return this.voiceService.bookAppointment(dto);
  }

  @Post('tools/capture-lead')
  @ApiOperation({ summary: 'Persist a phone-verified Sales/BDE inquiry and trigger sales team alert' })
  async captureLead(@Body() dto: CaptureQualifiedLeadToolDto) {
    return this.voiceService.captureQualifiedLead(dto);
  }

  @Post('tools/schedule-callback')
  @ApiOperation({ summary: 'Persist an IST callback request and schedule delayed outbound redial when applicable' })
  async scheduleCallback(@Body() dto: ScheduleCallbackToolDto) {
    return this.voiceService.scheduleCallback(dto);
  }

  @Post('tools/send-whatsapp-brochure')
  @ApiOperation({ summary: 'Send WhatsApp brochure template from live voice agent tool call' })
  async sendBrochure(@Body() dto: SendWhatsAppBrochureToolDto) {
    return this.voiceService.sendWhatsAppBrochure(dto);
  }

  @Post('tools/transfer-human')
  @ApiOperation({ summary: 'Execute dual-channel human handoff (PSTN SIP REFER vs WhatsApp WebRTC Inbox)' })
  async transferHuman(@Body() dto: TransferHumanToolDto) {
    return this.voiceService.transferHuman(dto);
  }

  @Post('whatsapp-call/terminate-meta')
  @ApiOperation({ summary: 'Forward signed Meta WhatsApp call termination signal to CONVOZA immediately' })
  async terminateWhatsAppMetaCall(@Body() dto: WhatsAppTerminateMetaRequestDto) {
    return this.voiceService.terminateWhatsAppMetaCall(dto);
  }

  @Get('agent-tools')
  @ApiOperation({ summary: 'List active dynamic external API tool schemas for a voice agent' })
  async getAgentTools(
    @Query('organizationId') organizationId: string,
    @Query('agentId') agentId?: string
  ) {
    const tools = await this.agentToolsService.getRuntimeToolDefinitionsForAgent(
      organizationId,
      agentId || null
    );
    return { tools };
  }

  @Post('tools/execute-custom')
  @ApiOperation({ summary: 'Execute a tenant-configured external API tool on behalf of a live voice caller' })
  async executeCustomTool(@Body() dto: ExecuteCustomToolInternalDto) {
    return this.agentToolsService.executeToolForCaller({
      organizationId: dto.organizationId,
      agentId: dto.agentId ?? null,
      toolName: dto.toolName,
      arguments: dto.arguments || {},
      callerPhone: dto.callerPhone || '',
      channel: dto.channel || 'WHATSAPP_VOICE'
    });
  }
}
