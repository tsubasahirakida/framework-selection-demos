import { createFileRoute, Link, useRouter } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { useState, useTransition, type SubmitEvent } from 'react'
import { closeTicket, getTicket, replyTicket } from '../../lib/tickets.functions'
import { statusLabels } from '../../lib/types'

export const Route = createFileRoute('/tickets/$id')({
  loader: ({ params }) => getTicket({ data: Number(params.id) }),
  head: ({ loaderData }) => ({ meta: loaderData ? [{ title: loaderData.subject }] : [] }),
  component: TicketPage,
})

function TicketPage() {
  const ticket = Route.useLoaderData()
  const router = useRouter()
  const reply = useServerFn(replyTicket)
  const close = useServerFn(closeTicket)
  const [failed, setFailed] = useState(false)
  const [pending, startTransition] = useTransition()

  const submitReply = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = event.currentTarget
    const body = String(new FormData(form).get('body'))
    startTransition(async () => {
      const { fields } = await reply({ data: { id: ticket.id, body } })
      setFailed(Boolean(fields))
      if (fields) return
      // loader を呼び直して、画面を新しくする
      await router.invalidate()
      form.reset()
    })
  }

  const closeNow = () =>
    startTransition(async () => {
      await close({ data: ticket.id })
      await router.invalidate()
    })

  return (
    <>
      <Link to="/tickets">一覧へ戻る</Link>
      <h1>{ticket.subject}</h1>
      <p>{ticket.customerEmail}</p>
      <p data-testid="ticket-status">{statusLabels[ticket.status]}</p>
      <ul data-testid="messages">
        {ticket.messages.map((message) => (
          <li key={message.id}>
            {message.author === 'staff' ? '担当者' : 'お客様'}: {message.body}
          </li>
        ))}
      </ul>
      {failed && <p role="alert">返信を入力してください</p>}
      <form method="post" onSubmit={submitReply}>
        <p>
          <label>
            返信 <textarea name="body" />
          </label>
        </p>
        <button disabled={pending}>返信する</button>
      </form>
      <button type="button" onClick={closeNow} disabled={pending}>
        完了にする
      </button>
    </>
  )
}
