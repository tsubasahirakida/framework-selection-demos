// 第12章の Hono の API と、第6章の SPA のビルド結果を、1つのサーバで出す
import { serve } from '@hono/node-server'
import { serveStatic } from '@hono/node-server/serve-static'
import { Hono } from 'hono'
import { mount } from 'hono/mount'
import api from './dist/app.js'
import { startMailer } from './dist/mail.js'

const app = new Hono()
app.all('/api/*', mount(api.fetch)) // API は /api の下
app.use('*', serveStatic({ root: './client' })) // ビルドしたファイル
app.get('*', serveStatic({ path: './client/index.html' })) // 画面の中の URL

startMailer()
serve({ fetch: app.fetch, port: Number(process.env.PORT), hostname: '127.0.0.1' })
