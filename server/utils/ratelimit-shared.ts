import { db, dbConfigured } from './db'
import { ensureSchema } from './migrate'

/**
 * The exact half of the per-minute limit, counted in Postgres.
 *
 * The in-memory limiter (lib/ratelimit-core.ts) is free and fast but each
 * serverless instance has its own, so a burst spread across many instances
 * is barely slowed. For the endpoints where that matters — sending an
 * email, guessing the admin token, fetching a URL the caller chose, every
 * write — the count lives here, shared by all instances: one upsert per
 * request, a fixed one-minute window.
 *
 * A fixed window lets a client use its limit at the end of one minute and
 * again at the start of the next. For these limits (6 to 20 a minute) that
 * is a burst of at most twice the figure, and in exchange the counter is
 * one row and one statement.
 *
 * Fails OPEN. If the database is slow or down, a rate limit must not turn
 * into an outage: the answer is "allowed", the in-memory limiter still
 * applies, and the daily write caps still apply. It gives up after
 * `BUDGET_MS` so a slow database cannot slow every request.
 */
const BUDGET_MS = 700

export interface Shared { allowed: boolean; n: number; retryAfter: number }

export async function hitShared(key: string, cls: string, perMinute: number, now = Date.now()): Promise<Shared> {
  const open: Shared = { allowed: true, n: 0, retryAfter: 0 }
  if (!dbConfigured()) return open
  const minute = Math.floor(now / 60_000)
  const retryAfter = Math.max(1, Math.ceil(((minute + 1) * 60_000 - now) / 1000))

  const work = (async () => {
    await ensureSchema()
    const sql = db()
    const [row] = await sql<{ n: number }[]>`
      insert into rate_hits (k, class, minute, n) values (${key}, ${cls}, ${minute}, 1)
      on conflict (k, class, minute) do update set n = rate_hits.n + 1
      returning n`
    // Housekeeping by the requests themselves: about one in fifty clears what is long past.
    if (Math.random() < 0.02) await sql`delete from rate_hits where minute < ${minute - 5}`
    return row?.n ?? 0
  })()

  try {
    const n = await Promise.race([
      work,
      new Promise<number>((_, bad) => setTimeout(() => bad(new Error('rate limit store timed out')), BUDGET_MS)),
    ])
    return { allowed: n <= perMinute, n, retryAfter }
  } catch {
    work.catch(() => {}) // a late failure must not become an unhandled rejection
    return open
  }
}
