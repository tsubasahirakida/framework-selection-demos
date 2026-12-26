import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { ReplyMailProcessor } from './reply-mail.processor.js';
import { replyMailQueue } from './reply-mail.queue.js';

@Module({
  imports: [
    BullModule.registerQueueAsync({
      name: replyMailQueue,
      useFactory: () => ({
        defaultJobOptions: {
          // 最初の1回と、再送3回
          attempts: 4,
          backoff: {
            type: 'fixed',
            delay: Number(process.env.MAIL_RETRY_MS ?? '60000'),
          },
          removeOnComplete: true,
        },
      }),
    }),
  ],
  providers: [ReplyMailProcessor],
  exports: [BullModule],
})
export class ReplyMailModule {}
