// 使い方: node scripts/e2e.ts <名前> <どの変更まで: 0〜3> [faq]
// 同じ段階の基準の実装（API）と、フロントエンドの本番ビルドを起動し、ブラウザのテストを当てて、全部止める
import { execFileSync, spawn, type ChildProcess } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { freePort, startServer, stopServer } from '../contract/server.ts'
import { frontends, type Target } from './backends.ts'

const [name, change = '3', only = ''] = process.argv.slice(2)
// build は、API_URL と PORT を渡して、起動の前に1回実行する
const frontend = frontends[name] as Target | undefined
if (!frontend) throw new Error(`使い方: node scripts/e2e.ts <${Object.keys(frontends).join('|')}> <0〜3> [faq]`)

const root = resolve(import.meta.dirname, '..')
// TARGET_ROOT は、別の場所に取り出したコードを試すときに使う
const cwd = join(process.env.TARGET_ROOT ?? root, frontend.directory)
const temporary = mkdtempSync(join(tmpdir(), 'e2e-'))
// 画面の変更3は API を変えないので、API は変更2の版を使う
const apiTag = ['plain-base', 'plain-1-priority', 'plain-2-login', 'plain-2-login'][Number(change)]

const running = new Set<ChildProcess>()
async function stopAll() {
  await Promise.all([...running].map(stopServer))
  rmSync(temporary, { recursive: true, force: true })
}
// サーバは別のプロセスグループで動くので、中断されたときにも止める
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, () => stopAll().then(() => process.exit(1)))

const run = (command: string, args: string[], env: Record<string, string>, options: { cwd: string; shell?: boolean }) =>
  new Promise<number>((done) => {
    const child = spawn(command, args, { ...options, env: { ...process.env, ...env }, stdio: 'inherit' })
    child.on('exit', (code) => done(code ?? 1))
  })

let failed = 1
try {
  const archive = join(temporary, 'api.tar')
  execFileSync('git', ['archive', '--output', archive, apiTag, 'backends/plain'], { cwd: root })
  execFileSync('tar', ['-xf', archive, '-C', temporary])
  const apiDirectory = join(temporary, 'backends/plain')
  execFileSync('npm', ['ci', '--omit=dev', '--no-audit', '--no-fund'], { cwd: apiDirectory, stdio: 'ignore' })

  const apiPort = await freePort()
  const apiUrl = `http://127.0.0.1:${apiPort}`
  running.add(await startServer('node src/main.ts', apiDirectory, {
    PORT: String(apiPort),
    DATABASE_PATH: join(temporary, 'app.sqlite3'),
    SMTP_PORT: String(await freePort()),
  }))

  const port = await freePort()
  // TZ を UTC にして、サーバとブラウザ（日本時間）で時間帯が違う状態を作る
  const env = { API_URL: apiUrl, PORT: String(port), TZ: 'UTC' }
  if (frontend.build && (await run(frontend.build, [], env, { cwd, shell: true })) !== 0) {
    throw new Error(`ビルドに失敗しました: ${frontend.build}`)
  }
  running.add(await startServer(frontend.start, cwd, env))

  failed = await run(
    process.execPath,
    [join(root, 'e2e/node_modules/@playwright/test/cli.js'), 'test', '--config', 'e2e/playwright.config.ts'],
    { ...env, BASE_URL: `http://127.0.0.1:${port}`, CHANGE: change, ONLY: only, E2E_OUTPUT: join(temporary, 'results') },
    { cwd: root },
  )
} finally {
  await stopAll()
}
process.exit(failed ? 1 : 0)
