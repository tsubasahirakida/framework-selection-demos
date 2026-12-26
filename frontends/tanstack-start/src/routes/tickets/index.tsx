import { createFileRoute, Link } from '@tanstack/react-router'
import { useOptimistic, useTransition } from 'react'
import { listTickets } from '../../lib/tickets.functions'
import { priorityLabels, statusLabels, type Priority, type Status, type TicketSearch } from '../../lib/types'

const isStatus = (value: unknown): value is Status => typeof value === 'string' && Object.hasOwn(statusLabels, value)
const isPriority = (value: unknown): value is Priority =>
  typeof value === 'string' && Object.hasOwn(priorityLabels, value)

export const Route = createFileRoute('/tickets/')({
  // URL の検索パラメータは、ここで型を付ける。知らない値は捨てる
  validateSearch: (search: Record<string, unknown>): TicketSearch => ({
    status: isStatus(search.status) ? search.status : undefined,
    priority: isPriority(search.priority) ? search.priority : undefined,
  }),
  // 検索パラメータが変わったら、loader を呼び直す
  loaderDeps: ({ search }) => search,
  loader: ({ deps }) => listTickets({ data: deps }),
  head: () => ({ meta: [{ title: '問い合わせ一覧' }] }),
  component: TicketsPage,
})

type FilterProps = {
  label: string
  options: Record<string, string>
  value: string | undefined
  onChange: (value: string) => Promise<void>
}

function Filter({ label, options, value, onChange }: FilterProps) {
  // 一覧を読み込んでいる間も、選んだ値を表示する
  const [shown, setShown] = useOptimistic(value ?? '')
  const [, startTransition] = useTransition()
  const change = (next: string) =>
    startTransition(async () => {
      setShown(next)
      await onChange(next)
    })

  return (
    <label>
      {label}{' '}
      <select value={shown} onChange={(event) => change(event.target.value)}>
        <option value="">すべて</option>
        {Object.entries(options).map(([key, text]) => (
          <option key={key} value={key}>
            {text}
          </option>
        ))}
      </select>
    </label>
  )
}

function TicketsPage() {
  const tickets = Route.useLoaderData()
  const search = Route.useSearch()
  // 親のルートの beforeLoad が返した値が、型付きで届く
  const { user } = Route.useRouteContext()
  const navigate = Route.useNavigate()

  return (
    <>
      <h1>問い合わせ一覧</h1>
      <Filter
        label="状態"
        options={statusLabels}
        value={search.status}
        onChange={(value) =>
          navigate({ search: (previous) => ({ ...previous, status: isStatus(value) ? value : undefined }) })
        }
      />
      <Filter
        label="優先度"
        options={priorityLabels}
        value={search.priority}
        onChange={(value) =>
          navigate({ search: (previous) => ({ ...previous, priority: isPriority(value) ? value : undefined }) })
        }
      />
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
                <Link to="/tickets/$id" params={{ id: String(ticket.id) }}>
                  {ticket.subject}
                </Link>
              </td>
              <td>{statusLabels[ticket.status]}</td>
              <td>{priorityLabels[ticket.priority]}</td>
              <td>{ticket.assigneeId === user.id ? '自分' : '未担当'}</td>
              {/* サーバとブラウザで同じ文字になるように、時間帯を指定する */}
              <td>{new Date(ticket.createdAt).toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo' })}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  )
}
