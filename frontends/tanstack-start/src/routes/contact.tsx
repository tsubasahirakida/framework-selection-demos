import { createFileRoute } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { useState, useTransition, type SubmitEvent } from 'react'
import { createTicket } from '../lib/tickets.functions'

export const Route = createFileRoute('/contact')({
  head: () => ({ meta: [{ title: '問い合わせる' }] }),
  component: ContactPage,
})

const messages: Record<string, string> = {
  subject: '件名を入力してください',
  customerEmail: 'メールアドレスを正しく入力してください',
  body: '内容を入力してください',
}

function ContactPage() {
  const create = useServerFn(createTicket)
  const [result, setResult] = useState<{ fields?: string[] }>()
  const [pending, startTransition] = useTransition()

  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const data = {
      subject: String(form.get('subject')),
      customerEmail: String(form.get('customerEmail')),
      body: String(form.get('body')),
    }
    startTransition(async () => setResult(await create({ data })))
  }

  if (result && !result.fields) return <p>受け付けました</p>
  return (
    <>
      <h1>問い合わせる</h1>
      {result?.fields?.map((field) => (
        <p key={field} role="alert">
          {messages[field]}
        </p>
      ))}
      <form method="post" onSubmit={submit} noValidate>
        <p>
          <label>
            件名 <input name="subject" />
          </label>
        </p>
        <p>
          <label>
            メールアドレス <input name="customerEmail" type="email" />
          </label>
        </p>
        <p>
          <label>
            内容 <textarea name="body" />
          </label>
        </p>
        <button disabled={pending}>送信</button>
      </form>
    </>
  )
}
