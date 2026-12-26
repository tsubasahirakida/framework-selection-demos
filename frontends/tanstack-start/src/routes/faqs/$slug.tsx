import { createFileRoute } from '@tanstack/react-router'
import { getFaq } from '../../lib/faqs.functions'

export const Route = createFileRoute('/faqs/$slug')({
  loader: ({ params }) => getFaq({ data: params.slug }),
  head: ({ loaderData }) => ({ meta: loaderData ? [{ title: loaderData.title }] : [] }),
  component: FaqPage,
})

function FaqPage() {
  const faq = Route.useLoaderData()
  return (
    <>
      <h1>{faq.title}</h1>
      <p>{faq.body}</p>
    </>
  )
}
