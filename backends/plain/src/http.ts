import type { IncomingMessage, ServerResponse } from 'node:http'

export type Reply = { status: number; body?: unknown; headers?: Record<string, string> }

export class HttpError extends Error {
  reply: Reply
  constructor(status: number, body: unknown) {
    super(`HTTP ${status}`)
    this.reply = { status, body }
  }
}

export const notFound = () => new HttpError(404, { error: 'not_found' })
export const invalid = (fields: string[]) => new HttpError(400, { error: 'invalid', fields })
export const unauthorized = () => new HttpError(401, { error: 'unauthorized' })
export const forbidden = () => new HttpError(403, { error: 'forbidden' })

const maxBytes = 100_000

export async function readJson(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = []
  let size = 0
  for await (const chunk of req as AsyncIterable<Buffer>) {
    size += chunk.length
    if (size > maxBytes) throw invalid([])
    chunks.push(chunk)
  }
  let value: unknown
  try {
    value = JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch {
    throw invalid([])
  }
  if (value === null || typeof value !== 'object' || Array.isArray(value)) throw invalid([])
  return value as Record<string, unknown>
}

export function send(res: ServerResponse, { status, body, headers }: Reply) {
  if (body === undefined) return void res.writeHead(status, headers).end()
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', ...headers }).end(JSON.stringify(body))
}
