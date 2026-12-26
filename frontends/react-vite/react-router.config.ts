import type { Config } from '@react-router/dev/config'

export default {
  appDirectory: 'src',
  // 画面用のサーバは持たず、静的なファイルだけを出す
  ssr: false,
  // FAQ は、ビルドのときに API から取って HTML にする
  async prerender() {
    const response = await fetch(`${process.env.API_URL ?? 'http://127.0.0.1:3000'}/faqs`)
    const faqs = (await response.json()) as { slug: string }[]
    return ['/faqs', ...faqs.map((faq) => `/faqs/${faq.slug}`)]
  },
} satisfies Config
