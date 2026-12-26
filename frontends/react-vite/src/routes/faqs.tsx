import { Link } from 'react-router'
import type { Faq } from '../api.ts'
import { fetchAtBuild } from '../faqs.server.ts'
import type { Route } from './+types/faqs'

export const loader = () => fetchAtBuild<Pick<Faq, 'slug' | 'title'>[]>('/faqs')

export default function Faqs({ loaderData: faqs }: Route.ComponentProps) {
  return (
    <>
      <title>よくある質問</title>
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
