import type { Metadata } from 'next'
import Link from 'next/link'
import { get, getMe } from '@/lib/api'
import { priorityLabels, statusLabels, type Ticket } from '@/lib/types'
import { Filter } from './filter'

export const metadata: Metadata = { title: '問い合わせ一覧' }

export default async function TicketsPage({ searchParams }: PageProps<'/tickets'>) {
  // URL の絞り込みを、そのまま API に渡す
  const params = await searchParams
  const query = new URLSearchParams()
  for (const name of ['status', 'priority']) {
    const value = params[name]
    if (typeof value === 'string' && value) query.set(name, value)
  }
  const [me, tickets] = await Promise.all([getMe(), get<Ticket[]>(`/tickets?${query}`)])

  return (
    <>
      <h1>問い合わせ一覧</h1>
      <Filter name="status" label="状態" options={statusLabels} />
      <Filter name="priority" label="優先度" options={priorityLabels} />
      <table>
        <thead>
          <tr>
            <th>件名</th>
            <th>状態</th>
            <th>優先度</th>
            <th>担当</th>
            <th>受付日時</th>
          </tr>
        </thead>
        <tbody>
          {tickets.map((ticket) => (
            <tr key={ticket.id}>
              <td>
                <Link href={`/tickets/${ticket.id}`}>{ticket.subject}</Link>
              </td>
              <td>{statusLabels[ticket.status]}</td>
              <td>{priorityLabels[ticket.priority]}</td>
              <td>{ticket.assigneeId === me.id ? '自分' : '未担当'}</td>
              <td>{new Date(ticket.createdAt).toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo' })}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  )
}
