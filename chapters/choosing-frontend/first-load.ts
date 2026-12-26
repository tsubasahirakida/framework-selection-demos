// 使い方（リポジトリのルートで）: node chapters/choosing-frontend/first-load.ts <react-vite|nextjs|tanstack-start|astro>
// 今のコミット（HEAD）の画面と API を一時フォルダに取り出し、本番ビルドを起動して、
// 画面を最初に開いたときに Chromium が受け取る JavaScript の大きさを出す。
// 数え方は chapters/astro/js-size.ts と同じ（ファイルと、HTML に埋め込まれた実行される <script>。
// gzip は1つずつ手元で圧縮して足す）。キャッシュは空
import { execFileSync, type ChildProcess } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { freePort, startServer, stopServer } from '../../contract/server.ts'
import { frontends } from '../../scripts/backends.ts'
import type { BrowserContext } from '../../e2e/node_modules/@playwright/test/index.js'

// Playwright は e2e/ に入っているものを使う
const require = createRequire(new URL('../../e2e/package.json', import.meta.url))
const { chromium } = require('@playwright/test') as typeof import('../../e2e/node_modules/@playwright/test/index.js')

const name = process.argv[2]
const frontend = frontends[name]
if (!frontend) throw new Error(`使い方: node chapters/choosing-frontend/first-load.ts <${Object.keys(frontends).join('|')}>`)

const root = join(import.meta.dirname, '../..')
// Astro は FAQ の画面だけを持つ
const paths = name === 'astro' ? ['/faqs/password-reset'] : ['/faqs/password-reset', '/contact', '/tickets']

async function measure(context: BrowserContext, url: string) {
  const page = await context.newPage()
  const responses: import('../../e2e/node_modules/@playwright/test/index.js').Response[] = []
  page.on('response', (response) => responses.push(response))
  await page.goto(url)
  await page.waitForLoadState('networkidle')
  await page.waitForTimeout(500)
  if (new URL(page.url()).pathname !== new URL(url).pathname) throw new Error(`別の画面に移りました: ${page.url()}`)

  const files: Buffer[] = []
  const inline: Buffer[] = []
  for (const response of responses) {
    const type = response.headers()['content-type'] ?? ''
    if (/javascript/.test(type)) files.push(await response.body())
    if (response.url() !== url) continue
    const html = await response.text()
    // 実行される <script> の中身だけを数える（src つきと、JSON などのデータは除く）
    for (const [, attributes, code] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)) {
      const kind = /\btype="([^"]*)"/.exec(attributes)?.[1]
      if (/\bsrc=/.test(attributes) || (kind && !/^(module|text\/javascript)$/.test(kind))) continue
      inline.push(Buffer.from(code))
    }
  }
  const raw = (parts: Buffer[]) => parts.reduce((total, part) => total + part.length, 0)
  const gzip = (parts: Buffer[]) => parts.reduce((total, part) => total + gzipSync(part).length, 0)
  return {
    files: files.length,
    inline: inline.length,
    raw: raw([...files, ...inline]),
    gzip: gzip([...files, ...inline]),
    inlineRaw: raw(inline),
    inlineGzip: gzip(inline),
  }
}

const temporary = mkdtempSync(join(tmpdir(), 'first-load-'))
const running = new Set<ChildProcess>()
async function stopAll() {
  await Promise.all([...running].map(stopServer))
  rmSync(temporary, { recursive: true, force: true })
}
// サーバは別のプロセスグループで動くので、中断されたときにも止める
for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, () => stopAll().then(() => process.exit(1)))

try {
  const commit = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim()
  const archive = join(temporary, 'source.tar')
  execFileSync('git', ['archive', '--output', archive, commit, frontend.directory, 'backends/plain'], { cwd: root })
  execFileSync('tar', ['-xf', archive, '-C', temporary])
  const apiDirectory = join(temporary, 'backends/plain')
  const directory = join(temporary, frontend.directory)
  const install = ['ci', '--no-audit', '--no-fund']
  execFileSync('npm', [...install, '--omit=dev'], { cwd: apiDirectory, stdio: 'ignore' })
  execFileSync('npm', install, { cwd: directory, stdio: 'ignore' })

  const apiPort = await freePort()
  const apiUrl = `http://127.0.0.1:${apiPort}`
  running.add(await startServer('node src/main.ts', apiDirectory, {
    PORT: String(apiPort),
    DATABASE_PATH: join(temporary, 'app.sqlite3'),
    SMTP_PORT: String(await freePort()),
  }))
  // 一覧が空にならないように、2件を作る
  for (const subject of ['ログインできません', '請求書を再発行したい']) {
    const response = await fetch(`${apiUrl}/tickets`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ subject, customerEmail: 'customer@example.com', body: '確認をお願いします' }),
    })
    if (response.status !== 201) throw new Error(`問い合わせを作れません: ${response.status}`)
  }

  const port = await freePort()
  const env = { API_URL: apiUrl, PORT: String(port), ASTRO_TELEMETRY_DISABLED: '1', NEXT_TELEMETRY_DISABLED: '1' }
  execFileSync(frontend.build!, { cwd: directory, env: { ...process.env, ...env }, shell: true, stdio: 'ignore' })
  running.add(await startServer(frontend.start, directory, env))
  const base = `http://127.0.0.1:${port}`

  const browser = await chromium.launch()
  try {
    console.log(`コミット ${commit} / Chromium ${browser.version()}`)
    console.log('| 実装 | 画面 | ファイル | 埋め込み | 圧縮前（バイト） | gzip（バイト） | うち埋め込み（圧縮前） | うち埋め込みの gzip |')
    console.log('| --- | --- | --- | --- | --- | --- | --- | --- |')
    for (const path of paths) {
      // 画面ごとに新しいコンテキストを作るので、キャッシュは空
      const context = await browser.newContext()
      if (path === '/tickets') {
        // ログインは別のコンテキストで行い、Cookie だけを引き継ぐ
        const login = await browser.newContext()
        const page = await login.newPage()
        await page.goto(`${base}/login`)
        await page.waitForLoadState('networkidle')
        await page.getByLabel('メールアドレス').fill('alice@example.com')
        await page.getByLabel('パスワード').fill('alice-password')
        await page.getByRole('button', { name: 'ログイン', exact: true }).click()
        await page.waitForURL(`${base}/tickets`)
        await context.addCookies(await login.cookies())
        await login.close()
      }
      const size = await measure(context, base + path)
      console.log(`| ${name} | ${path} | ${size.files} | ${size.inline} | ${size.raw} | ${size.gzip} | ${size.inlineRaw} | ${size.inlineGzip} |`)
      await context.close()
    }
  } finally {
    await browser.close()
  }
} finally {
  await stopAll()
}
