// 使い方: node chapters/nextjs/account-switch.ts
// 同じタブで担当者が alice から bob に替わったとき、alice の件名と書きかけの返信が残らないかを確かめる
// cacheComponents を有効にした Next.js は、離れた画面を display: none で DOM に残すので、隠れた要素も調べる
import { execFileSync } from 'node:child_process'
import { cpSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { freePort, startServer, stopServer } from '../../contract/server.ts'
import type * as Playwright from '../../e2e/node_modules/@playwright/test/index.js'

// Playwright は、共通テストの依存を借りる
const { chromium } = createRequire(import.meta.url)('../../e2e/node_modules/@playwright/test') as typeof Playwright

const root = resolve(import.meta.dirname, '../..')
const temporary = mkdtempSync(join(tmpdir(), 'next-account-switch-'))
const running: Awaited<ReturnType<typeof startServer>>[] = []

try {
  // API は変更2の版。画面は、手元のコードを一時フォルダに写してビルドする
  execFileSync('git', ['archive', '--output', join(temporary, 'api.tar'), 'plain-2-login', 'backends/plain'], { cwd: root })
  execFileSync('tar', ['-xf', join(temporary, 'api.tar'), '-C', temporary])
  const listed = execFileSync('git', ['ls-files', '-co', '--exclude-standard', 'frontends/nextjs'], { cwd: root, encoding: 'utf8' })
  for (const file of listed.split('\n').filter(Boolean)) {
    mkdirSync(dirname(join(temporary, file)), { recursive: true })
    cpSync(join(root, file), join(temporary, file))
  }
  const apiDirectory = join(temporary, 'backends/plain')
  const appDirectory = join(temporary, 'frontends/nextjs')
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
  const env = { API_URL: apiUrl, PORT: String(port), NEXT_TELEMETRY_DISABLED: '1' }
  execFileSync('npm', ['run', 'build'], { cwd: appDirectory, env: { ...process.env, ...env }, stdio: 'ignore' })
  running.push(await startServer('npm run start', appDirectory, env))

  const json = { 'content-type': 'application/json' }
  const signedIn = await fetch(`${apiUrl}/login`, {
    method: 'POST',
    headers: json,
    body: JSON.stringify({ email: 'alice@example.com', password: 'alice-password' }),
  })
  const alice = (await signedIn.json()) as { id: number }
  const cookie = signedIn.headers.getSetCookie()[0].split(';')[0]
  const createTicket = async (subject: string) => {
    const response = await fetch(`${apiUrl}/tickets`, {
      method: 'POST',
      headers: json,
      body: JSON.stringify({ subject, customerEmail: 'c@example.com', body: 'b' }),
    })
    return (await response.json()) as { id: number }
  }

  // Playwright は back/forward cache を既定で切るので、有効にして起動する
  const browser = await chromium.launch({ channel: 'chromium', ignoreDefaultArgs: ['--disable-back-forward-cache'] })
  let leaked = false
  try {
    const routes = {
      logout: '(a) ログアウトのボタン',
      expiredSame: '(b) セッション切れ。同じ問い合わせを開いて /login へ',
      expiredOther: '(c) セッション切れ。別の画面を開いて /login へ',
      restored: '(d) (b) を FAQ の読み込みから始め、bob のログイン後に「戻る」',
    }
    for (const route of Object.keys(routes) as (keyof typeof routes)[]) {
      // alice だけに見える問い合わせと、二人に見える問い合わせを作る
      const secret = `alice の担当 ${route} ${Date.now()}`
      const own = await createTicket(secret)
      await fetch(`${apiUrl}/tickets/${own.id}`, {
        method: 'PATCH',
        headers: { ...json, cookie },
        body: JSON.stringify({ assigneeId: alice.id }),
      })
      const shared = `未担当 ${route} ${Date.now()}`
      await createTicket(shared)

      const context = await browser.newContext({ baseURL: `http://127.0.0.1:${port}` })
      const page = await context.newPage()
      const visible = { visible: true }
      const click = async (role: 'link' | 'button', name: string) => {
        await page.getByRole(role, { name, exact: true }).filter(visible).click()
      }
      const signIn = async (who: string) => {
        await page.getByLabel('メールアドレス').filter(visible).fill(`${who}@example.com`)
        await page.getByLabel('パスワード').filter(visible).fill(`${who}-password`)
        await click('button', 'ログイン')
        await page.waitForURL(/\/tickets$/)
      }
      const draft = page.getByRole('textbox', { name: '返信' }).filter(visible)
      const heading = (name: string) => page.getByRole('heading', { name }).filter(visible)

      await page.goto('/login')
      await page.waitForLoadState('networkidle')
      await page.evaluate(() => Object.assign(window, { sameDocument: true }))
      await signIn('alice')
      if (route === 'restored') {
        // no-store でないページから読み込むと、この文書は「戻る」で復元の対象になる
        await page.goto('/faqs')
        await page.waitForTimeout(2000)
        await click('link', '対応画面')
      }
      // alice の件名の画面を開いてから戻り、二人に見える問い合わせで返信を書きかける
      await click('link', secret)
      await heading(secret).waitFor()
      await click('link', '一覧へ戻る')
      await click('link', shared)
      await heading(shared).waitFor()
      await draft.fill('alice の書きかけ')

      if (route === 'logout') {
        await click('button', 'ログアウト')
      } else {
        await click('link', '一覧へ戻る')
        await page.getByRole('link', { name: shared }).filter(visible).waitFor()
        await context.clearCookies()
        await click('link', route === 'expiredOther' ? secret : shared)
      }
      await page.waitForURL(/\/login$/)
      await signIn('bob')
      await click('link', shared)
      await page.waitForTimeout(2000)
      // ログイン前に開いた「/login へ移る」応答が、ルータのキャッシュに残っていることがある
      const bounced = page.url().endsWith('/login')
      if (bounced) {
        await click('link', '対応画面')
        await page.waitForURL(/\/tickets$/)
        await click('link', shared)
      }
      await heading(shared).waitFor()
      await page.waitForTimeout(1000)

      const content = await page.content()
      const values = await page.evaluate(() => [...document.querySelectorAll('textarea')].map((area) => area.value))
      const shownValue = await draft.inputValue()
      const sameDocument = await page.evaluate(() => 'sameDocument' in window)
      leaked ||= content.includes(secret) || values.some((value) => value !== '')
      console.log(
        `${routes[route]}: ` +
          `alice の件名が DOM に${content.includes(secret) ? 'ある' : 'ない'} / ` +
          `bob の返信欄 ${JSON.stringify(shownValue)} / DOM 全体の入力欄 ${JSON.stringify(values)} / ` +
          `読み込み直し: ${sameDocument ? 'なし' : 'あり'} / bob が最初に開くと /login: ${bounced ? 'はい' : 'いいえ'}`,
      )
      if (route === 'restored') {
        // bob の画面を2つ戻ると、alice がいた文書に届く
        let restored = false
        for (let i = 0; i < 3; i++) {
          await page.goBack({ waitUntil: 'commit' })
          await page.waitForTimeout(2000)
          restored ||= (await page.content()).includes(secret)
        }
        leaked ||= restored
        console.log(`    「戻る」を3回: alice の件名が DOM に${restored ? 'ある' : 'ない'}`)
      }
      await context.close()
    }
  } finally {
    await browser.close()
  }
  process.exitCode = leaked ? 1 : 0
} finally {
  await Promise.all(running.map(stopServer))
  rmSync(temporary, { recursive: true, force: true })
}
