import { serve } from '@hono/node-server'
import app from './app.js'
import { startMailer } from './mail.js'

startMailer()

serve({
  fetch: app.fetch,
  port: Number(process.env.PORT ?? '3000'),
  hostname: '127.0.0.1'
}, (info) => {
  console.log(`Server is running on http://localhost:${info.port}`)
})
