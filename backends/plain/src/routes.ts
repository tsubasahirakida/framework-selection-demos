import type { IncomingMessage, ServerResponse } from 'node:http'
import type { DatabaseSync } from 'node:sqlite'
import { findFaq, listFaqs } from './faqs.ts'
import { HttpError, notFound, readJson, send, type Reply } from './http.ts'
import { addStaffReply, createTicket, findTicket, listMessages, listTickets, updateTicket } from './tickets.ts'
import { parseNewTicket, parsePriority, parseReply, parseStatus, parseTicketPatch } from './validate.ts'

type Context = { req: IncomingMessage; db: DatabaseSync; url: URL; params: Record<string, string | undefined> }
type Route = [method: string, path: string, handler: (context: Context) => Reply | Promise<Reply>]

const ok = (body: unknown, status = 200): Reply => ({ status, body })

// パスの :id の問い合わせを返す。なければ 404
function requireTicket({ db, params }: Context) {
  const ticket = /^[1-9]\d*$/.test(params.id ?? '') ? findTicket(db, Number(params.id)) : undefined
  if (!ticket) throw notFound()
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
  ['GET', '/tickets', ({ db, url }) => {
    const status = url.searchParams.get('status')
    const priority = url.searchParams.get('priority')
    return ok(listTickets(db, {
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
    return ok(addStaffReply(context.db, ticket.id, body), 201)
  }],
  ['PATCH', '/tickets/:id', async (context) => {
    const ticket = requireTicket(context)
    const patch = parseTicketPatch(await readJson(context.req))
    return ok(updateTicket(context.db, ticket.id, patch))
  }],
]

const compiled = routes.map(([method, pathname, handler]) => ({ method, pattern: new URLPattern({ pathname }), handler }))

async function route(db: DatabaseSync, req: IncomingMessage): Promise<Reply> {
  const url = new URL(req.url ?? '/', 'http://localhost')
  for (const { method, pattern, handler } of compiled) {
    const match = req.method === method ? pattern.exec({ pathname: url.pathname }) : null
    if (match) return handler({ req, db, url, params: match.pathname.groups })
  }
  throw notFound()
}

export function createHandler(db: DatabaseSync) {
  return async (req: IncomingMessage, res: ServerResponse) => {
    try {
      send(res, await route(db, req))
    } catch (error) {
      if (error instanceof HttpError) return send(res, error.reply)
      console.error(error)
      send(res, { status: 500, body: { error: 'internal' } })
    }
  }
}
