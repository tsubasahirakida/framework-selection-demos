package main

import (
	"database/sql"
	"errors"
)

type FaqSummary struct {
	Slug  string `json:"slug"`
	Title string `json:"title"`
}

type Faq struct {
	Slug  string `json:"slug"`
	Title string `json:"title"`
	Body  string `json:"body"`
}

func listFaqs(db *sql.DB) ([]FaqSummary, error) {
	rows, err := db.Query("SELECT slug, title FROM faqs ORDER BY slug")
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	// nil のスライスは JSON で null になるので、空の配列から始める
	faqs := []FaqSummary{}
	for rows.Next() {
		var faq FaqSummary
		if err := rows.Scan(&faq.Slug, &faq.Title); err != nil {
			return nil, err
		}
		faqs = append(faqs, faq)
	}
	return faqs, rows.Err()
}

func findFaq(db *sql.DB, slug string) (Faq, error) {
	var faq Faq
	err := db.QueryRow("SELECT slug, title, body FROM faqs WHERE slug = ?", slug).
		Scan(&faq.Slug, &faq.Title, &faq.Body)
	if errors.Is(err, sql.ErrNoRows) {
		return Faq{}, errNotFound
	}
	return faq, err
}
