import 'server-only'
import { get } from './api'
import type { Faq } from './types'

// 'use cache' を付けた結果は、ビルドのときに HTML に入る。既定では15分で作り直しの対象になる
export async function getFaqs() {
  'use cache'
  return get<Pick<Faq, 'slug' | 'title'>[]>('/faqs')
}

export async function getFaq(slug: string) {
  'use cache'
  return get<Faq>(`/faqs/${encodeURIComponent(slug)}`)
}
