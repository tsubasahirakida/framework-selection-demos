import { redirect } from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
import { appendResponseHeader } from '@tanstack/react-start/server'
import { get, send } from './api.server'
import type { User } from './types'

// API が出した Set-Cookie を、そのまま画面のオリジンの応答に付ける
function passCookies(response: Response) {
  for (const cookie of response.headers.getSetCookie()) appendResponseHeader('set-cookie', cookie)
}

export const getMe = createServerFn().handler(() => get<User>('/me'))

export const login = createServerFn({ method: 'POST' })
  .validator((input: { email: string; password: string }) => input)
  .handler(async ({ data }) => {
    const response = await send('POST', '/login', data)
    if (!response.ok) return { failed: true }
    passCookies(response)
    throw redirect({ to: '/tickets' })
  })

export const logout = createServerFn({ method: 'POST' }).handler(async () => {
  passCookies(await send('POST', '/logout'))
  throw redirect({ to: '/login' })
})
