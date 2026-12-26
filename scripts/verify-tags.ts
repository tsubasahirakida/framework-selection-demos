// 使い方: node scripts/verify-tags.ts <名前>
// タグごとにコードを取り出し、型検査と共通テストを同時に行う。最後に DB の引き継ぎを確かめる
import { exec, execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { promisify } from 'node:util'
import { freePort, startServer, stopServer } from '../contract/server.ts'
import { backends } from './backends.ts'

const name = process.argv[2]
const backend = backends[name]
if (!backend) throw new Error(`使い方: node scripts/verify-tags.ts <${Object.keys(backends).join('|')}>`)
const root = resolve(import.meta.dirname, '..')
const run = promisify(exec)
const temporary = mkdtempSync(join(tmpdir(), 'verify-'))
const stages = ['base', '1-priority', '2-login', `3-mail`].map((stage, change) => ({
  tag: `${name}-${stage}`,
  change,
  path: join(temporary, stage),
}))

let ok = true
try {
  for (const { tag, path } of stages) {
    execFileSync('git', ['worktree', 'add', '--detach', path, tag], { cwd: root, stdio: 'ignore' })
  }

  await Promise.all(stages.map(async ({ tag, change, path }) => {
    const cwd = join(path, backend.directory)
    try {
      await run(backend.install, { cwd })
      await run(backend.typecheck, { cwd })
      const { stdout } = await run(`node scripts/test.ts ${name} ${change}`, {
        cwd: root,
        env: { ...process.env, TARGET_ROOT: path },
      })
      // 再起動のテストは別の実行なので、合計する
      const total = (key: string) => [...stdout.matchAll(new RegExp(`ℹ ${key} (\\d+)`, 'g'))].reduce((sum, m) => sum + Number(m[1]), 0)
      console.log(`${tag}: 型検査 OK、共通テスト ${total('pass')} 件成功、${total('fail')} 件失敗`)
    } catch (error) {
      ok = false
      console.log(`${tag}: 失敗\n${(error as { stdout?: string }).stdout ?? error}`)
    }
  }))

  // 最初の版で作った行が、最後の版で normal と未担当になっているか
  const database = join(temporary, 'upgrade.sqlite3')
  const start = async (path: string) => {
    const port = await freePort()
    const env = { PORT: String(port), DATABASE_PATH: database, SMTP_PORT: String(await freePort()) }
    return { server: await startServer(backend.start, join(path, backend.directory), env), url: `http://127.0.0.1:${port}` }
  }
  const json = { 'content-type': 'application/json' }
  const old = await start(stages[0].path)
  const created = (await (await fetch(`${old.url}/tickets`, {
    method: 'POST',
    headers: json,
    body: JSON.stringify({ subject: 'old', customerEmail: 'old@example.com', body: 'old' }),
  })).json()) as { id: number }
  await stopServer(old.server)

  const latest = await start(stages[3].path)
  const login = await fetch(`${latest.url}/login`, {
    method: 'POST',
    headers: json,
    body: JSON.stringify({ email: 'alice@example.com', password: 'alice-password' }),
  })
  const cookie = login.headers.getSetCookie()[0].split(';')[0]
  const ticket = (await (await fetch(`${latest.url}/tickets/${created.id}`, { headers: { cookie } })).json()) as
    { priority: string; assigneeId: number | null }
  await stopServer(latest.server)
  const upgraded = ticket.priority === 'normal' && ticket.assigneeId === null
  ok &&= upgraded
  console.log(`DB の引き継ぎ: priority=${ticket.priority}、assigneeId=${ticket.assigneeId} ${upgraded ? 'OK' : '失敗'}`)
} finally {
  for (const { path } of stages) {
    try {
      execFileSync('git', ['worktree', 'remove', '--force', path], { cwd: root, stdio: 'ignore' })
    } catch {}
  }
  rmSync(temporary, { recursive: true, force: true })
}
process.exit(ok ? 0 : 1)
