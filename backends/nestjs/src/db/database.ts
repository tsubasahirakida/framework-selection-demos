import Database from 'better-sqlite3';
import {
  drizzle,
  type BetterSQLite3Database,
} from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';

export type Db = BetterSQLite3Database;

// 起動のたびに、まだ当てていないマイグレーションを当てる
export function createDatabase() {
  const sqlite = new Database(process.env.DATABASE_PATH ?? 'app.sqlite3');
  sqlite.pragma('journal_mode = WAL');
  const db = drizzle(sqlite);
  migrate(db, { migrationsFolder: './drizzle' });
  return db;
}
