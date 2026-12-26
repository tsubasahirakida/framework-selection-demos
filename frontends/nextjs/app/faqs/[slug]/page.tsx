import type { Metadata } from 'next'
import { getFaq, getFaqs } from '@/lib/faqs'

// ビルドのときに HTML を作る slug の一覧
export async function generateStaticParams() {
  return (await getFaqs()).map(({ slug }) => ({ slug }))
}

export async function generateMetadata({ params }: PageProps<'/faqs/[slug]'>): Promise<Metadata> {
  const { title } = await getFaq((await params).slug)
  return { title }
}

export default async function FaqPage({ params }: PageProps<'/faqs/[slug]'>) {
  const faq = await getFaq((await params).slug)
  return (
    <>
      <h1>{faq.title}</h1>
      <p>{faq.body}</p>
    </>
  )
}
