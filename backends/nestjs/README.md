# NestJS の実装

[NestJS CLI](https://docs.nestjs.com/cli/overview) の `nest new` で作った雛形から始めています。守る約束は `contract/README.md` です。

```sh
npm ci
npm run build
npm run start:prod   # http://127.0.0.1:3000
```

DB は SQLite（`DATABASE_PATH`、既定は `app.sqlite3`）です。マイグレーションは起動時に当てます。
