'use client'

import { useRouter, useSearchParams } from 'next/navigation'
import { useOptimistic, useTransition } from 'react'

type Props = { name: string; label: string; options: Record<string, string> }

export function Filter({ name, label, options }: Props) {
  const router = useRouter()
  const searchParams = useSearchParams()
  // サーバが描き直している間も、選んだ値を表示する
  const [value, setValue] = useOptimistic(searchParams.get(name) ?? '')
  const [, startTransition] = useTransition()

  const change = (next: string) => {
    const query = new URLSearchParams(searchParams)
    if (next) query.set(name, next)
    else query.delete(name)
    startTransition(() => {
      setValue(next)
      router.push(query.size ? `/tickets?${query}` : '/tickets')
    })
  }

  return (
    <label>
      {label}{' '}
      <select value={value} onChange={(event) => change(event.target.value)}>
        <option value="">すべて</option>
        {Object.entries(options).map(([key, text]) => (
          <option key={key} value={key}>
            {text}
          </option>
        ))}
      </select>
    </label>
  )
}
