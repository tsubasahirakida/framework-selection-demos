// 使い方: node scripts/measure.ts <名前>
// タグの間の差分を、その実装のフォルダだけで数える。
// 雛形や生成コマンドの出力は、手で直す前に <名前>-<0〜3>-generated のタグを打っておくと、別に数える
import { execFileSync } from 'node:child_process'
import { targets } from './backends.ts'
import { parseManifest, type Dependencies } from './manifest.ts'

const name = process.argv[2]
const target = targets[name]
if (!target) throw new Error(`使い方: node scripts/measure.ts <${Object.keys(targets).join('|')}>`)
const { directory, manifest } = target

const git = (...args: string[]) => execFileSync('git', args, { encoding: 'utf8' }).trimEnd()
const lines = (text: string) => (text ? text.split('\n') : [])

// コマンドが生成するファイルは別に数える
const generated = /(^|\/)(package-lock\.json|go\.sum|Cargo\.lock|\.sqlx\/[^/]+\.json|Gemfile\.lock|uv\.lock|requirements\.lock|routeTree\.gen\.ts)$/

function dependencies(ref: string): Dependencies {
  try {
    // 最初の版より前には依存のファイルがないので、git のエラーは表示しない
    const text = execFileSync('git', ['show', `${ref}:${directory}/${manifest}`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })
    return parseManifest(manifest, text)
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
  const previous = index === 0 ? `${to}^` : sorted[index - 1]
  const generatedTag = `${name}-${index}-generated`
  const hasGenerated = tags.includes(generatedTag)
  const from = hasGenerated ? generatedTag : previous
  const range = ['--no-renames', from, to, '--', directory]
  const status = new Map(lines(git('diff', '--name-status', ...range)).map((line) => line.split('\t').reverse() as [string, string]))
  const files = lines(git('diff', '--numstat', ...range)).map((line) => {
    const [plus, minus, path] = line.split('\t')
    // 画像などのバイナリは行数の代わりに - が返るので、0行と数える
    return { path, plus: Number(plus) || 0, minus: Number(minus) || 0, kind: status.get(path) ?? '?' }
  })
  const written = files.filter((file) => !generated.test(file.path))
  const sum = (key: 'plus' | 'minus') => written.reduce((total, file) => total + file[key], 0)
  const count = (kind: string) => written.filter((file) => file.kind === kind).length
  // 生成コマンドが足した依存も、その変更で増えた依存に数える
  const before = dependencies(hasGenerated && index === 0 ? `${generatedTag}^` : previous)
  const after = dependencies(to)

  console.log(`== ${index === 0 ? '最初の版' : sorted[index - 1]} -> ${to}`)
  console.log(`ファイル: 新規 ${count('A')} / 変更 ${count('M')} / 削除 ${count('D')}`)
  console.log(`行数: +${sum('plus')} -${sum('minus')}`)
  console.log(`直接の依存: 実行時 ${added(before.runtime, after.runtime)} / 開発時 ${added(before.dev, after.dev)}`)
  if (hasGenerated) {
    const start = index === 0 ? `${generatedTag}^` : previous
    const output = lines(git('diff', '--numstat', '--no-renames', start, generatedTag, '--', directory))
      .map((line) => line.split('\t'))
      .filter(([, , path]) => !generated.test(path))
    const total = output.reduce((all, [plus]) => all + (Number(plus) || 0), 0)
    console.log(`  コマンドの生成物（数に含めない） ${output.length} ファイル +${total}`)
  }
  for (const file of written) {
    console.log(`  ${file.kind} ${file.path.slice(directory.length + 1).padEnd(20)} +${file.plus} -${file.minus}`)
  }
  for (const file of files.filter((item) => generated.test(item.path))) {
    console.log(`  生成物（数に含めない） ${file.path.slice(directory.length + 1)} +${file.plus} -${file.minus}`)
  }
})
