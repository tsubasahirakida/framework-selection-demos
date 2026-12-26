import type { Metadata } from 'next'
import { LoginForm } from './form'

export const metadata: Metadata = { title: '担当者のログイン' }

export default function LoginPage() {
  return (
    <>
      <h1>担当者のログイン</h1>
      <LoginForm />
    </>
  )
}
