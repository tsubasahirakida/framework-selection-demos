# 第21章：残った候補を試す。速さの測り方

基準の実装（`backends/plain`）と Hono の版で、問い合わせの一覧などの速さを測ります。言語やフレームワークの順位を出すためではなく、差がどこで付くかを見るためのものです。実装のコードは変えず、1万行の問い合わせと索引はこのフォルダのスクリプトが DB に足します。

```sh
# リポジトリのルートで実行する
npm ci
npm ci --prefix backends/plain
npm ci --prefix backends/hono
cd chapters/spike-and-measure
npm ci

node check.ts                 # 2つの実装が同じ中身を返すか
node query.ts                 # 基準実装の SQL、行の取り出し、JSON 化と実行計画
for condition in nodb all all-index few few-index; do
  node measure.ts plain "$condition" && node measure.ts hono "$condition" || break
done                         # 1条件につき約40秒
node table.ts                 # results/ を表にする
```

Node.js 26.15.1 と、Apple M1（8コア）・16GB の MacBook Air で確認しました。測る前に `uptime` で、機械の負荷を確認します。

## 条件

| 条件 | リクエスト | 自分に見える行 | 足す索引 |
| --- | --- | --- | --- |
| `nodb` | Cookie なしの `GET /me`（401。DB を読まない） | － | なし |
| `all` | `GET /tickets` | 1万行 | なし |
| `all-index` | 同じ | 1万行 | `tickets (created_at DESC, id DESC)` |
| `few` | 同じ | 1万行のうち100行。残りは別の担当者 | なし |
| `few-index` | 同じ | 同じ | `tickets (assignee_id)` |

- autocannon 9.0.0、同時接続10。最初の5秒を捨て、10秒を3回。表の値は中央値（最小〜最大）
- 中央の時間と p99（99% の応答が収まる時間のしきい値）は、応答ごとの時間から計算します。想定外のステータス、通信エラー、空または不正な測定値があれば結果を保存せず終了します
- 同じ機械の中の通信です

## 2つの実装で同じでない所

- 一覧の SQL：基準の実装は `(:status IS NULL OR status = :status)` の形、Hono の版（Drizzle）は指定のない条件を書きません。この章の条件では、返る行は同じです
- DB のドライバ：`node:sqlite` と `better-sqlite3` 13.2.0（SQLite はどちらも 3.54.1）。`PRAGMA cache_size` の既定は -2000 と -16000
- Hono の版は `secureHeaders` を使うため、応答のヘッダーが多くなります
- 401 の作り方：基準の実装は例外を投げて受け、Hono の版は応答を返します
