import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Mailer } from '@nestjs/mail';
import type { Job } from 'bullmq';
import { replyMailQueue, type ReplyMail } from './reply-mail.queue.js';

// 投入されたジョブを実行する。失敗（例外）の再送は BullMQ が行う
@Processor(replyMailQueue)
export class ReplyMailProcessor extends WorkerHost {
  constructor(private readonly mailer: Mailer) {
    super();
  }

  async process(job: Job<ReplyMail>) {
    await this.mailer.send(job.data);
  }
}
