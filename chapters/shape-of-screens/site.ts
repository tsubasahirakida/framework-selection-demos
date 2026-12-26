import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

export type Faq = { slug: string; title: string; body: string }

// 本来は DB にある FAQ の1件。書き換えられるように、メモリに持つ
export const faq: Faq = {
  slug: 'reset-password',
  title: 'パスワードを忘れたとき',
  body: 'ログイン画面の「再設定」から、登録したメールアドレスを入力します。',
}

const distFile = join(import.meta.dirname, 'dist', `${faq.slug}.html`)

const escapeHtml = (text: string) =>
  text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')

const layout = (title: string, main: string) => `<!doctype html>
<html lang="ja">
<head><meta charset="utf-8"><title>${title}</title></head>
<body><main>${main}</main></body>
</html>
`

const faqPage = ({ title, body }: Faq) =>
  layout(escapeHtml(title), `<h1>${escapeHtml(title)}</h1><p id="content">${escapeHtml(body)}</p>`)

// (a) 中身のない HTML。本文はブラウザのスクリプトが取りに行く
const shell = layout('FAQ', '<p id="content">読み込み中</p><script type="module" src="/app.js"></script>')

const appJs = `const slug = location.pathname.split('/').pop()
const res = await fetch('/api/faqs/' + slug)
const faq = await res.json()
document.title = faq.title
document.querySelector('#content').textContent = faq.body
`

// (b) 前もって HTML をファイルに書き出す
export function build() {
  mkdirSync(join(import.meta.dirname, 'dist'), { recursive: true })
  writeFileSync(distFile, faqPage(faq))
}

const html = (body: string) =>
  new Response(body, { headers: { 'content-type': 'text/html; charset=utf-8' } })

export function handle(request: Request): Response {
  const { pathname } = new URL(request.url)
  if (pathname === `/spa/faqs/${faq.slug}`) return html(shell)
  if (pathname === `/static/faqs/${faq.slug}`) return html(readFileSync(distFile, 'utf8'))
  // (c) リクエストのたびに HTML を作る
  if (pathname === `/ssr/faqs/${faq.slug}`) return html(faqPage(faq))
  if (pathname === '/app.js') {
    return new Response(appJs, { headers: { 'content-type': 'text/javascript' } })
  }
  if (pathname === `/api/faqs/${faq.slug}`) return Response.json(faq)
  return new Response('not found', { status: 404 })
}
