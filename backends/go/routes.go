package main

import (
	"database/sql"
	"net/http"
	"strconv"
)

type app struct {
	db     *sql.DB
	mailer *mailer
}

func newHandler(db *sql.DB, mailer *mailer) http.Handler {
	a := &app{db: db, mailer: mailer}
	mux := http.NewServeMux()
	mux.Handle("GET /faqs", handler(a.listFaqs))
	mux.Handle("GET /faqs/{slug}", handler(a.getFaq))
	mux.Handle("POST /tickets", handler(a.createTicket))
	mux.Handle("POST /login", handler(a.login))
	mux.Handle("POST /logout", handler(a.logout))
	mux.Handle("GET /me", a.requireLogin(a.me))
	mux.Handle("GET /tickets", a.requireLogin(a.listTickets))
	mux.Handle("GET /tickets/{id}", a.requireLogin(a.getTicket))
	mux.Handle("POST /tickets/{id}/messages", a.requireLogin(a.reply))
	mux.Handle("PATCH /tickets/{id}", a.requireLogin(a.updateTicket))
	// どれにも当たらないときも、約束の形の JSON を返す
	mux.Handle("/", handler(func(http.ResponseWriter, *http.Request) error { return errNotFound }))

	// 別オリジンからの状態変更を、どのハンドラよりも先に断る
	protection := http.NewCrossOriginProtection()
	protection.SetDenyHandler(handler(func(http.ResponseWriter, *http.Request) error { return errForbidden }))
	return protection.Handler(mux)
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

func (a *app) login(w http.ResponseWriter, r *http.Request) error {
	var input loginInput
	if err := readJSON(w, r, &input); err != nil {
		return err
	}
	if err := input.validate(); err != nil {
		return err
	}
	user, err := authenticate(a.db, input.Email, input.Password)
	if err != nil {
		return err
	}
	if err := deleteSession(a.db, r); err != nil {
		return err
	}
	if err := startSession(a.db, w, user.ID); err != nil {
		return err
	}
	return writeJSON(w, http.StatusOK, user)
}

func (a *app) logout(w http.ResponseWriter, r *http.Request) error {
	if err := deleteSession(a.db, r); err != nil {
		return err
	}
	// MaxAge が負なら、ブラウザに Cookie を消させる
	http.SetCookie(w, sessionCookie("", -1))
	w.WriteHeader(http.StatusNoContent)
	return nil
}

func (a *app) me(w http.ResponseWriter, r *http.Request, user User) error {
	return writeJSON(w, http.StatusOK, user)
}

func (a *app) listTickets(w http.ResponseWriter, r *http.Request, user User) error {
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
	tickets, err := listTickets(a.db, user.ID, filter)
	if err != nil {
		return err
	}
	return writeJSON(w, http.StatusOK, tickets)
}

// パスの {id} の問い合わせを返す。ない、または見えないときは errNotFound
func (a *app) ticketFromPath(r *http.Request, user User) (Ticket, error) {
	id, err := strconv.ParseInt(r.PathValue("id"), 10, 64)
	if err != nil || id <= 0 {
		return Ticket{}, errNotFound
	}
	ticket, err := findTicket(a.db, id)
	if err != nil {
		return Ticket{}, err
	}
	if !ticket.visibleTo(user.ID) {
		return Ticket{}, errNotFound
	}
	return ticket, nil
}

func (a *app) getTicket(w http.ResponseWriter, r *http.Request, user User) error {
	ticket, err := a.ticketFromPath(r, user)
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

func (a *app) reply(w http.ResponseWriter, r *http.Request, user User) error {
	ticket, err := a.ticketFromPath(r, user)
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
	message, err := addStaffReply(a.db, ticket, input.Body)
	if err != nil {
		return err
	}
	// 送信は待たない
	a.mailer.notify()
	return writeJSON(w, http.StatusCreated, message)
}

func (a *app) updateTicket(w http.ResponseWriter, r *http.Request, user User) error {
	ticket, err := a.ticketFromPath(r, user)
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
	if patch.assignee != nil {
		exists, err := userExists(a.db, *patch.assignee)
		if err != nil {
			return err
		}
		if !exists {
			return invalid("assigneeId")
		}
	}
	updated, err := updateTicket(a.db, ticket.ID, patch)
	if err != nil {
		return err
	}
	return writeJSON(w, http.StatusOK, updated)
}
