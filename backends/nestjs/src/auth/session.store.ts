import {
  AuthenticationStorage,
  type SessionRecord,
  type SessionStore,
} from '@nestjs/authentication';
import { Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, eq, lt } from 'drizzle-orm';
import type { Db } from '../db/database.js';
import { sessions } from '../db/schema.js';

// ない項目は null ではなく undefined で返すのが、この型の決まり
const toRecord = (row: typeof sessions.$inferSelect): SessionRecord => ({
  ...row,
  mfa: row.mfa ?? undefined,
  metadata: row.metadata ?? undefined,
});

// セッションをどこに置くかは自分で書く。登録しなければメモリに置かれる
@Injectable()
export class DrizzleSessionStore implements SessionStore {
  constructor(
    @InjectDrizzle() private readonly db: Db,
    storage: AuthenticationStorage,
  ) {
    storage.registerSource({ sessions: this });
  }

  async getSession(id: string) {
    const row = this.db
      .select()
      .from(sessions)
      .where(eq(sessions.id, id))
      .get();
    return row && toRecord(row);
  }

  async createSession(record: SessionRecord) {
    // 時刻は自分の時計で取らず、渡された記録の時刻を使う（保存先の決まり）
    this.db
      .delete(sessions)
      .where(lt(sessions.expiresAt, record.createdAt))
      .run();
    this.db.insert(sessions).values(record).run();
  }

  // 1つの条件つき UPDATE にする。読んでから書くと、消したセッションが戻る
  async touchSession(id: string, lastActiveAt: Date) {
    this.db
      .update(sessions)
      .set({ lastActiveAt })
      .where(and(eq(sessions.id, id), lt(sessions.lastActiveAt, lastActiveAt)))
      .run();
  }

  async deleteSession(id: string) {
    return (
      this.db.delete(sessions).where(eq(sessions.id, id)).run().changes > 0
    );
  }

  async listUserSessions(userId: string) {
    return this.db
      .select()
      .from(sessions)
      .where(eq(sessions.userId, userId))
      .all()
      .map(toRecord);
  }

  async deleteUserSessions(userId: string) {
    this.db.delete(sessions).where(eq(sessions.userId, userId)).run();
  }
}
