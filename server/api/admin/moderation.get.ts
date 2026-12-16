import { db, dbConfigured } from '../../utils/db'
import { ensureSchema } from '../../utils/migrate'
import { isAdmin } from '../../utils/admin'
import { catalog } from '../../utils/catalog'
import { GUEST_NAME } from '../../utils/identity'

export interface ReportRow {
  reviewId: string
  slug: string
  businessName: string
  rating: number
  body: string
  authorName: string
  /** How many different readers flagged it. The sort key: a pile-up first. */
  count: number
  reasons: string[]
  notes: string[]
  firstAt: string
}

export interface ClaimRow {
  id: string
  slug: string
  businessName: string
  role: string | null
  /** Shown to the maintainer only. */
  proof: string
  email: string
  name: string
  createdAt: string
  status: string
}

const nameOf = (slug: string) => catalog.businesses.find((b) => b.slug === slug)?.name ?? slug

/**
 * Open reports and ownership claims, for the maintainer.
 *
 * `{ admin: false }` rather than 404 when nobody is signed in, the same
 * as the suggestions queue: the page shows its token form instead of an
 * error, and the endpoint that *acts* is the one that must not say so.
 */
export default defineEventHandler(async (event) => {
  if (!dbConfigured() || !isAdmin(event)) return { admin: false, reports: [], claims: [], owners: [] }
  await ensureSchema()
  const sql = db()

  const reports = await sql<(Omit<ReportRow, 'businessName'>)[]>`
    select r.id as "reviewId",
           r.business_slug as slug,
           r.rating,
           r.body,
           coalesce(u.name, r.author_name, ${GUEST_NAME}) as "authorName",
           count(*)::int as count,
           array_agg(distinct rp.reason) as reasons,
           coalesce(array_agg(distinct rp.note) filter (where rp.note is not null), '{}') as notes,
           min(rp.created_at) as "firstAt"
      from review_reports rp
      join reviews r on r.id = rp.review_id
 left join users u on u.id = r.user_id
     where rp.resolved_at is null
  group by r.id, u.name
  order by count(*) desc, min(rp.created_at) asc
     limit 100
  `

  const claimSql = (status: string) => sql<(Omit<ClaimRow, 'businessName'>)[]>`
    select c.id, c.business_slug as slug, c.role, c.proof, u.email, u.name,
           c.created_at as "createdAt", c.status
      from owner_claims c
      join users u on u.id = c.user_id
     where c.status = ${status}
  order by c.created_at asc
     limit 100
  `
  const [pending, approved] = await Promise.all([claimSql('pending'), claimSql('approved')])

  return {
    admin: true,
    reports: reports.map((r) => ({ ...r, businessName: nameOf(r.slug) })),
    claims: pending.map((c) => ({ ...c, businessName: nameOf(c.slug) })),
    owners: approved.map((c) => ({ ...c, businessName: nameOf(c.slug) })),
  }
})
