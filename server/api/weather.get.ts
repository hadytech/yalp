import { catalog } from '../utils/catalog'
import { parseOpenMeteo, openMeteoUrls } from '../../lib/weather'
import type { Weather } from '../../lib/scene'

/**
 * Current weather for every city, from Open-Meteo.
 *
 * Fetched HERE rather than from the visitor's browser, for three reasons:
 *   - Privacy. A browser calling a weather service tells that service
 *     which address is looking at a Tashkent directory. This site's whole
 *     stance is that it does not hand visitors' addresses to third
 *     parties (see /maxfiylik), so the server asks once and everyone
 *     shares the answer.
 *   - Politeness. Open-Meteo's free tier is for light, non-commercial
 *     use. One upstream call per ten minutes — not one per visitor — keeps
 *     this a good citizen however many people open the page.
 *   - CSP. `connect-src 'self'` stays exactly as strict as it was.
 *
 * Both cities come in one request to each endpoint. The answer is cached
 * in memory for ten minutes, the response tells the CDN to hold it too,
 * and if the upstream stumbles the last good answer is served for up to
 * three hours rather than an error: slightly old weather beats a missing
 * sky. With no answer at all the page falls back to season and daylight,
 * which it can work out for itself.
 */
const FRESH_MS = 10 * 60_000
const STALE_MS = 3 * 60 * 60_000
const TIMEOUT_MS = 6000

interface Body {
  ok: boolean
  /** Keyed by city slug. `null` for a city whose data did not arrive. */
  cities: Record<string, Weather | null>
  fetchedAt: string | null
  source: 'open-meteo.com'
}

let cached: { at: number; body: Body } | null = null
let inflight: Promise<Body | null> | null = null

async function fetchBody(): Promise<Body | null> {
  const cities = catalog.cities
  const urls = openMeteoUrls(cities.map((c) => c.center))
  const opts = { timeout: TIMEOUT_MS, headers: { 'user-agent': 'yalp.uz (+https://github.com/hadytech/yalp)' } }

  // The air-quality half is optional (it only adds the dust figure).
  const [forecast, air] = await Promise.allSettled([
    $fetch<unknown>(urls.forecast, opts),
    $fetch<unknown>(urls.air, opts),
  ])
  if (forecast.status !== 'fulfilled') {
    console.error('[weather] forecast failed:', forecast.reason instanceof Error ? forecast.reason.message : forecast.reason)
    return null
  }

  const parsed = parseOpenMeteo(forecast.value, air.status === 'fulfilled' ? air.value : undefined, cities.length)
  if (parsed.every((w) => w === null)) return null

  return {
    ok: true,
    cities: Object.fromEntries(cities.map((c, i) => [c.slug, parsed[i] ?? null])),
    fetchedAt: new Date().toISOString(),
    source: 'open-meteo.com',
  }
}

/** Fresh if we can, stale if we must, `null` if there is nothing at all. */
async function current(): Promise<Body | null> {
  const now = Date.now()
  if (cached && now - cached.at < FRESH_MS) return cached.body

  // One upstream call at a time, however many requests arrive together.
  inflight ??= fetchBody().finally(() => { inflight = null })
  const body = await inflight
  if (body) {
    cached = { at: Date.now(), body }
    return body
  }
  return cached && now - cached.at < STALE_MS ? cached.body : null
}

export default defineEventHandler(async (event) => {
  const body = await current()
  if (!body) {
    // Short, so a recovered upstream is picked up quickly.
    setHeader(event, 'cache-control', 'public, s-maxage=60')
    return { ok: false, cities: {}, fetchedAt: null, source: 'open-meteo.com' } satisfies Body
  }
  setHeader(event, 'cache-control', 'public, max-age=60, s-maxage=600, stale-while-revalidate=1800')
  return body
})
