import { Form, redirect, useNavigation } from 'react-router'
import { send } from '../api.ts'
import type { Route } from './+types/login'

export async function clientAction({ request }: Route.ClientActionArgs) {
  const response = await send('POST', '/login', Object.fromEntries(await request.formData()))
  return response.ok ? redirect('/tickets') : { failed: true }
}

export default function Login({ actionData: result }: Route.ComponentProps) {
  const busy = useNavigation().state !== 'idle'
  return (
    <>
      <h1>担当者のログイン</h1>
      {result?.failed && <p role="alert">メールアドレスかパスワードが違います</p>}
      <Form method="post">
        <p>
          <label>
            メールアドレス <input name="email" type="email" required />
          </label>
        </p>
        <p>
          <label>
            パスワード <input name="password" type="password" required />
          </label>
        </p>
        <button disabled={busy}>ログイン</button>
      </Form>
    </>
  )
}
