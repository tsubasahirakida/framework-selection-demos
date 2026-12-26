import { useLoaderData, type LoaderFunctionArgs } from 'react-router'
import { get, type Faq } from '../api.ts'

export const faqLoader = ({ params }: LoaderFunctionArgs) => get<Faq>(`/faqs/${encodeURIComponent(params.slug!)}`)

export function FaqPage() {
  const faq = useLoaderData<typeof faqLoader>()
  return (
    <>
      <title>{faq.title}</title>
      <h1>{faq.title}</h1>
      <p>{faq.body}</p>
    </>
  )
}
