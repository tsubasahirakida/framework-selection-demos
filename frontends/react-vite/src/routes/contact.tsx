import { Form, useNavigation } from 'react-router'
import { invalidFields, send } from '../api.ts'
import type { Route } from './+types/contact'

export async function clientAction({ request }: Route.ClientActionArgs) {
  const response = await send('POST', '/tickets', Object.fromEntries(await request.formData()))
  const fields = await invalidFields(response)
  return fields ? { sent: false, fields } : { sent: true, fields: [] }
}

const messages: Record<string, string> = {
  subject: '件名を入力してください',
  customerEmail: 'メールアドレスを正しく入力してください',
  body: '内容を入力してください',
}

export default function Contact({ actionData: result }: Route.ComponentProps) {
  const navigation = useNavigation()
  if (result?.sent) return <p>受け付けました</p>
  return (
    <>
      <h1>問い合わせる</h1>
      {result?.fields.map((field) => (
        <p key={field} role="alert">
          {messages[field]}
        </p>
      ))}
      <Form method="post" noValidate>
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
        <button disabled={navigation.state !== 'idle'}>送信</button>
      </Form>
    </>
  )
}
