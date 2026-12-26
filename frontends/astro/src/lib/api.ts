import { getSecret } from 'astro:env/server'

export type Faq = { slug: string; title: string; body: string }

// 静的な出力では、ビルドのときにだけ呼ばれる
export async function get<T>(path: string) {
  const response = await fetch(`${getSecret('API_URL') ?? 'http://127.0.0.1:3000'}${path}`)
  if (!response.ok) throw new Error(`${path} -> ${response.status}`)
  return (await response.json()) as T
}
