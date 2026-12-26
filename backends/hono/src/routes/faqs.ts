import { eq } from 'drizzle-orm'
import { Hono } from 'hono'
import { db } from '../db/index.js'
import { faqs } from '../db/schema.js'

export default new Hono()
  .get('/', (c) => c.json(db.select({ slug: faqs.slug, title: faqs.title }).from(faqs).all()))
  .get('/:slug', (c) => {
    const faq = db.select().from(faqs).where(eq(faqs.slug, c.req.param('slug'))).get()
    return faq ? c.json(faq) : c.notFound()
  })
