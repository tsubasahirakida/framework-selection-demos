package main

import (
	"database/sql"
	"errors"
	"slices"
	"time"
)

type Status string

func (s Status) valid() bool { return slices.Contains([]Status{"open", "answered", "closed"}, s) }

type Priority string

func (p Priority) valid() bool { return slices.Contains([]Priority{"low", "normal", "high"}, p) }

type Ticket struct {
	ID            int64    `json:"id"`
	Subject       string   `json:"subject"`
	CustomerEmail string   `json:"customerEmail"`
	Status        Status   `json:"status"`
	Priority      Priority `json:"priority"`
	AssigneeID    *int64   `json:"assigneeId"` // nil は JSON の null（未担当）
	CreatedAt     string   `json:"createdAt"`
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
	Status   Status
	Priority Priority
}

const ticketColumns = "id, subject, customer_email, status, priority, assignee_id, created_at"

// Scan は、ticketColumns の順に詰め替える
func scanTicket(row interface{ Scan(...any) error }) (Ticket, error) {
	var t Ticket
	err := row.Scan(&t.ID, &t.Subject, &t.CustomerEmail, &t.Status, &t.Priority, &t.AssigneeID, &t.CreatedAt)
	return t, err
}

func findTicket(db *sql.DB, id int64) (Ticket, error) {
	ticket, err := scanTicket(db.QueryRow("SELECT "+ticketColumns+" FROM tickets WHERE id = ?", id))
	if errors.Is(err, sql.ErrNoRows) {
		return Ticket{}, errNotFound
	}
	return ticket, err
}

// 見えるのは、自分の担当と未担当だけ
func (t Ticket) visibleTo(userID int64) bool { return t.AssigneeID == nil || *t.AssigneeID == userID }

func listTickets(db *sql.DB, userID int64, filter ticketFilter) ([]Ticket, error) {
	rows, err := db.Query(
		"SELECT "+ticketColumns+` FROM tickets
		 WHERE (assignee_id IS NULL OR assignee_id = :user)
		   AND (:status = '' OR status = :status) AND (:priority = '' OR priority = :priority)
		 ORDER BY created_at DESC, id DESC`,
		sql.Named("user", userID),
		sql.Named("status", filter.Status),
		sql.Named("priority", filter.Priority),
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

// 返信と、客へ送るメールのジョブを、まとめて保存する
func addStaffReply(db *sql.DB, ticket Ticket, body string) (Message, error) {
	var message Message
	err := transaction(db, func(tx *sql.Tx) error {
		if _, err := tx.Exec("UPDATE tickets SET status = 'answered' WHERE id = ?", ticket.ID); err != nil {
			return err
		}
		if err := enqueueMail(tx, ticket.CustomerEmail, "Re: "+ticket.Subject, body); err != nil {
			return err
		}
		var err error
		message, err = addMessage(tx, ticket.ID, "staff", body)
		return err
	})
	return message, err
}

func updateTicket(db *sql.DB, id int64, patch ticketPatch) (Ticket, error) {
	_, err := db.Exec(
		"UPDATE tickets SET status = coalesce(?, status), priority = coalesce(?, priority) WHERE id = ?",
		patch.Status, patch.Priority, id,
	)
	if err != nil {
		return Ticket{}, err
	}
	// assigneeId は null（担当を外す）も指定できるので、coalesce を使わない
	if patch.AssigneeID != nil {
		if _, err := db.Exec("UPDATE tickets SET assignee_id = ? WHERE id = ?", patch.assignee, id); err != nil {
			return Ticket{}, err
		}
	}
	return findTicket(db, id)
}
