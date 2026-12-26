import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core'

export const statuses = ['open', 'answered', 'closed'] as const

export const priorities = ['low', 'normal', 'high'] as const

const createdAt = () => text('created_at').notNull().$defaultFn(() => new Date().toISOString())

export const users = sqliteTable('users', {
  id: integer('id').primaryKey(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
})

export const sessions = sqliteTable('sessions', {
  tokenHash: text('token_hash').primaryKey(),
  userId: integer('user_id').notNull().references(() => users.id),
  expiresAt: integer('expires_at').notNull(),
})

export const faqs = sqliteTable('faqs', {
  slug: text('slug').primaryKey(),
  title: text('title').notNull(),
  body: text('body').notNull(),
})

// 左が API のキー、text() の引数が DB の列名
export const tickets = sqliteTable('tickets', {
  id: integer('id').primaryKey(),
  subject: text('subject').notNull(),
  customerEmail: text('customer_email').notNull(),
  status: text('status', { enum: statuses }).notNull().default('open'),
  priority: text('priority', { enum: priorities }).notNull().default('normal'),
  createdAt: createdAt(),
  assigneeId: integer('assignee_id').references(() => users.id),
})

export const messages = sqliteTable('messages', {
  id: integer('id').primaryKey(),
  ticketId: integer('ticket_id').notNull().references(() => tickets.id),
  author: text('author', { enum: ['customer', 'staff'] }).notNull(),
  body: text('body').notNull(),
  createdAt: createdAt(),
})

// 送るメール。送れたかどうかと、次に試す時刻を持つ
export const mailJobs = sqliteTable('mail_jobs', {
  id: integer('id').primaryKey(),
  recipient: text('recipient').notNull(),
  subject: text('subject').notNull(),
  body: text('body').notNull(),
  status: text('status', { enum: ['pending', 'sent', 'failed'] }).notNull().default('pending'),
  attempts: integer('attempts').notNull().default(0),
  nextAttemptAt: integer('next_attempt_at').notNull().$defaultFn(() => Date.now()),
})
