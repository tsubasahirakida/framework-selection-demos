import { Hono } from 'hono'
import { createMiddleware } from 'hono/factory'
import { requireUser, userExists, type User } from '../auth.js'
import { addStaffReply, createTicket, findVisibleTicket, listMessages, listTickets, updateTicket, type Ticket } from '../db/tickets.js'
import { wakeMailer } from '../mail.js'
import { listQuery, newTicket, reply, ticketPatch, validate } from '../validate.js'

// パスの :id の問い合わせを読み、c.var.ticket に入れる。ない、または見えないときは 404
// requireUser の後ろに置く
const requireTicket = createMiddleware<{ Variables: { user: User; ticket: Ticket } }>(async (c, next) => {
  const id = c.req.param('id') ?? ''
  const ticket = /^[1-9]\d*$/.test(id) ? findVisibleTicket(Number(id), c.var.user.id) : undefined
  if (!ticket) return c.notFound()
  c.set('ticket', ticket)
  await next()
})

export default new Hono()
  .post('/', validate('json', newTicket), (c) => c.json(createTicket(c.req.valid('json')), 201))
  .get('/', requireUser, validate('query', listQuery), (c) => c.json(listTickets(c.var.user.id, c.req.valid('query'))))
  .get('/:id', requireUser, requireTicket, (c) =>
    c.json({ ...c.var.ticket, messages: listMessages(c.var.ticket.id) }),
  )
  .post('/:id/messages', requireUser, requireTicket, validate('json', reply), (c) => {
    const message = addStaffReply(c.var.ticket, c.req.valid('json').body)
    wakeMailer()
    return c.json(message, 201)
  })
  .patch('/:id', requireUser, requireTicket, validate('json', ticketPatch), (c) => {
    const patch = c.req.valid('json')
    if (typeof patch.assigneeId === 'number' && !userExists(patch.assigneeId)) {
      return c.json({ error: 'invalid', fields: ['assigneeId'] }, 400)
    }
    return c.json(updateTicket(c.var.ticket.id, patch))
  })
