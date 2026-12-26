import { createMiddleware } from 'hono/factory'

const safeMethods = ['GET', 'HEAD', 'OPTIONS']

// 別オリジンから来た状態変更を 403 にする（CSRF 対策）。
// hono/csrf は JSON のリクエストを調べないので、Content-Type に関係なく調べるものを書く
export const sameOrigin = createMiddleware(async (c, next) => {
  if (safeMethods.includes(c.req.method)) return next()
  const site = c.req.header('sec-fetch-site')
  const origin = c.req.header('origin')
  const allowed = site
    ? site === 'same-origin' || site === 'none'
    : !origin || URL.parse(origin)?.host === c.req.header('host')
  if (!allowed) return c.json({ error: 'forbidden' }, 403)
  await next()
})
