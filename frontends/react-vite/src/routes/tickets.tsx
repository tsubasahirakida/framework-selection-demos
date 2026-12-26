import { Link, useRouteLoaderData, useSearchParams } from 'react-router'
import { get, priorityLabels, statusLabels, type Ticket, type User } from '../api.ts'
import type { Route } from './+types/tickets'

export function clientLoader({ request }: Route.ClientLoaderArgs) {
  // URL の絞り込みを、そのまま API に渡す
  const { searchParams } = new URL(request.url)
  const query = new URLSearchParams()
  for (const name of ['status', 'priority']) {
    const value = searchParams.get(name)
    if (value) query.set(name, value)
  }
  return get<Ticket[]>(`/tickets?${query}`)
}

type FilterProps = {
  label: string
  options: Record<string, string>
  value: string | null
  onChange: (value: string) => void
}

function Filter({ label, options, value, onChange }: FilterProps) {
  return (
    <label>
      {label}{' '}
      <select value={value ?? ''} onChange={(event) => onChange(event.target.value)}>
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

export default function Tickets({ loaderData: tickets }: Route.ComponentProps) {
  const me = useRouteLoaderData('routes/staff') as User
  const [searchParams, setSearchParams] = useSearchParams()

  const setFilter = (name: string, value: string) => {
    setSearchParams((previous) => {
      if (value) previous.set(name, value)
      else previous.delete(name)
      return previous
    })
  }

  return (
    <>
      <h1>問い合わせ一覧</h1>
      <Filter label="状態" options={statusLabels} value={searchParams.get('status')} onChange={(v) => setFilter('status', v)} />
      <Filter
        label="優先度"
        options={priorityLabels}
        value={searchParams.get('priority')}
        onChange={(v) => setFilter('priority', v)}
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
                <Link to={`/tickets/${ticket.id}`}>{ticket.subject}</Link>
              </td>
              <td>{statusLabels[ticket.status]}</td>
              <td>{priorityLabels[ticket.priority]}</td>
              <td>{ticket.assigneeId === me.id ? '自分' : '未担当'}</td>
              <td>{new Date(ticket.createdAt).toLocaleString('ja-JP')}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  )
}
