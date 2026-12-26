import { Hono } from 'hono'
import { createMiddleware } from 'hono/factory'
import { addStaffReply, createTicket, findTicket, listMessages, listTickets, updateTicket, type Ticket } from '../db/tickets.js'
import { listQuery, newTicket, reply, ticketPatch, validate } from '../validate.js'

// パスの :id の問い合わせを読み、c.var.ticket に入れる
const requireTicket = createMiddleware<{ Variables: { ticket: Ticket } }>(async (c, next) => {
  const id = c.req.param('id') ?? ''
  const ticket = /^[1-9]\d*$/.test(id) ? findTicket(Number(id)) : undefined
  if (!ticket) return c.notFound()
  c.set('ticket', ticket)
  await next()
})

export default new Hono()
  .post('/', validate('json', newTicket), (c) => c.json(createTicket(c.req.valid('json')), 201))
  .get('/', validate('query', listQuery), (c) => c.json(listTickets(c.req.valid('query'))))
  .get('/:id', requireTicket, (c) => c.json({ ...c.var.ticket, messages: listMessages(c.var.ticket.id) }))
  .post('/:id/messages', requireTicket, validate('json', reply), (c) =>
    c.json(addStaffReply(c.var.ticket.id, c.req.valid('json').body), 201),
  )
  .patch('/:id', requireTicket, validate('json', ticketPatch), (c) =>
    c.json(updateTicket(c.var.ticket.id, c.req.valid('json'))),
  )
