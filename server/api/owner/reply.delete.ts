import { z } from 'zod'
import { db, dbConfigured } from '../../utils/db'
import { ensureSchema } from '../../utils/migrate'
import { requireUser } from '../../utils/auth'
import { requireSameOrigin } from '../../utils/sameorigin'

const Query = z.object({ reviewId: z.string().uuid() })

/** Take back your own reply. Scoped to the caller in the WHERE clause. */
export default defineEventHandler(async (event) => {
  if (!dbConfigured()) {
    throw createError({ statusCode: 503, statusMessage: 'Şarhlar hozirça oçiq emas' })
  }
  await ensureSchema()
  requireSameOrigin(event)
  const user = await requireUser(event)

  const parsed = Query.safeParse(getQuery(event))
  if (!parsed.success) throw createError({ statusCode: 400, statusMessage: 'Şarh kerak' })

  const gone = await db()`
    delete from review_replies
     where review_id = ${parsed.data.reviewId} and user_id = ${user.id}
    returning review_id
  `
  if (!gone.length) throw createError({ statusCode: 404, statusMessage: 'Javob topilmadi' })
  return { ok: true }
})
