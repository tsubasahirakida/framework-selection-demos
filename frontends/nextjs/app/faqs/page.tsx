import type { Metadata } from 'next'
import Link from 'next/link'
import { getFaqs } from '@/lib/faqs'

export const metadata: Metadata = { title: 'よくある質問' }

export default async function FaqsPage() {
  const faqs = await getFaqs()
  return (
    <>
      <h1>よくある質問</h1>
      <ul>
        {faqs.map((faq) => (
          <li key={faq.slug}>
            <Link href={`/faqs/${faq.slug}`}>{faq.title}</Link>
          </li>
        ))}
      </ul>
    </>
  )
}
