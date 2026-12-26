'use server'

import { redirect } from 'next/navigation'
import { send } from '@/lib/api'
import { deleteSession, saveSession } from '@/lib/session'

export async function login(_: { failed: boolean }, formData: FormData) {
  const response = await send('POST', '/login', { email: formData.get('email'), password: formData.get('password') })
  if (!response.ok) return { failed: true }
  await saveSession(response.headers.getSetCookie()[0])
  redirect('/tickets')
}

export async function logout() {
  await send('POST', '/logout')
  await deleteSession()
  redirect('/login')
}
