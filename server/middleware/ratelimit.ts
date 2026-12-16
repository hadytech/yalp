import { Limiter, policyFor } from '../../lib/ratelimit-core'
import { limiterKey } from '../utils/privacy'
import { hitShared } from '../utils/ratelimit-shared'

/**
 * A per-minute limit on every request that reaches the server: all of
 * /api, the sitemap and robots.txt. Static pages and assets are served by
 * the CDN and never get here.
 *
 * The rules, and why they are what they are, are in lib/ratelimit-core.ts.
 * In short: a token bucket per client per kind of endpoint, in memory, keyed
 * by a daily pseudonym of the address. A refused request gets a 429 with a
 * Retry-After, and every answer carries X-RateLimit-* so a well-behaved
 * client can slow itself down before it is refused.
 */
const limiter = new Limiter()

const COVERED = /^\/(api\/|sitemap\.xml$|robots\.txt$)/

export default defineEventHandler(async (event) => {
  const path = event.path.split('?')[0] ?? ''
  if (!COVERED.test(path)) return
  // Preflights and probes are free; they carry nothing worth protecting.
  if (event.method === 'OPTIONS') return

  const key = limiterKey(event)
  if (!key) return

  const policy = policyFor(event.method, path)
  const d = limiter.check(key, policy)
  setResponseHeader(event, 'x-ratelimit-limit', String(policy.perMinute))
  setResponseHeader(event, 'x-ratelimit-remaining', String(d.remaining))
  setResponseHeader(event, 'x-ratelimit-reset', String(d.reset))

  let refused = !d.allowed ? d.retryAfter : 0
  // The abusable endpoints are also counted across all instances; one that already failed the cheap check is not worth a query.
  if (!refused && policy.shared) {
    const s = await hitShared(key, policy.name, policy.perMinute)
    if (!s.allowed) refused = s.retryAfter
  }

  if (refused) {
    d.retryAfter = refused
    setResponseHeader(event, 'retry-after', String(d.retryAfter))
    throw createError({
      statusCode: 429,
      // The status line can only carry ASCII; the sentence for a person is in the body.
      statusMessage: 'Too Many Requests',
      message: `Juda köp sörov yuborildi. ${d.retryAfter} soniyadan keyin qayta urinib köring.`,
      data: { retryAfter: d.retryAfter },
    })
  }
})
