import { isRouteErrorResponse, Link, Outlet, useNavigation, useRouteError } from 'react-router'

export function Layout() {
  const navigation = useNavigation()
  return (
    <>
      <nav>
        <Link to="/faqs">よくある質問</Link> <Link to="/contact">問い合わせる</Link> <Link to="/tickets">対応画面</Link>
      </nav>
      {navigation.state === 'loading' && <p role="status">読み込み中</p>}
      <main>
        <Outlet />
      </main>
    </>
  )
}

export const Loading = () => <p role="status">読み込み中</p>

export const NotFound = () => <h1>見つかりません</h1>

export function RouteError() {
  const error = useRouteError()
  if (isRouteErrorResponse(error) && error.status === 404) return <NotFound />
  return <p role="alert">エラーが起きました。時間をおいて、もう一度開いてください。</p>
}
