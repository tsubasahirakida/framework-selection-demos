package main

import (
	"encoding/json"
	"errors"
	"io"
	"log"
	"net/http"
)

// apiError は、約束の形のエラー応答になる
type apiError struct {
	status int
	Code   string   `json:"error"`
	Fields []string `json:"fields,omitzero"`
}

func (e *apiError) Error() string { return e.Code }

var (
	errNotFound     = &apiError{status: http.StatusNotFound, Code: "not_found"}
	errUnauthorized = &apiError{status: http.StatusUnauthorized, Code: "unauthorized"}
	errForbidden    = &apiError{status: http.StatusForbidden, Code: "forbidden"}
)

func invalid(fields ...string) *apiError {
	if fields == nil {
		fields = []string{}
	}
	return &apiError{status: http.StatusBadRequest, Code: "invalid", Fields: fields}
}

// handler はエラーを返せるハンドラ。エラーを応答にするのは、この1か所だけ
type handler func(http.ResponseWriter, *http.Request) error

func (h handler) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	err := h(w, r)
	if err == nil {
		return
	}
	apiErr, ok := errors.AsType[*apiError](err)
	if !ok {
		log.Print(err)
		apiErr = &apiError{status: http.StatusInternalServerError, Code: "internal"}
	}
	if err := writeJSON(w, apiErr.status, apiErr); err != nil {
		log.Print(err)
	}
}

func writeJSON(w http.ResponseWriter, status int, body any) error {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	return json.NewEncoder(w).Encode(body)
}

const maxBytes = 100_000

// readJSON は本文を構造体に読み込む。約束にない項目は無視する
func readJSON(w http.ResponseWriter, r *http.Request, into any) error {
	body, err := io.ReadAll(http.MaxBytesReader(w, r.Body, maxBytes))
	if err != nil {
		return invalid()
	}
	err = json.Unmarshal(body, into)
	// 型が違う項目は、その名前を返す
	if typeErr, ok := errors.AsType[*json.UnmarshalTypeError](err); ok && typeErr.Field != "" {
		return invalid(typeErr.Field)
	}
	if err != nil {
		return invalid()
	}
	return nil
}
