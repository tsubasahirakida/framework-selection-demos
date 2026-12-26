# 第7章（Next.js）の確かめ方

リポジトリの直下で、Node.js 26 で実行します。先に `npm ci --prefix e2e` と `npm ci --prefix frontends/nextjs` を済ませてください。

## 担当者が替わっても、前の人の表示が残らないか

```sh
node chapters/nextjs/account-switch.ts
```

API と画面を一時フォルダで起動し、同じタブで alice から bob に替えて、隠れた要素も含めて調べます。(d) は back/forward cache を有効にして「戻る」を押します。

## ログインの確認を layout だけに置くと何が漏れるか

`layout-only.patch` は、実験用の変更です。layout は Cookie がなければ `/login` へ移し、データを取る関数は利用者を確かめません。試したら必ず戻してください。

```sh
git apply chapters/nextjs/layout-only.patch

# 端末1: API（基準の実装）
npm ci --prefix backends/plain
PORT=3000 DATABASE_PATH=/tmp/layout-only.sqlite3 SMTP_PORT=2525 node backends/plain/src/main.ts

# 端末2: 画面
cd frontends/nextjs
API_URL=http://127.0.0.1:3000 npm run build
API_URL=http://127.0.0.1:3000 PORT=3001 npm run start

# 端末3: 問い合わせを作り、Cookie を付けずに取る
curl -X POST http://127.0.0.1:3000/tickets -H 'content-type: application/json' \
  -d '{"subject":"SECRET-subject","customerEmail":"a@example.com","body":"x"}'
curl -s http://127.0.0.1:3001/tickets | grep -c SECRET-subject           # HTML
curl -sL -H 'rsc: 1' http://127.0.0.1:3001/tickets | grep -c SECRET-subject   # 画面の移動で使うデータ

# 終わったら、サーバを止めて戻す
git apply -R chapters/nextjs/layout-only.patch
```

`0` より大きければ、件名が漏れています。パッチを当てずに同じ手順を行うと `0` です。
