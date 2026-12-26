# 第11章：フロントエンドの結果を1つの表にする

4つの実装（React + Vite、Next.js、TanStack Start、Astro）を並べる2つのスクリプトです。章の表は、この出力を使っています。コマンドは、リポジトリのルートで Node.js 26 を使って実行します。

## 変更ごとのファイルと行

```sh
node chapters/choosing-frontend/summary.ts
```

`scripts/measure.ts` を4つの実装に当て、Markdown の表にします。依存のインストールは要りません（タグを含む clone が必要です）。タグの間の差分なので、タグを打ったあとの直しは入りません。

## 画面を最初に開いたときに届く JavaScript

```sh
npm ci --prefix e2e
npx --prefix e2e playwright install chromium   # Chromium がないときだけ
node chapters/choosing-frontend/first-load.ts react-vite
node chapters/choosing-frontend/first-load.ts nextjs
node chapters/choosing-frontend/first-load.ts tanstack-start
node chapters/choosing-frontend/first-load.ts astro
```

- 今のコミット（HEAD）の画面と `backends/plain` を一時フォルダに取り出し、依存を入れて本番ビルドし、起動して測ります。終わると、サーバを止めて一時フォルダを消します
- 画面は `/faqs/password-reset`、`/contact`、`/tickets`（ログイン後。問い合わせは2件）。Astro は FAQ だけです
- 画面ごとに新しいブラウザのコンテキストを使うので、キャッシュは空です。通信が落ち着くまでに届いた JavaScript のファイル（先読みを含む）と、HTML に埋め込まれた実行される `<script>` を足します
- gzip の大きさは、1つずつ手元で圧縮した値の合計です。埋め込みにはデータも入るので、値は数バイト揺れます
- 表示の速さは測りません
