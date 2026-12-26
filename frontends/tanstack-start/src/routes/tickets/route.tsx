import { createFileRoute, Outlet } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { useTransition, type SubmitEvent } from 'react'
import { getMe, logout } from '../../lib/auth.functions'

// 担当者の画面の共通部分。ここの beforeLoad は、子の loader より先に動く
export const Route = createFileRoute('/tickets')({
  beforeLoad: async () => ({ user: await getMe() }),
  // 人によって中身が違うので、保存させない
  headers: () => ({ 'Cache-Control': 'private, no-store' }),
  component: StaffLayout,
})

function StaffLayout() {
  const signOut = useServerFn(logout)
  const [pending, startTransition] = useTransition()
  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault()
    startTransition(async () => {
      await signOut()
    })
  }

  return (
    <>
      <form method="post" onSubmit={submit}>
        <button disabled={pending}>ログアウト</button>
      </form>
      <Outlet />
    </>
  )
}
