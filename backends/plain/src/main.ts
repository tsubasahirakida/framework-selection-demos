import { createServer } from 'node:http'
import { openDatabase } from './db.ts'
import { createHandler } from './routes.ts'

const port = Number(process.env.PORT ?? '3000')
const db = openDatabase(process.env.DATABASE_PATH ?? 'app.sqlite3')

createServer(createHandler(db)).listen(port, '127.0.0.1', () => {
  console.log(`http://127.0.0.1:${port}`)
})
