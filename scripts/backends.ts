// 実装ごとの起動のしかた。実装を足すときは、targets/ に <名前>.json を1つ足す
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

// build はフロントエンドだけが使う
export type Target = {
  directory: string
  manifest: string
  install: string
  typecheck: string
  build?: string
  start: string
}

const folder = join(import.meta.dirname, 'targets')
export const targets: Record<string, Target> = Object.fromEntries(
  readdirSync(folder)
    .filter((file) => file.endsWith('.json'))
    .sort()
    .map((file) => [file.replace(/\.json$/, ''), JSON.parse(readFileSync(join(folder, file), 'utf8')) as Target]),
)

const only = (prefix: string) =>
  Object.fromEntries(Object.entries(targets).filter(([, target]) => target.directory.startsWith(prefix)))
export const backends = only('backends/')
export const frontends = only('frontends/')
