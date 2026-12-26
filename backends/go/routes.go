package main

import (
	"database/sql"
	"net/http"
	"strconv"
)

type app struct {
	db *sql.DB
}

func newHandler(db *sql.DB) http.Handler {
	a := &app{db: db}
	mux := http.NewServeMux()
	mux.Handle("GET /faqs", handler(a.listFaqs))
	mux.Handle("GET /faqs/{slug}", handler(a.getFaq))
	mux.Handle("POST /tickets", handler(a.createTicket))
	mux.Handle("GET /tickets", handler(a.listTickets))
	mux.Handle("GET /tickets/{id}", handler(a.getTicket))
	mux.Handle("POST /tickets/{id}/messages", handler(a.reply))
	mux.Handle("PATCH /tickets/{id}", handler(a.updateTicket))
	// どれにも当たらないときも、約束の形の JSON を返す
	mux.Handle("/", handler(func(http.ResponseWriter, *http.Request) error { return errNotFound }))
	return mux
}

func (a *app) listFaqs(w http.ResponseWriter, r *http.Request) error {
	faqs, err := listFaqs(a.db)
	if err != nil {
		return err
	}
	return writeJSON(w, http.StatusOK, faqs)
}

func (a *app) getFaq(w http.ResponseWriter, r *http.Request) error {
	faq, err := findFaq(a.db, r.PathValue("slug"))
	if err != nil {
		return err
	}
	return writeJSON(w, http.StatusOK, faq)
}

func (a *app) createTicket(w http.ResponseWriter, r *http.Request) error {
	var input newTicketInput
	if err := readJSON(w, r, &input); err != nil {
		return err
	}
	if err := input.validate(); err != nil {
		return err
	}
	ticket, err := createTicket(a.db, input)
	if err != nil {
		return err
	}
	return writeJSON(w, http.StatusCreated, ticket)
}

func (a *app) listTickets(w http.ResponseWriter, r *http.Request) error {
	query := r.URL.Query()
	var filter ticketFilter
	if query.Has("status") {
		filter.Status = Status(query.Get("status"))
		if !filter.Status.valid() {
			return invalid("status")
		}
	}
	if query.Has("priority") {
		filter.Priority = Priority(query.Get("priority"))
		if !filter.Priority.valid() {
			return invalid("priority")
		}
	}
	tickets, err := listTickets(a.db, filter)
	if err != nil {
		return err
	}
	return writeJSON(w, http.StatusOK, tickets)
}

// パスの {id} の問い合わせを返す。なければ errNotFound
func (a *app) ticketFromPath(r *http.Request) (Ticket, error) {
	id, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
	if err != nil || id <= 0 {
		return Ticket{}, errNotFound
	}
	return findTicket(a.db, id)
}

func (a *app) getTicket(w http.ResponseWriter, r *http.Request) error {
	ticket, err := a.ticketFromPath(r)
	if err != nil {
		return err
	}
	messages, err := listMessages(a.db, ticket.ID)
	if err != nil {
		return err
	}
	// Ticket を埋め込むと、JSON では項目が同じ階層に並ぶ
	return writeJSON(w, http.StatusOK, struct {
		Ticket
		Messages []Message `json:"messages"`
	}{ticket, messages})
}

func (a *app) reply(w http.ResponseWriter, r *http.Request) error {
	ticket, err := a.ticketFromPath(r)
	if err != nil {
		return err
	}
	var input replyInput
	if err := readJSON(w, r, &input); err != nil {
		return err
	}
	if err := input.validate(); err != nil {
		return err
	}
	message, err := addStaffReply(a.db, ticket.ID, input.Body)
	if err != nil {
		return err
	}
	return writeJSON(w, http.StatusCreated, message)
}

func (a *app) updateTicket(w http.ResponseWriter, r *http.Request) error {
	ticket, err := a.ticketFromPath(r)
	if err != nil {
		return err
	}
	var patch ticketPatch
	if err := readJSON(w, r, &patch); err != nil {
		return err
	}
	if err := patch.validate(); err != nil {
		return err
	}
	updated, err := updateTicket(a.db, ticket.ID, patch)
	if err != nil {
		return err
	}
	return writeJSON(w, http.StatusOK, updated)
}
