// 使い方: node chapters/tanstack-start/account-switch.ts <tanstack-start|react-vite|nextjs>
// 同じタブで担当者が入れ替わったとき、前の人の一覧が一瞬でも表示されないかを確かめる
// ルータがメモリに持つ loader の結果は、Cache-Control では消えない
import { execFileSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { freePort, startServer, stopServer } from '../../contract/server.ts'
import type * as Playwright from '../../e2e/node_modules/@playwright/test/index.js'
import { frontends } from '../../scripts/backends.ts'

// Playwright は、共通テストの依存を借りる
const { chromium } = createRequire(import.meta.url)('../../e2e/node_modules/@playwright/test') as typeof Playwright

const name = process.argv[2]
const frontend = frontends[name]
if (!frontend) throw new Error(`使い方: node chapters/tanstack-start/account-switch.ts <${Object.keys(frontends).join('|')}>`)

const root = resolve(import.meta.dirname, '../..')
const temporary = mkdtempSync(join(tmpdir(), 'account-switch-'))
const running: Awaited<ReturnType<typeof startServer>>[] = []

try {
  // API は変更2の版。画面は、手元のコードを一時フォルダに写してビルドする（ほかの作業とビルドの出力を分ける）
  execFileSync('git', ['archive', '--output', join(temporary, 'api.tar'), 'plain-2-login', 'backends/plain'], { cwd: root })
  execFileSync('tar', ['-xf', join(temporary, 'api.tar'), '-C', temporary])
  const listed = execFileSync('git', ['ls-files', '-co', '--exclude-standard', frontend.directory], { cwd: root, encoding: 'utf8' })
  for (const file of listed.split('\n').filter(Boolean)) {
    mkdirSync(dirname(join(temporary, file)), { recursive: true })
    cpSync(join(root, file), join(temporary, file))
  }
  const apiDirectory = join(temporary, 'backends/plain')
  const appDirectory = join(temporary, frontend.directory)
  execFileSync('npm', ['ci', '--omit=dev', '--no-audit', '--no-fund'], { cwd: apiDirectory, stdio: 'ignore' })
  execFileSync('npm', ['ci', '--no-audit', '--no-fund'], { cwd: appDirectory, stdio: 'ignore' })

  const apiPort = await freePort()
  const apiUrl = `http://127.0.0.1:${apiPort}`
  running.push(await startServer('node src/main.ts', apiDirectory, {
    PORT: String(apiPort),
    DATABASE_PATH: join(temporary, 'app.sqlite3'),
    SMTP_PORT: String(await freePort()),
  }))
  const port = await freePort()
  const env = { API_URL: apiUrl, PORT: String(port), TZ: 'UTC' }
  if (frontend.build) execFileSync(frontend.build, { cwd: appDirectory, shell: true, env: { ...process.env, ...env }, stdio: 'ignore' })
  running.push(await startServer(frontend.start, appDirectory, env))

  // alice だけに見える問い合わせを作る
  const json = { 'content-type': 'application/json' }
  const post = (path: string, body: unknown, cookie = '') =>
    fetch(apiUrl + path, { method: path.startsWith('/tickets/') ? 'PATCH' : 'POST', headers: { ...json, cookie }, body: JSON.stringify(body) })
  const subject = `alice の問い合わせ ${Date.now()}`
  const ticket = (await (await post('/tickets', { subject, customerEmail: 'c@example.com', body: 'b' })).json()) as { id: number }
  const signedIn = await post('/login', { email: 'alice@example.com', password: 'alice-password' })
  const alice = (await signedIn.json()) as { id: number }
  await post(`/tickets/${ticket.id}`, { assigneeId: alice.id }, signedIn.headers.getSetCookie()[0].split(';')[0])

  const browser = await chromium.launch()
  try {
    const page = await browser.newPage({ baseURL: `http://127.0.0.1:${port}` })
    const signIn = async (who: string) => {
      await page.getByLabel('メールアドレス').filter({ visible: true }).fill(`${who}@example.com`)
      await page.getByLabel('パスワード').filter({ visible: true }).fill(`${who}-password`)
      await page.getByRole('button', { name: 'ログイン', exact: true }).click()
      await page.waitForURL(/\/tickets$/)
    }
    await page.goto('/login')
    await page.waitForLoadState('networkidle')
    await signIn('alice')
    await page.getByRole('cell', { name: subject }).waitFor()
    await page.getByRole('button', { name: 'ログアウト' }).click()
    await page.waitForURL(/\/login$/)
    await page.waitForLoadState('networkidle')

    // ここから、件名が画面に出たかを記録する。データの応答は遅らせる
    await page.evaluate((text) => {
      Object.assign(window, { seen: false, sameDocument: true })
      const check = () => {
        const shown = [...document.querySelectorAll('td')].some((cell) => cell.textContent === text && cell.checkVisibility())
        if (shown) Object.assign(window, { seen: true })
      }
      new MutationObserver(check).observe(document, { subtree: true, childList: true, characterData: true, attributes: true })
    }, subject)
    await page.route('**/*', async (route) => {
      if (['fetch', 'xhr', 'document'].includes(route.request().resourceType())) await new Promise((done) => setTimeout(done, 1500))
      await route.continue()
    })
    await signIn('bob')
    await page.waitForTimeout(5000)
    await page.getByRole('heading', { name: '問い合わせ一覧' }).filter({ visible: true }).waitFor()
    const result = await page.evaluate<{ seen: boolean; sameDocument: boolean }>(
      '({ seen: window.seen, sameDocument: window.sameDocument === true })',
    )
    console.log(`${name}: bob の画面に alice の件名が${result.seen ? '出た' : '出なかった'}（読み込み直し: ${result.sameDocument ? 'なし' : 'あり'}）`)
    process.exitCode = result.seen ? 1 : 0
  } finally {
    await browser.close()
  }
} finally {
  await Promise.all(running.map(stopServer))
  rmSync(temporary, { recursive: true, force: true })
}
