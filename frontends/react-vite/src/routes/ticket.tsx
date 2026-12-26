import {
  Form,
  Link,
  useActionData,
  useFetcher,
  useLoaderData,
  useNavigation,
  useRouteLoaderData,
  type ActionFunctionArgs,
  type LoaderFunctionArgs,
} from 'react-router'
import { get, invalidFields, priorityLabels, send, statusLabels, type TicketDetail, type User } from '../api.ts'

const ticketPath = (id: string) => `/tickets/${encodeURIComponent(id)}`

export const ticketLoader = ({ params }: LoaderFunctionArgs) => get<TicketDetail>(ticketPath(params.id!))

// 終わると、React Router が loader を呼び直して画面を新しくする
export async function ticketAction({ request, params }: ActionFunctionArgs) {
  const form = await request.formData()
  const path = ticketPath(params.id!)
  const intent = form.get('intent')
  // PATCH で送る中身。担当を外すときは null
  const patches: Record<string, object> = {
    close: { status: 'closed' },
    priority: { priority: form.get('priority') },
    assign: { assigneeId: Number(form.get('userId')) },
    unassign: { assigneeId: null },
  }
  const response =
    intent === 'reply'
      ? await send('POST', `${path}/messages`, { body: form.get('body') })
      : await send('PATCH', path, patches[String(intent)])
  return { fields: await invalidFields(response) }
}

export function TicketPage() {
  const ticket = useLoaderData<typeof ticketLoader>()
  const result = useActionData<typeof ticketAction>()
  const me = useRouteLoaderData('staff') as User
  const mine = ticket.assigneeId === me.id
  const busy = useNavigation().state !== 'idle'
  // 選んだらすぐ保存する。送っている間は、選んだ値を表示する
  const fetcher = useFetcher()
  const priority = String(fetcher.formData?.get('priority') ?? ticket.priority)
  return (
    <>
      <Link to="/tickets">一覧へ戻る</Link>
      <h1>{ticket.subject}</h1>
      <p>{ticket.customerEmail}</p>
      <p data-testid="ticket-status">{statusLabels[ticket.status]}</p>
      <p data-testid="ticket-assignee">{mine ? '自分' : '未担当'}</p>
      <Form method="post">
        <input type="hidden" name="userId" value={me.id} />
        <button name="intent" value={mine ? 'unassign' : 'assign'} disabled={busy}>
          {mine ? '担当を外す' : '自分が担当する'}
        </button>
      </Form>
      <label>
        優先度{' '}
        <select
          value={priority}
          onChange={(event) => fetcher.submit({ intent: 'priority', priority: event.target.value }, { method: 'post' })}
        >
          {Object.entries(priorityLabels).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <ul data-testid="messages">
        {ticket.messages.map((message) => (
          <li key={message.id}>
            {message.author === 'staff' ? '担当者' : 'お客様'}: {message.body}
          </li>
        ))}
      </ul>
      {result?.fields && <p role="alert">返信を入力してください</p>}
      {/* key が変わると入力欄が作り直されて、返信のあとに空になる */}
      <Form method="post" key={ticket.messages.length}>
        <p>
          <label>
            返信 <textarea name="body" />
          </label>
        </p>
        <button name="intent" value="reply" disabled={busy}>
          返信する
        </button>
      </Form>
      <Form method="post">
        <button name="intent" value="close" disabled={busy}>
          完了にする
        </button>
      </Form>
    </>
  )
}
