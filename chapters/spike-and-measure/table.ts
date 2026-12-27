// results/ の JSON を、章に載せる Markdown の表にする
import { existsSync, readFileSync } from 'node:fs'
import { conditions, names } from './setup.ts'

type Spread = { median: number; min: number; max: number }
type Report = { perSecond: Spread; p50: Spread; p99: Spread; generatorCpu: Spread; loadAverage: { before: number; after: number } }

const show = ({ median, min, max }: Spread, digits: number) =>
  `${median.toFixed(digits)}（${min.toFixed(digits)}〜${max.toFixed(digits)}）`
const loads: number[] = []

console.log('| 条件 | 実装 | 1秒の件数 | 中央の時間（ms） | p99（ms） | 掛ける側の CPU |')
console.log('| --- | --- | --- | --- | --- | --- |')
for (const condition of Object.keys(conditions)) {
  for (const name of names) {
    const file = new URL(`results/${name}-${condition}.json`, import.meta.url)
    if (!existsSync(file)) continue
    const report = JSON.parse(readFileSync(file, 'utf8')) as Report
    loads.push(report.loadAverage.before, report.loadAverage.after)
    const digits = report.perSecond.median < 100 ? 1 : 0
    console.log(
      `| ${condition} | ${name} | ${show(report.perSecond, digits)} | ${show(report.p50, 1)} | ${show(report.p99, 1)} | ${report.generatorCpu.median.toFixed(0)}% |`,
    )
  }
}
console.log(`\nロードアベレージ（1分）：${Math.min(...loads)}〜${Math.max(...loads)}`)
