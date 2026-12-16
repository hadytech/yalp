/**
 * Per-minute request limiting for every endpoint: the pure part.
 *
 * What this is for, and what it is not. The writes already have daily caps
 * in Postgres (server/utils/ratelimit.ts), which stop a person spamming the
 * directory over a day. They do nothing about a script hammering a read
 * endpoint a thousand times a minute, the weather proxy that talks to a
 * third party, the link resolver that fetches arbitrary URLs, or a brute-
 * force against the admin token. This is the missing short window.
 *
 * It is a token bucket, kept in memory. On a serverless host each running
 * instance has its own, so the limit is per instance: a burst from one
 * client is stopped; a client spread across many instances gets a little
 * more than the number below. That is deliberate — a shared counter would
 * mean a database or a cache write on every request, which costs more than
 * the abuse it prevents, and the strict, exact limits live where they
 * matter (the daily write caps). The client is a daily pseudonym of its
 * address (lib/privacy.ts), never the address itself.
 */

export interface Policy {
  /** Name, for tests and for the response header. */
  name: string
  /** Requests per minute a client may sustain; also the burst size. */
  perMinute: number
  /** Also counted in the shared store (exact across instances). For the endpoints worth the database round trip. */
  shared?: boolean
}

/** Cheap reads of data the site already ships. */
const READ: Policy = { name: 'read', perMinute: 120 }
/** Reads that cost the server something (a database round trip). */
const DB_READ: Policy = { name: 'db-read', perMinute: 90 }
/** The weather proxy: cached, but it reaches a third party when the cache is cold. */
const WEATHER: Policy = { name: 'weather', perMinute: 30 }
/** Anything that writes. The daily caps are the real limit; this stops bursts. */
const WRITE: Policy = { name: 'write', perMinute: 20, shared: true }
/** Fetches a URL the caller chose: the most abusable endpoint here. */
const RESOLVE: Policy = { name: 'resolve-link', perMinute: 10, shared: true }
/** Sending an email, or guessing the admin token. */
const SENSITIVE: Policy = { name: 'sensitive', perMinute: 6, shared: true }
/** Everything else: the sitemap, robots.txt, anything added later and forgotten here. */
const DEFAULT: Policy = { name: 'default', perMinute: 60 }

/**
 * Which policy a request falls under. Unknown routes get DEFAULT, never
 * "unlimited": a new endpoint is limited from the day it exists, and gets a
 * tighter or looser class only by being named here.
 */
export function policyFor(method: string, path: string): Policy {
  const m = method.toUpperCase()
  const p = path.replace(/\/+$/, '') || '/'

  if (p === '/api/auth/request' || p === '/api/admin/session') return SENSITIVE
  if (p === '/api/resolve-link') return RESOLVE
  if (p === '/api/weather') return WEATHER
  if (p.startsWith('/api/admin/') || p.startsWith('/api/owner/')) return m === 'GET' ? DB_READ : WRITE

  if (p.startsWith('/api/')) {
    if (m !== 'GET' && m !== 'HEAD') return WRITE
    if (/^\/api\/(reviews|business|ratings|auth\/(me|verify))/.test(p)) return DB_READ
    return READ
  }
  return DEFAULT
}

export interface Bucket { tokens: number; at: number }

export interface Decision {
  allowed: boolean
  /** Whole requests left in this window after this one. */
  remaining: number
  /** Seconds until a refused client may try again (0 when allowed). */
  retryAfter: number
  /** Seconds until the bucket is full again. */
  reset: number
}

/**
 * Take one token from a bucket. `now` is in milliseconds. A bucket that
 * has not been seen starts full; one that has refills continuously at
 * `perMinute / 60` per second, up to `perMinute`.
 */
export function take(bucket: Bucket | undefined, perMinute: number, now: number): { bucket: Bucket; decision: Decision } {
  const rate = perMinute / 60_000
  const b: Bucket = bucket
    ? { tokens: Math.min(perMinute, bucket.tokens + (now - bucket.at) * rate), at: now }
    : { tokens: perMinute, at: now }
  if (b.tokens >= 1) {
    b.tokens -= 1
    return { bucket: b, decision: { allowed: true, remaining: Math.floor(b.tokens), retryAfter: 0, reset: Math.ceil((perMinute - b.tokens) / (rate * 1000)) } }
  }
  const retryAfter = Math.max(1, Math.ceil((1 - b.tokens) / (rate * 1000)))
  return { bucket: b, decision: { allowed: false, remaining: 0, retryAfter, reset: Math.ceil((perMinute - b.tokens) / (rate * 1000)) } }
}

/**
 * Buckets for many clients, bounded. A flood of distinct keys (a script
 * rotating forged addresses) must not become a memory leak: past `max`
 * entries the idle ones are dropped first, then the oldest.
 */
export class Limiter {
  private buckets = new Map<string, Bucket>()
  constructor(private max = 20_000, private idleMs = 10 * 60_000) {}

  check(key: string, policy: Policy, now = Date.now()): Decision {
    const id = `${policy.name}|${key}`
    const { bucket, decision } = take(this.buckets.get(id), policy.perMinute, now)
    // Re-insert so Map order is "least recently used first".
    this.buckets.delete(id)
    this.buckets.set(id, bucket)
    if (this.buckets.size > this.max) this.evict(now)
    return decision
  }

  private evict(now: number) {
    for (const [k, b] of this.buckets) if (now - b.at > this.idleMs) this.buckets.delete(k)
    // Still too many: drop the least recently used.
    for (const k of this.buckets.keys()) { if (this.buckets.size <= this.max * 0.9) break; this.buckets.delete(k) }
  }

  get size() { return this.buckets.size }
}
