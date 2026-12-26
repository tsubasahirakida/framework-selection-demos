import type { DatabaseSync } from 'node:sqlite'
import { transaction } from './db.ts'

export const statuses = ['open', 'answered', 'closed'] as const
export type Status = (typeof statuses)[number]
export const priorities = ['low', 'normal', 'high'] as const
export type Priority = (typeof priorities)[number]

export type Ticket = {
  id: number
  subject: string
  customerEmail: string
  status: Status
  priority: Priority
  createdAt: string
}

export type Message = {
  id: number
  ticketId: number
  author: 'customer' | 'staff'
  body: string
  createdAt: string
}

// DB の列名（snake_case）と、API のキー（camelCase）の対応はここで書く
type TicketRow = { id: number; subject: string; customer_email: string; status: Status; priority: Priority; created_at: string }

const toTicket = (row: TicketRow): Ticket => ({
  id: row.id,
  subject: row.subject,
  customerEmail: row.customer_email,
  status: row.status,
  priority: row.priority,
  createdAt: row.created_at,
})

export function findTicket(db: DatabaseSync, id: number) {
  const row = db.prepare('SELECT * FROM tickets WHERE id = ?').get(id) as TicketRow | undefined
  return row && toTicket(row)
}

export function listTickets(db: DatabaseSync, filter: { status?: Status; priority?: Priority }) {
  const rows = db
    .prepare(
      `SELECT * FROM tickets
       WHERE (:status IS NULL OR status = :status) AND (:priority IS NULL OR priority = :priority)
       ORDER BY created_at DESC, id DESC`,
    )
    .all({ status: filter.status ?? null, priority: filter.priority ?? null }) as TicketRow[]
  return rows.map(toTicket)
}

export function listMessages(db: DatabaseSync, ticketId: number) {
  return db
    .prepare(
      `SELECT id, ticket_id AS ticketId, author, body, created_at AS createdAt
       FROM messages WHERE ticket_id = ? ORDER BY created_at, id`,
    )
    .all(ticketId) as Message[]
}

function addMessage(db: DatabaseSync, ticketId: number, author: Message['author'], body: string): Message {
  const createdAt = new Date().toISOString()
  const { lastInsertRowid } = db
    .prepare('INSERT INTO messages (ticket_id, author, body, created_at) VALUES (?, ?, ?, ?)')
    .run(ticketId, author, body, createdAt)
  return { id: Number(lastInsertRowid), ticketId, author, body, createdAt }
}

export function createTicket(db: DatabaseSync, input: { subject: string; customerEmail: string; body: string }) {
  return transaction(db, () => {
    const { lastInsertRowid } = db
      .prepare('INSERT INTO tickets (subject, customer_email, created_at) VALUES (?, ?, ?)')
      .run(input.subject, input.customerEmail, new Date().toISOString())
    const id = Number(lastInsertRowid)
    addMessage(db, id, 'customer', input.body)
    return findTicket(db, id)!
  })
}

export function addStaffReply(db: DatabaseSync, ticketId: number, body: string) {
  return transaction(db, () => {
    db.prepare("UPDATE tickets SET status = 'answered' WHERE id = ?").run(ticketId)
    return addMessage(db, ticketId, 'staff', body)
  })
}

export function updateTicket(db: DatabaseSync, id: number, patch: { status?: Status; priority?: Priority }) {
  db.prepare('UPDATE tickets SET status = coalesce(?, status), priority = coalesce(?, priority) WHERE id = ?')
    .run(patch.status ?? null, patch.priority ?? null, id)
  return findTicket(db, id)!
}
