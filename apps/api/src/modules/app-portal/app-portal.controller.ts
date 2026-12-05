import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  MessageEvent,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Req,
  Sse,
  UploadedFile,
  UseGuards,
  UseInterceptors
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import multer from 'multer';
import { Observable } from 'rxjs';
import { filter, map } from 'rxjs/operators';
import {
  AuthenticatedUser,
  CurrentUser,
  RawResponse
} from '../../common/decorators/auth.decorators';
import { TenantAuthGuard, TenantContext } from '../auth/guards/tenant-auth.guard';
import { KnowledgeService } from '../knowledge/knowledge.service';
import { CampaignsService } from '../campaigns/campaigns.service';
import { LeadsQualificationService } from '../leads-qualification/leads-qualification.service';
import { TelephonyService } from '../telephony/telephony.service';
import { WhatsAppCallingService } from '../whatsapp-calling/whatsapp-calling.service';
import { WebhooksService } from '../webhooks/webhooks.service';
import { VoiceService } from '../voice/voice.service';
import {
  CampaignStatus,
  LeadTemperature,
  VoiceChannel,
  WebhookDeliveryStatus
} from '@talknex/shared';
import { AppPortalService } from './app-portal.service';
import {
  CrawlKnowledgeUrlRequestDto,
  CreateAgentRequestDto,
  CreateCampaignRequestDto,
  CreateKnowledgeTextRequestDto,
  CreateWebhookEndpointRequestDto,
  ImportCampaignLeadsBodyDto,
  InviteTeamMemberDto,
  SimulateAgentCallDto,
  UpdateAgentRequestDto,
  UpdateCampaignRequestDto,
  UpdateOrgSettingsRequestDto,
  UpdateTeamMemberDto,
  UploadKnowledgeBodyDto,
  UpsertWhatsAppConfigRequestDto
} from './dto/app-portal.dto';

const memoryMulter15Mb = {
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 }
};

@ApiTags('Client Portal (/api/v1/app)')
@Controller('app')
@UseGuards(TenantAuthGuard)
export class AppPortalController {
  constructor(
    private readonly portalService: AppPortalService,
    private readonly knowledgeService: KnowledgeService,
    private readonly campaignsService: CampaignsService,
    private readonly leadsQualificationService: LeadsQualificationService,
    private readonly telephonyService: TelephonyService,
    private readonly whatsAppService: WhatsAppCallingService,
    private readonly webhooksService: WebhooksService,
    private readonly voiceService: VoiceService
  ) {}

  private orgId(req: Request): string {
    return ((req as any).tenant as TenantContext).organizationId;
  }

  // ==========================================
  // OVERVIEW
  // ==========================================

  @Get('overview')
  @ApiOperation({ summary: 'Client portal dashboard overview KPIs, urgent queue & recent calls' })
  async getOverview(@Req() req: Request) {
    return this.portalService.getOverview(this.orgId(req));
  }

  // ==========================================
  // AI VOICE AGENTS
  // ==========================================

  @Get('agents')
  @ApiOperation({ summary: 'List tenant AI voice agents' })
  async listAgents(@Req() req: Request) {
    return this.portalService.listAgents(this.orgId(req));
  }

  @Post('agents')
  @ApiOperation({ summary: 'Create AI voice agent for tenant workspace' })
  async createAgent(@Req() req: Request, @Body() dto: CreateAgentRequestDto) {
    return this.portalService.createAgent(this.orgId(req), dto);
  }

  @Patch('agents/:id')
  @ApiOperation({ summary: 'Update tenant AI voice agent' })
  async updateAgent(
    @Req() req: Request,
    @Param('id') id: string,
    @Body() dto: UpdateAgentRequestDto
  ) {
    return this.portalService.updateAgent(this.orgId(req), id, dto);
  }

  @Delete('agents/:id')
  @ApiOperation({ summary: 'Delete tenant AI voice agent' })
  async deleteAgent(@Req() req: Request, @Param('id') id: string) {
    return this.portalService.deleteAgent(this.orgId(req), id);
  }

  @Post('agents/:id/test-token')
  @ApiOperation({ summary: 'Issue WebRTC or sandbox test call token for a tenant AI voice agent' })
  async testAgentToken(@Req() req: Request, @Param('id') id: string) {
    return this.voiceService.createWidgetOrTestToken(
      { agentId: id, channel: VoiceChannel.WEB_WEBRTC },
      { organizationId: this.orgId(req), isAuthenticatedTenant: true }
    );
  }

  @Post('agents/:id/simulate-call')
  @ApiOperation({ summary: 'Run end-to-end sandbox test call writing real call log, lead, and double-entry debit' })
  async simulateAgentCall(
    @Req() req: Request,
    @Param('id') id: string,
    @Body() dto: SimulateAgentCallDto
  ) {
    return this.portalService.simulateSandboxCall(this.orgId(req), id, dto || {});
  }

  @Get('providers')
  @ApiOperation({ summary: 'List active STT, LLM, and TTS providers configured by Super Admin' })
  async listActiveProviders() {
    return this.portalService.listActiveProviders();
  }

  // ==========================================
  // KNOWLEDGE BASE (PDF / DOCX / TXT / URL / FAQ)
  // ==========================================

  @Get('knowledge')
  @ApiOperation({ summary: 'List tenant knowledge documents' })
  async listKnowledge(@Req() req: Request, @Query('agentId') agentId?: string) {
    return this.knowledgeService.listDocuments(this.orgId(req), agentId);
  }

  @Delete('knowledge/:id')
  @ApiOperation({ summary: 'Delete knowledge document and its chunks' })
  async deleteKnowledge(@Req() req: Request, @Param('id') id: string) {
    return this.knowledgeService.deleteDocument(this.orgId(req), id);
  }

  @Post('knowledge/upload')
  @UseInterceptors(FileInterceptor('file', memoryMulter15Mb))
  @ApiOperation({ summary: 'Upload PDF, DOCX, or TXT document for RAG indexing' })
  async uploadKnowledge(
    @Req() req: Request,
    @UploadedFile() file: Express.Multer.File,
    @Body() body: UploadKnowledgeBodyDto
  ) {
    return this.knowledgeService.ingestUploadedFile(this.orgId(req), file, {
      title: body?.title,
      agentId: body?.agentId
    });
  }

  @Post('knowledge/url')
  @ApiOperation({ summary: 'SSRF-safe crawl and index URL into tenant knowledge base' })
  async crawlKnowledgeUrl(
    @Req() req: Request,
    @Body() dto: CrawlKnowledgeUrlRequestDto
  ) {
    return this.knowledgeService.ingestUrl(this.orgId(req), dto);
  }

  @Post('knowledge/faq')
  @ApiOperation({ summary: 'Ingest FAQ pairs or plain text into tenant knowledge base' })
  async createKnowledgeFaq(
    @Req() req: Request,
    @Body() dto: CreateKnowledgeTextRequestDto
  ) {
    return this.knowledgeService.ingestTextOrFaq(this.orgId(req), {
      title: dto.title,
      agentId: dto.agentId,
      sourceType: dto.sourceType || 'FAQ',
      content: dto.content || '',
      faqPairs: dto.faqPairs
    });
  }

  // ==========================================
  // CAMPAIGNS & OMNI-DIALER
  // ==========================================

  @Get('campaigns')
  @ApiOperation({ summary: 'List tenant outbound campaigns' })
  async listCampaigns(
    @Req() req: Request,
    @Query('status') status?: CampaignStatus
  ) {
    return this.campaignsService.listCampaigns(this.orgId(req), status);
  }

  @Post('campaigns')
  @ApiOperation({ summary: 'Create outbound voice campaign' })
  async createCampaign(@Req() req: Request, @Body() dto: CreateCampaignRequestDto) {
    return this.campaignsService.createCampaign(this.orgId(req), dto as any);
  }

  @Patch('campaigns/:id')
  @ApiOperation({ summary: 'Update tenant campaign' })
  async updateCampaign(
    @Req() req: Request,
    @Param('id') id: string,
    @Body() dto: UpdateCampaignRequestDto
  ) {
    return this.campaignsService.updateCampaign(this.orgId(req), id, dto);
  }

  @Post('campaigns/:id/leads/import')
  @UseInterceptors(FileInterceptor('file', memoryMulter15Mb))
  @ApiOperation({ summary: 'Import campaign leads via CSV file or JSON array with DND scrubbing' })
  async importCampaignLeads(
    @Req() req: Request,
    @Param('id') id: string,
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body() body: ImportCampaignLeadsBodyDto
  ) {
    if (file?.buffer) {
      return this.campaignsService.importLeadsCsvBuffer(
        this.orgId(req),
        id,
        file.buffer
      );
    }
    if (body?.leads && body.leads.length > 0) {
      return this.campaignsService.importLeads(this.orgId(req), id, {
        leads: body.leads
      });
    }
    throw new BadRequestException('Provide a CSV file or non-empty leads array');
  }

  @Post('campaigns/:id/start')
  @ApiOperation({ summary: 'Start campaign dialing (enforces TRAI 09:00-21:00 IST & wallet check)' })
  async startCampaign(@Req() req: Request, @Param('id') id: string) {
    return this.campaignsService.startCampaign(this.orgId(req), id);
  }

  @Post('campaigns/:id/pause')
  @ApiOperation({ summary: 'Pause active campaign dialing' })
  async pauseCampaign(@Req() req: Request, @Param('id') id: string) {
    return this.campaignsService.pauseCampaign(this.orgId(req), id);
  }

  @Get('campaigns/:id/leads')
  @ApiOperation({ summary: 'List leads and dialing statuses inside a tenant campaign' })
  async listCampaignLeads(
    @Req() req: Request,
    @Param('id') id: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number
  ) {
    return this.portalService.listCampaignLeads(this.orgId(req), id, page, limit);
  }

  @Delete('campaigns/:id')
  @ApiOperation({ summary: 'Delete a non-running campaign' })
  async deleteCampaign(@Req() req: Request, @Param('id') id: string) {
    return this.portalService.deleteCampaign(this.orgId(req), id);
  }

  // ==========================================
  // QUALIFIED LEADS & CALL LOGS
  // ==========================================

  @Get('leads')
  @ApiOperation({ summary: 'List paginated qualified leads, AI-extracted fields, callbacks & transcripts' })
  async listLeads(
    @Req() req: Request,
    @Query('temperature') temperature?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
    @Query('search') search?: string
  ) {
    return this.leadsQualificationService.listQualifiedLeads(this.orgId(req), {
      temperature,
      page,
      limit,
      search
    });
  }

  @Post('leads/:id/sync-crm')
  @ApiOperation({ summary: 'Push qualified lead to active CRM webhooks' })
  async syncLeadToCrm(@Req() req: Request, @Param('id') id: string) {
    return this.leadsQualificationService.syncLeadToCrm(this.orgId(req), id);
  }

  @Get('calls')
  @ApiOperation({ summary: 'List paginated call logs, session summary, AI qualifications & transcripts' })
  async listCalls(
    @Req() req: Request,
    @Query('page') page?: number,
    @Query('limit') limit?: number,
    @Query('channel') channel?: VoiceChannel,
    @Query('search') search?: string,
    @Query('endedReason') endedReason?: string
  ) {
    return this.portalService.listCalls(this.orgId(req), {
      page,
      limit,
      channel,
      search,
      endedReason
    });
  }

  // ==========================================
  // LIVE INBOX (WHATSAPP WEBRTC TRANSFERS)
  // ==========================================

  @Get('inbox/transfers')
  @ApiOperation({ summary: 'List pending WhatsApp/WebRTC human transfer requests' })
  async listInboxTransfers(@Req() req: Request) {
    return this.telephonyService.getInboxTransfers(this.orgId(req));
  }

  @Sse('inbox/stream')
  @RawResponse()
  @ApiOperation({ summary: 'SSE stream for real-time WhatsApp WebRTC human transfer alerts' })
  streamInboxTransfers(@Req() req: Request): Observable<MessageEvent> {
    const organizationId = this.orgId(req);
    return this.telephonyService.getInboxStream().pipe(
      filter((alert) => alert.organizationId === organizationId),
      map((alert) => ({ data: alert }))
    );
  }

  @Post('inbox/transfers/:callId/accept')
  @ApiOperation({ summary: 'Accept WebRTC transfer and receive LiveKit advisor join token' })
  async acceptInboxTransfer(
    @Req() req: Request,
    @Param('callId') callId: string,
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.telephonyService.acceptInboxTransfer(
      this.orgId(req),
      callId,
      user.name,
      user.id
    );
  }

  // ==========================================
  // INTEGRATIONS (WHATSAPP & CRM WEBHOOKS)
  // ==========================================

  @Get('integrations/whatsapp')
  @ApiOperation({ summary: 'Get tenant WhatsApp Business Calling configuration' })
  async getWhatsAppConfig(@Req() req: Request) {
    return this.whatsAppService.getConfig(this.orgId(req));
  }

  @Put('integrations/whatsapp')
  @ApiOperation({ summary: 'Create or update tenant WhatsApp Business Calling configuration' })
  async upsertWhatsAppConfig(
    @Req() req: Request,
    @Body() dto: UpsertWhatsAppConfigRequestDto
  ) {
    return this.whatsAppService.upsertConfig(this.orgId(req), dto);
  }

  @Get('integrations/webhooks')
  @ApiOperation({ summary: 'List tenant CRM webhook endpoints' })
  async listWebhooks(@Req() req: Request) {
    return this.webhooksService.listEndpoints(this.orgId(req));
  }

  @Post('integrations/webhooks')
  @ApiOperation({ summary: 'Create SSRF-validated CRM webhook endpoint' })
  async createWebhook(
    @Req() req: Request,
    @Body() dto: CreateWebhookEndpointRequestDto
  ) {
    return this.webhooksService.createEndpoint(this.orgId(req), dto);
  }

  @Delete('integrations/webhooks/:id')
  @ApiOperation({ summary: 'Delete CRM webhook endpoint' })
  async deleteWebhook(@Req() req: Request, @Param('id') id: string) {
    return this.webhooksService.deleteEndpoint(this.orgId(req), id);
  }

  @Get('integrations/webhooks/deliveries')
  @ApiOperation({ summary: 'List CRM webhook deliveries and DLQ items' })
  async listWebhookDeliveries(
    @Req() req: Request,
    @Query('status') status?: WebhookDeliveryStatus,
    @Query('page') page?: number,
    @Query('limit') limit?: number
  ) {
    return this.webhooksService.listDeliveries(this.orgId(req), status, page, limit);
  }

  @Post('integrations/webhooks/deliveries/:deliveryId/retry')
  @ApiOperation({ summary: 'Manually retry a failed/DLQ webhook delivery' })
  async retryWebhookDelivery(
    @Req() req: Request,
    @Param('deliveryId') deliveryId: string
  ) {
    return this.webhooksService.retryDelivery(this.orgId(req), deliveryId);
  }

  // ==========================================
  // SETTINGS
  // ==========================================

  @Get('settings')
  @ApiOperation({ summary: 'Get workspace settings' })
  async getSettings(@Req() req: Request) {
    return this.portalService.getSettings(this.orgId(req));
  }

  @Patch('settings')
  @ApiOperation({ summary: 'Update workspace settings' })
  async updateSettings(
    @Req() req: Request,
    @Body() dto: UpdateOrgSettingsRequestDto,
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.portalService.updateSettings(this.orgId(req), dto, user?.id);
  }

  // ==========================================
  // TEAM MEMBERS
  // ==========================================

  @Get('team')
  @ApiOperation({ summary: 'List workspace team members and roles' })
  async listTeam(@Req() req: Request) {
    return this.portalService.listTeamMembers(this.orgId(req));
  }

  @Post('team')
  @ApiOperation({ summary: 'Add or invite a workspace team member' })
  async inviteTeamMember(
    @Req() req: Request,
    @Body() dto: InviteTeamMemberDto,
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.portalService.inviteTeamMember(this.orgId(req), user.id, dto);
  }

  @Patch('team/:memberId')
  @ApiOperation({ summary: 'Update team member role or active status' })
  async updateTeamMember(
    @Req() req: Request,
    @Param('memberId') memberId: string,
    @Body() dto: UpdateTeamMemberDto,
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.portalService.updateTeamMember(this.orgId(req), memberId, user.id, dto);
  }

  @Delete('team/:memberId')
  @ApiOperation({ summary: 'Remove a team member from workspace' })
  async removeTeamMember(
    @Req() req: Request,
    @Param('memberId') memberId: string,
    @CurrentUser() user: AuthenticatedUser
  ) {
    return this.portalService.removeTeamMember(this.orgId(req), memberId, user.id);
  }
}
