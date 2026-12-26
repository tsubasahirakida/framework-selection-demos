import { Hono } from 'hono'
import { authenticate, deleteSession, endSession, requireUser, startSession } from '../auth.js'
import { login, validate } from '../validate.js'

export default new Hono()
  .post('/login', validate('json', login), (c) => {
    const { email, password } = c.req.valid('json')
    const user = authenticate(email, password)
    if (!user) return c.json({ error: 'unauthorized' }, 401)
    deleteSession(c)
    startSession(c, user.id)
    return c.json(user)
  })
  .post('/logout', (c) => {
    endSession(c)
    return c.body(null, 204)
  })
  .get('/me', requireUser, (c) => c.json(c.var.user))
