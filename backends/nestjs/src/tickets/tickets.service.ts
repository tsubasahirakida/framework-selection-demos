import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, asc, desc, eq } from 'drizzle-orm';
import type { Db } from '../db/database.js';
import { messages, tickets } from '../db/schema.js';
import type {
  CreateReplyDto,
  CreateTicketDto,
  ListTicketsQuery,
  UpdateTicketDto,
} from './tickets.dto.js';

@Injectable()
export class TicketsService {
  constructor(@InjectDrizzle() private readonly db: Db) {}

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

  list({ status, priority }: ListTicketsQuery) {
    return this.db
      .select()
      .from(tickets)
      .where(
        and(
          status ? eq(tickets.status, status) : undefined,
          priority ? eq(tickets.priority, priority) : undefined,
        ),
      )
      .orderBy(desc(tickets.createdAt), desc(tickets.id))
      .all();
  }

  findOneWithMessages(id: number) {
    const ticket = this.findOne(id);
    const thread = this.db
      .select()
      .from(messages)
      .where(eq(messages.ticketId, id))
      .orderBy(asc(messages.createdAt), asc(messages.id))
      .all();
    return { ...ticket, messages: thread };
  }

  reply(id: number, { body }: CreateReplyDto) {
    this.findOne(id);
    return this.db.transaction((tx) => {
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
  }

  update(id: number, { status, priority }: UpdateTicketDto) {
    this.findOne(id);
    if (!status && !priority) {
      throw new BadRequestException({ fields: ['status', 'priority'] });
    }
    return this.db
      .update(tickets)
      .set({ status, priority })
      .where(eq(tickets.id, id))
      .returning()
      .get();
  }

  private findOne(id: number) {
    const ticket = this.db
      .select()
      .from(tickets)
      .where(eq(tickets.id, id))
      .get();
    if (!ticket) throw new NotFoundException();
    return ticket;
  }
}
