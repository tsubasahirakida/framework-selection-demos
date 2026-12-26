import Database from 'better-sqlite3'
import { drizzle } from 'drizzle-orm/better-sqlite3'
import { migrate } from 'drizzle-orm/better-sqlite3/migrator'
import { faqs } from './schema.js'

const sqlite = new Database(process.env.DATABASE_PATH ?? 'app.sqlite3')
sqlite.pragma('journal_mode = WAL')

export const db = drizzle(sqlite)

migrate(db, { migrationsFolder: './drizzle' })

db.insert(faqs)
  .values([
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
  ])
  .onConflictDoNothing()
  .run()
