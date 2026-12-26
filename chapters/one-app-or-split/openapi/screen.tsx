import { renderToStaticMarkup } from 'react-dom/server'
// gen/ は、Orval が API の仕様から生成する
import { listTickets } from './gen/api.ts'

export async function render() {
  const { data: tickets } = await listTickets()
  return renderToStaticMarkup(
    <ul>
      {tickets.map((ticket) => (
        <li key={ticket.id}>
          <a href={`/tickets/${ticket.id}`}>{ticket.subject}</a>
        </li>
      ))}
    </ul>,
  )
}
