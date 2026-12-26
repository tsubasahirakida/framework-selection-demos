import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'
import type { IncomingMessage } from 'node:http'
import type { DatabaseSync } from 'node:sqlite'

export type User = { id: number; email: string }

const sessionSeconds = 8 * 60 * 60

// OWASP が挙げる scrypt の最小構成。Node.js の既定（N=2^14）より重くする
const cost = { N: 2 ** 17, r: 8, p: 1, maxmem: 256 * 1024 * 1024 }

// パスワードは、塩を付けて scrypt にかけた値だけを持つ
function hashPassword(password: string, salt = randomBytes(16).toString('hex')) {
  return `${salt}:${scryptSync(password, salt, 64, cost).toString('hex')}`
}

function verifyPassword(password: string, stored: string) {
  const [salt] = stored.split(':')
  return timingSafeEqual(Buffer.from(hashPassword(password, salt)), Buffer.from(stored))
}

export function seedStaff(db: DatabaseSync) {
  const insert = db.prepare('INSERT OR IGNORE INTO users (email, password_hash) VALUES (?, ?)')
  insert.run('alice@example.com', hashPassword('alice-password'))
  insert.run('bob@example.com', hashPassword('bob-password'))
}

export const userExists = (db: DatabaseSync, id: number) =>
  db.prepare('SELECT 1 FROM users WHERE id = ?').get(id) !== undefined

// いないメールでも scrypt を1回動かして、応答の時間に差が出にくくする
const dummyHash = hashPassword('dummy')

export function authenticate(db: DatabaseSync, email: string, password: string): User | undefined {
  const row = db.prepare('SELECT id, email, password_hash FROM users WHERE email = ?').get(email) as
    | { id: number; email: string; password_hash: string }
    | undefined
  const matched = verifyPassword(password, row?.password_hash ?? dummyHash)
  return row && matched ? { id: row.id, email: row.email } : undefined
}

// DB にはトークンそのものではなく、ハッシュを持つ
const digest = (token: string) => createHash('sha256').update(token).digest('hex')

const sessionToken = (req: IncomingMessage) => /(?:^|;\s*)session=([^;]+)/.exec(req.headers.cookie ?? '')?.[1]

function cookie(value: string, maxAge: number) {
  const secure = process.env.COOKIE_SECURE === '1' ? '; Secure' : ''
  return `session=${value}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAge}${secure}`
}

export function startSession(db: DatabaseSync, userId: number) {
  const token = randomBytes(32).toString('base64url')
  db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)')
    .run(digest(token), userId, Date.now() + sessionSeconds * 1000)
  return cookie(token, sessionSeconds)
}

export function endSession(db: DatabaseSync, req: IncomingMessage) {
  const token = sessionToken(req)
  if (token) db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(digest(token))
  return cookie('', 0)
}

export function currentUser(db: DatabaseSync, req: IncomingMessage) {
  const token = sessionToken(req)
  if (!token) return undefined
  return db
    .prepare(
      `SELECT users.id, users.email FROM sessions JOIN users ON users.id = sessions.user_id
       WHERE sessions.token_hash = ? AND sessions.expires_at > ?`,
    )
    .get(digest(token), Date.now()) as User | undefined
}

// 別オリジンから来た状態変更か（CSRF 対策）
export function isCrossOrigin(req: IncomingMessage) {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method ?? '')) return false
  const site = req.headers['sec-fetch-site']
  if (site) return site !== 'same-origin' && site !== 'none'
  const { origin, host } = req.headers
  if (!origin) return false
  return URL.parse(origin)?.host !== host
}
