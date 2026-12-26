package main

import (
	"database/sql"
	"errors"
	"slices"
	"time"
)

type Status string

func (s Status) valid() bool { return slices.Contains([]Status{"open", "answered", "closed"}, s) }

type Ticket struct {
	ID            int64  `json:"id"`
	Subject       string `json:"subject"`
	CustomerEmail string `json:"customerEmail"`
	Status        Status `json:"status"`
	CreatedAt     string `json:"createdAt"`
}

type Message struct {
	ID        int64  `json:"id"`
	TicketID  int64  `json:"ticketId"`
	Author    string `json:"author"`
	Body      string `json:"body"`
	CreatedAt string `json:"createdAt"`
}

// ゼロ値（空の文字列）は、絞り込まないという意味
type ticketFilter struct {
	Status Status
}

const ticketColumns = "id, subject, customer_email, status, created_at"

// Scan は、ticketColumns の順に詰め替える
func scanTicket(row interface{ Scan(...any) error }) (Ticket, error) {
	var t Ticket
	err := row.Scan(&t.ID, &t.Subject, &t.CustomerEmail, &t.Status, &t.CreatedAt)
	return t, err
}

func findTicket(db *sql.DB, id int64) (Ticket, error) {
	ticket, err := scanTicket(db.QueryRow("SELECT "+ticketColumns+" FROM tickets WHERE id = ?", id))
	if errors.Is(err, sql.ErrNoRows) {
		return Ticket{}, errNotFound
	}
	return ticket, err
}

func listTickets(db *sql.DB, filter ticketFilter) ([]Ticket, error) {
	rows, err := db.Query(
		"SELECT "+ticketColumns+` FROM tickets
		 WHERE (:status = '' OR status = :status)
		 ORDER BY created_at DESC, id DESC`,
		sql.Named("status", filter.Status),
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	tickets := []Ticket{}
	for rows.Next() {
		ticket, err := scanTicket(rows)
		if err != nil {
			return nil, err
		}
		tickets = append(tickets, ticket)
	}
	return tickets, rows.Err()
}

func listMessages(db *sql.DB, ticketID int64) ([]Message, error) {
	rows, err := db.Query(
		"SELECT id, ticket_id, author, body, created_at FROM messages WHERE ticket_id = ? ORDER BY created_at, id",
		ticketID,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	messages := []Message{}
	for rows.Next() {
		var m Message
		if err := rows.Scan(&m.ID, &m.TicketID, &m.Author, &m.Body, &m.CreatedAt); err != nil {
			return nil, err
		}
		messages = append(messages, m)
	}
	return messages, rows.Err()
}

func now() string { return time.Now().UTC().Format("2006-01-02T15:04:05.000Z") }

func addMessage(tx *sql.Tx, ticketID int64, author, body string) (Message, error) {
	m := Message{TicketID: ticketID, Author: author, Body: body, CreatedAt: now()}
	result, err := tx.Exec(
		"INSERT INTO messages (ticket_id, author, body, created_at) VALUES (?, ?, ?, ?)",
		m.TicketID, m.Author, m.Body, m.CreatedAt,
	)
	if err != nil {
		return Message{}, err
	}
	m.ID, err = result.LastInsertId()
	return m, err
}

func createTicket(db *sql.DB, input newTicketInput) (Ticket, error) {
	var id int64
	err := transaction(db, func(tx *sql.Tx) error {
		result, err := tx.Exec(
			"INSERT INTO tickets (subject, customer_email, created_at) VALUES (?, ?, ?)",
			input.Subject, input.CustomerEmail, now(),
		)
		if err != nil {
			return err
		}
		if id, err = result.LastInsertId(); err != nil {
			return err
		}
		_, err = addMessage(tx, id, "customer", input.Body)
		return err
	})
	if err != nil {
		return Ticket{}, err
	}
	return findTicket(db, id)
}

func addStaffReply(db *sql.DB, ticketID int64, body string) (Message, error) {
	var message Message
	err := transaction(db, func(tx *sql.Tx) error {
		if _, err := tx.Exec("UPDATE tickets SET status = 'answered' WHERE id = ?", ticketID); err != nil {
			return err
		}
		var err error
		message, err = addMessage(tx, ticketID, "staff", body)
		return err
	})
	return message, err
}

func updateTicket(db *sql.DB, id int64, patch ticketPatch) (Ticket, error) {
	_, err := db.Exec("UPDATE tickets SET status = coalesce(?, status) WHERE id = ?", patch.Status, id)
	if err != nil {
		return Ticket{}, err
	}
	return findTicket(db, id)
}
