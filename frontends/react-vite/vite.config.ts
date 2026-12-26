import { reactRouter } from '@react-router/dev/vite'
import { existsSync, readFileSync } from 'node:fs'
import { defineConfig, type Plugin } from 'vite'

// 画面と API を同じオリジンで出すために、/api を API のサーバへ中継する
const proxy = {
  '/api': {
    target: process.env.API_URL ?? 'http://127.0.0.1:3000',
    rewrite: (path: string) => path.replace(/^\/api/, ''),
  },
}

// FAQ の配り方。本番では、置き場所の設定に同じ決まりを書く
const faqPages: Plugin = {
  name: 'faq-pages',
  configurePreviewServer(server) {
    // ビルド中の前もって作る処理も preview のサーバを使うので、そのときは何もしない
    if (process.env.IS_RR_BUILD_REQUEST === 'yes') return
    server.middlewares.use((req, res, next) => {
      const path = new URL(req.url ?? '/', 'http://localhost').pathname.replace(/\/$/, '')
      // /faqs/:slug のような画面の URL だけを扱う。.data などのファイルはそのまま
      if (!/^\/faqs(\/[^/.]+)?$/.test(path)) return next()
      // 前もって作った HTML があれば返し、なければ 404
      if (existsSync(`build/client${path}/index.html`)) {
        req.url = `${path}/index.html`
        return next()
      }
      res.writeHead(404, { 'content-type': 'text/html; charset=utf-8' }).end(readFileSync('build/client/404.html'))
    })
  },
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [reactRouter(), faqPages],
  server: { proxy },
  // vite preview は手元の確認用で、本番のサーバではない
  preview: { host: '127.0.0.1', port: Number(process.env.PORT ?? '4173'), strictPort: true, proxy },
})
