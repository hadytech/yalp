import { z } from 'zod'
import { db, dbConfigured } from '../../utils/db'
import { ensureSchema } from '../../utils/migrate'
import { requireUser } from '../../utils/auth'
import { requireSameOrigin } from '../../utils/sameorigin'
import { approvedClaim } from '../../utils/owner'

const Body = z.object({
  reviewId: z.string().uuid(),
  body: z.string().trim().min(5).max(2000),
})

/**
 * An approved owner answers a review of their own place. One reply per
 * review; writing again rewrites it.
 *
 * The permission is the claim, looked up for the review's own business —
 * not for a slug the client sends — so an owner of one place cannot
 * answer reviews of another by changing a field.
 */
export default defineEventHandler(async (event) => {
  if (!dbConfigured()) {
    throw createError({ statusCode: 503, statusMessage: 'Şarhlar hozirça oçiq emas' })
  }
  await ensureSchema()
  requireSameOrigin(event)
  const user = await requireUser(event)

  const parsed = Body.safeParse(await readBody(event))
  if (!parsed.success) {
    throw createError({ statusCode: 400, statusMessage: 'Javob kamida 5 ta belgidan iborat bölsin' })
  }
  const { reviewId, body } = parsed.data

  const sql = db()
  const [review] = await sql<{ slug: string }[]>`
    select business_slug as slug from reviews where id = ${reviewId} and hidden_at is null
  `
  if (!review) throw createError({ statusCode: 404, statusMessage: 'Şarh topilmadi' })

  if (!(await approvedClaim(user.id, review.slug))) {
    throw createError({ statusCode: 403, statusMessage: 'Bu joyning egasi sifatida tasdiqlanmagansiz' })
  }

  await sql`
    insert into review_replies (review_id, user_id, body)
    values (${reviewId}, ${user.id}, ${body})
    on conflict (review_id) do update
       set body = excluded.body,
           user_id = excluded.user_id,
           edited_at = now(),
           -- A rewrite un-hides nothing: moderation stands until a human lifts it.
           hidden_at = review_replies.hidden_at
  `
  return { ok: true }
})
