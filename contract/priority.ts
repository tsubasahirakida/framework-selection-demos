import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { asList, asObject, assertInvalid, createTicket, staff } from './client.ts'

export function priorityTests() {
  describe('変更1: 優先度', () => {
    test('新しい問い合わせは normal。作るときに priority を送っても無視する', async () => {
      assert.equal(asObject(await createTicket()).priority, 'normal')
      assert.equal(asObject(await createTicket({ priority: 'high' })).priority, 'normal')
    })

    test('PATCH で priority を変えられる。status は変わらない', async () => {
      const client = await staff()
      const ticket = await createTicket()
      const result = await client.patch(`/tickets/${ticket.id}`, { priority: 'high' })
      assert.equal(result.status, 200)
      const after = asObject((await client.get(`/tickets/${ticket.id}`)).body)
      assert.equal(after.priority, 'high')
      assert.equal(after.status, 'open')
    })

    test('一覧を priority で絞れる。status と組み合わせられる', async () => {
      const client = await staff()
      const high = await createTicket()
      const normal = await createTicket()
      await client.patch(`/tickets/${high.id}`, { priority: 'high' })
      const list = async (query: string) => asList((await client.get(`/tickets?${query}`)).body)
      const filtered = await list('priority=high')
      assert.ok(filtered.every((ticket) => ticket.priority === 'high'))
      assert.ok(filtered.some((ticket) => ticket.id === high.id))
      assert.ok(!filtered.some((ticket) => ticket.id === normal.id))
      assert.ok((await list('priority=high&status=open')).some((ticket) => ticket.id === high.id))
      assert.ok(!(await list('priority=high&status=closed')).some((ticket) => ticket.id === high.id))
    })

    test('知らない priority は 400 で、何も変えない', async () => {
      const client = await staff()
      const ticket = await createTicket()
      assertInvalid(await client.get('/tickets?priority=urgent'), ['priority'])
      assertInvalid(await client.patch(`/tickets/${ticket.id}`, { priority: 'urgent', status: 'closed' }), ['priority'])
      const after = asObject((await client.get(`/tickets/${ticket.id}`)).body)
      assert.equal(after.priority, 'normal')
      assert.equal(after.status, 'open')
    })
  })
}
