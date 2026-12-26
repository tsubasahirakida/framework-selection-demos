// 使い方: node chapters/astro/js-size.ts <起動済みの画面の URL>
// Chromium で開き、ブラウザが受け取った JavaScript（ファイルと、HTML に埋め込まれた <script>）の大きさを出す
// gzip の大きさは、1つずつ手元で圧縮して足した値。サーバの圧縮の設定には左右されない
import { createRequire } from 'node:module'
import { gzipSync } from 'node:zlib'

// Playwright は e2e/ に入っているものを使う
const require = createRequire(new URL('../../e2e/package.json', import.meta.url))
const { chromium } = require('@playwright/test') as typeof import('../../e2e/node_modules/@playwright/test/index.js')

const url = process.argv[2]
if (!url) throw new Error('使い方: node chapters/astro/js-size.ts <URL>')

const browser = await chromium.launch()
try {
  const page = await browser.newPage()
  const responses: import('../../e2e/node_modules/@playwright/test/index.js').Response[] = []
  page.on('response', (response) => responses.push(response))
  await page.goto(url)
  await page.waitForLoadState('networkidle')
  await page.waitForTimeout(500)

  const parts: { name: string; body: Buffer }[] = []
  for (const response of responses) {
    const type = response.headers()['content-type'] ?? ''
    if (/javascript/.test(type)) parts.push({ name: new URL(response.url()).pathname, body: await response.body() })
    if (response.url() !== url) continue
    const html = await response.text()
    // 実行される <script> の中身だけを数える（src つきと、JSON などのデータは除く）
    for (const [, attributes, code] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)) {
      const kind = /\btype="([^"]*)"/.exec(attributes)?.[1]
      if (/\bsrc=/.test(attributes) || (kind && !/^(module|text\/javascript)$/.test(kind))) continue
      parts.push({ name: '(HTML に埋め込み)', body: Buffer.from(code) })
    }
  }

  let raw = 0
  let gzip = 0
  for (const { name, body } of parts) {
    const size = gzipSync(body).length
    raw += body.length
    gzip += size
    console.log(`  ${name}  ${body.length}  gzip ${size}`)
  }
  console.log(`合計: ${parts.length} 個  ${raw} バイト  gzip ${gzip} バイト`)
} finally {
  await browser.close()
}
