import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'

export type Json = Record<string, unknown>
export type Result = { status: number; body: unknown; setCookie: string[]; ms: number }

export const baseUrl = () => {
  const url = process.env.BASE_URL
  assert.ok(url, 'BASE_URL を指定してください')
  return url.replace(/\/$/, '')
}

// どの変更まで入ったか（0 = 最初の版）
export const change = () => Number(process.env.CHANGE ?? '0')

export class Client {
  cookie = ''

  async send(method: string, path: string, body?: unknown, headers: Record<string, string> = {}): Promise<Result> {
    const started = performance.now()
    const response = await fetch(baseUrl() + path, {
      method,
      headers: {
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
        ...(this.cookie ? { cookie: this.cookie } : {}),
        ...headers,
      },
      body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
      redirect: 'manual',
      signal: AbortSignal.timeout(10_000),
    })
    const text = await response.text()
    const setCookie = response.headers.getSetCookie()
    for (const line of setCookie) this.cookie = line.split(';')[0]
    let parsed: unknown = text
    try {
      parsed = JSON.parse(text)
    } catch {}
    return { status: response.status, body: parsed, setCookie, ms: performance.now() - started }
  }

  get(path: string, headers?: Record<string, string>) {
    return this.send('GET', path, undefined, headers)
  }
  post(path: string, body?: unknown, headers?: Record<string, string>) {
    return this.send('POST', path, body, headers)
  }
  patch(path: string, body: unknown, headers?: Record<string, string>) {
    return this.send('PATCH', path, body, headers)
  }
}

export const staffAccounts = {
  alice: { email: 'alice@example.com', password: 'alice-password' },
  bob: { email: 'bob@example.com', password: 'bob-password' },
}

export async function login(name: keyof typeof staffAccounts) {
  const client = new Client()
  const result = await client.post('/login', staffAccounts[name])
  assert.equal(result.status, 200, `${name} がログインできること`)
  return client
}

// 変更2 より前はログインがないので、そのままのクライアントを返す
export async function staff() {
  return change() >= 2 ? login('alice') : new Client()
}

export function asObject(value: unknown): Json {
  assert.ok(value !== null && typeof value === 'object' && !Array.isArray(value), `オブジェクトのはず: ${JSON.stringify(value)}`)
  return value as Json
}

export function asList(value: unknown): Json[] {
  assert.ok(Array.isArray(value), `配列のはず: ${JSON.stringify(value)}`)
  return value.map(asObject)
}

export const uniqueEmail = (prefix = 'customer') => `${prefix}-${randomUUID().slice(0, 8)}@example.com`

export async function createTicket(overrides: Json = {}) {
  const input = { subject: 'ログインできません', customerEmail: uniqueEmail(), body: '昨日から入れません', ...overrides }
  const result = await new Client().post('/tickets', input)
  assert.equal(result.status, 201, JSON.stringify(result.body))
  const ticket = asObject(result.body)
  return { ...ticket, id: ticket.id as number }
}

export function assertInvalid(result: Result, fields: string[]) {
  assert.equal(result.status, 400, JSON.stringify(result.body))
  const body = asObject(result.body)
  assert.equal(body.error, 'invalid')
  assert.deepEqual([...(body.fields as string[])].sort(), [...fields].sort())
}

export function assertError(result: Result, status: number, error: string) {
  assert.equal(result.status, status, JSON.stringify(result.body))
  assert.deepEqual(result.body, { error })
}

export const isoUtc = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|\+00:00)$/
