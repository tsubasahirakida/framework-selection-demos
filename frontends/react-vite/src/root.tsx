import type { ReactNode } from 'react'
import { isRouteErrorResponse, Link, Outlet, Scripts, ScrollRestoration, useNavigation, useRouteError } from 'react-router'
import { NotFound } from './routes/not-found.tsx'

// index.html の代わり。どの画面も、この中に描かれる
export function Layout({ children }: { children: ReactNode }) {
  const navigation = useNavigation()
  return (
    <html lang="ja">
      <head>
        <meta charSet="UTF-8" />
        <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
      </head>
      <body>
        <nav>
          <Link to="/faqs">よくある質問</Link> <Link to="/contact">問い合わせる</Link> <Link to="/tickets">対応画面</Link>
        </nav>
        {navigation.state === 'loading' && <p role="status">読み込み中</p>}
        <main>{children}</main>
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  )
}

export default function Root() {
  return <Outlet />
}

export const HydrateFallback = () => <p role="status">読み込み中</p>

export function ErrorBoundary() {
  const error = useRouteError()
  if (isRouteErrorResponse(error) && error.status === 404) return <NotFound />
  return <p role="alert">エラーが起きました。時間をおいて、もう一度開いてください。</p>
}
