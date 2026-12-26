import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.useSecurityHeaders();
  // 別オリジンからの状態変更を 403 で断る
  app.enableCsrfProtection();
  await app.listen(process.env.PORT ?? 3000, '127.0.0.1');
}
await bootstrap();
