import { Module, ValidationPipe } from '@nestjs/common';
import { APP_FILTER, APP_PIPE } from '@nestjs/core';
import { AuthenticationModule } from '@nestjs/authentication';
import { DrizzleModule } from '@nestjs/drizzle';
import { AuthModule } from './auth/auth.module.js';
import { ApiExceptionFilter } from './common/api-exception.filter.js';
import { validationOptions } from './common/validation.js';
import { createDatabase } from './db/database.js';
import { FaqsModule } from './faqs/faqs.module.js';
import { TicketsModule } from './tickets/tickets.module.js';

@Module({
  imports: [
    DrizzleModule.forRootAsync({
      useFactory: () => ({ db: createDatabase() }),
    }),
    // 入れると、全部のルートがログイン必須になる。開けるルートに @Public() を付ける
    AuthenticationModule.forRoot({}),
    AuthModule,
    FaqsModule,
    TicketsModule,
  ],
  providers: [
    { provide: APP_PIPE, useValue: new ValidationPipe(validationOptions) },
    { provide: APP_FILTER, useClass: ApiExceptionFilter },
  ],
})
export class AppModule {}
