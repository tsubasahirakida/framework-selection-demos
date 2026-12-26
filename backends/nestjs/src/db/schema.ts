import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

export const statuses = ['open', 'answered', 'closed'] as const;
export const priorities = ['low', 'normal', 'high'] as const;

const createdAt = () =>
  text('created_at')
    .notNull()
    .$defaultFn(() => new Date().toISOString());

export const faqs = sqliteTable('faqs', {
  slug: text('slug').primaryKey(),
  title: text('title').notNull(),
  body: text('body').notNull(),
});

export const users = sqliteTable('users', {
  id: integer('id').primaryKey(),
  email: text('email').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
});

const at = (name: string) => integer(name, { mode: 'timestamp_ms' }).notNull();

// @nestjs/authentication の SessionRecord を置く表
export const sessions = sqliteTable('sessions', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull(),
  createdAt: at('created_at'),
  expiresAt: at('expires_at'),
  lastActiveAt: at('last_active_at'),
  mfa: text('mfa', { enum: ['pending', 'verified'] }),
  metadata: text('metadata', { mode: 'json' }).$type<Record<string, unknown>>(),
});

// 左が API のキー、text() の引数が DB の列名
export const tickets = sqliteTable('tickets', {
  id: integer('id').primaryKey(),
  subject: text('subject').notNull(),
  customerEmail: text('customer_email').notNull(),
  status: text('status', { enum: statuses }).notNull().default('open'),
  createdAt: createdAt(),
  priority: text('priority', { enum: priorities }).notNull().default('normal'),
  assigneeId: integer('assignee_id').references(() => users.id),
});

export const messages = sqliteTable('messages', {
  id: integer('id').primaryKey(),
  ticketId: integer('ticket_id')
    .notNull()
    .references(() => tickets.id),
  author: text('author', { enum: ['customer', 'staff'] }).notNull(),
  body: text('body').notNull(),
  createdAt: createdAt(),
});
