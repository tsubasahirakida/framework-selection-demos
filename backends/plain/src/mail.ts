import type { DatabaseSync } from 'node:sqlite'
import nodemailer from 'nodemailer'

// 最初の1回と、再送3回
const maxAttempts = 4

type Job = { id: number; recipient: string; subject: string; body: string; attempts: number }
type Config = { host: string; port: number; from: string; retryMs: number }

export type Mailer = ReturnType<typeof createMailer>

export function createMailer(db: DatabaseSync, { host, port, from, retryMs }: Config) {
  const transport = nodemailer.createTransport({
    host,
    port,
    secure: false,
    ignoreTLS: true,
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 10_000,
  })
  let running = false

  const nextJob = () =>
    db
      .prepare("SELECT * FROM mail_jobs WHERE status = 'pending' AND next_attempt_at <= ? ORDER BY id LIMIT 1")
      .get(Date.now()) as Job | undefined

  async function deliver(job: Job) {
    const attempts = job.attempts + 1
    try {
      await transport.sendMail({ from, to: job.recipient, subject: job.subject, text: job.body })
      db.prepare("UPDATE mail_jobs SET status = 'sent', attempts = ? WHERE id = ?").run(attempts, job.id)
    } catch (error) {
      console.error(`mail job ${job.id}: ${attempts} 回目が失敗`, error)
      db.prepare('UPDATE mail_jobs SET status = ?, attempts = ?, next_attempt_at = ? WHERE id = ?')
        .run(attempts >= maxAttempts ? 'failed' : 'pending', attempts, Date.now() + retryMs, job.id)
    }
  }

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

  return {
    // 返信の保存と同じトランザクションで呼ぶ
    enqueue(recipient: string, subject: string, body: string) {
      db.prepare('INSERT INTO mail_jobs (recipient, subject, body, next_attempt_at) VALUES (?, ?, ?, ?)')
        .run(recipient, subject, body, Date.now())
    },
    // 応答を返したあとに送り始める
    wake: () => void setImmediate(run),
    // 再送の時刻が来たジョブと、再起動の前に残ったジョブを拾う
    start: () => void setInterval(run, Math.min(retryMs, 1000)),
  }
}
