import { db } from './db'

export interface OwnerClaim {
  id: string
  role: string | null
}

/**
 * The approved ownership claim this account holds for one place, if any.
 *
 * Every owner-only action asks this and nothing else. "Approved" is read
 * from the table each time rather than remembered in a session, so a
 * revoked claim stops working on the next request.
 */
export async function approvedClaim(userId: string, slug: string): Promise<OwnerClaim | null> {
  const [row] = await db()<OwnerClaim[]>`
    select id, role from owner_claims
     where user_id = ${userId} and business_slug = ${slug} and status = 'approved'
     limit 1
  `
  return row ?? null
}
