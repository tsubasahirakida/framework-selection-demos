import type { Metadata } from 'next'
import { ContactForm } from './form'

export const metadata: Metadata = { title: '問い合わせる' }

export default function ContactPage() {
  return <ContactForm />
}
