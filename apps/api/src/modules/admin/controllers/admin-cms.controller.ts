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
import {
  CreateBlogPostDto,
  UpdateBlogPostDto,
  CreateFaqDto,
  UpdateFaqDto,
  CreateUseCaseDto,
  UpdateUseCaseDto,
  CreateWebsitePageDto,
  UpdateWebsitePageDto,
  UpsertPageSectionDto,
  UpdatePageSectionDto,
  CreateNavigationItemDto,
  UpdateNavigationItemDto,
  CreateIntegrationDto,
  UpdateIntegrationDto
} from '../dto/admin.dto';

@ApiTags('Admin - Content Management System')
@Controller('admin/cms')
@UseGuards(AdminAuthGuard, PermissionsGuard)
export class AdminCmsController {
  constructor(private readonly cmsService: AdminCmsService) {}

  // ==========================================
  // WEBSITE PAGES & PAGE SECTIONS
  // ==========================================

  @Get('pages')
  @RequirePermissions('cms.read')
  @ApiOperation({ summary: 'List all dynamic website pages and sections' })
  async listPages() {
    return this.cmsService.listPages();
  }

  @Post('pages')
  @RequirePermissions('cms.publish')
  @ApiOperation({ summary: 'Create a dynamic website page' })
  async createPage(@Body() body: CreateWebsitePageDto) {
    return this.cmsService.createPage(body);
  }

  @Patch('pages/:id')
  @RequirePermissions('cms.publish')
  @ApiOperation({ summary: 'Update a website page metadata or status' })
  async updatePage(@Param('id') id: string, @Body() body: UpdateWebsitePageDto) {
    return this.cmsService.updatePage(id, body);
  }

  @Post('pages/:pageId/sections')
  @RequirePermissions('cms.publish')
  @ApiOperation({ summary: 'Create or add a section on a website page' })
  async createPageSection(@Param('pageId') pageId: string, @Body() body: UpsertPageSectionDto) {
    return this.cmsService.createPageSection(pageId, body);
  }

  @Patch('pages/:pageId/sections/:sectionId')
  @RequirePermissions('cms.publish')
  @ApiOperation({ summary: 'Update a page section heading, subheading, or JSON content' })
  async updatePageSection(
    @Param('pageId') pageId: string,
    @Param('sectionId') sectionId: string,
    @Body() body: UpdatePageSectionDto
  ) {
    return this.cmsService.updatePageSection(pageId, sectionId, body);
  }

  @Delete('pages/:pageId/sections/:sectionId')
  @RequirePermissions('cms.publish')
  @ApiOperation({ summary: 'Delete a page section' })
  async deletePageSection(@Param('pageId') pageId: string, @Param('sectionId') sectionId: string) {
    return this.cmsService.deletePageSection(pageId, sectionId);
  }

  // ==========================================
  // NAVIGATION MENUS
  // ==========================================

  @Get('navigation')
  @RequirePermissions('cms.read')
  @ApiOperation({ summary: 'List all header and footer navigation items' })
  async listNavigation() {
    return this.cmsService.listNavigation();
  }

  @Post('navigation')
  @RequirePermissions('cms.publish')
  @ApiOperation({ summary: 'Create a navigation link' })
  async createNavigationItem(@Body() body: CreateNavigationItemDto) {
    return this.cmsService.createNavigationItem(body);
  }

  @Patch('navigation/:id')
  @RequirePermissions('cms.publish')
  @ApiOperation({ summary: 'Update a navigation link' })
  async updateNavigationItem(@Param('id') id: string, @Body() body: UpdateNavigationItemDto) {
    return this.cmsService.updateNavigationItem(id, body);
  }

  @Delete('navigation/:id')
  @RequirePermissions('cms.publish')
  @ApiOperation({ summary: 'Delete a navigation link' })
  async deleteNavigationItem(@Param('id') id: string) {
    return this.cmsService.deleteNavigationItem(id);
  }

  // ==========================================
  // INTEGRATIONS CATALOG
  // ==========================================

  @Get('integrations')
  @RequirePermissions('cms.read')
  @ApiOperation({ summary: 'List all catalog integrations' })
  async listIntegrations() {
    return this.cmsService.listIntegrations();
  }

  @Post('integrations')
  @RequirePermissions('cms.publish')
  @ApiOperation({ summary: 'Create an integration catalog item' })
  async createIntegration(@Body() body: CreateIntegrationDto) {
    return this.cmsService.createIntegration(body);
  }

  @Patch('integrations/:id')
  @RequirePermissions('cms.publish')
  @ApiOperation({ summary: 'Update an integration catalog item' })
  async updateIntegration(@Param('id') id: string, @Body() body: UpdateIntegrationDto) {
    return this.cmsService.updateIntegration(id, body);
  }

  @Delete('integrations/:id')
  @RequirePermissions('cms.publish')
  @ApiOperation({ summary: 'Delete an integration catalog item' })
  async deleteIntegration(@Param('id') id: string) {
    return this.cmsService.deleteIntegration(id);
  }

  // ==========================================
  // BLOG ARTICLES
  // ==========================================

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
  async updateBlogPost(@Param('id') id: string, @Body() body: UpdateBlogPostDto) {
    return this.cmsService.updateBlogPost(id, body);
  }

  @Delete('blog/:id')
  @RequirePermissions('cms.publish')
  @ApiOperation({ summary: 'Delete a blog article' })
  async deleteBlogPost(@Param('id') id: string) {
    return this.cmsService.deleteBlogPost(id);
  }

  // ==========================================
  // FAQS
  // ==========================================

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
  async updateFaq(@Param('id') id: string, @Body() body: UpdateFaqDto) {
    return this.cmsService.updateFaq(id, body);
  }

  @Delete('faqs/:id')
  @RequirePermissions('cms.publish')
  @ApiOperation({ summary: 'Delete an FAQ entry' })
  async deleteFaq(@Param('id') id: string) {
    return this.cmsService.deleteFaq(id);
  }

  // ==========================================
  // INDUSTRY USE CASES
  // ==========================================

  @Get('use-cases')
  @RequirePermissions('cms.read')
  @ApiOperation({ summary: 'List industry use cases and dialogue flows' })
  async listUseCases() {
    return this.cmsService.listUseCases();
  }

  @Post('use-cases')
  @RequirePermissions('cms.publish')
  @ApiOperation({ summary: 'Create an industry use case' })
  async createUseCase(@Body() body: CreateUseCaseDto) {
    return this.cmsService.createUseCase(body);
  }

  @Patch('use-cases/:id')
  @RequirePermissions('cms.publish')
  @ApiOperation({ summary: 'Update or toggle an industry use case' })
  async updateUseCase(@Param('id') id: string, @Body() body: UpdateUseCaseDto) {
    return this.cmsService.updateUseCase(id, body);
  }

  @Delete('use-cases/:id')
  @RequirePermissions('cms.publish')
  @ApiOperation({ summary: 'Delete an industry use case' })
  async deleteUseCase(@Param('id') id: string) {
    return this.cmsService.deleteUseCase(id);
  }

  // ==========================================
  // CACHE REVALIDATION
  // ==========================================

  @Post('revalidate')
  @RequirePermissions('cms.publish')
  @ApiOperation({ summary: 'Purge platform caches and trigger instant website revalidation' })
  async revalidate() {
    return this.cmsService.revalidateWebsiteCache();
  }
}
