import { CurrentUser, Public, SignInService } from '@nestjs/authentication';
import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  UnauthorizedException,
} from '@nestjs/common';
import { UsersService, type User } from '../users/users.service.js';
import { LoginDto } from './auth.dto.js';

@Controller()
export class AuthController {
  constructor(
    private readonly usersService: UsersService,
    private readonly signInService: SignInService,
  ) {}

  @Public()
  @Post('login')
  @HttpCode(200)
  async login(@Body() { email, password }: LoginDto) {
    const user = await this.usersService.verify(email, password);
    if (!user) throw new UnauthorizedException();
    // セッションを作り、Cookie を応答に付ける
    await this.signInService.signIn(String(user.id), { method: 'password' });
    return user;
  }

  @Public()
  @Post('logout')
  @HttpCode(204)
  async logout() {
    await this.signInService.signOut();
  }

  @Get('me')
  me(@CurrentUser() user: User) {
    return user;
  }
}
