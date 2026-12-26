'use client'

import { useActionState } from 'react'
import { login } from './actions'

export function LoginForm() {
  const [state, action, pending] = useActionState(login, { failed: false })
  return (
    <>
      {state.failed && <p role="alert">メールアドレスかパスワードが違います</p>}
      <form action={action}>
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
        <button disabled={pending}>ログイン</button>
      </form>
    </>
  )
}
