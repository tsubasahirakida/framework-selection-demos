import { createRouter as createTanStackRouter } from '@tanstack/react-router'
import { routeTree } from './routeTree.gen'

export function getRouter() {
  const router = createTanStackRouter({
    routeTree,
    scrollRestoration: true,
    defaultPreload: 'intent',
    defaultPreloadStaleTime: 0,
    // 読み込み中、エラー、ないページの表示は、ルートごとに書かなければこれになる
    defaultPendingComponent: () => <p role="status">読み込み中</p>,
    defaultErrorComponent: () => <p role="alert">エラーが起きました。時間をおいて、もう一度開いてください。</p>,
    defaultNotFoundComponent: () => <h1>見つかりません</h1>,
  })

  return router
}

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof getRouter>
  }
}
