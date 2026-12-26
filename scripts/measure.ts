// 使い方: node scripts/measure.ts <名前>
// タグの間の差分を、その実装のフォルダだけで数える
import { execFileSync } from 'node:child_process'
import { backends } from './backends.ts'

const name = process.argv[2]
const backend = backends[name]
if (!backend) throw new Error(`使い方: node scripts/measure.ts <${Object.keys(backends).join('|')}>`)
const { directory } = backend

const git = (...args: string[]) => execFileSync('git', args, { encoding: 'utf8' }).trimEnd()
const lines = (text: string) => (text ? text.split('\n') : [])

// コマンドが生成するファイルは別に数える
const generated = /(^|\/)(package-lock\.json|go\.sum|Cargo\.lock|Gemfile\.lock|uv\.lock)$/

function dependencies(ref: string) {
  try {
    // 最初の版より前には package.json がないので、git のエラーは表示しない
    const text = execFileSync('git', ['show', `${ref}:${directory}/package.json`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
    const json = JSON.parse(text) as Record<string, Record<string, string>>
    return { runtime: Object.keys(json.dependencies ?? {}), dev: Object.keys(json.devDependencies ?? {}) }
  } catch {
    return { runtime: [], dev: [] }
  }
}

const added = (before: string[], after: string[]) => {
  const names = after.filter((item) => !before.includes(item))
  return `+${names.length}${names.length ? `（${names.join(', ')}）` : ''}`
}

const tags = lines(git('tag', '--list', `${name}-*`))
const order = ['base', '1-priority', '2-login', '3-mail', '3-html']
const sorted = order.map((suffix) => `${name}-${suffix}`).filter((tag) => tags.includes(tag))

sorted.forEach((to, index) => {
  const from = index === 0 ? `${to}^` : sorted[index - 1]
  const range = ['--no-renames', from, to, '--', directory]
  const status = new Map(lines(git('diff', '--name-status', ...range)).map((line) => line.split('\t').reverse() as [string, string]))
  const files = lines(git('diff', '--numstat', ...range)).map((line) => {
    const [plus, minus, path] = line.split('\t')
    return { path, plus: Number(plus), minus: Number(minus), kind: status.get(path) ?? '?' }
  })
  const written = files.filter((file) => !generated.test(file.path))
  const sum = (key: 'plus' | 'minus') => written.reduce((total, file) => total + file[key], 0)
  const count = (kind: string) => written.filter((file) => file.kind === kind).length
  const before = dependencies(from)
  const after = dependencies(to)

  console.log(`== ${index === 0 ? '最初の版' : sorted[index - 1]} -> ${to}`)
  console.log(`ファイル: 新規 ${count('A')} / 変更 ${count('M')} / 削除 ${count('D')}`)
  console.log(`行数: +${sum('plus')} -${sum('minus')}`)
  console.log(`直接の依存: 実行時 ${added(before.runtime, after.runtime)} / 開発時 ${added(before.dev, after.dev)}`)
  for (const file of written) {
    console.log(`  ${file.kind} ${file.path.slice(directory.length + 1).padEnd(20)} +${file.plus} -${file.minus}`)
  }
  for (const file of files.filter((item) => generated.test(item.path))) {
    console.log(`  生成物（数に含めない） ${file.path.slice(directory.length + 1)} +${file.plus} -${file.minus}`)
  }
})
