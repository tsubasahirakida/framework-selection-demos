import { Hono } from 'hono'

// ルートは、メソッドをつなげて書く（型が画面に届く条件）
const app = new Hono().get('/tickets', (c) => c.json([{ id: 1, subject: 'ログインできない' }]))

export default app
export type AppType = typeof app
