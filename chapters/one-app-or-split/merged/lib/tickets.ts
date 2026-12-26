// 1つのアプリ：画面が、この関数を直接呼ぶ
import { DatabaseSync } from 'node:sqlite'

const db = new DatabaseSync(':memory:')
db.exec(`
  CREATE TABLE tickets (id INTEGER PRIMARY KEY, subject TEXT NOT NULL);
  INSERT INTO tickets (subject) VALUES ('ログインできない');
`)

export type Ticket = { id: number; subject: string }

// 行と型の対応は、手で書く
export function listTickets(): Ticket[] {
  return db
    .prepare('SELECT * FROM tickets ORDER BY id DESC')
    .all()
    .map((row) => ({ id: row.id as number, subject: row.subject as string }))
}
