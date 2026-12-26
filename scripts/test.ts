// 使い方: node scripts/test.ts <名前> <どの変更まで: 0〜3>
// サーバを空の DB で起動し、共通テストを当てて、止める
import { spawn } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { freePort, startServer, stopServer } from '../contract/server.ts'
import { backends } from './backends.ts'

const [name, change = '3'] = process.argv.slice(2)
const backend = backends[name]
if (!backend) throw new Error(`使い方: node scripts/test.ts <${Object.keys(backends).join('|')}> <0〜3>`)

const root = resolve(import.meta.dirname, '..')
// TARGET_ROOT は、別の場所に取り出したコードを試すときに使う
const cwd = join(process.env.TARGET_ROOT ?? root, backend.directory)
const directory = mkdtempSync(join(tmpdir(), 'demo-'))
const port = await freePort()
const smtpPort = await freePort()
const mail = { SMTP_HOST: '127.0.0.1', SMTP_PORT: String(smtpPort), MAIL_RETRY_MS: '200' }

const run = (file: string, env: Record<string, string>) =>
  new Promise<number>((done) => {
    const child = spawn(process.execPath, ['--test', '--test-reporter=spec', file], {
      cwd: root,
      env: { ...process.env, ...env },
      stdio: 'inherit',
    })
    child.on('exit', (code) => done(code ?? 1))
  })

let failed = 0
const server = await startServer(backend.start, cwd, {
  ...mail,
  PORT: String(port),
  DATABASE_PATH: join(directory, 'app.sqlite3'),
})
try {
  failed += await run('contract/contract.test.ts', { ...mail, CHANGE: change, BASE_URL: `http://127.0.0.1:${port}` })
} finally {
  await stopServer(server)
  rmSync(directory, { recursive: true, force: true })
}
if (Number(change) >= 3) {
  failed += await run('contract/restart.test.ts', { CHANGE: change, START_COMMAND: backend.start, SERVER_DIR: cwd })
}
process.exit(failed ? 1 : 0)
