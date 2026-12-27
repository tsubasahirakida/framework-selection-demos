// 基準実装の SQL を取り出し、行の JavaScript への取り出しと JSON 化、実行計画を測る。サーバは通さない
import { DatabaseSync } from 'node:sqlite'
import { conditions, launch } from './setup.ts'

// 基準の実装の一覧の SQL（status と priority を指定しないとき）
const sql = `SELECT * FROM tickets
  WHERE (assignee_id IS NULL OR assignee_id = :userId)
    AND (:status IS NULL OR status = :status) AND (:priority IS NULL OR priority = :priority)
  ORDER BY created_at DESC, id DESC`

for (const label of ['all', 'all-index', 'few', 'few-index'] as const) {
  const server = await launch('plain', conditions[label])
  try {
    const db = new DatabaseSync(server.databasePath)
    const { id } = db.prepare("SELECT id FROM users WHERE email = 'alice@example.com'").get() as { id: number }
    const parameters = { userId: id, status: null, priority: null }
    const plan = db.prepare(`EXPLAIN QUERY PLAN ${sql}`).all(parameters).map((row) => row.detail)
    const statement = db.prepare(sql)
    const query: number[] = []
    const json: number[] = []
    for (let i = 0; i < 35; i++) {
      const start = performance.now()
      const found = statement.all(parameters)
      const middle = performance.now()
      JSON.stringify(found)
      query.push(middle - start)
      json.push(performance.now() - middle)
    }
    // 最初の5回は捨てる
    const median = (times: number[]) => times.slice(5).sort((a, b) => a - b)[15]!.toFixed(2)
    const { bytes } = db.prepare('SELECT page_count * page_size AS bytes FROM pragma_page_count, pragma_page_size').get() as { bytes: number }
    console.log(`${label}: DB ${(bytes / 1_000_000).toFixed(1)} MB、SQL と行の取り出し ${median(query)} ms、JSON.stringify ${median(json)} ms`)
    for (const line of plan) console.log(`  ${line}`)
    db.close()
  } finally {
    await server.stop()
  }
}
