import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { SmtpTransport } from '@nestjs/mail';

// ジョブは Redis に残るので、DB ごとに名前空間を分ける。
// 同じ Redis を使っていても、別の DB で起動したサーバのジョブは混ざらない
function queuePrefix() {
  if (process.env.QUEUE_PREFIX) return process.env.QUEUE_PREFIX;
  const database = resolve(process.env.DATABASE_PATH ?? 'app.sqlite3');
  const hash = createHash('sha256').update(database).digest('hex');
  return `inquiry-${hash.slice(0, 12)}`;
}

export const queueOptions = () => ({
  connection: {
    host: process.env.REDIS_HOST ?? '127.0.0.1',
    port: Number(process.env.REDIS_PORT ?? '6379'),
  },
  prefix: queuePrefix(),
});

export const mailOptions = () => ({
  transport: new SmtpTransport({
    host: process.env.SMTP_HOST ?? '127.0.0.1',
    port: Number(process.env.SMTP_PORT ?? '2525'),
    // 試験用の SMTP サーバに合わせる。本番では外して、暗号化を必須にする
    startTls: 'never',
  }),
  from: process.env.MAIL_FROM ?? 'support@example.com',
  // 再送は BullMQ に任せる。ここでも再送すると、回数が掛け算になる
  retry: false as const,
});
