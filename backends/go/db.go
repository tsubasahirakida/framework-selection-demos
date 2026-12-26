package main

import (
	"database/sql"
	"fmt"

	_ "modernc.org/sqlite" // database/sql に "sqlite" という名前で登録する
)

// 配列の順に1回ずつ実行する。どこまで実行したかは user_version に持つ
var migrations = []string{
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
}

func openDatabase(path string) (*sql.DB, error) {
	// _pragma は接続のたびに実行される。_txlock は書き込みの取り合いで失敗しないため
	db, err := sql.Open("sqlite", path+"?_pragma=foreign_keys(1)&_pragma=journal_mode(WAL)"+
		"&_pragma=busy_timeout(5000)&_txlock=immediate")
	if err != nil {
		return nil, err
	}
	return db, migrate(db)
}

func migrate(db *sql.DB) error {
	var version int
	if err := db.QueryRow("PRAGMA user_version").Scan(&version); err != nil {
		return err
	}
	for i := version; i < len(migrations); i++ {
		err := transaction(db, func(tx *sql.Tx) error {
			if _, err := tx.Exec(migrations[i]); err != nil {
				return err
			}
			_, err := tx.Exec(fmt.Sprintf("PRAGMA user_version = %d", i+1))
			return err
		})
		if err != nil {
			return err
		}
	}
	return nil
}

func transaction(db *sql.DB, work func(*sql.Tx) error) error {
	tx, err := db.Begin()
	if err != nil {
		return err
	}
	// Commit のあとの Rollback は何もしない
	defer tx.Rollback()
	if err := work(tx); err != nil {
		return err
	}
	return tx.Commit()
}
