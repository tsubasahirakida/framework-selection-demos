import { Form, Outlet } from 'react-router'
import { get, type User } from '../api.ts'

// 担当者の画面の共通部分。ログイン中の担当者を、子のルートに渡す
export const clientLoader = () => get<User>('/me')

export default function Staff() {
  return (
    <>
      <Form method="post" action="/logout">
        <button>ログアウト</button>
      </Form>
      <Outlet />
    </>
  )
}
