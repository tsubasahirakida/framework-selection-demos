// 使い方（リポジトリのルートで）: node chapters/choosing-frontend/summary.ts
// scripts/measure.ts を4つのフロントエンドに当て、変更ごとのファイル数と行数を Markdown の表にする。
// 数え方は measure.ts のまま。ここでは出力を読み取って並べ替えるだけ
import { execFile } from 'node:child_process'
import { join } from 'node:path'
import { promisify } from 'node:util'

const run = promisify(execFile)
const root = join(import.meta.dirname, '../..')

const implementations = [
  ['react-vite', 'React + Vite'],
  ['nextjs', 'Next.js'],
  ['tanstack-start', 'TanStack Start'],
  ['astro', 'Astro（FAQ だけ）'],
] as const

function pick(text: string, pattern: RegExp) {
  const match = pattern.exec(text)
  if (!match) throw new Error(`measure.ts の出力を読めません: ${pattern}\n${text}`)
  return match.slice(1).map(Number)
}

function parse(section: string) {
  const [added, modified, deleted] = pick(section, /^ファイル: 新規 (\d+) \/ 変更 (\d+) \/ 削除 (\d+)$/m)
  const [plus, minus] = pick(section, /^行数: \+(\d+) -(\d+)$/m)
  const generated = /^ {2}コマンドの生成物（数に含めない） \d+ ファイル \+(\d+)$/m.exec(section)
  return {
    files: `${added} / ${modified} / ${deleted}`,
    lines: `+${plus} -${minus}`,
    generatedLines: generated ? Number(generated[1]) : 0,
  }
}

// git の読み取りだけなので、4つを同時に走らせる
const results = await Promise.all(
  implementations.map(async ([name, label]) => {
    const { stdout } = await run('node', [join(root, 'scripts/measure.ts'), name], { cwd: root })
    return { label, stages: stdout.split(/^== .*$/m).slice(1).map(parse) }
  }),
)

const row = (cells: string[]) => `| ${cells.join(' | ')} |`
const header = (cells: string[]) => [row(cells), row(cells.map(() => '---'))].join('\n')
const columns = ['最初の版', '変更1 優先度', '変更2 ログイン', '変更3 HTML']
// Astro は最初の版しかない（変更3は最初の版で満たし、変更1、2は対象外）
const cells = (values: string[]) => columns.map((_, index) => values[index] ?? '－')

console.log('ファイル（新規 / 変更 / 削除）\n')
console.log(header(['実装', ...columns]))
for (const { label, stages } of results) console.log(row([label, ...cells(stages.map((stage) => stage.files))]))

console.log('\n行（追加 / 削除）。右端はコマンドが生成した行の合計\n')
console.log(header(['実装', ...columns, '生成物の行']))
for (const { label, stages } of results) {
  const generated = stages.reduce((total, stage) => total + stage.generatedLines, 0)
  console.log(row([label, ...cells(stages.map((stage) => stage.lines)), String(generated)]))
}
