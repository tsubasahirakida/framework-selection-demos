import { notFound, redirect } from '@tanstack/react-router'
import { getCookie, setResponseHeader } from '@tanstack/react-start/server'

// API を呼ぶのは画面のサーバだけ。400 は呼んだ側で項目ごとに表示し、404 は「見つかりません」、ほかは投げる
export async function send(method: string, path: string, body?: unknown) {
  // ブラウザの Cookie は、自分で API に引き継ぐ
  const session = getCookie('session')
  const headers: Record<string, string> = {}
  if (session) {
    headers.cookie = `session=${session}`
    // 人によって中身が違う応答は、保存させない。ルートの headers は Server Function の応答に付かない
    setResponseHeader('Cache-Control', 'private, no-store')
  }
  if (body !== undefined) headers['content-type'] = 'application/json'
  const response = await fetch(`${process.env.API_URL}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  // セッションがないときは、どの Server Function からでも /login へ移る
  if (response.status === 401 && path !== '/login') throw redirect({ to: '/login' })
  if (response.status === 404) throw notFound()
  if (!response.ok && response.status !== 400 && response.status !== 401) {
    throw new Error(`API が ${response.status} を返しました`)
  }
  return response
}

export async function get<T>(path: string) {
  const response = await send('GET', path)
  if (!response.ok) throw new Error(`API が ${response.status} を返しました`)
  return (await response.json()) as T
}

export async function invalidFields(response: Response) {
  return response.status === 400 ? ((await response.json()) as { fields: string[] }).fields : undefined
}
