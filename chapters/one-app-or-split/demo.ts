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
  [...new Set(output.split('\n').filter((line) => /error TS\d+|Type error|no such column/.test(line)).map((line) => line.trim()))].join('\n')

// 1. 1つのアプリ。ビルドは next build（中で型検査も走る）
async function merged(name: string, edits: [string, string, string][]) {
  const dir = copy('merged', name, edits)
  writeFileSync(join(dir, 'next.config.mjs'), `export default { turbopack: { root: ${JSON.stringify(root)} } }\n`)
  const result = await limit(() => run(bin('next'), ['build'], dir))
  // このページは前もって作られるので、できた HTML を読む
  const screen = result.ok ? listIn(readFileSync(join(dir, '.next/server/app/index.html'), 'utf8')) : undefined
  return { ...result, screen }
}

// 2〜4. 分けた形の画面。ビルドは tsc で、型エラーがあれば何も出力しない
async function split(dir: string) {
  const compilerOptions = {
    target: 'es2024',
    module: 'preserve',
    jsx: 'react-jsx',
    strict: true,
    skipLibCheck: true,
    types: ['node'],
    rootDir: '.',
    outDir: 'out',
    noEmitOnError: true,
    rewriteRelativeImportExtensions: true,
  }
  writeFileSync(join(dir, 'tsconfig.json'), JSON.stringify({ compilerOptions, include: ['*.tsx', 'server.ts'] }))
  return limit(() => run(bin('tsc'), ['-p', 'tsconfig.json'], dir))
}

async function load(dir: string, file: string) {
  return import(pathToFileURL(join(dir, 'out', file)).href)
}

// API の代わり。応答の形だけを返す
const api = (ticket: object) => (async () => Response.json([ticket])) as typeof fetch
type Screen = { render: (fetcher: typeof fetch) => Promise<string> }
// Orval の生成物は全体の fetch を呼ぶので、そこも差し替える
async function draw(screen: Screen, fetcher: typeof fetch) {
  globalThis.fetch = fetcher
  return screen.render(fetcher)
}
const subject = 'ログインできない'
const before = api({ id: 1, subject })
const after = api({ id: 1, title: subject })
const both = api({ id: 1, subject, title: subject })

// Orval で、仕様からクライアントと型を生成する
async function generate(spec: string, dir: string) {
  const config = {
    tickets: {
      input: join(root, 'openapi', spec),
      output: { target: './gen/api.ts', schemas: './gen/model', client: 'fetch', baseUrl: 'http://api.test', clean: true },
    },
  }
  writeFileSync(join(dir, 'orval.config.mjs'), `export default ${JSON.stringify(config)}\n`)
  const result = await limit(() => run(bin('orval'), [], dir))
  if (!result.ok) throw new Error(result.output)
}

async function honoRpc() {
  const oldDir = copy('hono-rpc', 'hono-old')
  const newDir = copy('hono-rpc', 'hono-new', [['server.ts', 'subject:', 'title:']])
  const [oldBuild, newBuild] = await Promise.all([split(oldDir), split(newDir)])
  return { oldDir, oldBuild, newBuild }
}

async function openapi() {
  const oldDir = copy('openapi', 'openapi-old')
  const newDir = copy('openapi', 'openapi-new')
  await generate('openapi.json', oldDir)
  await generate('openapi-renamed.json', newDir)
  // CI の確認：コミット済みの生成物がある状態で作り直し、差分があれば失敗にする
  const ciDir = copy('openapi', 'openapi-ci')
  await generate('openapi.json', ciDir)
  await run('git', ['init', '--quiet'], ciDir)
  await run('git', ['add', 'gen'], ciDir)
  await generate('openapi-renamed.json', ciDir)
  await run('git', ['add', '--intent-to-add', 'gen'], ciDir)
  const check = await run('git', ['diff', '--exit-code', '--stat', 'gen'], ciDir)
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

// DB の列の名前だけを変え、詰め替えと型は直し忘れる
const renameColumn: [string, string, string][] = [
  ['lib/tickets.ts', 'subject TEXT', 'title TEXT'],
  ['lib/tickets.ts', '(subject)', '(title)'],
]
const [renamedType, renamedColumn] = await Promise.all([
  merged('merged-type', [
    // 関数が返す項目の名前を変える（DB の列、SQL の結果の詰め替え、型）
    ['lib/tickets.ts', 'subject', 'title'],
  ]),
  merged('merged-column', renameColumn),
])
// SELECT * をやめて、列名を書く版
const namedColumns = await merged('merged-named-column', [...renameColumn, ['lib/tickets.ts', 'SELECT *', 'SELECT id, subject']])
const rpc = await honoRpc()
const spec = await openapi()
const hand = await handwritten()

const realFetch = globalThis.fetch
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
report('1a. (a) の形：関数が返す項目名を変える', renamedType, renamedType.screen)
report('1b. (a) の形：DB の列名だけを変える', renamedColumn, renamedColumn.screen)
report('1c. 同じ変更で、SQL に列名を書いた版', namedColumns, namedColumns.screen)
report('2. Hono の RPC', rpc.newBuild)
report('3a. OpenAPI：型を生成し直す', spec.newBuild)
report('3b. OpenAPI：生成を忘れる', spec.oldBuild, await draw(oldScreens['OpenAPI から生成'], after))
console.log(`CI で生成し直して git diff --exit-code: ${spec.check.ok ? '通る' : '失敗'}`)
console.log(spec.check.output.trimEnd())
report('4. 手で書いた型', hand.oldBuild, await draw(oldScreens['手で書いた型'], after))

console.log('\n== 直す前にビルドした画面が動いたまま、新しい API が出る')
for (const [name, screen] of Object.entries(oldScreens)) {
  console.log(`${name}: ${await draw(screen, after)}`)
}

console.log('\n== 2段階で変える（画面の列 × API の行）')
const count = async (screen: Screen, fetcher: typeof fetch) =>
  (await draw(screen, fetcher)).includes(subject) ? '件名が出る' : '件名が出ない'
for (const [label, fetcher] of [
  ['subject だけ（変更前）', before],
  ['subject と title（足した）', both],
  ['title だけ（消した）', after],
] as const) {
  console.log(`${label}: 古い画面は${await count(oldScreens['手で書いた型'], fetcher)} / 新しい画面は${await count(fixedScreen, fetcher)}`)
}

globalThis.fetch = realFetch

console.log('\n== API を別のホストに置く：app.example.com の画面から api.example.com へ POST')
// 第12章の Hono の実装の、別オリジンからの保護をそのまま使う
const originDir = join(work, 'same-origin')
mkdirSync(originDir)
writeFileSync(join(originDir, 'package.json'), '{ "type": "module" }\n')
const original = join(root, '../../backends/hono/src/same-origin.ts')
copyFileSync(original, join(originDir, 'same-origin.ts'))
// 画面のオリジンを名指しで許可する1行を足した版
const allowLine = "if (c.req.header('origin') === 'https://app.example.com') return next()"
const source = readFileSync(original, 'utf8')
const marker = "  const site = c.req.header('sec-fetch-site')"
if (!source.includes(marker)) throw new Error('same-origin.ts の形が変わった')
writeFileSync(join(originDir, 'allow-app.ts'), source.replace(marker, `  ${allowLine}\n${marker}`))
const { Hono } = await import('hono')
async function post(file: string, label: string, site: string, origin: string) {
  const { sameOrigin } = await import(pathToFileURL(join(originDir, file)).href)
  const app = new Hono().use(sameOrigin).post('/tickets', (c) => c.body(null, 201))
  const response = await app.request('https://api.example.com/tickets', {
    method: 'POST',
    headers: { host: 'api.example.com', origin, 'sec-fetch-site': site },
  })
  console.log(`${label}（Sec-Fetch-Site: ${site}）: ${response.status}`)
}
await post('same-origin.ts', '同じオリジンで中継する', 'same-origin', 'https://app.example.com')
await post('same-origin.ts', '別のホストを直接呼ぶ', 'same-site', 'https://app.example.com')
await post('allow-app.ts', '許可を足して直接呼ぶ', 'same-site', 'https://app.example.com')
await post('allow-app.ts', '許可を足した版に、別のサブドメインから', 'same-site', 'https://other.example.com')

console.log('\n== API のサーバが SPA も配る（第12章の Hono と、第6章の SPA のビルド結果）')
const { single } = await import('./single/run.ts')
await single(root, work)

console.error(`\n所要時間: ${Math.round((Date.now() - started) / 1000)}秒`)
