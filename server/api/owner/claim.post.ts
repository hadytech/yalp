import { z } from 'zod'
import { db, dbConfigured } from '../../utils/db'
import { ensureSchema } from '../../utils/migrate'
import { requireUser } from '../../utils/auth'
import { requireSameOrigin } from '../../utils/sameorigin'
import { checkClaimRate } from '../../utils/ratelimit'
import { catalog } from '../../utils/catalog'

const Body = z.object({
  slug: z.string().min(1).max(120),
  role: z.string().trim().max(40).optional(),
  proof: z.string().trim().min(5).max(500),
})

/**
 * "This is my business." Needs an account, then a maintainer's approval.
 *
 * The proof is for the maintainer and is never shown. What counts is
 * whatever lets them check it: a phone number that matches the listing, a
 * Telegram handle the listing links to, the business's own page.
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
    throw createError({
      statusCode: 400,
      statusMessage: 'Tasdiqlaş uçun qisqaça maʼlumot yozing (kamida 5 ta belgi)',
    })
  }
  const { slug, role, proof } = parsed.data
  if (!catalog.businesses.some((b) => b.slug === slug)) {
    throw createError({ statusCode: 404, statusMessage: 'Joy topilmadi' })
  }

  await checkClaimRate(user.id)

  const sql = db()
  const [row] = await sql<{ id: string }[]>`
    insert into owner_claims (business_slug, user_id, role, proof)
    values (${slug}, ${user.id}, ${role || null}, ${proof})
    on conflict (business_slug, user_id) where status in ('pending', 'approved') do nothing
    returning id
  `
  if (!row) {
    throw createError({ statusCode: 409, statusMessage: 'Sörovingiz allaqaçon yuborilgan' })
  }
  return { ok: true, status: 'pending' }
})
