import { and, asc, eq, lte } from 'drizzle-orm'
import nodemailer from 'nodemailer'
import { db } from './db/index.js'
import { mailJobs } from './db/schema.js'

// 最初の1回と、再送3回
const maxAttempts = 4

const retryMs = Number(process.env.MAIL_RETRY_MS ?? '60000')
const from = process.env.MAIL_FROM ?? 'support@example.com'
const transport = nodemailer.createTransport({
  host: process.env.SMTP_HOST ?? '127.0.0.1',
  port: Number(process.env.SMTP_PORT ?? '2525'),
  secure: false,
  ignoreTLS: true,
  connectionTimeout: 10_000,
  greetingTimeout: 10_000,
  socketTimeout: 10_000,
})

const nextJob = () =>
  db
    .select()
    .from(mailJobs)
    .where(and(eq(mailJobs.status, 'pending'), lte(mailJobs.nextAttemptAt, Date.now())))
    .orderBy(asc(mailJobs.id))
    .limit(1)
    .get()

async function deliver(job: typeof mailJobs.$inferSelect) {
  const attempts = job.attempts + 1
  const save = (patch: Partial<typeof mailJobs.$inferSelect>) =>
    db.update(mailJobs).set({ attempts, ...patch }).where(eq(mailJobs.id, job.id)).run()
  try {
    await transport.sendMail({ from, to: job.recipient, subject: job.subject, text: job.body })
    save({ status: 'sent' })
  } catch (error) {
    console.error(`mail job ${job.id}: ${attempts} 回目が失敗`, error)
    save({ status: attempts >= maxAttempts ? 'failed' : 'pending', nextAttemptAt: Date.now() + retryMs })
  }
}

let running = false

// 同じジョブを二重に送らないように、同時には1つだけ動かす
async function run() {
  if (running) return
  running = true
  try {
    for (let job = nextJob(); job; job = nextJob()) await deliver(job)
  } catch (error) {
    console.error(error)
  } finally {
    running = false
  }
}

// 応答を返したあとに送り始める
export const wakeMailer = () => void setImmediate(run)

// 再送の時刻が来たジョブと、再起動の前に残ったジョブを拾う
export const startMailer = () => void setInterval(run, Math.min(retryMs, 1000))
