import { logout } from '../login/actions'

// 担当者の画面の共通部分。ログインの確認は、ここではなくデータを取る所（lib/api.ts）で行う
export default function StaffLayout({ children }: LayoutProps<'/tickets'>) {
  return (
    <>
      <form action={logout}>
        <button>ログアウト</button>
      </form>
      {children}
    </>
  )
}
