import { redirect } from 'react-router'
import { send } from '../api.ts'

export async function clientAction() {
  await send('POST', '/logout')
  return redirect('/login')
}
