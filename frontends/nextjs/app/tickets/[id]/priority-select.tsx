'use client'

import { useOptimistic, useTransition } from 'react'
import { priorityLabels, type Priority } from '@/lib/types'
import { changePriority } from './actions'

// 選んだらすぐ保存する。送っている間は、選んだ値を表示する
export function PrioritySelect({ id, priority }: { id: number; priority: Priority }) {
  const [value, setValue] = useOptimistic<string>(priority)
  const [, startTransition] = useTransition()
  const change = (next: string) =>
    startTransition(async () => {
      setValue(next)
      await changePriority(id, next)
    })

  return (
    <label>
      優先度{' '}
      <select value={value} onChange={(event) => change(event.target.value)}>
        {Object.entries(priorityLabels).map(([key, text]) => (
          <option key={key} value={key}>
            {text}
          </option>
        ))}
      </select>
    </label>
  )
}
