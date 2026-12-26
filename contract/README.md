# 共通テスト

どのバックエンドにも、同じ HTTP テストを当てます。テストは実装のコードを読み込みません。

## 実行

起動済みのサーバに当てます。`CHANGE` は、どの変更まで入ったか（0〜3）です。

```sh
BASE_URL=http://127.0.0.1:3000 CHANGE=2 node --test contract/contract.test.ts
```

起動からまとめて行うには `node scripts/test.ts plain 3` を使います。

## サーバが守る約束

### 環境変数

| 名前 | 内容 |
| --- | --- |
| `PORT` | 待ち受けるポート。`127.0.0.1` で受ける |
| `DATABASE_PATH` | SQLite のファイル。再起動しても同じ値を渡す |
| `SMTP_HOST`、`SMTP_PORT` | メールの送り先。認証も TLS もなし |
| `MAIL_RETRY_MS` | 送信に失敗してから次に試すまでの時間（ミリ秒） |

`CHANGE=3` のテストを起動済みのサーバに当てるときは、サーバとテストに同じ `SMTP_PORT` と `MAIL_RETRY_MS` を渡します。試験用の SMTP サーバはテストの中で立ち上がります。

### 初期データ

サーバが応答を始めた時点で、次が入っていることが必要です。入れ方（起動時、マイグレーション、シードのコマンド）は実装が決めます。何度起動しても増えないようにします。

- FAQ：`password-reset` と `delete-account` を含む
- 担当者（変更2から）：`alice@example.com` / `alice-password`、`bob@example.com` / `bob-password`

テストは、問い合わせが空だとは仮定しません。

### API

| メソッドとパス | 内容 | 成功 | 失敗 |
| --- | --- | --- | --- |
| `GET /faqs` | `{ slug, title }` の配列 | 200 | |
| `GET /faqs/:slug` | `{ slug, title, body }` | 200 | 404 |
| `POST /tickets` | `subject`、`customerEmail`、`body` から作り、問い合わせを返す | 201 | 400 |
| `GET /tickets?status=` | 問い合わせの配列。新しい順。ページ分割なし | 200 | 400 |
| `GET /tickets/:id` | 問い合わせに `messages`（古い順）を足したもの | 200 | 404 |
| `POST /tickets/:id/messages` | 担当者の返信。作ったメッセージを返し、`status` を `answered` にする | 201 | 400、404 |
| `PATCH /tickets/:id` | 送られた項目だけを変え、問い合わせを返す | 200 | 400、404 |

- 問い合わせ：`id`、`subject`、`customerEmail`、`status`（`open`、`answered`、`closed`）、`createdAt`（ISO 8601、UTC）
- メッセージ：`id`、`ticketId`、`author`（`customer`、`staff`）、`body`、`createdAt`
- エラー：`{ "error": "not_found" }`、`{ "error": "invalid", "fields": ["subject"] }`、`{ "error": "unauthorized" }`、`{ "error": "forbidden" }`
- 文字列の項目は、空と空白だけを不正とする。長さの上限は実装が決める（テストしない）
- `status` の遷移は制限しない
- 作るときに送られた、約束にない項目は無視する

### 変更1 優先度

- `priority`（`low`、`normal`、`high`）。作るときは常に `normal`。`PATCH` で変える
- 変更前からある行も `normal`
- `GET /tickets?priority=` で絞る。知らない値は 400

### 変更2 ログイン

- `POST /login`（`email`、`password`）：200 で `{ id, email }` と、`HttpOnly`、`SameSite=Lax`、`Path=/` の Cookie
- `POST /logout`：204。サーバ側のセッションも消す
- `GET /me`：200 で `{ id, email }`、未ログインは 401
- `/tickets` は、作成（`POST /tickets`）以外にログインが要る（401）
- `assigneeId`（担当者の `id` か `null`）。作るときは常に `null`。`PATCH` で変える
- 見えるのは自分の担当と未担当だけ。他人の担当は、読み書きとも 404
- `GET`、`HEAD`、`OPTIONS` 以外で、別オリジンから来たリクエストは 403。`Sec-Fetch-Site` があればそれで、なければ `Origin` と `Host` で判定する。どちらもないリクエストは通す

### 変更3 メール

- 返信したら、客（`customerEmail`）へ本文を含むメールを、応答を待たせずに送る
- 失敗したら `MAIL_RETRY_MS` 後に再送する。最初の1回と再送3回でやめる
- 送れていないメールは、サーバを再起動しても送る（同じメールが2回届くことは許す）
