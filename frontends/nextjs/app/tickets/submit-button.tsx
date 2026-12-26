'use client'

import type { ReactNode } from 'react'
import { useFormStatus } from 'react-dom'

// 送っている間は押せないようにする
export function SubmitButton({ children }: { children: ReactNode }) {
  const { pending } = useFormStatus()
  return <button disabled={pending}>{children}</button>
}
