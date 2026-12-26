import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// 画面と API を同じオリジンで出すために、/api を API のサーバへ中継する
const proxy = {
  '/api': {
    target: process.env.API_URL ?? 'http://127.0.0.1:3000',
    rewrite: (path: string) => path.replace(/^\/api/, ''),
  },
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: { proxy },
  // vite preview は手元の確認用で、本番のサーバではない
  preview: { host: '127.0.0.1', port: Number(process.env.PORT ?? '4173'), strictPort: true, proxy },
})
