// 使い方: node chapters/nestjs/redis-down.ts
// 先に backends/nestjs で npm ci と npm run build をしておく。
// Redis につながらない状態を、使われていないポートを指定して作る（Redis のコンテナは触らない）
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { Client, asList, asObject, createTicket, staff } from '../../contract/client.ts'
import { freePort, startServer, stopServer } from '../../contract/server.ts'

const root = resolve(import.meta.dirname, '../..')
const directory = mkdtempSync(join(tmpdir(), 'redis-down-'))
const port = await freePort()
process.env.BASE_URL = `http://127.0.0.1:${port}`
process.env.CHANGE = '3'

const server = await startServer('node dist/main', join(root, 'backends/nestjs'), {
  PORT: String(port),
  DATABASE_PATH: join(directory, 'app.sqlite3'),
  REDIS_PORT: String(await freePort()),
})
try {
  console.log(`起動: 成功。GET /faqs は ${(await new Client().get('/faqs')).status}`)
  const client = await staff()
  const ticket = await createTicket()
  try {
    const result = await client.post(`/tickets/${ticket.id}/messages`, { body: 'hello' })
    console.log(`返信: ${result.status}（${Math.round(result.ms)}ms）`)
  } catch (error) {
    console.log(`返信: 応答なし（${(error as Error).name}。テストの待ち時間は10秒）`)
  }
  const after = asObject((await client.get(`/tickets/${ticket.id}`)).body)
  console.log(`DB: status=${after.status}、メッセージ ${asList(after.messages).length} 件`)
} finally {
  await stopServer(server)
  rmSync(directory, { recursive: true, force: true })
}
