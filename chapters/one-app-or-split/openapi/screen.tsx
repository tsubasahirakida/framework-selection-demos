import { renderToStaticMarkup } from 'react-dom/server'
// openapi-typescript が、API の仕様から生成する
import type { components } from './schema.ts'

type Ticket = components['schemas']['Ticket']

export async function render(fetcher: typeof fetch) {
  const tickets = (await (await fetcher('http://api.test/tickets')).json()) as Ticket[]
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
