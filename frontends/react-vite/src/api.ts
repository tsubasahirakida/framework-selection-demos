import { data, redirect } from 'react-router'

// API の型は手で書く。API の実装とはつながっていない
export type Faq = { slug: string; title: string; body: string }
export type Status = 'open' | 'answered' | 'closed'
export type Priority = 'low' | 'normal' | 'high'
export type Ticket = {
  id: number
  subject: string
  customerEmail: string
  status: Status
  priority: Priority
  assigneeId: number | null
  createdAt: string
}
export type Message = { id: number; ticketId: number; author: 'customer' | 'staff'; body: string; createdAt: string }
export type User = { id: number; email: string }
export type TicketDetail = Ticket & { messages: Message[] }

export const statusLabels: Record<Status, string> = { open: '未対応', answered: '回答済み', closed: '完了' }
export const priorityLabels: Record<Priority, string> = { low: '低', normal: '中', high: '高' }

// 400 は呼んだ側で項目ごとに表示する。ほかの失敗は投げて、ErrorBoundary に任せる
export async function send(method: string, path: string, body?: unknown) {
  const response = await fetch(`/api${path}`, {
    method,
    headers: body === undefined ? undefined : { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  // セッションがないときは、どの loader と action からでも /login へ移る
  if (response.status === 401 && path !== '/login') throw redirect('/login')
  if (!response.ok && response.status !== 400 && response.status !== 401) {
    throw data(null, { status: response.status })
  }
  return response
}

export async function get<T>(path: string) {
  const response = await send('GET', path)
  if (!response.ok) throw data(null, { status: response.status })
  return (await response.json()) as T
}

export async function invalidFields(response: Response) {
  return response.status === 400 ? ((await response.json()) as { fields: string[] }).fields : undefined
}
