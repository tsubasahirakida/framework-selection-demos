# framework-selection-demos

Zenn の本「フレームワークの選び方を「何を代わりに決めてくれるか」から学ぶ」のデモです。同じ問い合わせ管理アプリを複数のフレームワークで作り、同じ変更を足して比べます。

## 中身

| フォルダ | 内容 |
| --- | --- |
| `contract/` | バックエンド共通の HTTP テスト。サーバが守る約束は `contract/README.md` |
| `backends/plain/` | 基準の実装。Node.js の標準機能と、メール送信の nodemailer だけ |
| `scripts/` | テストの実行と、タグの間の差分を数えるスクリプト |

## 使い方

Node.js 26 で動かします。

```sh
npm ci
npm ci --prefix backends/plain

node scripts/test.ts plain 3      # サーバを起動して、変更3まで共通テストを当てる
node scripts/measure.ts plain     # 変更ごとに触ったファイルと依存を数える
node scripts/verify-tags.ts plain # 各タグを取り出して、型検査と共通テストを行う
```

タグは `plain-base`、`plain-1-priority`、`plain-2-login`、`plain-3-mail` です。
