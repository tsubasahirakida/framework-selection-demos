import {
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  CreateReplyDto,
  CreateTicketDto,
  ListTicketsQuery,
  UpdateTicketDto,
} from './tickets.dto.js';
import { TicketsService } from './tickets.service.js';

// 数でない id は、400 ではなく 404 にする
const idPipe = new ParseIntPipe({
  exceptionFactory: () => new NotFoundException(),
});

@Controller('tickets')
export class TicketsController {
  constructor(private readonly ticketsService: TicketsService) {}

  @Post()
  create(@Body() dto: CreateTicketDto) {
    return this.ticketsService.create(dto);
  }

  @Get()
  list(@Query() query: ListTicketsQuery) {
    return this.ticketsService.list(query);
  }

  @Get(':id')
  findOne(@Param('id', idPipe) id: number) {
    return this.ticketsService.findOneWithMessages(id);
  }

  @Post(':id/messages')
  reply(@Param('id', idPipe) id: number, @Body() dto: CreateReplyDto) {
    return this.ticketsService.reply(id, dto);
  }

  @Patch(':id')
  update(@Param('id', idPipe) id: number, @Body() dto: UpdateTicketDto) {
    return this.ticketsService.update(id, dto);
  }
}
