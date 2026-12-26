import { createFileRoute, Link } from '@tanstack/react-router'
import { listFaqs } from '../../lib/faqs.functions'

export const Route = createFileRoute('/faqs/')({
  loader: () => listFaqs(),
  head: () => ({ meta: [{ title: 'よくある質問' }] }),
  component: FaqsPage,
})

function FaqsPage() {
  const faqs = Route.useLoaderData()
  return (
    <>
      <h1>よくある質問</h1>
      <ul>
        {faqs.map((faq) => (
          <li key={faq.slug}>
            <Link to="/faqs/$slug" params={{ slug: faq.slug }}>
              {faq.title}
            </Link>
          </li>
        ))}
      </ul>
    </>
  )
}
