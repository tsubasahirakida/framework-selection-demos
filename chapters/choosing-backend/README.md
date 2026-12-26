# 第19章：バックエンドの結果を1つの表にする

`scripts/measure.ts` を7つの実装（基準、Hono、Go、axum、NestJS、Rails、FastAPI）に当て、変更ごとに触ったファイルと行を Markdown の表で出します。章の表は、この出力を使っています。

```sh
# リポジトリのルートで実行する。依存のインストールは要らない（タグの間の差分を読むだけ）
node chapters/choosing-backend/summary.ts
```

Node.js 26 と、タグを含む clone が必要です。

- 数え方は `scripts/measure.ts` と同じです。コマンドの生成物と、ロックファイルは行に含めません
- axum の `.sqlx/`（SQL の確認結果）は、行の表の別の行に出します
