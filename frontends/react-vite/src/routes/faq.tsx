import type { Faq } from '../api.ts'
import { fetchAtBuild } from '../faqs.server.ts'
import type { Route } from './+types/faq'

export const loader = ({ params }: Route.LoaderArgs) => fetchAtBuild<Faq>(`/faqs/${encodeURIComponent(params.slug)}`)

export default function FaqPage({ loaderData: faq }: Route.ComponentProps) {
  return (
    <>
      <title>{faq.title}</title>
      <h1>{faq.title}</h1>
      <p>{faq.body}</p>
    </>
  )
}
