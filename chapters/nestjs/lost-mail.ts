// 使い方: node chapters/nestjs/lost-mail.ts <crash|redis-down>
// 返信は DB に残ったのに、起動し直してもメールが届かないことを確かめる。
// 先に backends/nestjs で npm ci と npm run build をして、Redis を起動しておく（backends/nestjs/README.md）
//   crash:      返信の保存と mailQueue.add() の間でプロセスを落とす。
//               BROKEN_ROOT に、add() の直前へ process.exit(1) を入れてビルドした写しの場所を指定する
//   redis-down: Redis につながらない状態で返信し（使われていないポートを指定する）、止めてから正しい設定で起動し直す
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { asList, asObject, createTicket, staff, uniqueEmail } from '../../contract/client.ts'
import { freePort, startServer, stopServer } from '../../contract/server.ts'
import { TestSmtpServer } from '../../contract/smtp.ts'

const mode = process.argv[2]
if (mode !== 'crash' && mode !== 'redis-down') throw new Error('crash か redis-down を指定してください')
const broken = process.env.BROKEN_ROOT
if (mode === 'crash' && !broken) throw new Error('BROKEN_ROOT を指定してください')

const root = resolve(import.meta.dirname, '../..')
const directory = mkdtempSync(join(tmpdir(), 'lost-'))
const port = await freePort()
const smtpPort = await freePort()
const env = {
  PORT: String(port),
  DATABASE_PATH: join(directory, 'app.sqlite3'),
  SMTP_HOST: '127.0.0.1',
  SMTP_PORT: String(smtpPort),
  MAIL_RETRY_MS: '200',
}
process.env.BASE_URL = `http://127.0.0.1:${port}`
process.env.CHANGE = '3'

const smtp = new TestSmtpServer()
await smtp.listen(smtpPort)
const start = (from: string, extra: Record<string, string> = {}) =>
  startServer('node dist/main', join(from, 'backends/nestjs'), { ...env, ...extra })
let server = await start(
  mode === 'crash' ? broken! : root,
  mode === 'redis-down' ? { REDIS_PORT: String(await freePort()) } : {},
)

try {
  const client = await staff()
  const email = uniqueEmail()
  const ticket = await createTicket({ customerEmail: email })
  try {
    const result = await client.post(`/tickets/${ticket.id}/messages`, { body: 'hello' })
    console.log(`返信の応答: ${result.status}`)
  } catch (error) {
    console.log(`返信の応答: なし（${(error as Error).name}）`)
  }
  await stopServer(server)
  server = await start(root)
  // 停滞したジョブが拾い直される時間（約62秒）より長く待つ
  await new Promise((done) => setTimeout(done, 90_000))
  const after = asObject((await (await staff()).get(`/tickets/${ticket.id}`)).body)
  console.log(`DB: status=${after.status}、メッセージ ${asList(after.messages).length} 件`)
  console.log(`起動し直して90秒の間に SMTP サーバが受けた試行: ${smtp.attemptsTo(email)} 回`)
} finally {
  await stopServer(server)
  await smtp.close()
  rmSync(directory, { recursive: true, force: true })
}
