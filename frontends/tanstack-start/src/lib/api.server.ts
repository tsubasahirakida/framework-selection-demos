import { notFound } from '@tanstack/react-router'

// API を呼ぶのは画面のサーバだけ。400 は呼んだ側で項目ごとに表示し、404 は「見つかりません」、ほかは投げる
export async function send(method: string, path: string, body?: unknown) {
  const response = await fetch(`${process.env.API_URL}${path}`, {
    method,
    headers: body === undefined ? undefined : { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  if (response.status === 404) throw notFound()
  if (!response.ok && response.status !== 400) throw new Error(`API が ${response.status} を返しました`)
  return response
}

export async function get<T>(path: string) {
  return (await (await send('GET', path)).json()) as T
}

export async function invalidFields(response: Response) {
  return response.status === 400 ? ((await response.json()) as { fields: string[] }).fields : undefined
}
