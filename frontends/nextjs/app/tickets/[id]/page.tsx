import Link from 'next/link'
import { get, getMe } from '@/lib/api'
import { statusLabels, type TicketDetail } from '@/lib/types'
import { SubmitButton } from '../submit-button'
import { assign, close } from './actions'
import { PrioritySelect } from './priority-select'
import { ReplyForm } from './reply-form'

export default async function TicketPage({ params }: PageProps<'/tickets/[id]'>) {
  const { id } = await params
  const [me, ticket] = await Promise.all([getMe(), get<TicketDetail>(`/tickets/${encodeURIComponent(id)}`)])
  const mine = ticket.assigneeId === me.id
  return (
    <>
      <Link href="/tickets">一覧へ戻る</Link>
      <h1>{ticket.subject}</h1>
      <p>{ticket.customerEmail}</p>
      <p data-testid="ticket-status">{statusLabels[ticket.status]}</p>
      <p data-testid="ticket-assignee">{mine ? '自分' : '未担当'}</p>
      <form action={assign.bind(null, ticket.id, mine ? null : me.id)}>
        <SubmitButton>{mine ? '担当を外す' : '自分が担当する'}</SubmitButton>
      </form>
      <PrioritySelect id={ticket.id} priority={ticket.priority} />
      <ul data-testid="messages">
        {ticket.messages.map((message) => (
          <li key={message.id}>
            {message.author === 'staff' ? '担当者' : 'お客様'}: {message.body}
          </li>
        ))}
      </ul>
      <ReplyForm id={ticket.id} />
      <form action={close.bind(null, ticket.id)}>
        <SubmitButton>完了にする</SubmitButton>
      </form>
    </>
  )
}
