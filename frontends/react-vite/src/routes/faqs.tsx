import { Link, useLoaderData } from 'react-router'
import { get, type Faq } from '../api.ts'

export const faqsLoader = () => get<Pick<Faq, 'slug' | 'title'>[]>('/faqs')

export function Faqs() {
  const faqs = useLoaderData<typeof faqsLoader>()
  return (
    <>
      <h1>よくある質問</h1>
      <ul>
        {faqs.map((faq) => (
          <li key={faq.slug}>
            <Link to={`/faqs/${faq.slug}`}>{faq.title}</Link>
          </li>
        ))}
      </ul>
    </>
  )
}
