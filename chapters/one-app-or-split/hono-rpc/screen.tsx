import { hc } from 'hono/client'
import { renderToStaticMarkup } from 'react-dom/server'
import type { AppType } from './server.ts'

export async function render(fetcher: typeof fetch) {
  const client = hc<AppType>('http://api.test', { fetch: fetcher })
  const tickets = await (await client.tickets.$get()).json()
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
