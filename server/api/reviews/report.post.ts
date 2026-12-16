import { z } from 'zod'
import { db, dbConfigured } from '../../utils/db'
import { ensureSchema } from '../../utils/migrate'
import { writerIdentity } from '../../utils/identity'
import { requireSameOrigin } from '../../utils/sameorigin'
import { checkReportRate } from '../../utils/ratelimit'
import { ipKey } from '../../utils/privacy'

const Body = z.object({
  reviewId: z.string().uuid(),
  reason: z.enum(['spam', 'offensive', 'fake', 'personal', 'other']),
  note: z.string().trim().max(300).optional(),
})

/**
 * Flag a review for a person to look at. No account needed.
 *
 * A flag is a request, not a verdict: nothing is hidden because of how
 * many arrive. Counting flags and hiding at a threshold would give anyone
 * with a few cookies a way to delete a competitor's reviews, which is the
 * abuse this exists to reduce. The queue at /tekshiruv sorts by count so
 * a pile-up is seen first; a maintainer decides.
 *
 * One report per reporter per review, by primary key. Reporting your own
 * review is refused — that is what delete is for.
 */
export default defineEventHandler(async (event) => {
  if (!dbConfigured()) {
    throw createError({ statusCode: 503, statusMessage: 'Şarhlar hozirça oçiq emas' })
  }
  await ensureSchema()
  requireSameOrigin(event)

  const parsed = Body.safeParse(await readBody(event))
  if (!parsed.success) {
    throw createError({ statusCode: 400, statusMessage: 'Şikoyatni tekşirib qayta yuboring' })
  }
  const { reviewId, reason, note } = parsed.data

  const me = await writerIdentity(event)
  const sql = db()

  const [review] = await sql<{ mine: boolean }[]>`
    select (user_id = ${me.user?.id ?? null} or author_key = ${me.authorKey ?? null}) as mine
      from reviews
     where id = ${reviewId} and hidden_at is null
  `
  if (!review) throw createError({ statusCode: 404, statusMessage: 'Şarh topilmadi' })
  if (review.mine) {
    throw createError({
      statusCode: 403,
      statusMessage: 'Öz şarhingizdan şikoyat qilib bölmaydi — öçirib tashlang',
    })
  }

  const writerKey = ipKey(event)
  await checkReportRate(me.voter, writerKey)

  const inserted = await sql`
    insert into review_reports (review_id, reporter, reason, note, writer_key)
    values (${reviewId}, ${me.voter}, ${reason}, ${note || null}, ${writerKey})
    on conflict (review_id, reporter) do nothing
    returning review_id
  `
  // Already flagged by this reader: say so rather than pretend it counted
  // twice, but it is not an error.
  return { ok: true, already: inserted.length === 0 }
})
