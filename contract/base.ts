import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import {
  Client, asList, asObject, assertError, assertInvalid, createTicket, isoUtc, staff, uniqueEmail,
} from './client.ts'

export function baseTests() {
  describe('最初の版: FAQ', () => {
    test('一覧は slug と title だけを返す', async () => {
      const result = await new Client().get('/faqs')
      assert.equal(result.status, 200)
      const faqs = asList(result.body)
      for (const faq of faqs) assert.deepEqual(Object.keys(faq).sort(), ['slug', 'title'])
      const slugs = faqs.map((faq) => faq.slug)
      assert.ok(slugs.includes('password-reset') && slugs.includes('delete-account'))
    })

    test('1件は本文を返す', async () => {
      const result = await new Client().get('/faqs/password-reset')
      assert.equal(result.status, 200)
      const faq = asObject(result.body)
      assert.equal(faq.slug, 'password-reset')
      assert.ok(typeof faq.title === 'string' && typeof faq.body === 'string' && faq.body !== '')
    })

    test('ない slug は 404', async () => {
      assertError(await new Client().get('/faqs/no-such-faq'), 404, 'not_found')
    })

    test('ないパスは 404', async () => {
      assertError(await new Client().get('/no-such-path'), 404, 'not_found')
    })
  })

  describe('最初の版: 問い合わせを作る', () => {
    test('201 で、open の問い合わせが返る', async () => {
      const email = uniqueEmail()
      const ticket = await createTicket({ customerEmail: email })
      assert.ok(Number.isInteger(ticket.id))
      const body = asObject(ticket)
      assert.equal(body.subject, 'ログインできません')
      assert.equal(body.customerEmail, email)
      assert.equal(body.status, 'open')
      assert.match(body.createdAt as string, isoUtc)
    })

    const valid = { subject: '件名', customerEmail: 'a@example.com', body: '本文' }
    const cases: [string, unknown, string[]][] = [
      ['件名がない', { ...valid, subject: undefined }, ['subject']],
      ['件名が空白だけ', { ...valid, subject: '   ' }, ['subject']],
      ['件名が文字列でない', { ...valid, subject: 1 }, ['subject']],
      ['メールアドレスの形でない', { ...valid, customerEmail: 'not-an-email' }, ['customerEmail']],
      ['宛先が2つ並んでいる', { ...valid, customerEmail: 'a@example.com,b@example.com' }, ['customerEmail']],
      ['全部ない', {}, ['subject', 'customerEmail', 'body']],
    ]
    for (const [name, input, fields] of cases) {
      test(`400: ${name}`, async () => {
        assertInvalid(await new Client().post('/tickets', input), fields)
      })
    }

    test('400: JSON として読めない本文、配列の本文', async () => {
      for (const body of ['{', '[]']) {
        const result = await new Client().post('/tickets', body)
        assert.equal(result.status, 400)
        assert.equal(asObject(result.body).error, 'invalid')
      }
    })
  })

  describe('最初の版: 一覧と1件', () => {
    test('一覧は新しい順', async () => {
      const older = await createTicket()
      const newer = await createTicket()
      const ids = asList((await (await staff()).get('/tickets')).body).map((ticket) => ticket.id)
      assert.ok(ids.indexOf(newer.id) !== -1 && ids.indexOf(newer.id) < ids.indexOf(older.id))
    })

    test('status で絞れる。知らない status は 400', async () => {
      const client = await staff()
      const ticket = await createTicket()
      const idsOf = async (query: string) => asList((await client.get(`/tickets?${query}`)).body).map((t) => t.id)
      assert.ok((await idsOf('status=open')).includes(ticket.id))
      assert.ok(!(await idsOf('status=closed')).includes(ticket.id))
      assertInvalid(await client.get('/tickets?status=unknown'), ['status'])
    })

    test('1件は messages を持つ。最初のメッセージは客の本文', async () => {
      const ticket = await createTicket({ body: '最初の本文' })
      const result = await (await staff()).get(`/tickets/${ticket.id}`)
      assert.equal(result.status, 200)
      const [first, ...rest] = asList(asObject(result.body).messages)
      assert.equal(rest.length, 0)
      assert.equal(first.author, 'customer')
      assert.equal(first.body, '最初の本文')
      assert.equal(first.ticketId, ticket.id)
      assert.match(first.createdAt as string, isoUtc)
    })

    test('ない id は 404', async () => {
      const client = await staff()
      assertError(await client.get('/tickets/999999999'), 404, 'not_found')
      assertError(await client.get('/tickets/abc'), 404, 'not_found')
    })
  })

  describe('最初の版: 返信と状態の変更', () => {
    test('返信すると 201 で、status は answered になる', async () => {
      const client = await staff()
      const ticket = await createTicket()
      const reply = await client.post(`/tickets/${ticket.id}/messages`, { body: '返信です' })
      assert.equal(reply.status, 201)
      assert.equal(asObject(reply.body).author, 'staff')
      assert.equal(asObject(reply.body).ticketId, ticket.id)
      const after = asObject((await client.get(`/tickets/${ticket.id}`)).body)
      assert.equal(after.status, 'answered')
      assert.deepEqual(asList(after.messages).map((m) => m.author), ['customer', 'staff'])
    })

    test('返信の 400 と 404', async () => {
      const client = await staff()
      const ticket = await createTicket()
      assertInvalid(await client.post(`/tickets/${ticket.id}/messages`, { body: '' }), ['body'])
      assertError(await client.post('/tickets/999999999/messages', { body: 'x' }), 404, 'not_found')
    })

    test('PATCH で status を変えられる', async () => {
      const client = await staff()
      const ticket = await createTicket()
      const result = await client.patch(`/tickets/${ticket.id}`, { status: 'closed' })
      assert.equal(result.status, 200)
      assert.equal(asObject(result.body).status, 'closed')
    })

    test('PATCH の 400 と 404', async () => {
      const client = await staff()
      const ticket = await createTicket()
      assertInvalid(await client.patch(`/tickets/${ticket.id}`, { status: 'done' }), ['status'])
      const empty = await client.patch(`/tickets/${ticket.id}`, {})
      assert.equal(empty.status, 400)
      assert.ok((asObject(empty.body).fields as string[]).includes('status'))
      assertError(await client.patch('/tickets/999999999', { status: 'closed' }), 404, 'not_found')
    })
  })
}
