package main

import (
	"cmp"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"database/sql"
	"encoding/hex"
	"errors"
	"net/http"
	"os"
	"strings"
	"time"

	"golang.org/x/crypto/argon2"
)

type User struct {
	ID    int64  `json:"id"`
	Email string `json:"email"`
}

const sessionSeconds = 8 * 60 * 60

// パスワードは、塩を付けて argon2id にかけた値だけを持つ。
// 数値は OWASP の最小構成（メモリ 19 MiB、2回、並列度 1）
func hashPassword(password, salt string) string {
	key := argon2.IDKey([]byte(password), []byte(salt), 2, 19*1024, 1, 32)
	return salt + ":" + hex.EncodeToString(key)
}

func verifyPassword(password, stored string) bool {
	salt, _, _ := strings.Cut(stored, ":")
	return subtle.ConstantTimeCompare([]byte(hashPassword(password, salt)), []byte(stored)) == 1
}

func seedStaff(db *sql.DB) error {
	for _, name := range []string{"alice", "bob"} {
		_, err := db.Exec("INSERT OR IGNORE INTO users (email, password_hash) VALUES (?, ?)",
			name+"@example.com", hashPassword(name+"-password", rand.Text()))
		if err != nil {
			return err
		}
	}
	return nil
}

// いないメールでも argon2id を1回動かして、応答の時間に差が出にくくする
var dummyHash = hashPassword("dummy", rand.Text())

func authenticate(db *sql.DB, email, password string) (User, error) {
	var user User
	var stored string
	err := db.QueryRow("SELECT id, email, password_hash FROM users WHERE email = ?", email).
		Scan(&user.ID, &user.Email, &stored)
	if err != nil && !errors.Is(err, sql.ErrNoRows) {
		return User{}, err
	}
	matched := verifyPassword(password, cmp.Or(stored, dummyHash))
	if stored == "" || !matched {
		return User{}, errUnauthorized
	}
	return user, nil
}

// DB にはトークンそのものではなく、ハッシュを持つ
func digest(token string) string {
	sum := sha256.Sum256([]byte(token))
	return hex.EncodeToString(sum[:])
}

func sessionCookie(value string, maxAge int) *http.Cookie {
	return &http.Cookie{
		Name:     "session",
		Value:    value,
		Path:     "/",
		MaxAge:   maxAge,
		HttpOnly: true,
		SameSite: http.SameSiteLaxMode,
		Secure:   os.Getenv("COOKIE_SECURE") == "1",
	}
}

func startSession(db *sql.DB, w http.ResponseWriter, userID int64) error {
	token := rand.Text()
	_, err := db.Exec("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)",
		digest(token), userID, time.Now().Add(sessionSeconds*time.Second).UnixMilli())
	if err != nil {
		return err
	}
	http.SetCookie(w, sessionCookie(token, sessionSeconds))
	return nil
}

// 送られてきた Cookie のセッションを、サーバ側で消す
func deleteSession(db *sql.DB, r *http.Request) error {
	cookie, err := r.Cookie("session")
	if err != nil {
		return nil
	}
	_, err = db.Exec("DELETE FROM sessions WHERE token_hash = ?", digest(cookie.Value))
	return err
}

func currentUser(db *sql.DB, r *http.Request) (User, error) {
	cookie, err := r.Cookie("session")
	if err != nil {
		return User{}, errUnauthorized
	}
	var user User
	err = db.QueryRow(
		`SELECT users.id, users.email FROM sessions JOIN users ON users.id = sessions.user_id
		 WHERE sessions.token_hash = ? AND sessions.expires_at > ?`,
		digest(cookie.Value), time.Now().UnixMilli(),
	).Scan(&user.ID, &user.Email)
	if errors.Is(err, sql.ErrNoRows) {
		return User{}, errUnauthorized
	}
	return user, err
}

func userExists(db *sql.DB, id int64) (bool, error) {
	var exists bool
	err := db.QueryRow("SELECT EXISTS (SELECT 1 FROM users WHERE id = ?)", id).Scan(&exists)
	return exists, err
}

// ログインが要るハンドラは、引数で担当者を受け取る
type userHandler func(http.ResponseWriter, *http.Request, User) error

func (a *app) requireLogin(next userHandler) handler {
	return func(w http.ResponseWriter, r *http.Request) error {
		user, err := currentUser(a.db, r)
		if err != nil {
			return err
		}
		return next(w, r, user)
	}
}
