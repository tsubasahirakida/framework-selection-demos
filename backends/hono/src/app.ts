import { Hono } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { HTTPException } from 'hono/http-exception'
import faqs from './routes/faqs.js'
import tickets from './routes/tickets.js'

const app = new Hono()

app.use(bodyLimit({ maxSize: 100_000, onError: (c) => c.json({ error: 'invalid', fields: [] }, 400) }))

app.route('/faqs', faqs)
app.route('/tickets', tickets)

app.notFound((c) => c.json({ error: 'not_found' }, 404))

app.onError((error, c) => {
  // JSON として読めない本文は、検証の前にここへ来る
  if (error instanceof HTTPException && error.status === 400) return c.json({ error: 'invalid', fields: [] }, 400)
  console.error(error)
  return c.json({ error: 'internal' }, 500)
})

export default app
