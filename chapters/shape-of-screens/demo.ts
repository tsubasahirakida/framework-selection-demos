import { runInNewContext } from 'node:vm'
import { build, faq, handle } from './site.ts'

const origin = 'http://demo.invalid'
const methods = [
  { name: '(a) 空の HTML + スクリプト', path: `/spa/faqs/${faq.slug}` },
  { name: '(b) 前もって作る', path: `/static/faqs/${faq.slug}` },
  { name: '(c) リクエストのたびに作る', path: `/ssr/faqs/${faq.slug}` },
]

// ブラウザの代わり。HTML を取り、<script> があれば取って実行する
async function open(path: string) {
  let requests = 0
  const get = async (url: string) => {
    requests++
    return handle(new Request(new URL(url, origin)))
  }

  const html = await (await get(path)).text()
  const title = html.match(/<title>(.*?)<\/title>/)?.[1] ?? ''
  let shown = html.match(/<p id="content">(.*?)<\/p>/)?.[1] ?? ''

  const src = html.match(/<script [^>]*src="([^"]+)"/)?.[1]
  if (src) {
    const script = await (await get(src)).text()
    const content = { textContent: shown }
    const document = { title, querySelector: () => content }
    const location = new URL(path, origin)
    await runInNewContext(`(async () => {${script}})()`, { document, location, fetch: get })
    shown = content.textContent
  }
  return { html, title, shown, requests }
}

build()

const before = await Promise.all(methods.map(({ path }) => open(path)))
console.log('== 最初の HTML')
methods.forEach(({ name }, i) => {
  const { html, title, requests } = before[i]
  console.log(name)
  console.log(`  本文: ${html.includes(faq.body) ? 'あり' : 'なし'}  <title>: ${title}`)
  console.log(`  大きさ: ${Buffer.byteLength(html)} バイト  本文が出るまで: ${requests} リクエスト`)
})

faq.body = '設定画面の「パスワード」から変更します。'
const after = await Promise.all(methods.map(({ path }) => open(path)))
build()
const rebuilt = await Promise.all(methods.map(({ path }) => open(path)))

const fresh = (shown: string) => (shown === faq.body ? '新しい本文' : '古い本文')
console.log('== FAQ の本文を書き換えたあと、画面に出る本文')
methods.forEach(({ name }, i) => {
  console.log(`${name}: 直後は${fresh(after[i].shown)}、作り直すと${fresh(rebuilt[i].shown)}`)
})
