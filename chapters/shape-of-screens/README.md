# shape-of-screens（第3章 作るものの形）

同じ FAQ の1ページを3通りで返し、最初の HTML の中身と、書き換えたあとの表示を比べます。

```sh
npm ci            # リポジトリのルートで（型検査を使う場合）
cd chapters/shape-of-screens
npm run demo
npm run typecheck
```

`npm run demo` は Node.js 26 だけで動きます。サーバもブラウザも起動せず、リクエストを受ける関数を直接呼びます。(a) のスクリプトは、ブラウザの代わりに `node:vm` で実行します。
