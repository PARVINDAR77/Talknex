import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiQuery } from '@nestjs/swagger';
import { FaqService } from './faq.service';
import { Public } from '../../common/decorators/auth.decorators';

@ApiTags('Frequently Asked Questions')
@Public()
@Controller('faqs')
export class FaqController {
  constructor(private readonly faqService: FaqService) {}

  @Get()
  @ApiOperation({ summary: 'List all published FAQs' })
  @ApiQuery({ name: 'category', required: false, type: String })
  @ApiResponse({ status: 200, description: 'List of FAQs' })
  async getAll(@Query('category') category?: string) {
    return this.faqService.getAll(category);
  }
}
