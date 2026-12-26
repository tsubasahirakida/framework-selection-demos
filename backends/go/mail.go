package main

import (
	"context"
	"database/sql"
	"errors"
	"log"
	"time"

	"github.com/wneessen/go-mail"
)

// 最初の1回と、再送3回
const maxAttempts = 4

type mailJob struct {
	id                       int64
	recipient, subject, body string
	attempts                 int
}

type mailer struct {
	db     *sql.DB
	client *mail.Client
	from   string
	retry  time.Duration
	wake   chan struct{}
}

func newMailer(db *sql.DB, host string, port int, from string, retry time.Duration) (*mailer, error) {
	client, err := mail.NewClient(host,
		mail.WithPort(port),
		mail.WithTLSPolicy(mail.NoTLS),
		mail.WithTimeout(10*time.Second),
	)
	if err != nil {
		return nil, err
	}
	return &mailer{db: db, client: client, from: from, retry: retry, wake: make(chan struct{}, 1)}, nil
}

// 返信の保存と同じトランザクションで呼ぶ
func enqueueMail(tx *sql.Tx, recipient, subject, body string) error {
	_, err := tx.Exec("INSERT INTO mail_jobs (recipient, subject, body, next_attempt_at) VALUES (?, ?, ?, ?)",
		recipient, subject, body, time.Now().UnixMilli())
	return err
}

// run を動かしている goroutine に知らせる。待たされない
func (m *mailer) notify() {
	select {
	case m.wake <- struct{}{}:
	default: // すでに知らせてある
	}
}

// run は1つの goroutine で動かすので、同じジョブを同時には送らない。
// 時刻の来た再送と、再起動の前に残ったジョブは、ticker で拾う
func (m *mailer) run() {
	ticker := time.NewTicker(min(m.retry, time.Second))
	defer ticker.Stop()
	for {
		if err := m.sendPending(); err != nil {
			log.Print(err)
		}
		select {
		case <-m.wake:
		case <-ticker.C:
		}
	}
}

func (m *mailer) sendPending() error {
	for {
		var job mailJob
		err := m.db.QueryRow(
			`SELECT id, recipient, subject, body, attempts FROM mail_jobs
			 WHERE status = 'pending' AND next_attempt_at <= ? ORDER BY id LIMIT 1`,
			time.Now().UnixMilli(),
		).Scan(&job.id, &job.recipient, &job.subject, &job.body, &job.attempts)
		if errors.Is(err, sql.ErrNoRows) {
			return nil
		}
		if err != nil {
			return err
		}
		if err := m.deliver(job); err != nil {
			return err
		}
	}
}

// 送って、結果を記録する。返すのは記録の失敗だけ
func (m *mailer) deliver(job mailJob) error {
	attempts, status := job.attempts+1, "sent"
	if err := m.send(job); err != nil {
		log.Printf("mail job %d: %d 回目が失敗: %v", job.id, attempts, err)
		status = "pending"
		if attempts >= maxAttempts {
			status = "failed"
		}
	}
	_, err := m.db.Exec("UPDATE mail_jobs SET status = ?, attempts = ?, next_attempt_at = ? WHERE id = ?",
		status, attempts, time.Now().Add(m.retry).UnixMilli(), job.id)
	return err
}

func (m *mailer) send(job mailJob) error {
	message := mail.NewMsg()
	if err := message.From(m.from); err != nil {
		return err
	}
	if err := message.To(job.recipient); err != nil {
		return err
	}
	message.Subject(job.subject)
	message.SetBodyString(mail.TypeTextPlain, job.body)
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	defer cancel()
	return m.client.DialAndSendWithContext(ctx, message)
}
