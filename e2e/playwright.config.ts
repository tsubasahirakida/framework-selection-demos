import { defineConfig } from '@playwright/test'

// どの変更まで入ったか（0 = 最初の版）。ONLY=faq は、FAQ だけの実装に使う
const change = Number(process.env.CHANGE ?? '0')
const faqOnly = process.env.ONLY === 'faq'

const files = [
  'faq.spec.ts',
  ...(faqOnly ? [] : ['tickets.spec.ts']),
  ...(!faqOnly && change >= 1 ? ['priority.spec.ts'] : []),
  ...(!faqOnly && change >= 2 ? ['login.spec.ts'] : []),
  ...(change >= 3 ? ['html.spec.ts'] : []),
]

export default defineConfig({
  testDir: '.',
  testMatch: files,
  outputDir: process.env.E2E_OUTPUT ?? 'test-results',
  fullyParallel: true,
  workers: 2,
  timeout: 20_000,
  reporter: 'list',
  // 画面のサーバは UTC で動かす（scripts/e2e.ts）。時間帯の指定忘れは、表示のずれになって現れる
  use: { baseURL: process.env.BASE_URL, browserName: 'chromium', timezoneId: 'Asia/Tokyo' },
})
