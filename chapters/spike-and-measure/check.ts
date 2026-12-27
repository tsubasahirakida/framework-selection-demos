// 測る前の確認。2つの実装が、同じ条件で同じ中身を返すかを比べる
import assert from 'node:assert/strict'
import { conditions, launch, names } from './setup.ts'

for (const [label, condition] of Object.entries(conditions)) {
  const results = []
  for (const name of names) {
    const server = await launch(name, condition)
    try {
      const response = await fetch(server.url, { headers: server.headers })
      const text = await response.text()
      assert.equal(response.status, condition.status, `${label} ${name}`)
      results.push({ body: JSON.parse(text) as unknown, bytes: Buffer.byteLength(text), headers: [...response.headers.keys()].length })
    } finally {
      await server.stop()
    }
  }
  const [plain, hono] = results
  // キーの順は問わず、値と並びを比べる
  assert.deepStrictEqual(hono?.body, plain?.body, label)
  assert.equal(hono?.bytes, plain?.bytes, `${label}: 本文のバイト数`)
  if (condition.login) {
    assert.ok(Array.isArray(plain?.body), `${label}: 一覧が配列ではありません`)
    assert.equal(plain.body.length, condition.visible, `${label}: 件数`)
  }
  const count = Array.isArray(plain?.body) ? `${plain.body.length} 件` : JSON.stringify(plain?.body)
  console.log(`${label}: 一致。${count}。本文 plain ${plain?.bytes} バイト、hono ${hono?.bytes} バイト。ヘッダーの数 ${plain?.headers} と ${hono?.headers}`)
}
