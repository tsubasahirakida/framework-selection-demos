// API の応答の項目名を subject から title に変え、画面を直し忘れる。
// つなぎ方ごとに、型検査が止めるかと、止めない場合に画面に出るものを調べる
import { execFile } from 'node:child_process'
import { copyFileSync, cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { promisify } from 'node:util'

const root = import.meta.dirname
const work = join(root, '.work')
const bin = (name: string) => join(root, 'node_modules/.bin', name)
rmSync(work, { recursive: true, force: true })

async function run(command: string, args: string[], cwd: string) {
  const env = { ...process.env, NEXT_TELEMETRY_DISABLED: '1', NO_COLOR: '1' }
  try {
    const { stdout, stderr } = await promisify(execFile)(command, args, { cwd, env })
    return { ok: true, output: stdout + stderr }
  } catch (error) {
    const { stdout, stderr } = error as { stdout: string; stderr: string }
    return { ok: false, output: stdout + stderr }
  }
}

// 同時に走らせるのは2つまで
let running = 0
const waiting: (() => void)[] = []
async function limit<T>(task: () => Promise<T>) {
  while (running >= 2) await new Promise<void>((resolve) => waiting.push(resolve))
  running++
  try {
    return await task()
  } finally {
    running--
    waiting.shift()?.()
  }
}

// フォルダを .work に写して、指定した文字列を置き換える
function copy(source: string, name: string, edits: [file: string, from: string, to: string][] = []) {
  const dir = join(work, name)
  cpSync(join(root, source), dir, { recursive: true })
  writeFileSync(join(dir, 'package.json'), '{ "type": "module" }\n')
  for (const [file, from, to] of edits) {
    const before = readFileSync(join(dir, file), 'utf8')
    if (!before.includes(from)) throw new Error(`${file} に ${from} がない`)
    writeFileSync(join(dir, file), before.replaceAll(from, to))
  }
  return dir
}

const listIn = (html: string) => html.match(/<ul>.*?<\/ul>/)?.[0] ?? '(一覧がない)'
const errorLines = (output: string) =>
  output.split('\n').filter((line) => /error TS\d+|Type error/.test(line)).join('\n')

// 1. 1つのアプリ。ビルドは next build（中で型検査も走る）
async function merged(name: string, edits: [string, string, string][]) {
  const dir = copy('merged', name, edits)
  writeFileSync(join(dir, 'next.config.mjs'), `export default { turbopack: { root: ${JSON.stringify(root)} } }\n`)
  const result = await limit(() => run(bin('next'), ['build'], dir))
  // このページは前もって作られるので、できた HTML を読む
  const screen = result.ok ? listIn(readFileSync(join(dir, '.next/server/app/index.html'), 'utf8')) : undefined
  return { ...result, screen }
}

// 2〜4. 分けたアプリ。画面のビルドは tsc で、型エラーがあれば何も出力しない
async function split(dir: string) {
  const compilerOptions = {
    target: 'es2024',
    module: 'nodenext',
    jsx: 'react-jsx',
    strict: true,
    skipLibCheck: true,
    types: ['node'],
    rootDir: '.',
    outDir: 'out',
    noEmitOnError: true,
    rewriteRelativeImportExtensions: true,
  }
  writeFileSync(join(dir, 'tsconfig.json'), JSON.stringify({ compilerOptions, include: ['*.ts', '*.tsx'] }))
  return limit(() => run(bin('tsc'), ['-p', 'tsconfig.json'], dir))
}

async function load(dir: string, file: string) {
  return import(pathToFileURL(join(dir, 'out', file)).href)
}

// API の代わり。応答の形だけを返す
const api = (ticket: object) => (async () => Response.json([ticket])) as typeof fetch
const subject = 'ログインできない'
const before = api({ id: 1, subject })
const after = api({ id: 1, title: subject })
const both = api({ id: 1, subject, title: subject })

const generate = (spec: string, out: string, ...options: string[]) =>
  run(bin('openapi-typescript'), [join(root, 'openapi', spec), '-o', out, ...options], root)

async function honoRpc() {
  const oldDir = copy('hono-rpc', 'hono-old')
  const newDir = copy('hono-rpc', 'hono-new', [['server.ts', 'subject:', 'title:']])
  const [oldBuild, newBuild] = await Promise.all([split(oldDir), split(newDir)])
  return { oldDir, oldBuild, newBuild }
}

async function openapi() {
  const oldDir = copy('openapi', 'openapi-old')
  const newDir = copy('openapi', 'openapi-new')
  await generate('openapi.json', join(oldDir, 'schema.ts'))
  await generate('openapi-renamed.json', join(newDir, 'schema.ts'))
  const check = await generate('openapi-renamed.json', join(oldDir, 'schema.ts'), '--check')
  const [oldBuild, newBuild] = await Promise.all([split(oldDir), split(newDir)])
  return { oldDir, oldBuild, newBuild, check }
}

async function handwritten() {
  // 画面のビルドに API のコードは入らないので、API を変えても同じビルドになる
  const oldDir = copy('handwritten', 'handwritten-old')
  // 項目名を直した、新しい画面
  const fixedDir = copy('handwritten', 'handwritten-fixed', [['screen.tsx', 'subject', 'title']])
  const [oldBuild, fixedBuild] = await Promise.all([split(oldDir), split(fixedDir)])
  return { oldDir, oldBuild, fixedDir, fixedBuild }
}

const started = Date.now()

const [renamedType, renamedColumn] = await Promise.all([
  merged('merged-type', [
    // 関数が返す項目の名前を変える（DB の列、SQL の結果の詰め替え、型）
    ['lib/tickets.ts', 'subject', 'title'],
  ]),
  merged('merged-column', [
    // DB の列の名前だけを変え、詰め替えと型は直し忘れる
    ['lib/tickets.ts', 'subject TEXT', 'title TEXT'],
    ['lib/tickets.ts', '(subject)', '(title)'],
  ]),
])
const rpc = await honoRpc()
const spec = await openapi()
const hand = await handwritten()

for (const build of [rpc.oldBuild, spec.oldBuild, hand.oldBuild, hand.fixedBuild]) {
  if (!build.ok) throw new Error(`直す前のビルドが失敗した\n${build.output}`)
}

const oldScreens = {
  'Hono の RPC': await load(rpc.oldDir, 'screen.js'),
  'OpenAPI から生成': await load(spec.oldDir, 'screen.js'),
  '手で書いた型': await load(hand.oldDir, 'screen.js'),
}
const fixedScreen = await load(hand.fixedDir, 'screen.js')

function report(label: string, build: { ok: boolean; output: string }, screen?: string) {
  console.log(`\n-- ${label}`)
  console.log(build.ok ? `ビルド: 通る\n画面: ${screen}` : `ビルド: 失敗\n${errorLines(build.output)}`)
}

console.log('== 項目名を subject から title に変え、画面を直し忘れる')
report('1a. 1つのアプリ：関数が返す項目名を変える', renamedType, renamedType.screen)
report('1b. 1つのアプリ：DB の列名だけを変える', renamedColumn, renamedColumn.screen)
report('2. Hono の RPC', rpc.newBuild)
report('3a. OpenAPI：型を生成し直す', spec.newBuild)
report('3b. OpenAPI：生成を忘れる', spec.oldBuild, await oldScreens['OpenAPI から生成'].render(after))
console.log(`--check: ${spec.check.ok ? '通る' : '失敗'}`)
console.log(spec.check.output.split('\n').filter((line) => /up.to.date/i.test(line)).join('\n').trim())
report('4. 手で書いた型', hand.oldBuild, await oldScreens['手で書いた型'].render(after))

console.log('\n== 直す前にビルドした画面が動いたまま、新しい API が出る')
for (const [name, screen] of Object.entries(oldScreens)) {
  console.log(`${name}: ${await screen.render(after)}`)
}

console.log('\n== 2段階で変える（画面の列 × API の行）')
const count = async (screen: { render: (f: typeof fetch) => Promise<string> }, fetcher: typeof fetch) =>
  (await screen.render(fetcher)).includes(subject) ? '件名が出る' : '件名が出ない'
for (const [label, fetcher] of [
  ['subject だけ（変更前）', before],
  ['subject と title（足した）', both],
  ['title だけ（消した）', after],
] as const) {
  console.log(`${label}: 古い画面は${await count(oldScreens['手で書いた型'], fetcher)} / 新しい画面は${await count(fixedScreen, fetcher)}`)
}

console.log('\n== API を別のホストに置く：app.example.com の画面から api.example.com へ POST')
// 第12章の Hono の実装の、別オリジンからの保護をそのまま使う
const originDir = join(work, 'same-origin')
mkdirSync(originDir)
writeFileSync(join(originDir, 'package.json'), '{ "type": "module" }\n')
copyFileSync(join(root, '../../backends/hono/src/same-origin.ts'), join(originDir, 'same-origin.ts'))
const { Hono } = await import('hono')
const { sameOrigin } = await import(pathToFileURL(join(originDir, 'same-origin.ts')).href)
const app = new Hono().use(sameOrigin).post('/tickets', (c) => c.body(null, 201))
for (const [label, site, origin] of [
  ['同じオリジンで中継する', 'same-origin', 'https://app.example.com'],
  ['別のホストを直接呼ぶ', 'same-site', 'https://app.example.com'],
]) {
  const response = await app.request('https://api.example.com/tickets', {
    method: 'POST',
    headers: { host: 'api.example.com', origin, 'sec-fetch-site': site },
  })
  console.log(`${label}（Sec-Fetch-Site: ${site}）: ${response.status}`)
}

console.error(`\n所要時間: ${Math.round((Date.now() - started) / 1000)}秒`)
