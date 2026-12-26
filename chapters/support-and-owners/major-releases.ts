// 使い方:
//   node chapters/support-and-owners/major-releases.ts                       npm から取って保存し、表を出す
//   node chapters/support-and-owners/major-releases.ts --from releases.json  保存した JSON から同じ表を出す
import { readFileSync, writeFileSync } from 'node:fs'

const packages = [
  'react', 'vite', 'react-router', 'next', '@tanstack/react-start', 'astro',
  'vue', 'nuxt', 'svelte', '@sveltejs/kit', '@angular/core', 'solid-js', '@solidjs/start',
  'hono', '@nestjs/core', 'express', 'fastify',
]
const years = 3

type Major = { major: number; version: string; date: string }
type Snapshot = {
  fetchedAt: string
  packages: { name: string; latest: string; majors: Major[] }[]
}

type Packument = {
  'dist-tags': { latest: string }
  versions: Record<string, unknown>
  time: Record<string, string>
}

// メジャーごとに、番号に -beta などが付かない版のうち、最初に公開されたものを取り出す
function firstStablePerMajor(packument: Packument): Major[] {
  const first = new Map<number, Major>()
  for (const version of Object.keys(packument.versions)) {
    const match = /^(\d+)\.\d+\.\d+$/.exec(version)
    if (!match) continue
    const major = Number(match[1])
    const date = packument.time[version].slice(0, 10)
    const current = first.get(major)
    if (!current || date < current.date) first.set(major, { major, version, date })
  }
  return [...first.values()].sort((a, b) => a.major - b.major)
}

async function fetchSnapshot(): Promise<Snapshot> {
  const results = await Promise.all(
    packages.map(async (name) => {
      const response = await fetch(`https://registry.npmjs.org/${name}`, {
        headers: { 'user-agent': 'major-releases-demo' },
      })
      if (!response.ok) throw new Error(`${name}: HTTP ${response.status}`)
      const packument = (await response.json()) as Packument
      return { name, latest: packument['dist-tags'].latest, majors: firstStablePerMajor(packument) }
    }),
  )
  return { fetchedAt: new Date().toLocaleDateString('sv-SE'), packages: results }
}

function print({ fetchedAt, packages }: Snapshot) {
  const since = `${Number(fetchedAt.slice(0, 4)) - years}${fetchedAt.slice(4)}`
  console.log(`取得日 ${fetchedAt} / ${since} 以降に出たメジャー版`)
  console.log('パッケージ            最新      回数  出た版（日付）')
  for (const { name, latest, majors } of packages) {
    // 0.x と、最初の安定版は「版上げ」に数えない
    const upgrades = majors.filter(
      (item, index) => item.major > 0 && majors.slice(0, index).some((prev) => prev.major > 0) && item.date >= since,
    )
    const list = upgrades.map((item) => `${item.major}(${item.date})`).join(' ')
    console.log(`${name.padEnd(22)}${latest.padEnd(10)}${String(upgrades.length).padStart(3)}   ${list}`)
  }
}

const fromIndex = process.argv.indexOf('--from')
if (fromIndex >= 0) {
  print(JSON.parse(readFileSync(process.argv[fromIndex + 1], 'utf8')) as Snapshot)
} else {
  const snapshot = await fetchSnapshot()
  writeFileSync(new URL('releases.json', import.meta.url), `${JSON.stringify(snapshot, null, 2)}\n`)
  print(snapshot)
}
