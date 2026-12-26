import { createServerFn } from '@tanstack/react-start'
import { get } from './api.server'
import type { Faq } from './types'

export const listFaqs = createServerFn().handler(() => get<Pick<Faq, 'slug' | 'title'>[]>('/faqs'))

export const getFaq = createServerFn()
  .validator((slug: string) => slug)
  .handler(({ data }) => get<Faq>(`/faqs/${encodeURIComponent(data)}`))
