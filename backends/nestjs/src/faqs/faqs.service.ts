import { Injectable, NotFoundException, OnModuleInit } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { eq } from 'drizzle-orm';
import type { Db } from '../db/database.js';
import { faqs } from '../db/schema.js';

const initialFaqs = [
  {
    slug: 'password-reset',
    title: 'パスワードを忘れたとき',
    body: 'ログイン画面の「パスワードを忘れた」から、登録したメールアドレスを送ってください。',
  },
  {
    slug: 'delete-account',
    title: 'アカウントを削除するとき',
    body: '設定の画面から削除を申し込めます。削除すると元に戻せません。',
  },
];

@Injectable()
export class FaqsService implements OnModuleInit {
  constructor(@InjectDrizzle() private readonly db: Db) {}

  onModuleInit() {
    this.db.insert(faqs).values(initialFaqs).onConflictDoNothing().run();
  }

  list() {
    return this.db
      .select({ slug: faqs.slug, title: faqs.title })
      .from(faqs)
      .all();
  }

  findOne(slug: string) {
    const faq = this.db.select().from(faqs).where(eq(faqs.slug, slug)).get();
    if (!faq) throw new NotFoundException();
    return faq;
  }
}
