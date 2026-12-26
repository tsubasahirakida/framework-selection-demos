import { createHash, randomBytes } from 'node:crypto'
import { and, eq, gt } from 'drizzle-orm'
import type { Context } from 'hono'
import { deleteCookie, getCookie, setCookie } from 'hono/cookie'
import { createMiddleware } from 'hono/factory'
import { db } from './db/index.js'
import { sessions, users } from './db/schema.js'
import { hashPassword, verifyPassword } from './password.js'

export type User = { id: number; email: string }

const sessionSeconds = 8 * 60 * 60

// DB にはトークンそのものではなく、ハッシュを持つ
const digest = (token: string) => createHash('sha256').update(token).digest('hex')

// いないメールでも scrypt を1回動かして、応答の時間に差が出にくくする
const dummyHash = hashPassword('dummy')

export function authenticate(email: string, password: string): User | undefined {
  const row = db.select().from(users).where(eq(users.email, email)).get()
  const matched = verifyPassword(password, row?.passwordHash ?? dummyHash)
  return row && matched ? { id: row.id, email: row.email } : undefined
}

export const userExists = (id: number) => db.select().from(users).where(eq(users.id, id)).get() !== undefined

export function startSession(c: Context, userId: number) {
  const token = randomBytes(32).toString('base64url')
  const expiresAt = Date.now() + sessionSeconds * 1000
  db.insert(sessions).values({ tokenHash: digest(token), userId, expiresAt }).run()
  setCookie(c, 'session', token, {
    httpOnly: true,
    sameSite: 'Lax',
    path: '/',
    maxAge: sessionSeconds,
    secure: process.env.COOKIE_SECURE === '1',
  })
}

// DB のセッションだけを消す。ログインし直すときは、Cookie は新しい値で上書きする
export function deleteSession(c: Context) {
  const token = getCookie(c, 'session')
  if (token) db.delete(sessions).where(eq(sessions.tokenHash, digest(token))).run()
}

export function endSession(c: Context) {
  deleteSession(c)
  deleteCookie(c, 'session', { path: '/' })
}

function sessionUser(token: string) {
  return db
    .select({ id: users.id, email: users.email })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.tokenHash, digest(token)), gt(sessions.expiresAt, Date.now())))
    .get()
}

// ログインしていなければ 401。していれば c.var.user に入れる
export const requireUser = createMiddleware<{ Variables: { user: User } }>(async (c, next) => {
  const token = getCookie(c, 'session')
  const user = token ? sessionUser(token) : undefined
  if (!user) return c.json({ error: 'unauthorized' }, 401)
  c.set('user', user)
  await next()
})
