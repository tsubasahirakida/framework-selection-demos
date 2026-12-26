import { zValidator } from '@hono/zod-validator'
import type { ValidationTargets } from 'hono'
import * as z from 'zod'
import { priorities, statuses } from './db/schema.js'

// 検証に失敗したときの応答を、約束の形にそろえる
export const validate = <Target extends keyof ValidationTargets, Schema extends z.ZodType>(target: Target, schema: Schema) =>
  zValidator(target, schema, (result, c) => {
    if (result.success) return
    const fields = [...new Set(result.error.issues.flatMap((issue) => issue.path.slice(0, 1).map(String)))]
    return c.json({ error: 'invalid', fields }, 400)
  })

const text = (max: number) => z.string().trim().min(1).max(max)

export const newTicket = z.object({
  subject: text(200),
  customerEmail: z.email().max(254),
  body: text(10_000),
})

export const login = z.object({
  email: text(254),
  password: z.string().min(1),
})

export const reply = z.object({ body: text(10_000) })

export const listQuery = z.object({
  status: z.enum(statuses).optional(),
  priority: z.enum(priorities).optional(),
})

export const ticketPatch = z
  .object({
    status: z.enum(statuses).optional(),
    priority: z.enum(priorities).optional(),
    assigneeId: z.number().int().nullable().optional(),
  })
  .refine((patch) => Object.values(patch).some((value) => value !== undefined), { path: ['status'] })
