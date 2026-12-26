import 'server-only'
import { notFound } from 'next/navigation'

// API を呼ぶのは、Next.js のサーバだけ。400 は呼んだ側で項目ごとに表示し、ほかの失敗は投げる
export async function send(method: string, path: string, body?: unknown) {
  const response = await fetch(`${process.env.API_URL}${path}`, {
    method,
    headers: body === undefined ? undefined : { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  if (response.status === 404) notFound()
  if (!response.ok && response.status !== 400) throw new Error(`API が ${response.status} を返しました`)
  return response
}

export async function get<T>(path: string) {
  return (await (await send('GET', path)).json()) as T
}

export async function invalidFields(response: Response) {
  return response.status === 400 ? ((await response.json()) as { fields: string[] }).fields : undefined
}

// Server Action の引数は、型を書いても実行時には何でも届く。パスに使う前に確かめる
export function ticketPath(id: number) {
  if (!Number.isSafeInteger(id)) notFound()
  return `/tickets/${id}`
}
