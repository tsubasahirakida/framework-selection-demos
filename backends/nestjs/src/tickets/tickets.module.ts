import { Module } from '@nestjs/common';
import { ReplyMailModule } from '../reply-mail/reply-mail.module.js';
import { UsersModule } from '../users/users.module.js';
import { TicketsController } from './tickets.controller.js';
import { TicketsService } from './tickets.service.js';

@Module({
  imports: [UsersModule, ReplyMailModule],
  controllers: [TicketsController],
  providers: [TicketsService],
})
export class TicketsModule {}
