import { notFound } from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
import { get, invalidFields, send } from './api.server'
import type { Priority, Ticket, TicketDetail, TicketSearch } from './types'

// Server Function の入力は、型を書いても実行時には何でも届く。パスに使う前に確かめる
function ticketPath(id: number) {
  if (!Number.isSafeInteger(id)) throw notFound()
  return `/tickets/${id}`
}

export const createTicket = createServerFn({ method: 'POST' })
  .validator((input: { subject: string; customerEmail: string; body: string }) => input)
  .handler(async ({ data }) => ({ fields: await invalidFields(await send('POST', '/tickets', data)) }))

export const listTickets = createServerFn()
  .validator((search: TicketSearch) => search)
  .handler(({ data }) => {
    const query = new URLSearchParams()
    if (data.status) query.set('status', data.status)
    if (data.priority) query.set('priority', data.priority)
    return get<Ticket[]>(`/tickets?${query}`)
  })

export const getTicket = createServerFn()
  .validator((id: number) => id)
  .handler(({ data }) => get<TicketDetail>(ticketPath(data)))

export const replyTicket = createServerFn({ method: 'POST' })
  .validator((input: { id: number; body: string }) => input)
  .handler(async ({ data }) => {
    const response = await send('POST', `${ticketPath(data.id)}/messages`, { body: data.body })
    return { fields: await invalidFields(response) }
  })

export const changePriority = createServerFn({ method: 'POST' })
  .validator((input: { id: number; priority: Priority }) => input)
  .handler(async ({ data }) => {
    await send('PATCH', ticketPath(data.id), { priority: data.priority })
  })

export const assignTicket = createServerFn({ method: 'POST' })
  .validator((input: { id: number; assigneeId: number | null }) => input)
  .handler(async ({ data }) => {
    await send('PATCH', ticketPath(data.id), { assigneeId: data.assigneeId })
  })

export const closeTicket = createServerFn({ method: 'POST' })
  .validator((id: number) => id)
  .handler(async ({ data }) => {
    await send('PATCH', ticketPath(data), { status: 'closed' })
  })
