import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Param,
  Body,
  UseGuards
} from '@nestjs/common';
import { ApiTags, ApiOperation } from '@nestjs/swagger';
import { AdminCmsService } from '../services/admin-cms.service';
import { AdminAuthGuard } from '../guards/admin-auth.guard';
import { PermissionsGuard } from '../guards/permissions.guard';
import { RequirePermissions } from '../guards/permissions.decorator';
import { CreateBlogPostDto, CreateFaqDto } from '../dto/admin.dto';

@ApiTags('Admin - Content Management System')
@Controller('admin/cms')
@UseGuards(AdminAuthGuard, PermissionsGuard)
export class AdminCmsController {
  constructor(private readonly cmsService: AdminCmsService) {}

  @Get('pages')
  @RequirePermissions('cms.read')
  @ApiOperation({ summary: 'List all dynamic website landing pages' })
  async listPages() {
    return this.cmsService.listPages();
  }

  @Get('blog')
  @RequirePermissions('cms.read')
  @ApiOperation({ summary: 'List published and draft blog articles' })
  async listBlog() {
    return this.cmsService.listBlogPosts();
  }

  @Post('blog')
  @RequirePermissions('cms.publish')
  @ApiOperation({ summary: 'Draft or publish a new article' })
  async createBlogPost(@Body() body: CreateBlogPostDto) {
    return this.cmsService.createBlogPost(body);
  }

  @Patch('blog/:id')
  @RequirePermissions('cms.publish')
  @ApiOperation({ summary: 'Update a blog article or status' })
  async updateBlogPost(@Param('id') id: string, @Body() body: Partial<CreateBlogPostDto>) {
    return this.cmsService.updateBlogPost(id, body);
  }

  @Delete('blog/:id')
  @RequirePermissions('cms.publish')
  @ApiOperation({ summary: 'Delete a blog article' })
  async deleteBlogPost(@Param('id') id: string) {
    return this.cmsService.deleteBlogPost(id);
  }

  @Get('faqs')
  @RequirePermissions('cms.read')
  @ApiOperation({ summary: 'List FAQs' })
  async listFaqs() {
    return this.cmsService.listFaqs();
  }

  @Post('faqs')
  @RequirePermissions('cms.publish')
  @ApiOperation({ summary: 'Add a new FAQ entry' })
  async createFaq(@Body() body: CreateFaqDto) {
    return this.cmsService.createFaq(body);
  }

  @Patch('faqs/:id')
  @RequirePermissions('cms.publish')
  @ApiOperation({ summary: 'Update an FAQ entry' })
  async updateFaq(@Param('id') id: string, @Body() body: Partial<CreateFaqDto>) {
    return this.cmsService.updateFaq(id, body);
  }

  @Delete('faqs/:id')
  @RequirePermissions('cms.publish')
  @ApiOperation({ summary: 'Delete an FAQ entry' })
  async deleteFaq(@Param('id') id: string) {
    return this.cmsService.deleteFaq(id);
  }

  @Get('use-cases')
  @RequirePermissions('cms.read')
  @ApiOperation({ summary: 'List industry use cases and dialogue flows' })
  async listUseCases() {
    return this.cmsService.listUseCases();
  }

  @Patch('use-cases/:id')
  @RequirePermissions('cms.publish')
  @ApiOperation({ summary: 'Update or toggle an industry use case' })
  async updateUseCase(
    @Param('id') id: string,
    @Body() body: { title?: string; summary?: string; isActive?: boolean }
  ) {
    return this.cmsService.updateUseCase(id, body);
  }

  @Post('revalidate')
  @RequirePermissions('cms.publish')
  @ApiOperation({ summary: 'Purge platform caches and trigger instant website revalidation' })
  async revalidate() {
    return this.cmsService.revalidateWebsiteCache();
  }
}
