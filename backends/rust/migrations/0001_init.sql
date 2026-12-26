CREATE TABLE faqs (slug TEXT NOT NULL PRIMARY KEY, title TEXT NOT NULL, body TEXT NOT NULL);
CREATE TABLE tickets (
  id INTEGER NOT NULL PRIMARY KEY,
  subject TEXT NOT NULL,
  customer_email TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'answered', 'closed')),
  created_at TEXT NOT NULL
);
CREATE TABLE messages (
  id INTEGER NOT NULL PRIMARY KEY,
  ticket_id INTEGER NOT NULL REFERENCES tickets (id),
  author TEXT NOT NULL CHECK (author IN ('customer', 'staff')),
  body TEXT NOT NULL,
  created_at TEXT NOT NULL
);
INSERT INTO faqs VALUES
  ('password-reset', 'パスワードを忘れたとき', 'ログイン画面の「パスワードを忘れた」から、登録したメールアドレスを送ってください。'),
  ('delete-account', 'アカウントを削除するとき', '設定の画面から削除を申し込めます。削除すると元に戻せません。');
