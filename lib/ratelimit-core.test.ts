import { describe, it, expect } from 'vitest'
import { policyFor, take, Limiter, type Bucket } from './ratelimit-core'

describe('which limit an endpoint gets', () => {
  it('the dangerous ones are tight', () => {
    expect(policyFor('POST', '/api/auth/request').perMinute).toBeLessThanOrEqual(6)
    expect(policyFor('POST', '/api/admin/session').perMinute).toBeLessThanOrEqual(6)
    expect(policyFor('POST', '/api/resolve-link').perMinute).toBeLessThanOrEqual(10)
    expect(policyFor('GET', '/api/weather').perMinute).toBeLessThanOrEqual(30)
  })
  it('writes are limited for bursts, reads are generous', () => {
    expect(policyFor('POST', '/api/reviews').name).toBe('write')
    expect(policyFor('DELETE', '/api/reviews').name).toBe('write')
    expect(policyFor('POST', '/api/reviews/vote').name).toBe('write')
    expect(policyFor('POST', '/api/submissions').name).toBe('write')
    expect(policyFor('POST', '/api/owner/claim').name).toBe('write')
    expect(policyFor('GET', '/api/facets').perMinute).toBeGreaterThanOrEqual(100)
    expect(policyFor('GET', '/api/list').name).toBe('read')
    expect(policyFor('GET', '/api/reviews/korzinka-yunusobod').name).toBe('db-read')
  })
  it('a route nobody classified is limited, not free', () => {
    const p = policyFor('GET', '/api/something-new')
    expect(p.perMinute).toBeGreaterThan(0)
    expect(p.perMinute).toBeLessThanOrEqual(120)
    expect(policyFor('GET', '/sitemap.xml').name).toBe('default')
  })
  it('a trailing slash and method case do not change the class', () => {
    expect(policyFor('post', '/api/resolve-link/').name).toBe('resolve-link')
  })
  it('an unsafe method on a read-looking path is still a write', () => {
    expect(policyFor('POST', '/api/list').name).toBe('write')
  })
})

describe('the token bucket', () => {
  it('allows a burst up to the limit, then refuses', () => {
    let b: Bucket | undefined
    let ok = 0
    for (let i = 0; i < 25; i++) { const r = take(b, 20, 1000); b = r.bucket; if (r.decision.allowed) ok++ }
    expect(ok).toBe(20)
  })
  it('refuses with a sensible retry time, and refills over time', () => {
    let b: Bucket | undefined
    for (let i = 0; i < 20; i++) b = take(b, 20, 0).bucket
    const refused = take(b, 20, 0)
    expect(refused.decision.allowed).toBe(false)
    expect(refused.decision.retryAfter).toBeGreaterThanOrEqual(1)
    expect(refused.decision.retryAfter).toBeLessThanOrEqual(3) // 20/min = one token per 3 s
    // Three seconds later one request fits again.
    expect(take(refused.bucket, 20, 3100).decision.allowed).toBe(true)
  })
  it('never banks more than a full bucket, however long the client was away', () => {
    const idle = take({ tokens: 0, at: 0 }, 20, 60 * 60_000)
    expect(idle.bucket.tokens).toBeLessThanOrEqual(19)
    let b = idle.bucket, ok = 1
    for (let i = 0; i < 50; i++) { const r = take(b, 20, 60 * 60_000); b = r.bucket; if (r.decision.allowed) ok++ }
    expect(ok).toBe(20)
  })
  it('reports what is left', () => {
    expect(take(undefined, 10, 0).decision.remaining).toBe(9)
  })
})

describe('the limiter across clients', () => {
  it('counts each client separately', () => {
    const l = new Limiter()
    const p = { name: 't', perMinute: 2 }
    expect(l.check('a', p, 0).allowed).toBe(true)
    expect(l.check('a', p, 0).allowed).toBe(true)
    expect(l.check('a', p, 0).allowed).toBe(false)
    expect(l.check('b', p, 0).allowed).toBe(true)
  })
  it('counts each policy separately: busy reading does not block writing', () => {
    const l = new Limiter()
    for (let i = 0; i < 200; i++) l.check('a', { name: 'read', perMinute: 120 }, 0)
    expect(l.check('a', { name: 'write', perMinute: 20 }, 0).allowed).toBe(true)
  })
  it('does not grow without bound under a flood of distinct keys', () => {
    const l = new Limiter(1000, 60_000)
    for (let i = 0; i < 5000; i++) l.check(`k${i}`, { name: 't', perMinute: 5 }, i)
    expect(l.size).toBeLessThanOrEqual(1000)
  })
})

describe('which endpoints are also counted across instances', () => {
  it('the abusable ones are shared; plain reads are not', () => {
    for (const [m, p] of [['POST', '/api/auth/request'], ['POST', '/api/admin/session'], ['POST', '/api/resolve-link'], ['POST', '/api/reviews'], ['POST', '/api/submissions'], ['POST', '/api/reviews/vote'], ['DELETE', '/api/owner/reply']] as const) {
      expect(policyFor(m, p).shared, `${m} ${p}`).toBe(true)
    }
    for (const [m, p] of [['GET', '/api/facets'], ['GET', '/api/list'], ['GET', '/api/time'], ['GET', '/api/weather'], ['GET', '/api/reviews/x']] as const) {
      expect(policyFor(m, p).shared ?? false, `${m} ${p}`).toBe(false)
    }
  })
})
