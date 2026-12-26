# NestJS の実装

[NestJS CLI](https://docs.nestjs.com/cli/overview) の `nest new` で作った雛形から始めています。守る約束は `contract/README.md` です。

返信メールのジョブ（[`@nestjs/bullmq`](https://docs.nestjs.com/application/queues)）に Redis が要ります。先に起動してください。

```sh
docker run -d --name fs-nestjs-redis -p 127.0.0.1:6379:6379 redis:8 \
  redis-server --appendonly yes --maxmemory-policy noeviction

npm ci
npm run build
npm run start:prod   # http://127.0.0.1:3000

docker rm -f fs-nestjs-redis   # 使い終わったら
```

6379 が使われているときは、`-p 127.0.0.1:6390:6379` のように起動して、`REDIS_PORT=6390` を付けて動かします。

| 環境変数 | 既定 |
| --- | --- |
| `PORT` | `3000` |
| `DATABASE_PATH` | `app.sqlite3`（マイグレーションは起動時に当てます） |
| `REDIS_HOST`、`REDIS_PORT` | `127.0.0.1`、`6379` |
| `QUEUE_PREFIX` | `DATABASE_PATH` から作ります |
| `SMTP_HOST`、`SMTP_PORT` | `127.0.0.1`、`2525`（認証と TLS はなし） |
| `MAIL_RETRY_MS` | `60000` |
