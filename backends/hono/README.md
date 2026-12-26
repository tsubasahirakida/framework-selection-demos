```
npm install
npm run dev
```

```
open http://localhost:3000
```

## 共通テスト

Node.js 26 で、リポジトリのルートから実行します。

```sh
npm ci
npm ci --prefix backends/hono

node scripts/test.ts hono 3   # ビルドして起動し、変更3まで確かめる（0〜3 を指定）
```
