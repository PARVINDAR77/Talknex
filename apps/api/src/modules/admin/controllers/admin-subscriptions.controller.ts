import {
  Controller,
  Get,
  Post,
  Patch,
  Param,
  Query,
  Body,
  UseGuards
} from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { AdminSubscriptionsService } from '../services/admin-subscriptions.service';
import { AdminAuthGuard } from '../guards/admin-auth.guard';
import { PermissionsGuard } from '../guards/permissions.guard';
import { RequirePermissions } from '../guards/permissions.decorator';
import { AssignSubscriptionDto, UpdateSubscriptionDto } from '../dto/admin.dto';

@ApiTags('Admin - Subscriptions')
@Controller('admin/subscriptions')
@UseGuards(AdminAuthGuard, PermissionsGuard)
export class AdminSubscriptionsController {
  constructor(private readonly subsService: AdminSubscriptionsService) {}

  @Get()
  @RequirePermissions('billing.read')
  @ApiOperation({ summary: 'List live organization subscriptions with usage metrics' })
  async list(
    @Query('search') search?: string,
    @Query('status') status?: string,
    @Query('planSlug') planSlug?: string,
    @Query('page') page?: number,
    @Query('limit') limit?: number
  ) {
    return this.subsService.listSubscriptions({ search, status, planSlug, page, limit });
  }

  @Post()
  @RequirePermissions('billing.manage')
  @ApiOperation({ summary: 'Assign or update a pricing plan subscription for an organization' })
  async create(@Body() body: AssignSubscriptionDto) {
    return this.subsService.createOrAssignSubscription(body);
  }

  @Patch(':id')
  @RequirePermissions('billing.manage')
  @ApiOperation({ summary: 'Update subscription tier, billing cycle, renewal, or status' })
  async update(@Param('id') id: string, @Body() body: UpdateSubscriptionDto) {
    return this.subsService.updateSubscription(id, body);
  }
}
