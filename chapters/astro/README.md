# 第9章 Astro で試したこと

実装は `frontends/astro/`（FAQ の一覧と1件だけ）です。このフォルダには、そこから試した差分と、JavaScript の量を測るスクリプトがあります。

コマンドは、リポジトリの一番上で実行します。差分は `package-lock.json` を含まないので、当てたあとは `npm install` を使います。戻すときは `git apply -R` に同じファイルを渡し、`npm install` をもう一度実行します。

## FAQ のテスト

```sh
npm ci --prefix e2e
npm ci --prefix frontends/astro
node scripts/e2e.ts astro 3 faq
```

## リクエストのたびに作る形へ変える（on-demand.patch）

```sh
git apply chapters/astro/on-demand.patch
npm install --prefix frontends/astro
node scripts/e2e.ts astro 3 faq
```

本番では `npm run preview` ではなく、`HOST` と `PORT` を渡して `node frontends/astro/dist/server/entry.mjs` を起動します。

## コンテンツコレクションで形を確かめる（content-collections.patch）

```sh
git apply chapters/astro/content-collections.patch
node scripts/e2e.ts astro 3 faq
```

`src/content.config.ts` が、ビルドのときに API の応答を形の定義に通します。この差分を当てると、`npm run typecheck` も API を読むので、API を起動してから実行します。

## React を使わず `<script>` で作る（script.patch）

```sh
git apply chapters/astro/script.patch
node scripts/e2e.ts astro 3 faq
```

同じ「役に立った」ボタンを、ページの `<script>` で書いた版です。依存は増えません。

## アイランドを1つ足す（island.patch）

```sh
git apply chapters/astro/island.patch
npm install --prefix frontends/astro
```

`client:load` を消すと、ボタンは HTML に出ますが、JavaScript は届きません。

## JavaScript の量を測る

API と画面を起動してから、別の端末で実行します。

```sh
# 端末1: API
npm ci --prefix backends/plain
node backends/plain/src/main.ts

# 端末2: 画面
cd frontends/astro
npm run build
npm run preview -- --port 4321 --ignore-lock

# 端末3: 測る
node chapters/astro/js-size.ts http://127.0.0.1:4321/faqs/password-reset
```

`--ignore-lock` は、`astro preview` を前面で動かすために付けています。AI のコーディングエージェントから実行すると、既定では裏で動き続けます。

## 第6章の React + Vite を同じ方法で測る

`react-vite-3-html` のタグの版を一時フォルダに取り出して測ります。端末1の API は起動したままにします。

```sh
# 端末2: 画面
dir=$(mktemp -d)
git archive react-vite-3-html frontends/react-vite | tar -x -C "$dir"
cd "$dir/frontends/react-vite"
npm ci
npm run build   # API から FAQ を取って HTML を作る
npm run start   # http://127.0.0.1:4173

# 端末3: 測る（リポジトリの一番上で）
node chapters/astro/js-size.ts http://127.0.0.1:4173/faqs/password-reset
```

## FAQ を1,000件にしてビルドの時間を測る

ほかの API が3000番で動いていない状態で、リポジトリの一番上から実行します。データは `/tmp/astro-faq.sqlite3` に作ります。

```sh
# 端末1: API（起動すると、初期の FAQ が2件入る）
npm ci --prefix backends/plain
DATABASE_PATH=/tmp/astro-faq.sqlite3 node backends/plain/src/main.ts

# 端末2: 998件を足してから、ビルドを3回測る
node -e "const { DatabaseSync } = require('node:sqlite'); const db = new DatabaseSync('/tmp/astro-faq.sqlite3'); const add = db.prepare('INSERT OR IGNORE INTO faqs (slug, title, body) VALUES (?, ?, ?)'); db.exec('BEGIN'); for (let i = 2; i < 1000; i++) add.run('faq-' + i, '質問 ' + i, '回答の本文です。'.repeat(20)); db.exec('COMMIT')"
npm ci --prefix frontends/astro
time npm run build --prefix frontends/astro
time npm run build --prefix frontends/astro
time npm run build --prefix frontends/astro
```

2026年12月27日に Apple M1、メモリ16GB で測ると、約1.8秒でした（流し直しでは1.5〜2.0秒）。`npm ci` の直後の1回目は、これより長くかかることがあります（4.2秒の回がありました）。時間は、同じマシンで動いているほかの作業でも変わります。
