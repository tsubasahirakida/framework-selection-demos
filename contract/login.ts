import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import {
  Client, asList, asObject, assertError, assertInvalid, baseUrl, createTicket, login, staffAccounts,
} from './client.ts'

// ブラウザが別のサイトのページから送るときに付けるヘッダー
const crossSite = { origin: 'https://evil.example', 'sec-fetch-site': 'cross-site' }

const userId = async (client: Client) => asObject((await client.get('/me')).body).id as number
const listIds = async (client: Client) => asList((await client.get('/tickets')).body).map((ticket) => ticket.id)

export function loginTests() {
  describe('変更2: ログイン', () => {
    test('ログインしていないと 401。問い合わせの作成と FAQ は使える', async () => {
      const ticket = await createTicket()
      const anonymous = new Client()
      assertError(await anonymous.get('/tickets'), 401, 'unauthorized')
      assertError(await anonymous.get(`/tickets/${ticket.id}`), 401, 'unauthorized')
      assertError(await anonymous.post(`/tickets/${ticket.id}/messages`, { body: 'x' }), 401, 'unauthorized')
      assertError(await anonymous.patch(`/tickets/${ticket.id}`, { status: 'closed' }), 401, 'unauthorized')
      assertError(await anonymous.get('/me'), 401, 'unauthorized')
      assert.equal((await anonymous.get('/faqs')).status, 200)
      const after = asObject((await (await login('alice')).get(`/tickets/${ticket.id}`)).body)
      assert.equal(after.status, 'open')
      assert.equal(asList(after.messages).length, 1)
    })

    test('ログインすると HttpOnly と SameSite=Lax の Cookie が返り、/me が使える', async () => {
      const client = new Client()
      const result = await client.post('/login', staffAccounts.alice)
      assert.equal(result.status, 200)
      assert.equal(asObject(result.body).email, staffAccounts.alice.email)
      const cookie = result.setCookie.join('\n').toLowerCase()
      for (const attribute of ['httponly', 'samesite=lax', 'path=/']) assert.ok(cookie.includes(attribute), attribute)
      const me = await client.get('/me')
      assert.equal(me.status, 200)
      assert.equal(asObject(me.body).email, staffAccounts.alice.email)
      assert.ok(!JSON.stringify(me.body).includes('password'))
    })

    test('パスワードが違う、いないメールは 401。項目がないと 400', async () => {
      const client = new Client()
      assertError(await client.post('/login', { ...staffAccounts.alice, password: 'wrong' }), 401, 'unauthorized')
      assertError(await client.post('/login', { email: 'no-one@example.com', password: 'x' }), 401, 'unauthorized')
      assertInvalid(await client.post('/login', {}), ['email', 'password'])
    })

    test('ログアウトすると、同じ Cookie はもう使えない', async () => {
      const client = await login('alice')
      const stolen = client.cookie
      assert.equal((await client.post('/logout')).status, 204)
      const replay = new Client()
      replay.cookie = stolen
      assertError(await replay.get('/me'), 401, 'unauthorized')
    })

    test('でたらめな Cookie は 401', async () => {
      const client = new Client()
      client.cookie = 'session=forged'
      assertError(await client.get('/tickets'), 401, 'unauthorized')
    })

    test('作るときに assigneeId を送っても無視する', async () => {
      const bob = await login('bob')
      const ticket = await createTicket({ assigneeId: await userId(bob) })
      assert.equal(asObject(ticket).assigneeId, null)
    })

    test('未担当は全員に見える。担当が付くと、ほかの担当者には 404', async () => {
      const alice = await login('alice')
      const bob = await login('bob')
      const ticket = await createTicket()
      assert.ok((await listIds(bob)).includes(ticket.id))

      const assigned = await alice.patch(`/tickets/${ticket.id}`, { assigneeId: await userId(alice) })
      assert.equal(assigned.status, 200)
      assert.ok((await listIds(alice)).includes(ticket.id))
      assert.ok(!(await listIds(bob)).includes(ticket.id))
      assertError(await bob.get(`/tickets/${ticket.id}`), 404, 'not_found')
      assertError(await bob.patch(`/tickets/${ticket.id}`, { status: 'closed' }), 404, 'not_found')
      assertError(await bob.post(`/tickets/${ticket.id}/messages`, { body: 'x' }), 404, 'not_found')

      const after = asObject((await alice.get(`/tickets/${ticket.id}`)).body)
      assert.equal(after.status, 'open')
      assert.equal(asList(after.messages).length, 1)
    })

    test('担当を渡す、外す。いない担当者は 400', async () => {
      const alice = await login('alice')
      const bob = await login('bob')
      const ticket = await createTicket()
      assertInvalid(await alice.patch(`/tickets/${ticket.id}`, { assigneeId: 999999999 }), ['assigneeId'])
      assert.equal((await alice.patch(`/tickets/${ticket.id}`, { assigneeId: await userId(bob) })).status, 200)
      assertError(await alice.get(`/tickets/${ticket.id}`), 404, 'not_found')
      assert.equal((await bob.patch(`/tickets/${ticket.id}`, { assigneeId: null })).status, 200)
      assert.equal((await alice.get(`/tickets/${ticket.id}`)).status, 200)
    })

    test('別オリジンからの状態変更は 403 で、何も変えない', async () => {
      const alice = await login('alice')
      const ticket = await createTicket()
      const path = `/tickets/${ticket.id}`
      const attempts = [crossSite, { origin: 'https://evil.example' }, { origin: 'null' },
        { origin: 'https://other.example', 'sec-fetch-site': 'same-site' }]
      for (const headers of attempts) {
        assertError(await alice.patch(path, { status: 'closed' }, headers), 403, 'forbidden')
      }
      assertError(await alice.post(`${path}/messages`, { body: 'x' }, crossSite), 403, 'forbidden')
      assertError(await alice.post('/logout', undefined, crossSite), 403, 'forbidden')
      assertError(await new Client().post('/login', staffAccounts.alice, crossSite), 403, 'forbidden')
      const after = asObject((await alice.get(path)).body)
      assert.equal(after.status, 'open')
      assert.equal(asList(after.messages).length, 1)
    })

    test('同じオリジンからの状態変更は通る', async () => {
      const alice = await login('alice')
      const ticket = await createTicket()
      const headers = { origin: new URL(baseUrl()).origin, 'sec-fetch-site': 'same-origin' }
      assert.equal((await alice.patch(`/tickets/${ticket.id}`, { status: 'closed' }, headers)).status, 200)
    })
  })
}
