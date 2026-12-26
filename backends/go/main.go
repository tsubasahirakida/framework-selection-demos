package main

import (
	"cmp"
	"log"
	"net/http"
	"os"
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

	// 既定のサーバは読み書きの時間に上限がないので、指定する
	server := &http.Server{
		Addr:         addr,
		Handler:      newHandler(db),
		ReadTimeout:  10 * time.Second,
		WriteTimeout: 10 * time.Second,
		IdleTimeout:  60 * time.Second,
	}
	log.Printf("http://%s", addr)
	log.Fatal(server.ListenAndServe())
}
