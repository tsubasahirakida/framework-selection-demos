// 再起動しても残りのメールを送るか。サーバの起動と停止をこのテストが行う
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { createTicket, staff, uniqueEmail } from './client.ts'
import { freePort, startServer, stopServer } from './server.ts'
import { TestSmtpServer, waitFor } from './smtp.ts'

test('変更3: 送れていないメールは、再起動のあとに送る', async () => {
  const command = process.env.START_COMMAND
  const cwd = process.env.SERVER_DIR
  assert.ok(command && cwd, 'START_COMMAND と SERVER_DIR を指定してください')
  const directory = mkdtempSync(join(tmpdir(), 'contract-'))
  const port = await freePort()
  const smtpPort = await freePort()
  const env = {
    PORT: String(port),
    DATABASE_PATH: join(directory, 'app.sqlite3'),
    SMTP_HOST: '127.0.0.1',
    SMTP_PORT: String(smtpPort),
    MAIL_RETRY_MS: '2000',
  }
  process.env.BASE_URL = `http://127.0.0.1:${port}`
  const smtp = new TestSmtpServer()
  smtp.rejectAll = true
  await smtp.listen(smtpPort)
  let server = await startServer(command, cwd, env)
  try {
    const email = uniqueEmail()
    const client = await staff()
    const ticket = await createTicket({ customerEmail: email })
    assert.equal((await client.post(`/tickets/${ticket.id}/messages`, { body: 'restart' })).status, 201)
    await waitFor(() => smtp.attemptsTo(email) === 1, '1回目が断られる')

    await stopServer(server)
    smtp.rejectAll = false
    assert.equal(smtp.deliveredTo(email).length, 0)
    server = await startServer(command, cwd, env)

    await waitFor(() => smtp.deliveredTo(email).length === 1, '再起動のあとに届く')
  } finally {
    await stopServer(server)
    await smtp.close()
    rmSync(directory, { recursive: true, force: true })
  }
})
