// 実装を写してビルドし、1つのサーバを起動して、HTTP で確かめる。元のフォルダは変えない
import { execFile, spawn } from 'node:child_process'
import { cpSync, mkdirSync, readdirSync, symlinkSync } from 'node:fs'
import { createServer, type AddressInfo } from 'node:net'
import { join } from 'node:path'
import { promisify } from 'node:util'

const exec = promisify(execFile)

function freePort() {
  return new Promise<number>((resolve) => {
    const server = createServer().listen(0, '127.0.0.1', () => {
      const { port } = server.address() as AddressInfo
      server.close(() => resolve(port))
    })
  })
}

export async function single(root: string, work: string) {
  const dir = join(work, 'single')
  const api = join(dir, 'api')
  const web = join(dir, 'web')
  const copy = (from: string, to: string, names: string[]) => {
    mkdirSync(to, { recursive: true })
    for (const name of names) cpSync(join(from, name), join(to, name), { recursive: true })
    symlinkSync(join(from, 'node_modules'), join(to, 'node_modules'))
  }
  copy(join(root, '../../backends/hono'), api, ['src', 'drizzle', 'package.json', 'tsconfig.json'])
  copy(join(root, '../../frontends/react-vite'), web, [
    'src', 'public', 'package.json', 'react-router.config.ts', 'vite.config.ts',
    'tsconfig.json', 'tsconfig.app.json', 'tsconfig.node.json',
  ])
  cpSync(join(root, 'single/server.ts'), join(api, 'server.ts'))
  await exec('npm', ['run', 'build'], { cwd: api })
  mkdirSync(join(api, 'client'))

  const port = await freePort()
  const origin = `http://127.0.0.1:${port}`
  const server = spawn(process.execPath, ['server.ts'], {
    cwd: api,
    env: { ...process.env, PORT: String(port), DATABASE_PATH: join(dir, 'app.sqlite3') },
    stdio: ['ignore', 'ignore', 'inherit'],
  })
  try {
    for (let i = 0; ; i++) {
      if (await fetch(`${origin}/api/faqs`).then((r) => r.ok, () => false)) break
      if (i > 300 || server.exitCode !== null) throw new Error('サーバが起動しない')
      await new Promise((resolve) => setTimeout(resolve, 100))
    }
    // FAQ を前もって作るので、ビルド中にも API を呼ぶ
    await exec('npm', ['run', 'build'], { cwd: web, env: { ...process.env, API_URL: `${origin}/api` } })
    cpSync(join(web, 'build/client'), join(api, 'client'), { recursive: true })

    const script = readdirSync(join(api, 'client/assets')).find((name) => name.endsWith('.js'))
    const show = async (path: string, init?: RequestInit, note?: (text: string) => string) => {
      const response = await fetch(origin + path, init)
      const text = await response.text()
      const type = response.headers.get('content-type')?.split(';')[0]
      console.log(`${init?.method ?? 'GET'} ${path.replace(/assets\/.*/, 'assets/….js')}: ${response.status} ${type}${note ? ` ${note(text)}` : ''}`)
    }
    await show('/tickets')
    await show(`/assets/${script}`)
    await show('/faqs/password-reset', undefined, (text) => (text.includes('登録したメールアドレス') ? '本文あり' : '本文なし'))
    await show('/api/faqs')
    await show('/api/tickets')
    await show('/api/login', {
      method: 'POST',
      headers: { origin, 'sec-fetch-site': 'same-origin', 'content-type': 'application/json' },
      body: JSON.stringify({ email: 'alice@example.com', password: 'alice-password' }),
    })
    await show('/faqs/no-such-faq')
  } finally {
    server.kill()
  }
}
