import { renderToStaticMarkup } from 'react-dom/server'

// API の型を、画面の側に手で書く
type Ticket = { id: number; subject: string }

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
