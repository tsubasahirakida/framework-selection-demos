import { Link, useLoaderData, useSearchParams, type LoaderFunctionArgs } from 'react-router'
import { get, statusLabels, type Ticket } from '../api.ts'

export function ticketsLoader({ request }: LoaderFunctionArgs) {
  // URL の絞り込みを、そのまま API に渡す
  const status = new URL(request.url).searchParams.get('status')
  const query = new URLSearchParams()
  if (status) query.set('status', status)
  return get<Ticket[]>(`/tickets?${query}`)
}

export function Tickets() {
  const tickets = useLoaderData<typeof ticketsLoader>()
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
      <label>
        状態{' '}
        <select value={searchParams.get('status') ?? ''} onChange={(event) => setFilter('status', event.target.value)}>
          <option value="">すべて</option>
          {Object.entries(statusLabels).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <table>
        <thead>
          <tr>
            <th>件名</th>
            <th>状態</th>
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
              <td>{new Date(ticket.createdAt).toLocaleString('ja-JP')}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  )
}
