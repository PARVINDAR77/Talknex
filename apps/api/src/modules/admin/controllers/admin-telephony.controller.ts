import {
  Controller,
  Get,
  Patch,
  Post,
  Delete,
  Param,
  Body,
  UseGuards
} from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { AdminTelephonyService } from '../services/admin-telephony.service';
import { AdminAuthGuard } from '../guards/admin-auth.guard';
import { PermissionsGuard } from '../guards/permissions.guard';
import { RequirePermissions } from '../guards/permissions.decorator';
import {
  CreateSipTrunkPoolDto,
  CreateTelephonyProviderDto,
  UpdateSipTrunkPoolDto,
  UpdateTelephonyProviderDto
} from '../dto/admin.dto';

@ApiTags('Admin - Telephony Providers & SIP Pools')
@Controller('admin/telephony-providers')
@UseGuards(AdminAuthGuard, PermissionsGuard)
export class AdminTelephonyController {
  constructor(private readonly telephonyService: AdminTelephonyService) {}

  @Get()
  @RequirePermissions('telephony.read')
  @ApiOperation({ summary: 'List telecom gateways, SIP trunks, channels, and numbers' })
  async list() {
    return this.telephonyService.listProviders();
  }

  @Post()
  @RequirePermissions('telephony.configure')
  @ApiOperation({ summary: 'Register a telecom carrier provider' })
  async create(@Body() body: CreateTelephonyProviderDto) {
    return this.telephonyService.createProvider(body);
  }

  @Get('sip-pools')
  @RequirePermissions('telephony.read')
  @ApiOperation({ summary: 'List LiveKit SIP trunk pools and live leased channel counts' })
  async listSipPools() {
    return this.telephonyService.listSipPools();
  }

  @Post('sip-pools')
  @RequirePermissions('telephony.configure')
  @ApiOperation({ summary: 'Create a SIP trunk pool (e.g., Tata Tele 30-Ch)' })
  async createSipPool(@Body() body: CreateSipTrunkPoolDto) {
    return this.telephonyService.createSipPool(body);
  }

  @Patch('sip-pools/:poolId')
  @RequirePermissions('telephony.configure')
  @ApiOperation({ summary: 'Update SIP trunk pool capacity, priority, or tenant assignment' })
  async updateSipPool(@Param('poolId') poolId: string, @Body() body: UpdateSipTrunkPoolDto) {
    return this.telephonyService.updateSipPool(poolId, body);
  }

  @Delete('sip-pools/:poolId')
  @RequirePermissions('telephony.configure')
  @ApiOperation({ summary: 'Delete a SIP trunk pool' })
  async deleteSipPool(@Param('poolId') poolId: string) {
    return this.telephonyService.deleteSipPool(poolId);
  }

  @Get(':id')
  @RequirePermissions('telephony.read')
  @ApiOperation({ summary: 'Get telephony provider configuration and active channels' })
  async getOne(@Param('id') id: string) {
    return this.telephonyService.getProviderById(id);
  }

  @Patch(':id')
  @RequirePermissions('telephony.configure')
  @ApiOperation({ summary: 'Update telephony concurrency limit, channels, or SIP endpoint' })
  async update(@Param('id') id: string, @Body() body: UpdateTelephonyProviderDto) {
    return this.telephonyService.updateProvider(id, body);
  }

  @Delete(':id')
  @RequirePermissions('telephony.configure')
  @ApiOperation({ summary: 'Delete telephony provider' })
  async remove(@Param('id') id: string) {
    return this.telephonyService.deleteProvider(id);
  }

  @Post(':id/test-sip')
  @RequirePermissions('telephony.test')
  @ApiOperation({ summary: 'Test SIP OPTIONS handshake' })
  async testSip(@Param('id') id: string) {
    return this.telephonyService.testSipHandshake(id);
  }
}
