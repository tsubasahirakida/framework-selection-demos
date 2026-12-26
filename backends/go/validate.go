package main

import (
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
	if p.Status == nil && p.Priority == nil {
		return invalid("status", "priority")
	}
	if p.Status != nil && !p.Status.valid() {
		return invalid("status")
	}
	if p.Priority != nil && !p.Priority.valid() {
		return invalid("priority")
	}
	return nil
}
