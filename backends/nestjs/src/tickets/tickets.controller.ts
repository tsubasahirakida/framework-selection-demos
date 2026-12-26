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
import { CurrentUser, Public } from '@nestjs/authentication';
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

  // 問い合わせの作成だけは、ログインなしで使える
  @Public()
  @Post()
  create(@Body() dto: CreateTicketDto) {
    return this.ticketsService.create(dto);
  }

  @Get()
  list(@CurrentUser('id') userId: number, @Query() query: ListTicketsQuery) {
    return this.ticketsService.list(userId, query);
  }

  @Get(':id')
  findOne(@CurrentUser('id') userId: number, @Param('id', idPipe) id: number) {
    return this.ticketsService.findOneWithMessages(userId, id);
  }

  @Post(':id/messages')
  reply(
    @CurrentUser('id') userId: number,
    @Param('id', idPipe) id: number,
    @Body() dto: CreateReplyDto,
  ) {
    return this.ticketsService.reply(userId, id, dto);
  }

  @Patch(':id')
  update(
    @CurrentUser('id') userId: number,
    @Param('id', idPipe) id: number,
    @Body() dto: UpdateTicketDto,
  ) {
    return this.ticketsService.update(userId, id, dto);
  }
}
