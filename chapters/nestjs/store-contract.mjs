// 使い方: node chapters/nestjs/store-contract.mjs
// 先に backends/nestjs で npm ci と npm run build をしておく。
// 自分で書いたセッションの保存先に、@nestjs/authentication の契約テストを当てる
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const root = process.env.TARGET_ROOT ?? resolve(import.meta.dirname, '../..')
const app = join(root, 'backends/nestjs')
const load = (path) => import(pathToFileURL(join(app, path)).href)
const { authenticationStoreContract } = await load('node_modules/@nestjs/authentication/dist/testing/index.js')
const { createDatabase } = await load('dist/db/database.js')
const { DrizzleSessionStore } = await load('dist/auth/session.store.js')

const directory = mkdtempSync(join(tmpdir(), 'store-'))
// マイグレーションのフォルダは、実行した場所からの相対で読まれる
process.chdir(app)
let count = 0
const cases = authenticationStoreContract(
  () => {
    process.env.DATABASE_PATH = join(directory, `${count++}.sqlite3`)
    let sessions
    new DrizzleSessionStore(createDatabase(), { registerSource: (source) => (sessions = source.sessions) })
    return { sessions }
  },
  { contracts: ['sessions'], concurrent: true },
)

let failed = 0
for (const { name, run } of cases) {
  try {
    await run()
  } catch (error) {
    failed++
    console.log(`失敗: ${name}`)
  }
}
rmSync(directory, { recursive: true, force: true })
console.log(`セッションの保存先の契約テスト: ${cases.length} 件、失敗 ${failed} 件`)
process.exit(failed ? 1 : 0)
