// 使い方: node measure.ts <plain|hono> <nodb|all|all-index|few|few-index>
// 最初の5秒を捨て、10秒を3回測り、中央値と幅を出す
import { mkdirSync, writeFileSync } from 'node:fs'
import { loadavg } from 'node:os'
import autocannon from 'autocannon'
import { conditions, launch, type ConditionName } from './setup.ts'

const connections = 10
const warmupSeconds = 5
const seconds = 10
const runs = 3

const [name = '', label = ''] = process.argv.slice(2)
if (!(label in conditions)) throw new Error(`条件は ${Object.keys(conditions).join(' | ')} です`)
const condition = conditions[label as ConditionName]

const load = () => Number(loadavg()[0]?.toFixed(2))

function percentile(sorted: number[], ratio: number) {
  return sorted[Math.max(0, Math.ceil(sorted.length * ratio) - 1)] ?? NaN
}

function fire(url: string, headers: Record<string, string>, duration: number) {
  return new Promise<{ perSecond: number; p50: number; p99: number; requests: number; unexpected: number; generatorCpu: number }>(
    (resolve, reject) => {
      const times: number[] = []
      let unexpected = 0
      const cpu = process.cpuUsage()
      const instance = autocannon({ url, headers, connections, duration }, (error, result) => {
        if (error) return reject(error)
        const used = process.cpuUsage(cpu)
        if (unexpected || result.errors || !Number.isFinite(result.duration) || result.duration <= 0 ||
            times.length === 0 || times.some((time) => !Number.isFinite(time))) {
          return reject(new Error(`無効な測定: 想定外のステータス ${unexpected}、エラー ${result.errors}、応答 ${times.length} 件`))
        }
        times.sort((a, b) => a - b)
        resolve({
          perSecond: times.length / result.duration,
          p50: percentile(times, 0.5),
          p99: percentile(times, 0.99),
          requests: times.length,
          unexpected: unexpected + result.errors,
          // 負荷を掛ける側が使った CPU。1コアを使い切ると 100%
          generatorCpu: (used.user + used.system) / 10_000 / result.duration,
        })
      })
      instance.on('response', (_client, status, _bytes, milliseconds) => {
        if (status !== condition.status) unexpected++
        times.push(milliseconds)
      })
    },
  )
}

const loadBefore = load()
const server = await launch(name, condition)
try {
  await fire(server.url, server.headers, warmupSeconds)
  const results = []
  for (let i = 0; i < runs; i++) results.push(await fire(server.url, server.headers, seconds))
  const summary = (key: 'perSecond' | 'p50' | 'p99' | 'generatorCpu') => {
    const [min, median, max] = results.map((result) => result[key]).sort((a, b) => a - b)
    return { median: median!, min: min!, max: max! }
  }
  const report = {
    name,
    condition: label,
    measuredAt: new Date().toISOString(),
    node: process.version,
    connections,
    warmupSeconds,
    seconds,
    loadAverage: { before: loadBefore, after: load() },
    perSecond: summary('perSecond'),
    p50: summary('p50'),
    p99: summary('p99'),
    generatorCpu: summary('generatorCpu'),
    runs: results,
  }
  mkdirSync(new URL('results', import.meta.url), { recursive: true })
  writeFileSync(new URL(`results/${name}-${label}.json`, import.meta.url), JSON.stringify(report, null, 2) + '\n')
  const show = ({ median, min, max }: { median: number; min: number; max: number }, digits: number) =>
    `${median.toFixed(digits)}（${min.toFixed(digits)}〜${max.toFixed(digits)}）`
  console.log(`${name} ${label}: ロードアベレージ ${report.loadAverage.before} → ${report.loadAverage.after}`)
  console.log(`  1秒の件数 ${show(report.perSecond, 1)}`)
  console.log(`  中央の時間 ${show(report.p50, 2)} ms、p99 ${show(report.p99, 2)} ms`)
  console.log(`  負荷を掛ける側の CPU ${show(report.generatorCpu, 0)}%、想定外の応答 ${results.reduce((sum, r) => sum + r.unexpected, 0)}`)
} finally {
  await server.stop()
}
