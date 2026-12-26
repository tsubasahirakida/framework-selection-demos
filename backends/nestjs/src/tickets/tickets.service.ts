import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { InjectQueue } from '@nestjs/bullmq';
import type { Queue } from 'bullmq';
import { and, asc, desc, eq, isNull, or } from 'drizzle-orm';
import type { Db } from '../db/database.js';
import { messages, tickets } from '../db/schema.js';
import {
  replyMailQueue,
  type ReplyMail,
} from '../reply-mail/reply-mail.queue.js';
import { UsersService } from '../users/users.service.js';
import type {
  CreateReplyDto,
  CreateTicketDto,
  ListTicketsQuery,
  UpdateTicketDto,
} from './tickets.dto.js';

@Injectable()
export class TicketsService {
  constructor(
    @InjectDrizzle() private readonly db: Db,
    private readonly usersService: UsersService,
    @InjectQueue(replyMailQueue) private readonly mailQueue: Queue<ReplyMail>,
  ) {}

  create({ subject, customerEmail, body }: CreateTicketDto) {
    return this.db.transaction((tx) => {
      const ticket = tx
        .insert(tickets)
        .values({ subject, customerEmail })
        .returning()
        .get();
      tx.insert(messages)
        .values({ ticketId: ticket.id, author: 'customer', body })
        .run();
      return ticket;
    });
  }

  list(userId: number, { status, priority }: ListTicketsQuery) {
    return this.db
      .select()
      .from(tickets)
      .where(
        and(
          // 見えるのは、自分の担当と未担当だけ
          or(isNull(tickets.assigneeId), eq(tickets.assigneeId, userId)),
          status ? eq(tickets.status, status) : undefined,
          priority ? eq(tickets.priority, priority) : undefined,
        ),
      )
      .orderBy(desc(tickets.createdAt), desc(tickets.id))
      .all();
  }

  findOneWithMessages(userId: number, id: number) {
    const ticket = this.findOne(userId, id);
    const thread = this.db
      .select()
      .from(messages)
      .where(eq(messages.ticketId, id))
      .orderBy(asc(messages.createdAt), asc(messages.id))
      .all();
    return { ...ticket, messages: thread };
  }

  async reply(userId: number, id: number, { body }: CreateReplyDto) {
    const ticket = this.findOne(userId, id);
    const message = this.db.transaction((tx) => {
      tx.update(tickets)
        .set({ status: 'answered' })
        .where(eq(tickets.id, id))
        .run();
      return tx
        .insert(messages)
        .values({ ticketId: id, author: 'staff', body })
        .returning()
        .get();
    });
    // ジョブは Redis に積む。DB の保存とは別の書き込みで、1つのトランザクションにはならない
    await this.mailQueue.add('reply', {
      to: ticket.customerEmail,
      subject: `Re: ${ticket.subject}`,
      text: body,
    });
    return message;
  }

  update(userId: number, id: number, dto: UpdateTicketDto) {
    const { status, priority, assigneeId } = dto;
    this.findOne(userId, id);
    if (!status && !priority && assigneeId === undefined) {
      const fields = ['status', 'priority', 'assigneeId'];
      throw new BadRequestException({ fields });
    }
    if (
      typeof assigneeId === 'number' &&
      !this.usersService.exists(assigneeId)
    ) {
      throw new BadRequestException({ fields: ['assigneeId'] });
    }
    return this.db
      .update(tickets)
      .set({ status, priority, assigneeId })
      .where(eq(tickets.id, id))
      .returning()
      .get();
  }

  private findOne(userId: number, id: number) {
    const ticket = this.db
      .select()
      .from(tickets)
      .where(eq(tickets.id, id))
      .get();
    // 他人の担当は、ないものとして扱う
    const visible =
      ticket && (ticket.assigneeId === null || ticket.assigneeId === userId);
    if (!visible) throw new NotFoundException();
    return ticket;
  }
}
