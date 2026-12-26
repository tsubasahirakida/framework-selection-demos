import { listTickets } from '../lib/tickets'

export default function Page() {
  return (
    <ul>
      {listTickets().map((ticket) => (
        <li key={ticket.id}>
          <a href={`/tickets/${ticket.id}`}>{ticket.subject}</a>
        </li>
      ))}
    </ul>
  )
}
