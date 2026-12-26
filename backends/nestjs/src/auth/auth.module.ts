import { Module } from '@nestjs/common';
import { UsersModule } from '../users/users.module.js';
import { AuthController } from './auth.controller.js';
import { SessionAuth } from './session-auth.provider.js';
import { DrizzleSessionStore } from './session.store.js';

@Module({
  imports: [UsersModule],
  controllers: [AuthController],
  providers: [SessionAuth, DrizzleSessionStore],
})
export class AuthModule {}
