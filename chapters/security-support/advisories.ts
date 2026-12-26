// 使い方:
//   node chapters/security-support/advisories.ts                         GitHub Advisory Database から取って保存し、表を出す
//   node chapters/security-support/advisories.ts --from advisories.json  保存した JSON から同じ表を出す
// トークンなしでも動く（1時間に60回まで）。GITHUB_TOKEN があれば使う。トークンは保存も表示もしない。
import { readFileSync, writeFileSync } from 'node:fs'

const since = '2025-01-01'
const userAgent = 'advisories-demo'

type Ecosystem = 'npm' | 'rubygems' | 'pip' | 'composer' | 'maven' | 'go' | 'rust'
const targets: [Ecosystem, string][] = [
  ['npm', 'vite'], ['npm', 'next'], ['npm', 'react-router'], ['npm', '@tanstack/react-start'], ['npm', 'astro'],
  ['npm', 'nuxt'], ['npm', '@sveltejs/kit'], ['npm', '@angular/core'], ['npm', 'react-server-dom-webpack'],
  ['npm', 'hono'], ['npm', 'express'], ['npm', 'fastify'], ['npm', '@nestjs/core'],
  ['rubygems', 'actionpack'], ['rubygems', 'activestorage'],
  ['pip', 'django'], ['pip', 'fastapi'], ['pip', 'starlette'],
  ['composer', 'laravel/framework'], ['maven', 'org.springframework.boot:spring-boot'],
  ['go', 'github.com/go-chi/chi/v5'], ['go', 'github.com/gin-gonic/gin'], ['go', 'github.com/labstack/echo/v4'],
  ['rust', 'axum'], ['rust', 'actix-web'],
]

type Severity = 'critical' | 'high' | 'medium' | 'low' | 'unknown'
type Advisory = {
  id: string
  severity: Severity
  // GitHub Advisory Database に載った日
  publishedAt: string
  // 開発元がリポジトリで公開した日（リポジトリの勧告がなければ null）
  repoPublishedAt: string | null
  // このパッケージの修正版と、レジストリで公開された日（分からなければ null）
  patched: { version: string; releasedAt: string | null }[]
}
type Snapshot = {
  fetchedAt: string
  since: string
  packages: { ecosystem: Ecosystem; name: string; advisories: Advisory[] }[]
}

type ApiAdvisory = {
  ghsa_id: string
  severity: Severity
  published_at: string
  withdrawn_at: string | null
  repository_advisory_url: string | null
  vulnerabilities: {
    package: { ecosystem: string; name: string } | null
    first_patched_version: string | null
  }[]
}

async function get(url: string, headers: Record<string, string> = {}) {
  return fetch(url, { headers: { 'user-agent': userAgent, ...headers }, signal: AbortSignal.timeout(30_000) })
}

// GitHub API を、次のページがある間取り続ける
async function fetchAllPages<T>(first: string): Promise<T[]> {
  const headers: Record<string, string> = { accept: 'application/vnd.github+json' }
  if (process.env.GITHUB_TOKEN) headers.authorization = `Bearer ${process.env.GITHUB_TOKEN}`
  let url: string | undefined = first
  const all: T[] = []
  while (url) {
    const response: Response = await get(url, headers)
    if ((response.status === 403 || response.status === 429) && response.headers.get('x-ratelimit-remaining') === '0') {
      const reset = new Date(Number(response.headers.get('x-ratelimit-reset')) * 1000)
      throw new Error(
        `GitHub API の回数の上限に当たりました。${reset.toLocaleString('ja-JP')} 以降にやり直すか、GITHUB_TOKEN を設定してください。` +
          '保存済みの JSON は --from advisories.json で読めます。',
      )
    }
    if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`)
    all.push(...((await response.json()) as T[]))
    url = /<([^>]+)>; rel="next"/.exec(response.headers.get('link') ?? '')?.[1]
  }
  return all
}

async function fetchAdvisories(ecosystem: Ecosystem, name: string) {
  const query = new URLSearchParams({ ecosystem, affects: name, published: `>=${since}`, per_page: '100' })
  const all = await fetchAllPages<ApiAdvisory>(`https://api.github.com/advisories?${query}`)
  return all.filter((advisory) => advisory.withdrawn_at === null)
}

// リポジトリごとの勧告の一覧から「ID -> 開発元が公開した日」を作る
async function fetchRepoDates(advisories: ApiAdvisory[]) {
  const repos = new Set(
    advisories.flatMap((advisory) => advisory.repository_advisory_url?.replace(/\/[^/]+$/, '') ?? []),
  )
  const lists = await Promise.all(
    [...repos].map((url) =>
      fetchAllPages<{ ghsa_id: string; published_at: string }>(`${url}?state=published&per_page=100`),
    ),
  )
  return new Map(lists.flat().map((item) => [item.ghsa_id, item.published_at]))
}

// レジストリから「版 -> 公開日時」の対応を作る。wanted は必要な版（Go と Maven は版ごとに取る）
async function releaseDates(ecosystem: Ecosystem, name: string, wanted: string[]): Promise<Map<string, string>> {
  const dates = new Map<string, string>()
  if (wanted.length === 0) return dates
  const json = async (url: string) => {
    const response = await get(url)
    if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`)
    return response.json()
  }
  if (ecosystem === 'npm') {
    const { time } = (await json(`https://registry.npmjs.org/${name}`)) as { time: Record<string, string> }
    for (const [version, date] of Object.entries(time)) dates.set(version, date)
  } else if (ecosystem === 'rubygems') {
    const list = (await json(`https://rubygems.org/api/v1/versions/${name}.json`)) as { number: string; created_at: string }[]
    for (const item of list) dates.set(item.number, item.created_at)
  } else if (ecosystem === 'pip') {
    const { releases } = (await json(`https://pypi.org/pypi/${name}/json`)) as {
      releases: Record<string, { upload_time_iso_8601: string }[]>
    }
    for (const [version, files] of Object.entries(releases)) {
      if (files.length) dates.set(version, files[0].upload_time_iso_8601)
    }
  } else if (ecosystem === 'composer') {
    const { packages } = (await json(`https://repo.packagist.org/p2/${name}.json`)) as {
      packages: Record<string, { version: string; time?: string }[]>
    }
    for (const item of packages[name]) if (item.time) dates.set(item.version.replace(/^v/, ''), item.time)
  } else if (ecosystem === 'maven') {
    const [group, artifact] = name.split(':')
    const base = `https://repo1.maven.org/maven2/${group.replaceAll('.', '/')}/${artifact}`
    await Promise.all(
      wanted.map(async (version) => {
        const response = await get(`${base}/${version}/${artifact}-${version}.pom`)
        const modified = response.headers.get('last-modified')
        if (response.ok && modified) dates.set(version, new Date(modified).toISOString())
      }),
    )
  } else if (ecosystem === 'go') {
    await Promise.all(
      wanted.map(async (version) => {
        const response = await get(`https://proxy.golang.org/${name}/@v/v${version.replace(/^v/, '')}.info`)
        if (response.ok) dates.set(version, ((await response.json()) as { Time: string }).Time)
      }),
    )
  } else {
    const { versions } = (await json(`https://crates.io/api/v1/crates/${name}/versions`)) as {
      versions: { num: string; created_at: string }[]
    }
    for (const item of versions) dates.set(item.num, item.created_at)
  }
  return dates
}

// このパッケージの修正版。pip は 'Django' のように大文字で載ることがあるので、小文字にそろえて比べる
function patchedVersions(advisory: ApiAdvisory, name: string) {
  return advisory.vulnerabilities.flatMap((item) =>
    item.package?.name.toLowerCase() === name.toLowerCase() && item.first_patched_version
      ? [item.first_patched_version]
      : [],
  )
}

const day = 24 * 60 * 60 * 1000

// 開発元が公開した日と、修正版がそろった日（載っている修正版のうち最も遅い公開日）の差を分ける
function timing({ repoPublishedAt, patched }: Advisory) {
  if (patched.length === 0) return 'none'
  if (repoPublishedAt === null || patched.some((item) => item.releasedAt === null)) return 'unknown'
  const last = Math.max(...patched.map((item) => Date.parse(item.releasedAt as string)))
  const diff = (last - Date.parse(repoPublishedAt)) / day
  if (diff < -1) return 'before'
  if (diff <= 1) return 'around'
  return 'after'
}

function median(values: number[]) {
  if (values.length === 0) return '-'
  const sorted = [...values].sort((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  const value = sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2
  return value.toFixed(1)
}

function print({ fetchedAt, since, packages }: Snapshot) {
  console.log(`取得日 ${fetchedAt} / ${since} 以降に公開された件数（取り下げ済みを除く）`)
  console.log('前・同・後・無・?: 修正版がそろった日が、開発元の公開日より1日より前／前後1日／1日より後／修正版の記載なし／日付が取れない')
  console.log('DB遅れ: 開発元の公開から Advisory Database に載るまでの日数（中央値）')
  console.log('パッケージ                              件数  重大と高     前    同    後    無     ?  DB遅れ')
  for (const { name, advisories } of packages) {
    const serious = advisories.filter((item) => item.severity === 'critical' || item.severity === 'high').length
    const counts = ['before', 'around', 'after', 'none', 'unknown'].map(
      (kind) => advisories.filter((item) => timing(item) === kind).length,
    )
    const delays = advisories.flatMap((item) =>
      item.repoPublishedAt ? [(Date.parse(item.publishedAt) - Date.parse(item.repoPublishedAt)) / day] : [],
    )
    console.log(
      `${name.padEnd(38)}${String(advisories.length).padStart(4)}${String(serious).padStart(8)}  ${counts.map((n) => String(n).padStart(5)).join(' ')} ${median(delays).padStart(6)}`,
    )
  }
}

async function fetchSnapshot(): Promise<Snapshot> {
  const found = await Promise.all(
    targets.map(async ([ecosystem, name]) => ({ ecosystem, name, list: await fetchAdvisories(ecosystem, name) })),
  )
  const repoDates = await fetchRepoDates(found.flatMap((item) => item.list))
  const packages = await Promise.all(
    found.map(async ({ ecosystem, name, list }) => {
      const wanted = [...new Set(list.flatMap((advisory) => patchedVersions(advisory, name)))]
      const dates = await releaseDates(ecosystem, name, wanted)
      const advisories: Advisory[] = list.map((advisory) => ({
        id: advisory.ghsa_id,
        severity: advisory.severity,
        publishedAt: advisory.published_at,
        repoPublishedAt: repoDates.get(advisory.ghsa_id) ?? null,
        patched: patchedVersions(advisory, name).map((version) => ({ version, releasedAt: dates.get(version) ?? null })),
      }))
      return { ecosystem, name, advisories }
    }),
  )
  return { fetchedAt: new Date().toLocaleDateString('sv-SE'), since, packages }
}

const fromIndex = process.argv.indexOf('--from')
if (fromIndex >= 0) {
  print(JSON.parse(readFileSync(process.argv[fromIndex + 1], 'utf8')) as Snapshot)
} else {
  try {
    const snapshot = await fetchSnapshot()
    writeFileSync(new URL('advisories.json', import.meta.url), `${JSON.stringify(snapshot, null, 2)}\n`)
    print(snapshot)
  } catch (error) {
    console.error((error as Error).message)
    process.exitCode = 1
  }
}
