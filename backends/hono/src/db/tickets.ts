import { asc, desc, eq } from 'drizzle-orm'
import { db } from './index.js'
import { messages, tickets } from './schema.js'

export type Ticket = typeof tickets.$inferSelect

export const findTicket = (id: number) => db.select().from(tickets).where(eq(tickets.id, id)).get()

export const listTickets = (filter: { status?: Ticket['status'] }) =>
  db
    .select()
    .from(tickets)
    .where(filter.status ? eq(tickets.status, filter.status) : undefined)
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

export function addStaffReply(ticketId: number, body: string) {
  return db.transaction((tx) => {
    tx.update(tickets).set({ status: 'answered' }).where(eq(tickets.id, ticketId)).run()
    return tx.insert(messages).values({ ticketId, author: 'staff', body }).returning().get()
  })
}

// set() は、値が undefined の項目を更新しない
export const updateTicket = (id: number, patch: Partial<Ticket>) =>
  db.update(tickets).set(patch).where(eq(tickets.id, id)).returning().get()
