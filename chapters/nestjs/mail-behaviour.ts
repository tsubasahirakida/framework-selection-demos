// 使い方: node chapters/nestjs/mail-behaviour.ts <retries|killed>
// 先に backends/nestjs で npm ci と npm run build をして、Redis を起動しておく（backends/nestjs/README.md）
//   retries: 断り続ける宛先に、SMTP サーバが何回試されるかを数える
//   killed:  送信の途中でサーバを強制終了し、起動し直してから届くまでの時間を測る
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { createTicket, staff, uniqueEmail } from '../../contract/client.ts'
import { freePort, startServer, stopServer } from '../../contract/server.ts'
import { TestSmtpServer, waitFor } from '../../contract/smtp.ts'

const mode = process.argv[2]
if (mode !== 'retries' && mode !== 'killed') throw new Error('retries か killed を指定してください')

const root = process.env.TARGET_ROOT ?? resolve(import.meta.dirname, '../..')
const directory = mkdtempSync(join(tmpdir(), 'mail-'))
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
const start = () => startServer('node dist/main', join(root, 'backends/nestjs'), env)
let server = await start()

async function reply(email: string) {
  const client = await staff()
  const ticket = await createTicket({ customerEmail: email })
  await client.post(`/tickets/${ticket.id}/messages`, { body: 'hello' })
}

try {
  if (mode === 'retries') {
    const email = uniqueEmail('reject')
    await reply(email)
    await new Promise((done) => setTimeout(done, 40_000))
    console.log(`40秒の間に SMTP サーバが受けた試行: ${smtp.attemptsTo(email)} 回`)
  } else {
    // slow- の宛先は、SMTP サーバが返事を3秒待たせる。その間に止める
    const email = uniqueEmail('slow')
    await reply(email)
    await waitFor(() => smtp.attemptsTo(email) === 1, '送り始める')
    await stopServer(server)
    server = await start()
    const restarted = Date.now()
    await waitFor(() => smtp.deliveredTo(email).length === 1, '届く', 180_000)
    console.log(`起動し直してから届くまで: ${((Date.now() - restarted) / 1000).toFixed(1)} 秒`)
  }
} finally {
  await stopServer(server)
  await smtp.close()
  rmSync(directory, { recursive: true, force: true })
}
