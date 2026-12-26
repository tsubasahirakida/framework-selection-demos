package main

import (
	"cmp"
	"log"
	"net/http"
	"os"
	"strconv"
	"time"
)

func main() {
	addr := "127.0.0.1:" + cmp.Or(os.Getenv("PORT"), "3000")
	db, err := openDatabase(cmp.Or(os.Getenv("DATABASE_PATH"), "app.sqlite3"))
	if err != nil {
		log.Fatal(err)
	}
	defer db.Close()
	if err := seedStaff(db); err != nil {
		log.Fatal(err)
	}

	smtpPort, err := strconv.Atoi(cmp.Or(os.Getenv("SMTP_PORT"), "2525"))
	if err != nil {
		log.Fatal(err)
	}
	retryMs, err := strconv.Atoi(cmp.Or(os.Getenv("MAIL_RETRY_MS"), "60000"))
	if err != nil {
		log.Fatal(err)
	}
	mailer, err := newMailer(db, cmp.Or(os.Getenv("SMTP_HOST"), "127.0.0.1"), smtpPort,
		cmp.Or(os.Getenv("MAIL_FROM"), "support@example.com"), time.Duration(retryMs)*time.Millisecond)
	if err != nil {
		log.Fatal(err)
	}
	// 応答とは別の goroutine で送る
	go mailer.run()

	// 既定のサーバは読み書きの時間に上限がないので、指定する
	server := &http.Server{
		Addr:         addr,
		Handler:      newHandler(db, mailer),
		ReadTimeout:  10 * time.Second,
		WriteTimeout: 10 * time.Second,
		IdleTimeout:  60 * time.Second,
	}
	log.Printf("http://%s", addr)
	log.Fatal(server.ListenAndServe())
}
