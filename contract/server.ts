// サーバの起動と停止。起動のコマンドは文字列で受け取り、中身は問わない
import { spawn, type ChildProcess } from 'node:child_process'
import { createServer } from 'node:net'

export function freePort() {
  return new Promise<number>((resolve) => {
    const server = createServer().listen(0, '127.0.0.1', () => {
      const address = server.address()
      server.close(() => resolve(typeof address === 'object' && address ? address.port : 0))
    })
  })
}

export async function startServer(command: string, cwd: string, env: Record<string, string>) {
  // detached にして、止めるときは子プロセスもまとめて止める
  const child = spawn(command, { cwd, shell: true, detached: true, env: { ...process.env, ...env }, stdio: 'ignore' })
  const url = `http://127.0.0.1:${env.PORT}/faqs`
  const until = Date.now() + 60_000
  while (Date.now() < until) {
    if (child.exitCode !== null) break
    try {
      if ((await fetch(url)).ok) return child
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 50))
  }
  await stopServer(child)
  throw new Error(`サーバが起動しませんでした: ${command}`)
}

export function stopServer(child: ChildProcess) {
  if (child.exitCode !== null || child.signalCode !== null || child.pid === undefined) return Promise.resolve()
  const exited = new Promise<void>((resolve) => child.once('exit', () => resolve()))
  process.kill(-child.pid, 'SIGKILL')
  return exited
}
