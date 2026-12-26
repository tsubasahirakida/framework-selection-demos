// 使い方（リポジトリのルートで）: node chapters/choosing-backend/summary.ts
// scripts/measure.ts を7つの実装に当て、変更ごとのファイル数と行数を Markdown の表にする。
// 数え方は measure.ts のまま。ここでは出力を読み取って並べ替えるだけ
import { execFile } from 'node:child_process'
import { join } from 'node:path'
import { promisify } from 'node:util'

const run = promisify(execFile)
const root = join(import.meta.dirname, '../..')

const implementations = [
  ['plain', '基準'],
  ['hono', 'Hono'],
  ['go', 'Go'],
  ['rust', 'axum'],
  ['nestjs', 'NestJS'],
  ['rails', 'Rails'],
  ['fastapi', 'FastAPI'],
] as const

type Stage = {
  files: string
  lines: string
  generatedLines: number
  sqlx: { added: number; removed: number; plus: number; minus: number }
}

function pick(text: string, pattern: RegExp) {
  const match = pattern.exec(text)
  if (!match) throw new Error(`measure.ts の出力を読めません: ${pattern}\n${text}`)
  return match.slice(1).map(Number)
}

function parse(section: string): Stage {
  const [added, modified, deleted] = pick(section, /^ファイル: 新規 (\d+) \/ 変更 (\d+) \/ 削除 (\d+)$/m)
  const [plus, minus] = pick(section, /^行数: \+(\d+) -(\d+)$/m)
  const generated = /^ {2}コマンドの生成物（数に含めない） \d+ ファイル \+(\d+)$/m.exec(section)
  // axum の .sqlx/ は、measure.ts が1ファイルずつ出すので足し合わせる
  const sqlx = { added: 0, removed: 0, plus: 0, minus: 0 }
  for (const match of section.matchAll(/^ {2}生成物（数に含めない） \.sqlx\/\S+ \+(\d+) -(\d+)$/gm)) {
    const [up, down] = [Number(match[1]), Number(match[2])]
    if (up > 0) sqlx.added += 1
    if (down > 0) sqlx.removed += 1
    sqlx.plus += up
    sqlx.minus += down
  }
  return {
    files: `${added} / ${modified} / ${deleted}`,
    lines: `+${plus} -${minus}`,
    generatedLines: generated ? Number(generated[1]) : 0,
    sqlx,
  }
}

// git の読み取りだけなので、7つを同時に走らせる
const results = await Promise.all(
  implementations.map(async ([name, label]) => {
    const { stdout } = await run('node', [join(root, 'scripts/measure.ts'), name], { cwd: root })
    const stages = stdout.split(/^== .*$/m).slice(1).map(parse)
    if (stages.length !== 4) throw new Error(`${name}: 4段階のはずが ${stages.length} 段階`)
    return { label, stages }
  }),
)

const row = (cells: string[]) => `| ${cells.join(' | ')} |`
const header = (first: string, rest: string[]) => [row([first, ...rest]), row([first, ...rest].map(() => '---'))]
const columns = ['最初の版', '変更1 優先度', '変更2 ログイン', '変更3 メール']

console.log('ファイル（新規 / 変更 / 削除）\n')
console.log(header('実装', columns).join('\n'))
for (const { label, stages } of results) console.log(row([label, ...stages.map((stage) => stage.files)]))

console.log('\n行（追加 / 削除）。右端はコマンドが生成した行（最初の版、変更1、2、3の順）\n')
console.log(header('実装', [...columns, '生成物の行']).join('\n'))
for (const { label, stages } of results) {
  const generated = stages.map((stage) => stage.generatedLines)
  console.log(
    row([label, ...stages.map((stage) => stage.lines), generated.some((n) => n > 0) ? generated.join('、') : 'なし']),
  )
  if (stages.some((stage) => stage.sqlx.plus > 0)) {
    console.log(row([`${label} の \`.sqlx/\``, ...stages.map((stage) => `+${stage.sqlx.plus} -${stage.sqlx.minus}`), '（この行が生成物）']))
  }
}
