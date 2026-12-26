import { Controller, Get, Param } from '@nestjs/common';
import { Public } from '@nestjs/authentication';
import { FaqsService } from './faqs.service.js';

@Public()
@Controller('faqs')
export class FaqsController {
  constructor(private readonly faqsService: FaqsService) {}

  @Get()
  list() {
    return this.faqsService.list();
  }

  @Get(':slug')
  findOne(@Param('slug') slug: string) {
    return this.faqsService.findOne(slug);
  }
}
