import { expect, type APIRequestContext, type Page, type Request } from '@playwright/test'
import { randomUUID } from 'node:crypto'

export const change = Number(process.env.CHANGE ?? '0')
const apiUrl = () => process.env.API_URL!

export const accounts = {
  alice: { email: 'alice@example.com', password: 'alice-password' },
  bob: { email: 'bob@example.com', password: 'bob-password' },
}

export const unique = (label: string) => `${label} ${randomUUID().slice(0, 8)}`

export type Ticket = {
  id: number
  subject: string
  status: string
  createdAt: string
  priority?: string
  assigneeId?: number | null
  messages?: unknown[]
}

// 準備と確認は、画面を通さず API に直接送る
export async function apiAs(name: keyof typeof accounts = 'alice') {
  let cookie = ''
  const send = async (method: string, path: string, body?: unknown) => {
    const response = await fetch(apiUrl() + path, {
      method,
      headers: { 'content-type': 'application/json', cookie },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    expect(response.ok, `${method} ${path} -> ${response.status}`).toBe(true)
    cookie = response.headers.getSetCookie()[0]?.split(';')[0] ?? cookie
    return response.json()
  }
  const me = change >= 2 ? ((await send('POST', '/login', accounts[name])) as { id: number }) : undefined
  return {
    id: me?.id,
    list: () => send('GET', '/tickets') as Promise<Ticket[]>,
    ticket: (id: number) => send('GET', `/tickets/${id}`) as Promise<Ticket>,
    patch: (id: number, body: unknown) => send('PATCH', `/tickets/${id}`, body) as Promise<Ticket>,
  }
}

export async function createTicket(subject = unique('ログインできません'), body = '昨日から入れません') {
  const response = await fetch(`${apiUrl()}/tickets`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ subject, customerEmail: 'customer@example.com', body }),
  })
  expect(response.status).toBe(201)
  return (await response.json()) as Ticket
}

export async function apiFaq(slug: string) {
  return (await (await fetch(`${apiUrl()}/faqs/${slug}`)).json()) as { slug: string; title: string; body: string }
}

// このあとブラウザが受け取る応答の本文を集める
// どの応答もサーバから受け取らせるため、ブラウザの HTTP キャッシュを使わせない（route を置くと使われなくなる）
export async function recordBodies(page: Page) {
  await page.route('**/*', (route) => route.continue())
  const received: Promise<string>[] = []
  page.on('response', (response) => received.push(response.text().catch(() => '')))
  return async () => {
    expect(received.length).toBeGreaterThan(0)
    return Promise.all(received)
  }
}

// 記録したリクエストを、送り元（Origin、Referer、Sec-Fetch-Site）だけ変えて送り直す
export async function replay(request: APIRequestContext, sent: Request, origin: string, site: string) {
  const headers = await sent.allHeaders()
  for (const name of Object.keys(headers)) {
    if (name.startsWith(':') || name === 'host' || name === 'content-length') delete headers[name]
  }
  await request.fetch(sent.url(), {
    method: sent.method(),
    headers: { ...headers, origin, referer: `${origin}/`, 'sec-fetch-site': site },
    data: sent.postDataBuffer() ?? undefined,
    maxRedirects: 0,
  })
}

// 画面のエラーを集める。ないページや未ログインでブラウザが出す、通信の失敗の表示は数えない
export function recordErrors(page: Page) {
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (message) => {
    if (message.type() === 'error' && !message.text().startsWith('Failed to load resource')) errors.push(message.text())
  })
  return errors
}

// サーバで作った HTML は、JavaScript が動き出す前に操作できてしまうので、通信が落ち着くまで待つ。
// 裏で先読みを続ける実装では落ち着かないので、2秒で打ち切る
export async function open(page: Page, path: string) {
  const response = await page.goto(path)
  await page.waitForLoadState('networkidle', { timeout: 2000 }).catch(() => {})
  return response
}

export async function login(page: Page, name: keyof typeof accounts = 'alice') {
  await open(page, '/login')
  await page.getByLabel('メールアドレス').fill(accounts[name].email)
  await page.getByLabel('パスワード').fill(accounts[name].password)
  await page.getByRole('button', { name: 'ログイン', exact: true }).click()
  await expect(page).toHaveURL(/\/tickets$/)
}

// 担当者の画面を開く。変更2からは、先にログインする
export async function openStaff(page: Page, path: string) {
  if (change >= 2) await login(page)
  await open(page, path)
}

export const row = (page: Page, subject: string) => page.getByRole('row').filter({ hasText: subject })
export const cell = (page: Page, subject: string, text: string) =>
  row(page, subject).getByRole('cell', { name: text, exact: true })
export const select = (page: Page, label: string) => page.getByRole('combobox', { name: label })

// 印を付けておき、残っていれば、ページは読み込み直されていない
export async function markPage(page: Page) {
  await page.evaluate(() => Object.assign(window, { notReloaded: true }))
}
export async function expectNotReloaded(page: Page) {
  expect(await page.evaluate(() => 'notReloaded' in window)).toBe(true)
}
