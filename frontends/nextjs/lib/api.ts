import 'server-only'
import { notFound, redirect } from 'next/navigation'
import { cache } from 'react'
import { sessionHeader } from './session'
import type { User } from './types'

// API を呼ぶのは、Next.js のサーバだけ。400 は呼んだ側で項目ごとに表示し、ほかの失敗は投げる
async function request(method: string, path: string, headers: Record<string, string>, body?: unknown) {
  const response = await fetch(`${process.env.API_URL}${path}`, {
    method,
    headers: body === undefined ? headers : { ...headers, 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  // セッションがないときは、どのページと Server Action からでも /login へ移る
  if (response.status === 401 && path !== '/login') redirect('/login')
  if (response.status === 404) notFound()
  if (!response.ok && response.status !== 400 && response.status !== 401) {
    throw new Error(`API が ${response.status} を返しました`)
  }
  return response
}

// ログイン中の人として呼ぶ
export async function send(method: string, path: string, body?: unknown) {
  return request(method, path, await sessionHeader(), body)
}

// だれに返しても同じデータ。'use cache' の中では Cookie を読めないので、分けている
export async function getPublic<T>(path: string) {
  return (await (await request('GET', path, {})).json()) as T
}

export async function get<T>(path: string) {
  return (await (await send('GET', path)).json()) as T
}

// 1回のリクエストの中では、何度呼んでも API への問い合わせは1回
export const getMe = cache(() => get<User>('/me'))

export async function invalidFields(response: Response) {
  return response.status === 400 ? ((await response.json()) as { fields: string[] }).fields : undefined
}

// Server Action の引数は、型を書いても実行時には何でも届く。パスに使う前に確かめる
export function ticketPath(id: number) {
  if (!Number.isSafeInteger(id)) notFound()
  return `/tickets/${id}`
}
