import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { after, before, describe, test } from 'node:test'
import { createTicket, staff, uniqueEmail } from './client.ts'
import { TestSmtpServer, waitFor } from './smtp.ts'

const retryMs = Number(process.env.MAIL_RETRY_MS ?? '200')
// 「これ以上は送らない」を確かめるために待つ時間
const quiet = () => new Promise((resolve) => setTimeout(resolve, Math.max(1000, retryMs * 5)))

export function mailTests() {
  describe('変更3: 返信のメール', () => {
    const smtp = new TestSmtpServer()
    before(() => smtp.listen(Number(process.env.SMTP_PORT ?? '2525')))
    after(() => smtp.close())

    async function replyTo(email: string) {
      const client = await staff()
      const ticket = await createTicket({ customerEmail: email })
      const token = `token-${randomUUID().slice(0, 8)}`
      const result = await client.post(`/tickets/${ticket.id}/messages`, { body: token })
      assert.equal(result.status, 201)
      return { token, ms: result.ms }
    }

    test('返信の本文が、客に届く', async () => {
      const email = uniqueEmail()
      const { token } = await replyTo(email)
      await waitFor(() => smtp.deliveredTo(email).length === 1, 'メールが届く')
      assert.ok(smtp.deliveredTo(email)[0].data.includes(token))
    })

    test('SMTP が遅くても、返信の応答は待たされない', async () => {
      const email = uniqueEmail('slow')
      const { ms } = await replyTo(email)
      assert.ok(ms < 1500, `応答まで ${Math.round(ms)}ms`)
      await waitFor(() => smtp.deliveredTo(email).length === 1, '遅い宛先にも届く')
    })

    test('2回断られても、3回目で届き、それ以上は送らない', async () => {
      const email = uniqueEmail('flaky')
      await replyTo(email)
      await waitFor(() => smtp.deliveredTo(email).length === 1, '3回目で届く')
      await quiet()
      assert.equal(smtp.attemptsTo(email), 3)
      assert.equal(smtp.deliveredTo(email).length, 1)
    })

    test('断られ続けたら、最初の1回と再送3回でやめる', async () => {
      const email = uniqueEmail('reject')
      await replyTo(email)
      await waitFor(() => smtp.attemptsTo(email) >= 4, '4回試す')
      await quiet()
      assert.equal(smtp.attemptsTo(email), 4)
    })
  })
}
