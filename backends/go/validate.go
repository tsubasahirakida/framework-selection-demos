package main

import (
	"encoding/json"
	"net/mail"
	"strings"
	"unicode/utf8"
)

type newTicketInput struct {
	Subject       string `json:"subject"`
	CustomerEmail string `json:"customerEmail"`
	Body          string `json:"body"`
}

type replyInput struct {
	Body string `json:"body"`
}

// ポインタにすると、項目が送られていない（nil）と空の文字列を区別できる
type ticketPatch struct {
	Status   *Status   `json:"status"`
	Priority *Priority `json:"priority"`
	// null（担当を外す）と、送られていないことを区別するため、生の JSON で受ける
	AssigneeID json.RawMessage `json:"assigneeId"`
	assignee   *int64
}

type loginInput struct {
	Email    string `json:"email"`
	Password string `json:"password"`
}

// 前後の空白を除いた値が、空でなく上限以内なら true
func text(value *string, limit int) bool {
	*value = strings.TrimSpace(*value)
	return *value != "" && utf8.RuneCountInString(*value) <= limit
}

// 表示名の付いた形や、複数の宛先は認めない
func email(value *string) bool {
	if !text(value, 254) {
		return false
	}
	address, err := mail.ParseAddress(*value)
	return err == nil && address.Address == *value
}

func (in *newTicketInput) validate() error {
	var fields []string
	if !text(&in.Subject, 200) {
		fields = append(fields, "subject")
	}
	if !email(&in.CustomerEmail) {
		fields = append(fields, "customerEmail")
	}
	if !text(&in.Body, 10_000) {
		fields = append(fields, "body")
	}
	if fields != nil {
		return invalid(fields...)
	}
	return nil
}

func (in *replyInput) validate() error {
	if !text(&in.Body, 10_000) {
		return invalid("body")
	}
	return nil
}

func (p *ticketPatch) validate() error {
	if p.Status == nil && p.Priority == nil && p.AssigneeID == nil {
		return invalid("status", "priority", "assigneeId")
	}
	if p.AssigneeID != nil && json.Unmarshal(p.AssigneeID, &p.assignee) != nil {
		return invalid("assigneeId")
	}
	if p.Status != nil && !p.Status.valid() {
		return invalid("status")
	}
	if p.Priority != nil && !p.Priority.valid() {
		return invalid("priority")
	}
	return nil
}

// パスワードは、前後の空白も値の一部なので削らない
func (in *loginInput) validate() error {
	var fields []string
	if !text(&in.Email, 254) {
		fields = append(fields, "email")
	}
	if in.Password == "" {
		fields = append(fields, "password")
	}
	if fields != nil {
		return invalid(fields...)
	}
	return nil
}
