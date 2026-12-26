// 使い方: node scripts/e2e-tags.ts <名前> [faq]
// タグごとにコードを取り出し、型検査とブラウザのテストを行う。タグのない段階は飛ばす
import { exec, execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { promisify } from 'node:util'
import { frontends } from './backends.ts'

const [name, only = ''] = process.argv.slice(2)
const frontend = frontends[name]
if (!frontend) throw new Error(`使い方: node scripts/e2e-tags.ts <${Object.keys(frontends).join('|')}> [faq]`)

const root = resolve(import.meta.dirname, '..')
const run = promisify(exec)
const temporary = mkdtempSync(join(tmpdir(), 'e2e-tags-'))
const existing = execFileSync('git', ['tag', '--list', `${name}-*`], { cwd: root, encoding: 'utf8' }).split('\n')
const stages = ['base', '1-priority', '2-login', '3-html']
  .map((stage, change) => ({ tag: `${name}-${stage}`, change, path: join(temporary, stage) }))
  .filter(({ tag }) => existing.includes(tag))

async function verify({ tag, change, path }: (typeof stages)[number]) {
  try {
    const archive = `${path}.tar`
    execFileSync('git', ['archive', '--output', archive, tag, frontend.directory], { cwd: root })
    execFileSync('mkdir', ['-p', path])
    execFileSync('tar', ['-xf', archive, '-C', path])
    const cwd = join(path, frontend.directory)
    await run(frontend.install, { cwd })
    await run(frontend.typecheck, { cwd })
    const { stdout } = await run(`node scripts/e2e.ts ${name} ${change} ${only}`, {
      cwd: root,
      env: { ...process.env, TARGET_ROOT: path },
      maxBuffer: 10_000_000,
    })
    console.log(`${tag}: 型検査 OK、ブラウザのテスト ${/(\d+) passed/.exec(stdout)?.[1]} 件成功`)
    return true
  } catch (error) {
    console.log(`${tag}: 失敗\n${(error as { stdout?: string }).stdout ?? error}`)
    return false
  }
}

let ok = stages.length > 0
try {
  // 1つの段階でサーバ2つとブラウザを使うので、同時に動かすのは2段階まで
  for (let index = 0; index < stages.length; index += 2) {
    const results = await Promise.all(stages.slice(index, index + 2).map(verify))
    ok &&= results.every(Boolean)
  }
} finally {
  rmSync(temporary, { recursive: true, force: true })
}
process.exit(ok ? 0 : 1)
