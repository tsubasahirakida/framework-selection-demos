// 試験用の SMTP サーバ。宛先の先頭で振る舞いを変える
//   flaky-   最初の2回は 451 で断る
//   reject-  いつも断る
//   slow-    宛先への返事を3秒待たせる
import { createServer, type Socket } from 'node:net'

export type Mail = { to: string; data: string }

export class TestSmtpServer {
  attempts = new Map<string, number>()
  delivered: Mail[] = []
  rejectAll = false
  #sockets = new Set<Socket>()
  #server = createServer((socket) => this.#serve(socket))

  listen(port: number) {
    return new Promise<void>((resolve, reject) => {
      this.#server.once('error', reject)
      this.#server.listen(port, '127.0.0.1', () => resolve())
    })
  }

  close() {
    for (const socket of this.#sockets) socket.destroy()
    return new Promise<void>((resolve) => this.#server.close(() => resolve()))
  }

  attemptsTo(to: string) {
    return this.attempts.get(to) ?? 0
  }

  deliveredTo(to: string) {
    return this.delivered.filter((mail) => mail.to === to)
  }

  #serve(socket: Socket) {
    this.#sockets.add(socket)
    socket.on('close', () => this.#sockets.delete(socket))
    socket.on('error', () => {})
    let buffer = ''
    let to = ''
    let data: string[] | undefined
    const reply = (line: string) => socket.writable && socket.write(`${line}\r\n`)

    const handle = (line: string) => {
      if (data) {
        if (line !== '.') return void data.push(line)
        this.delivered.push({ to, data: data.join('\n') })
        data = undefined
        return void reply('250 OK')
      }
      const command = line.slice(0, 4).toUpperCase()
      if (command === 'RCPT') {
        to = /<([^>]*)>/.exec(line)?.[1] ?? ''
        const count = this.attemptsTo(to) + 1
        this.attempts.set(to, count)
        const rejected = this.rejectAll || to.startsWith('reject-') || (to.startsWith('flaky-') && count <= 2)
        if (rejected) return void reply('451 try again later')
        if (to.startsWith('slow-')) return void setTimeout(() => reply('250 OK'), 3000)
        return void reply('250 OK')
      }
      if (command === 'DATA') {
        data = []
        return void reply('354 go ahead')
      }
      if (command === 'QUIT') return void socket.end('221 bye\r\n')
      reply('250 OK')
    }

    reply('220 test smtp')
    socket.setEncoding('utf8')
    socket.on('data', (chunk) => {
      buffer += chunk
      const lines = buffer.split('\r\n')
      buffer = lines.pop() ?? ''
      for (const line of lines) handle(line)
    })
  }
}

export async function waitFor(condition: () => boolean, label: string, timeout = 15_000) {
  const until = Date.now() + timeout
  while (!condition()) {
    if (Date.now() > until) throw new Error(`時間内に起きませんでした: ${label}`)
    await new Promise((resolve) => setTimeout(resolve, 20))
  }
}
