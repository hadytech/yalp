import { db, dbConfigured } from '../../utils/db'
import { ensureSchema } from '../../utils/migrate'
import { readerIdentity, GUEST_NAME } from '../../utils/identity'
import { wilson, display, type Stats } from '../../../lib/rating'
import { catalog } from '../../utils/catalog'

export interface ReviewRow {
  id: string
  rating: number
  body: string
  createdAt: string
  editedAt: string | null
  authorName: string
  /**
   * False when the review is signed by an account rather than a cookie.
   *
   * Sent to the client so the interface can label an anonymous review as
   * one. That is not a badge of shame, it is the honest answer to a name
   * nobody verified: without it, typing "Yalp.uz" into the name field
   * would borrow authority the site never granted.
   */
  guest: boolean
  up: number
  down: number
  /** This visitor's vote on this review: 1, -1, or 0 for none. */
  myVote: number
  /** True when this visitor wrote it — the UI offers edit and delete. */
  mine: boolean
  /** True when this visitor has already flagged it. */
  reported: boolean
  /** The owner's answer, while its author still holds an approved claim. */
  reply: { body: string; createdAt: string; editedAt: string | null; role: string | null } | null
}

/** What the reader may do for this place as an owner. */
export interface Viewer {
  signedIn: boolean
  /** Approved: may answer reviews. */
  isOwner: boolean
  /** The reader's most recent claim for this place, if any. */
  claim: 'pending' | 'approved' | 'rejected' | 'revoked' | null
}

/**
 * Every visible review for one business, plus the headline numbers.
 *
 * Read on the client rather than at prerender time: these change after the
 * build, and a review written on Tuesday should not wait for a deploy to
 * appear.
 *
 * A GET, so it mints nothing. Someone who has only ever read the site
 * arrives with no cookie, is given none here, and is simply not the author
 * of anything — which is the difference between identifying an author and
 * tracking a visitor.
 */
export default defineEventHandler(async (event) => {
  const slug = getRouterParam(event, 'slug')
  if (!slug) throw createError({ statusCode: 400, statusMessage: 'Joy manzili kerak' })

  // A review is only meaningful against a listing that exists. Without
  // this the endpoint is an open write target for arbitrary keys.
  if (!catalog.businesses.some((b) => b.slug === slug)) {
    throw createError({ statusCode: 404, statusMessage: 'Joy topilmadi' })
  }

  if (!dbConfigured()) {
    return {
      enabled: false, reviews: [], count: 0, average: null, histogram: [0, 0, 0, 0, 0],
      viewer: { signedIn: false, isOwner: false, claim: null } as Viewer,
    }
  }
  await ensureSchema()

  const sql = db()
  const me = await readerIdentity(event)

  type Raw = Omit<ReviewRow, 'myVote' | 'mine' | 'reply' | 'reported'> & { mine: boolean | null; myVote: number }
  const rows = await sql<Raw[]>`
    select r.id,
           r.rating,
           r.body,
           r.created_at as "createdAt",
           r.edited_at  as "editedAt",
           -- An account's name, else the name a guest typed, else the
           -- generic one. coalesce rather than three branches in JS so
           -- the column is never null on the wire.
           coalesce(u.name, r.author_name, ${GUEST_NAME}) as "authorName",
           (r.user_id is null) as "guest",
           (r.user_id = ${me?.user?.id ?? null}
             or r.author_key = ${me?.authorKey ?? null}) as "mine",
           coalesce(sum(case when v.value =  1 then 1 else 0 end), 0)::int as up,
           coalesce(sum(case when v.value = -1 then 1 else 0 end), 0)::int as down,
           coalesce(max(case when v.voter = ${me?.voter ?? null} then v.value end), 0)::int as "myVote"
      from reviews r
      -- Left, not inner: an anonymous review has no user row, and an
      -- inner join here is how every guest review would silently vanish
      -- from the page while still counting in the average.
 left join users u on u.id = r.user_id
 left join votes v on v.review_id = r.id
     where r.business_slug = ${slug}
       and r.hidden_at is null
       and (u.id is null or u.blocked_at is null)
  group by r.id, u.name, u.id
  `

  /**
   * The headline numbers, from the rows above rather than a second query.
   *
   * They have to be the same set. A separate `select avg(rating)` looks
   * tidier and quietly disagrees with the list whenever the two WHERE
   * clauses drift apart — which they already had: the old query counted
   * reviews by blocked accounts into the average while the list left them
   * out, so a place could show "4.2 from 6 reviews" above five reviews.
   */
  const agg: Stats = {
    reviewCount: rows.length,
    ratingAvg: rows.length
      ? Math.round((rows.reduce((n, r) => n + r.rating, 0) / rows.length) * 100) / 100
      : 0,
  }

  const ids = rows.map((r) => r.id)

  /**
   * Owner replies, and which reviews this reader has already flagged.
   *
   * Separate queries rather than more joins on the one above: that query
   * groups by review to count votes, and every extra one-to-many join
   * multiplies the vote rows it counts. A reply is shown only while its
   * author still holds an approved claim for this place, so revoking a
   * claim silences their replies at once, with nothing deleted.
   */
  const replies = ids.length
    ? await sql<{ id: string; body: string; createdAt: string; editedAt: string | null; role: string | null }[]>`
        select rp.review_id as id, rp.body, rp.created_at as "createdAt",
               rp.edited_at as "editedAt", oc.role
          from review_replies rp
          join owner_claims oc
            on oc.user_id = rp.user_id
           and oc.business_slug = ${slug}
           and oc.status = 'approved'
         where rp.review_id in ${sql(ids)} and rp.hidden_at is null
      `
    : []
  const replyOf = new Map(replies.map((r) => [r.id, r]))

  const flagged = new Set(
    me && ids.length
      ? (await sql<{ id: string }[]>`
          select review_id as id from review_reports
           where reporter = ${me.voter} and review_id in ${sql(ids)}
        `).map((r) => r.id)
      : [],
  )

  let viewer: Viewer = { signedIn: Boolean(me?.user), isOwner: false, claim: null }
  if (me?.user) {
    const [c] = await sql<{ status: Viewer['claim'] }[]>`
      select status from owner_claims
       where business_slug = ${slug} and user_id = ${me.user.id}
    order by created_at desc limit 1
    `
    viewer = { signedIn: true, isOwner: c?.status === 'approved', claim: c?.status ?? null }
  }

  const histogram = [0, 0, 0, 0, 0]
  for (const r of rows) histogram[r.rating - 1]! += 1

  const reviews: ReviewRow[] = rows
    // `mine` arrives as null when neither comparison applied — SQL's
    // three-valued logic, not an error.
    .map((r) => {
      const rep = replyOf.get(r.id)
      return {
        ...r,
        mine: r.mine === true,
        reported: flagged.has(r.id),
        reply: rep
          ? { body: rep.body, createdAt: rep.createdAt, editedAt: rep.editedAt, role: rep.role }
          : null,
      }
    })
    // Most useful first, not most recent: a thorough review that people
    // found helpful outlives the one posted an hour ago.
    .sort((a, b) =>
      wilson(b.up, b.down) - wilson(a.up, a.down)
      || +new Date(b.createdAt) - +new Date(a.createdAt))

  return { enabled: true, reviews, histogram, viewer, ...display(agg) }
})
