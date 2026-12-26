import { Form, redirect, useActionData, useNavigation, type ActionFunctionArgs } from 'react-router'
import { send } from '../api.ts'

export async function loginAction({ request }: ActionFunctionArgs) {
  const response = await send('POST', '/login', Object.fromEntries(await request.formData()))
  return response.ok ? redirect('/tickets') : { failed: true }
}

export async function logoutAction() {
  await send('POST', '/logout')
  return redirect('/login')
}

export function Login() {
  const result = useActionData<typeof loginAction>()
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
