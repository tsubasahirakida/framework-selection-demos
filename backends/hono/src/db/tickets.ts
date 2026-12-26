import { and, asc, desc, eq, isNull, or } from 'drizzle-orm'
import { db } from './index.js'
import { mailJobs, messages, tickets } from './schema.js'

export type Ticket = typeof tickets.$inferSelect

// 見えるのは、自分の担当と未担当だけ
const visibleTo = (userId: number) => or(isNull(tickets.assigneeId), eq(tickets.assigneeId, userId))

export const findVisibleTicket = (id: number, userId: number) =>
  db
    .select()
    .from(tickets)
    .where(and(eq(tickets.id, id), visibleTo(userId)))
    .get()

export const listTickets = (userId: number, filter: { status?: Ticket['status']; priority?: Ticket['priority'] }) =>
  db
    .select()
    .from(tickets)
    // and() は undefined の条件を飛ばす
    .where(
      and(
        visibleTo(userId),
        filter.status ? eq(tickets.status, filter.status) : undefined,
        filter.priority ? eq(tickets.priority, filter.priority) : undefined,
      ),
    )
    .orderBy(desc(tickets.createdAt), desc(tickets.id))
    .all()

export const listMessages = (ticketId: number) =>
  db
    .select()
    .from(messages)
    .where(eq(messages.ticketId, ticketId))
    .orderBy(asc(messages.createdAt), asc(messages.id))
    .all()

export function createTicket({ body, ...input }: { subject: string; customerEmail: string; body: string }) {
  return db.transaction((tx) => {
    const ticket = tx.insert(tickets).values(input).returning().get()
    tx.insert(messages).values({ ticketId: ticket.id, author: 'customer', body }).run()
    return ticket
  })
}

export function addStaffReply(ticket: Ticket, body: string) {
  return db.transaction((tx) => {
    tx.update(tickets).set({ status: 'answered' }).where(eq(tickets.id, ticket.id)).run()
    // 返信と同じトランザクションで積み、返信だけが残ることを防ぐ
    tx.insert(mailJobs).values({ recipient: ticket.customerEmail, subject: `Re: ${ticket.subject}`, body }).run()
    return tx.insert(messages).values({ ticketId: ticket.id, author: 'staff', body }).returning().get()
  })
}

// set() は、値が undefined の項目を更新しない
export const updateTicket = (id: number, patch: Partial<Ticket>) =>
  db.update(tickets).set(patch).where(eq(tickets.id, id)).returning().get()
