'use client'

import { useActionState } from 'react'
import { SubmitButton } from '../submit-button'
import { reply } from './actions'

export function ReplyForm({ id }: { id: number }) {
  const [state, action] = useActionState(reply.bind(null, id), { failed: false })
  return (
    <>
      {state.failed && <p role="alert">返信を入力してください</p>}
      <form action={action}>
        <p>
          <label>
            返信 <textarea name="body" />
          </label>
        </p>
        <SubmitButton>返信する</SubmitButton>
      </form>
    </>
  )
}
