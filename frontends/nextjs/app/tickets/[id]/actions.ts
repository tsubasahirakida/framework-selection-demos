'use server'

import { refresh } from 'next/cache'
import { invalidFields, send, ticketPath } from '@/lib/api'

export async function reply(id: number, _: { failed: boolean }, formData: FormData) {
  const response = await send('POST', `${ticketPath(id)}/messages`, { body: formData.get('body') })
  if (await invalidFields(response)) return { failed: true }
  // 今の画面を、サーバで描き直す
  refresh()
  return { failed: false }
}

export async function changePriority(id: number, priority: string) {
  await send('PATCH', ticketPath(id), { priority })
  refresh()
}

export async function assign(id: number, assigneeId: number | null) {
  await send('PATCH', ticketPath(id), { assigneeId })
  refresh()
}

export async function close(id: number) {
  await send('PATCH', ticketPath(id), { status: 'closed' })
  refresh()
}
