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

// 左が API のキー、text() の引数が DB の列名
export const tickets = sqliteTable('tickets', {
  id: integer('id').primaryKey(),
  subject: text('subject').notNull(),
  customerEmail: text('customer_email').notNull(),
  status: text('status', { enum: statuses }).notNull().default('open'),
  createdAt: createdAt(),
  priority: text('priority', { enum: priorities }).notNull().default('normal'),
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
