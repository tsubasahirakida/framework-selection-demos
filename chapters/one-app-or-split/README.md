# one-app-or-split

API の応答の項目名を `subject` から `title` に変え、画面を直し忘れたときに、型検査が止めるかを、つなぎ方ごとに調べます。

```sh
npm run setup   # このフォルダと、backends/hono、frontends/react-vite に依存を入れる
npm run demo
```

| フォルダ | つなぎ方 | 画面のビルド |
| --- | --- | --- |
| `merged/` | 1つのアプリ。Next.js の画面が `node:sqlite` の関数を直接呼ぶ | `next build` |
| `hono-rpc/` | Hono の RPC（`hc`） | `tsc` |
| `openapi/` | FastAPI の仕様から Orval でクライアントと型を生成 | `tsc` |
| `handwritten/` | 画面に型を手で書く | `tsc` |

- 分けた3つの画面は、ブラウザを使わず、React の `renderToStaticMarkup` で HTML にします。API は、応答の形だけを返す関数で代用します
- 仕様の JSON はコミットしてあります。作り直すときは `../../backends/fastapi/.venv/bin/python openapi/gen_specs.py`
- 別のホストの確認は、`backends/hono/src/same-origin.ts` を写して使います
- `single/` は、`backends/hono` と `frontends/react-vite` を `.work/` に写してビルドし、API のサーバが SPA も配る形を1つのサーバで動かします
- 作業用のファイルは `.work/` にできます
