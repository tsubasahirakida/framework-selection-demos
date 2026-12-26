import { NextResponse, type NextRequest } from 'next/server'

// ページの描画が始まると、応答の状態は 200 に決まる。ない FAQ は、その前に 404 にする
export async function proxy(request: NextRequest) {
  const slug = request.nextUrl.pathname.split('/')[2]
  // API に届かないときは通す。前もって作った FAQ は、API が止まっていても返せる
  const response = await fetch(`${process.env.API_URL}/faqs/${slug}`).catch(() => undefined)
  // ない URL へ書き換えると、app/not-found.tsx が 404 で返る
  if (response?.status === 404) return NextResponse.rewrite(new URL('/404', request.url))
}

export const config = { matcher: '/faqs/:slug' }
