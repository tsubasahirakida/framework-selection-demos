'use server'

import { redirect } from 'next/navigation'
import { send } from '@/lib/api'
import { deleteSession, saveSession } from '@/lib/session'

export async function login(_: { failed: boolean; done: boolean }, formData: FormData) {
  const response = await send('POST', '/login', { email: formData.get('email'), password: formData.get('password') })
  if (!response.ok) return { failed: true, done: false }
  await saveSession(response.headers.getSetCookie()[0])
  // redirect() は使わない。移動は、画面の側でページ全体を読み込み直して行う
  return { failed: false, done: true }
}

export async function logout() {
  await send('POST', '/logout')
  await deleteSession()
  redirect('/login')
}
