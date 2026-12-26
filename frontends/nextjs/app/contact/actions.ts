'use server'

import { invalidFields, send } from '@/lib/api'

export type ContactState = { sent: boolean; fields: string[]; values: Record<string, string> }

export async function createTicket(_: ContactState, formData: FormData): Promise<ContactState> {
  const values = {
    subject: String(formData.get('subject') ?? ''),
    customerEmail: String(formData.get('customerEmail') ?? ''),
    body: String(formData.get('body') ?? ''),
  }
  const fields = await invalidFields(await send('POST', '/tickets', values))
  // 送ったあと、React はフォームを初期値に戻すので、入力した値を返して初期値にする
  return fields ? { sent: false, fields, values } : { sent: true, fields: [], values: {} }
}
