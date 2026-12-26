import { invalid } from './http.ts'
import { priorities, statuses, type Priority, type Status } from './tickets.ts'

type Input = Record<string, unknown>

// 使える文字列なら前後の空白を除いて返し、そうでなければ undefined
function text(value: unknown, max: number) {
  if (typeof value !== 'string') return undefined
  const trimmed = value.trim()
  return trimmed !== '' && trimmed.length <= max ? trimmed : undefined
}

// 区切り文字を禁じて、宛先が1件だけになるようにする
const emailPattern = /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/

export function parseNewTicket(input: Input) {
  const subject = text(input.subject, 200)
  const email = text(input.customerEmail, 254)
  const customerEmail = email && emailPattern.test(email) ? email : undefined
  const body = text(input.body, 10_000)
  if (!subject || !customerEmail || !body) {
    const fields = Object.entries({ subject, customerEmail, body })
    throw invalid(fields.filter(([, value]) => !value).map(([name]) => name))
  }
  return { subject, customerEmail, body }
}

export function parseReply(input: Input) {
  const body = text(input.body, 10_000)
  if (!body) throw invalid(['body'])
  return { body }
}

export function parseStatus(value: unknown): Status {
  const status = statuses.find((item) => item === value)
  if (!status) throw invalid(['status'])
  return status
}

export function parsePriority(value: unknown): Priority {
  const priority = priorities.find((item) => item === value)
  if (!priority) throw invalid(['priority'])
  return priority
}

// 送られた項目だけを返す。1つもなければ 400
export function parseTicketPatch(input: Input) {
  const status = input.status === undefined ? undefined : parseStatus(input.status)
  const priority = input.priority === undefined ? undefined : parsePriority(input.priority)
  if (!status && !priority) throw invalid(['status', 'priority'])
  return { status, priority }
}
