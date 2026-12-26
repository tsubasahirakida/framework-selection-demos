import type { DatabaseSync } from 'node:sqlite'

export const listFaqs = (db: DatabaseSync) => db.prepare('SELECT slug, title FROM faqs ORDER BY slug').all()

export const findFaq = (db: DatabaseSync, slug: string) =>
  db.prepare('SELECT slug, title, body FROM faqs WHERE slug = ?').get(slug)
