import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Put,
  Query,
  Req,
  UseGuards
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { TenantAuthGuard, TenantContext } from '../auth/guards/tenant-auth.guard';
import { AgentToolsService } from './agent-tools.service';
import {
  CreateAgentApiToolDto,
  TestAgentApiToolDto,
  UpdateAgentApiToolDto
} from './dto/agent-tools.dto';

@ApiTags('Client Portal (/api/v1/app) — Live External Lookups')
@Controller('app/agent-tools')
@UseGuards(TenantAuthGuard)
export class AgentToolsController {
  constructor(private readonly agentToolsService: AgentToolsService) {}

  private orgId(req: Request): string {
    return ((req as any).tenant as TenantContext).organizationId;
  }

  @Get()
  @ApiOperation({ summary: 'List workspace live external lookup tools (secrets masked)' })
  async list(@Req() req: Request, @Query('agentId') agentId?: string) {
    return this.agentToolsService.listTools(this.orgId(req), agentId);
  }

  @Post()
  @ApiOperation({ summary: 'Create a Shopify, WooCommerce, or Custom REST live lookup tool' })
  async create(@Req() req: Request, @Body() dto: CreateAgentApiToolDto) {
    return this.agentToolsService.createTool(this.orgId(req), dto);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Update a tenant-owned live lookup tool' })
  async update(
    @Req() req: Request,
    @Param('id') id: string,
    @Body() dto: UpdateAgentApiToolDto
  ) {
    return this.agentToolsService.updateTool(this.orgId(req), id, dto);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete a tenant-owned live lookup tool' })
  async remove(@Req() req: Request, @Param('id') id: string) {
    return this.agentToolsService.deleteTool(this.orgId(req), id);
  }

  @Post(':id/test')
  @ApiOperation({ summary: 'Run a live test against a configured external lookup tool' })
  async test(
    @Req() req: Request,
    @Param('id') id: string,
    @Body() dto: TestAgentApiToolDto
  ) {
    return this.agentToolsService.testTool(this.orgId(req), id, dto);
  }
}

