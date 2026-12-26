import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'

// OWASP が挙げる scrypt の最小構成。Node.js の既定（N=2^14）より重くする
const cost = { N: 2 ** 17, r: 8, p: 1, maxmem: 256 * 1024 * 1024 }

// パスワードは、塩を付けて scrypt にかけた値だけを持つ
export function hashPassword(password: string, salt = randomBytes(16).toString('hex')) {
  return `${salt}:${scryptSync(password, salt, 64, cost).toString('hex')}`
}

export function verifyPassword(password: string, stored: string) {
  const [salt] = stored.split(':')
  return timingSafeEqual(Buffer.from(hashPassword(password, salt)), Buffer.from(stored))
}
