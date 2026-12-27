// 基準の実装か Hono を空の DB で起動し、測る条件の行と索引を DB に足す。実装のコードは変えない
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { freePort, startServer, stopServer } from '../../contract/server.ts'
import { backends } from '../../scripts/backends.ts'

export const names = ['plain', 'hono'] as const

export const rows = 10_000

export type Condition = {
  path: string
  login: boolean
  status: number
  // alice に見える行数。残りは bob の担当にする
  visible: number
  index?: string
}

const byCreated = 'CREATE INDEX spike_created ON tickets (created_at DESC, id DESC)'
const byAssignee = 'CREATE INDEX spike_assignee ON tickets (assignee_id)'

export const conditions = {
  // Cookie なしの GET /me。どちらの実装も DB を読まずに 401 を返す
  'nodb': { path: '/me', login: false, status: 401, visible: rows },
  'all': { path: '/tickets', login: true, status: 200, visible: rows },
  'all-index': { path: '/tickets', login: true, status: 200, visible: rows, index: byCreated },
  'few': { path: '/tickets', login: true, status: 200, visible: 100 },
  'few-index': { path: '/tickets', login: true, status: 200, visible: 100, index: byAssignee },
} satisfies Record<string, Condition>

export type ConditionName = keyof typeof conditions

function seed(db: DatabaseSync, { visible, index }: Condition) {
  const { id: bob } = db.prepare("SELECT id FROM users WHERE email = 'bob@example.com'").get() as { id: number }
  const insert = db.prepare(
    'INSERT INTO tickets (subject, customer_email, created_at, assignee_id) VALUES (?, ?, ?, ?)',
  )
  const start = Date.parse('2026-01-01T00:00:00Z')
  // 見える行が、表の全体に均等に散らばるようにする
  const step = rows / visible
  db.exec('BEGIN')
  for (let i = 0; i < rows; i++) {
    const createdAt = new Date(start + i * 60_000).toISOString()
    insert.run(`ログインできない ${i}`, `customer${i}@example.com`, createdAt, i % step === 0 ? null : bob)
  }
  db.exec('COMMIT')
  if (index) db.exec(index)
}

export async function launch(name: string, condition: Condition) {
  const backend = backends[name]
  if (!backend || !names.some((item) => item === name)) throw new Error(`実装は ${names.join(' か ')} です`)
  const directory = mkdtempSync(join(tmpdir(), 'spike-'))
  const databasePath = join(directory, 'app.sqlite3')
  const port = await freePort()
  const root = resolve(import.meta.dirname, '../..')
  const server = await startServer(backend.start, join(root, backend.directory), {
    PORT: String(port),
    DATABASE_PATH: databasePath,
    SMTP_PORT: String(await freePort()),
  })
  const stop = async () => {
    await stopServer(server)
    rmSync(directory, { recursive: true, force: true })
  }
  try {
    const db = new DatabaseSync(databasePath)
    seed(db, condition)
    db.close()
    const url = `http://127.0.0.1:${port}`
    const headers: Record<string, string> = {}
    if (condition.login) {
      const response = await fetch(`${url}/login`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email: 'alice@example.com', password: 'alice-password' }),
      })
      headers.cookie = response.headers.getSetCookie()[0]?.split(';')[0] ?? ''
    }
    return { url: url + condition.path, headers, databasePath, stop }
  } catch (error) {
    await stop()
    throw error
  }
}
