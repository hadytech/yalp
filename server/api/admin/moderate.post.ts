import { z } from 'zod'
import { db, dbConfigured } from '../../utils/db'
import { ensureSchema } from '../../utils/migrate'
import { requireAdmin } from '../../utils/admin'
import { requireSameOrigin } from '../../utils/sameorigin'

const Body = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('report'),
    reviewId: z.string().uuid(),
    /** hide: take the review down. dismiss: a person looked and it stays. */
    action: z.enum(['hide', 'dismiss']),
  }),
  z.object({
    kind: z.literal('claim'),
    id: z.string().uuid(),
    action: z.enum(['approve', 'reject', 'revoke']),
    note: z.string().trim().max(300).optional(),
  }),
])

/**
 * Decide a report or an ownership claim.
 *
 * Everything here is reversible by design: hiding sets `hidden_at`, it
 * never deletes, and a revoked claim silences replies without removing
 * them. The state machine for claims is enforced in the WHERE clause
 * rather than checked beforehand, so two maintainers acting at once
 * cannot both win.
 */
export default defineEventHandler(async (event) => {
  if (!dbConfigured()) {
    throw createError({ statusCode: 503, statusMessage: 'Maʼlumotlar bazasi ulanmagan' })
  }
  requireSameOrigin(event)
  requireAdmin(event)
  await ensureSchema()

  const parsed = Body.safeParse(await readBody(event))
  if (!parsed.success) throw createError({ statusCode: 400, statusMessage: 'Sörov notöğri' })
  const b = parsed.data
  const sql = db()

  if (b.kind === 'report') {
    const resolution = b.action === 'hide' ? 'hidden' : 'dismissed'
    const done = await sql.begin(async (tx) => {
      if (b.action === 'hide') {
        await tx`update reviews set hidden_at = coalesce(hidden_at, now()) where id = ${b.reviewId}`
      }
      return tx`
        update review_reports
           set resolved_at = now(), resolution = ${resolution}
         where review_id = ${b.reviewId} and resolved_at is null
        returning reporter
      `
    })
    if (!done.length) throw createError({ statusCode: 404, statusMessage: 'Şikoyat topilmadi' })
    return { ok: true, resolved: done.length }
  }

  const next = { approve: 'approved', reject: 'rejected', revoke: 'revoked' }[b.action]
  const from = b.action === 'revoke' ? 'approved' : 'pending'
  const done = await sql`
    update owner_claims
       set status = ${next}, decided_at = now(), decided_by = 'admin',
           decision_note = ${b.note || null}
     where id = ${b.id} and status = ${from}
    returning id
  `
  if (!done.length) throw createError({ statusCode: 404, statusMessage: 'Sörov topilmadi' })
  return { ok: true, status: next }
})
