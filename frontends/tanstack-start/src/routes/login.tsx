import { createFileRoute, useRouter } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { useState, useTransition, type SubmitEvent } from 'react'
import { login } from '../lib/auth.functions'

export const Route = createFileRoute('/login')({
  head: () => ({ meta: [{ title: '担当者のログイン' }] }),
  component: LoginPage,
})

function LoginPage() {
  const router = useRouter()
  const signIn = useServerFn(login)
  const [failed, setFailed] = useState(false)
  const [pending, startTransition] = useTransition()

  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const data = { email: String(form.get('email')), password: String(form.get('password')) }
    startTransition(async () => {
      // ルータがメモリに持つ前の担当者の loader の結果を捨てる。Cache-Control では消えない
      router.clearCache()
      // 成功すると redirect が投げられ、useServerFn が /tickets へ移す
      const result = await signIn({ data })
      setFailed(Boolean(result?.failed))
    })
  }

  return (
    <>
      <h1>担当者のログイン</h1>
      {failed && <p role="alert">メールアドレスかパスワードが違います</p>}
      <form method="post" onSubmit={submit}>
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
