import { PasswordHasher } from '@nestjs/authentication';
import { Injectable, OnModuleInit } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { eq } from 'drizzle-orm';
import type { Db } from '../db/database.js';
import { users } from '../db/schema.js';

export type User = { id: number; email: string };

const initialUsers = [
  { email: 'alice@example.com', password: 'alice-password' },
  { email: 'bob@example.com', password: 'bob-password' },
];

@Injectable()
export class UsersService implements OnModuleInit {
  constructor(
    @InjectDrizzle() private readonly db: Db,
    private readonly passwordHasher: PasswordHasher,
  ) {}

  async onModuleInit() {
    for (const { email, password } of initialUsers) {
      const passwordHash = await this.passwordHasher.hash(password);
      this.db
        .insert(users)
        .values({ email, passwordHash })
        .onConflictDoNothing()
        .run();
    }
  }

  findById(id: number): User | null {
    const user = this.db
      .select({ id: users.id, email: users.email })
      .from(users)
      .where(eq(users.id, id))
      .get();
    return user ?? null;
  }

  exists(id: number) {
    return this.findById(id) !== null;
  }

  // メールとパスワードが合えば、ハッシュを除いた利用者を返す
  async verify(email: string, password: string): Promise<User | null> {
    const found = this.db
      .select()
      .from(users)
      .where(eq(users.email, email))
      .get();
    // いないメールでも、ダミーのハッシュを調べて応答の時間をそろえる
    const valid = await this.passwordHasher.verify(
      password,
      found?.passwordHash,
    );
    return valid && found ? { id: found.id, email: found.email } : null;
  }
}
