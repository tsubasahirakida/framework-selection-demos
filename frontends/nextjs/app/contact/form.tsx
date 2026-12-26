'use client'

import { useActionState } from 'react'
import { createTicket } from './actions'

const messages: Record<string, string> = {
  subject: '件名を入力してください',
  customerEmail: 'メールアドレスを正しく入力してください',
  body: '内容を入力してください',
}

export function ContactForm() {
  const [state, action, pending] = useActionState(createTicket, { sent: false, fields: [], values: {} })
  if (state.sent) return <p>受け付けました</p>
  return (
    <>
      <h1>問い合わせる</h1>
      {state.fields.map((field) => (
        <p key={field} role="alert">
          {messages[field]}
        </p>
      ))}
      <form action={action} noValidate>
        <p>
          <label>
            件名 <input name="subject" defaultValue={state.values.subject} />
          </label>
        </p>
        <p>
          <label>
            メールアドレス <input name="customerEmail" type="email" defaultValue={state.values.customerEmail} />
          </label>
        </p>
        <p>
          <label>
            内容 <textarea name="body" defaultValue={state.values.body} />
          </label>
        </p>
        <button disabled={pending}>送信</button>
      </form>
    </>
  )
}
