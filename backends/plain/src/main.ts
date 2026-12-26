import { createServer } from 'node:http'
import { seedStaff } from './auth.ts'
import { openDatabase } from './db.ts'
import { createMailer } from './mail.ts'
import { createHandler } from './routes.ts'

const port = Number(process.env.PORT ?? '3000')
const db = openDatabase(process.env.DATABASE_PATH ?? 'app.sqlite3')
seedStaff(db)
const mailer = createMailer(db, {
  host: process.env.SMTP_HOST ?? '127.0.0.1',
  port: Number(process.env.SMTP_PORT ?? '2525'),
  from: process.env.MAIL_FROM ?? 'support@example.com',
  retryMs: Number(process.env.MAIL_RETRY_MS ?? '60000'),
})
mailer.start()

createServer(createHandler(db, mailer)).listen(port, '127.0.0.1', () => {
  console.log(`http://127.0.0.1:${port}`)
})
