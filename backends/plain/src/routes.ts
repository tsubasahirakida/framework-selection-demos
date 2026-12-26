import type { IncomingMessage, ServerResponse } from 'node:http'
import type { DatabaseSync } from 'node:sqlite'
import { authenticate, currentUser, endSession, isCrossOrigin, startSession, userExists } from './auth.ts'
import { findFaq, listFaqs } from './faqs.ts'
import { forbidden, HttpError, invalid, notFound, readJson, send, unauthorized, type Reply } from './http.ts'
import type { Mailer } from './mail.ts'
import { addStaffReply, canSee, createTicket, findTicket, listMessages, listTickets, updateTicket } from './tickets.ts'
import { parseLogin, parseNewTicket, parsePriority, parseReply, parseStatus, parseTicketPatch } from './validate.ts'

type Context = {
  req: IncomingMessage
  db: DatabaseSync
  mailer: Mailer
  url: URL
  params: Record<string, string | undefined>
}
type Route = [method: string, path: string, handler: (context: Context) => Reply | Promise<Reply>]

const ok = (body: unknown, status = 200): Reply => ({ status, body })

function requireUser({ db, req }: Context) {
  const user = currentUser(db, req)
  if (!user) throw unauthorized()
  return user
}

// パスの :id の問い合わせを返す。ない、または見えないときは 404
function requireTicket(context: Context) {
  const { db, params } = context
  const user = requireUser(context)
  const ticket = /^[1-9]\d*$/.test(params.id ?? '') ? findTicket(db, Number(params.id)) : undefined
  if (!ticket || !canSee(ticket, user.id)) throw notFound()
  return ticket
}

const routes: Route[] = [
  ['GET', '/faqs', ({ db }) => ok(listFaqs(db))],
  ['GET', '/faqs/:slug', ({ db, params }) => {
    const faq = findFaq(db, params.slug ?? '')
    if (!faq) throw notFound()
    return ok(faq)
  }],
  ['POST', '/tickets', async ({ req, db }) => ok(createTicket(db, parseNewTicket(await readJson(req))), 201)],
  ['POST', '/login', async ({ req, db }) => {
    const { email, password } = parseLogin(await readJson(req))
    const user = authenticate(db, email, password)
    if (!user) throw unauthorized()
    endSession(db, req)
    return { status: 200, body: user, headers: { 'set-cookie': startSession(db, user.id) } }
  }],
  ['POST', '/logout', ({ req, db }) => ({ status: 204, headers: { 'set-cookie': endSession(db, req) } })],
  ['GET', '/me', (context) => ok(requireUser(context))],
  ['GET', '/tickets', (context) => {
    const { db, url } = context
    const user = requireUser(context)
    const status = url.searchParams.get('status')
    const priority = url.searchParams.get('priority')
    return ok(listTickets(db, user.id, {
      status: status === null ? undefined : parseStatus(status),
      priority: priority === null ? undefined : parsePriority(priority),
    }))
  }],
  ['GET', '/tickets/:id', (context) => {
    const ticket = requireTicket(context)
    return ok({ ...ticket, messages: listMessages(context.db, ticket.id) })
  }],
  ['POST', '/tickets/:id/messages', async (context) => {
    const ticket = requireTicket(context)
    const { body } = parseReply(await readJson(context.req))
    const message = addStaffReply(context.db, ticket.id, body, () => {
      context.mailer.enqueue(ticket.customerEmail, `Re: ${ticket.subject}`, body)
    })
    context.mailer.wake()
    return ok(message, 201)
  }],
  ['PATCH', '/tickets/:id', async (context) => {
    const ticket = requireTicket(context)
    const patch = parseTicketPatch(await readJson(context.req))
    if (typeof patch.assigneeId === 'number' && !userExists(context.db, patch.assigneeId)) throw invalid(['assigneeId'])
    return ok(updateTicket(context.db, ticket.id, patch))
  }],
]

const compiled = routes.map(([method, pathname, handler]) => ({ method, pattern: new URLPattern({ pathname }), handler }))

async function route(db: DatabaseSync, mailer: Mailer, req: IncomingMessage): Promise<Reply> {
  // どのルートよりも先に断る
  if (isCrossOrigin(req)) throw forbidden()
  const url = new URL(req.url ?? '/', 'http://localhost')
  for (const { method, pattern, handler } of compiled) {
    const match = req.method === method ? pattern.exec({ pathname: url.pathname }) : null
    if (match) return handler({ req, db, mailer, url, params: match.pathname.groups })
  }
  throw notFound()
}

export function createHandler(db: DatabaseSync, mailer: Mailer) {
  return async (req: IncomingMessage, res: ServerResponse) => {
    try {
      send(res, await route(db, mailer, req))
    } catch (error) {
      if (error instanceof HttpError) return send(res, error.reply)
      console.error(error)
      send(res, { status: 500, body: { error: 'internal' } })
    }
  }
}
