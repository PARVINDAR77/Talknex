import { Controller, Get, Query, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiQuery } from '@nestjs/swagger';
import { AdminAnalyticsService } from '../services/admin-analytics.service';
import { AdminAuthGuard } from '../guards/admin-auth.guard';
import { PermissionsGuard } from '../guards/permissions.guard';
import { RequirePermissions } from '../guards/permissions.decorator';

@ApiTags('Admin - Voice & Telephony Analytics')
@Controller('admin/analytics')
@UseGuards(AdminAuthGuard, PermissionsGuard)
export class AdminAnalyticsController {
  constructor(private readonly analyticsService: AdminAnalyticsService) {}

  @Get()
  @RequirePermissions('analytics.read')
  @ApiOperation({ summary: 'Get real-time aggregated voice pipeline latency, channels, languages, and economics' })
  @ApiQuery({ name: 'timeRange', required: false })
  async getAnalytics(@Query('timeRange') timeRange?: string) {
    return this.analyticsService.getAnalytics(timeRange || 'Last 30 Days');
  }

  @Get('usage-attribution')
  @RequirePermissions('analytics.read')
  @ApiOperation({ summary: 'Get live remaining AI provider limits and per-organization/user/agent usage breakdown' })
  @ApiQuery({ name: 'timeRange', required: false })
  async getUsageAttribution(@Query('timeRange') timeRange?: string) {
    return this.analyticsService.getUsageAttribution(timeRange || 'Last 30 Days');
  }
}
