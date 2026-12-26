import { DatabaseSync } from 'node:sqlite'

// 配列の順に1回ずつ実行する。どこまで実行したかは user_version に持つ
const migrations = [
  `
  CREATE TABLE faqs (slug TEXT PRIMARY KEY, title TEXT NOT NULL, body TEXT NOT NULL);
  CREATE TABLE tickets (
    id INTEGER PRIMARY KEY,
    subject TEXT NOT NULL,
    customer_email TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'answered', 'closed')),
    created_at TEXT NOT NULL
  );
  CREATE TABLE messages (
    id INTEGER PRIMARY KEY,
    ticket_id INTEGER NOT NULL REFERENCES tickets (id),
    author TEXT NOT NULL CHECK (author IN ('customer', 'staff')),
    body TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
  INSERT INTO faqs VALUES
    ('password-reset', 'パスワードを忘れたとき', 'ログイン画面の「パスワードを忘れた」から、登録したメールアドレスを送ってください。'),
    ('delete-account', 'アカウントを削除するとき', '設定の画面から削除を申し込めます。削除すると元に戻せません。');
  `,
  // 変更1：既にある行は DEFAULT の normal になる
  `
  ALTER TABLE tickets ADD COLUMN priority TEXT NOT NULL DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'high'));
  `,
  // 変更2：担当者、セッション、担当
  `
  CREATE TABLE users (id INTEGER PRIMARY KEY, email TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL);
  CREATE TABLE sessions (
    token_hash TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users (id),
    expires_at INTEGER NOT NULL
  );
  ALTER TABLE tickets ADD COLUMN assignee_id INTEGER REFERENCES users (id);
  `,
  // 変更3：送るメール
  `
  CREATE TABLE mail_jobs (
    id INTEGER PRIMARY KEY,
    recipient TEXT NOT NULL,
    subject TEXT NOT NULL,
    body TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'failed')),
    attempts INTEGER NOT NULL DEFAULT 0,
    next_attempt_at INTEGER NOT NULL
  );
  `,
]

export function transaction<T>(db: DatabaseSync, work: () => T): T {
  db.exec('BEGIN')
  try {
    const result = work()
    db.exec('COMMIT')
    return result
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}

export function openDatabase(path: string) {
  const db = new DatabaseSync(path)
  db.exec('PRAGMA journal_mode = WAL')
  db.exec('PRAGMA foreign_keys = ON')
  const { user_version } = db.prepare('PRAGMA user_version').get() as { user_version: number }
  migrations.slice(user_version).forEach((sql, index) => {
    transaction(db, () => {
      db.exec(sql)
      db.exec(`PRAGMA user_version = ${user_version + index + 1}`)
    })
  })
  return db
}
