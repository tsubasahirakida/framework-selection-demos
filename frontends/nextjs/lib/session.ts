import 'server-only'
import { cookies } from 'next/headers'

// API が出したセッションの Cookie を、画面のオリジンの Cookie として引き継ぐ
export async function saveSession(setCookie: string) {
  const [pair, ...attributes] = setCookie.split(';').map((part) => part.trim())
  const maxAge = attributes.find((attribute) => attribute.startsWith('Max-Age='))
  const store = await cookies()
  store.set('session', pair.slice('session='.length), {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: Number(maxAge?.slice('Max-Age='.length)),
    secure: attributes.includes('Secure'),
  })
}

export async function deleteSession() {
  const store = await cookies()
  store.delete('session')
}

// API を呼ぶときに付ける Cookie
export async function sessionHeader(): Promise<Record<string, string>> {
  const session = (await cookies()).get('session')
  return session ? { cookie: `session=${session.value}` } : {}
}
