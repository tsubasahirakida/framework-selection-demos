'use client'

import { useActionState, useEffect } from 'react'
import { login } from './actions'

export function LoginForm() {
  const [state, action, pending] = useActionState(login, { failed: false, done: false })

  // 担当者が替わるので、ページ全体を読み込み直す。前の人の画面の状態と、ルータのキャッシュを残さない
  useEffect(() => {
    if (state.done) window.location.assign('/tickets')
  }, [state.done])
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
