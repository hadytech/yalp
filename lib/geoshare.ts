/**
 * Sharing a place, and finding a shared one.
 *
 * Two directions, both pure functions:
 *   parseLocation(text)  what somebody pasted → a point on the map, or why not
 *   shareLinks(point)    a point → links other people and other apps understand
 *
 * Recognised input: plain coordinates in decimal degrees or degrees-minutes-
 * seconds ("41.3111, 69.2797", "41°18'40\"N 69°16'47\"E"), and the links
 * Google Maps, Yandex Maps, OpenStreetMap, 2GIS, Apple Maps, a `geo:` URI
 * and yalp itself produce. A short link (maps.app.goo.gl, yandex.uz/maps/-/…)
 * carries no coordinates: it needs a network round trip to a third party, which
 * this site does not make on a visitor's behalf, so the answer is a clear
 * "open it and copy the coordinates" rather than a guess.
 */

export interface Point { lat: number; lng: number }
export type Parsed =
  | { ok: true; point: Point; zoom?: number; source: string }
  | { ok: false; reason: 'empty' | 'short-link' | 'no-coordinates' | 'out-of-range' }

/** A box around Uzbekistan with a margin, for deciding "is this plausibly ours" and for guessing lat/lng order. */
export const UZ_BOX = { latMin: 37.0, latMax: 45.8, lngMin: 55.8, lngMax: 73.3 }
export const inUzbekistan = (p: Point) => p.lat >= UZ_BOX.latMin && p.lat <= UZ_BOX.latMax && p.lng >= UZ_BOX.lngMin && p.lng <= UZ_BOX.lngMax

const valid = (lat: number, lng: number) => Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180

/**
 * Two numbers in unknown order. Latitude first is the convention, Yandex and
 * some others put longitude first; in Uzbekistan the two ranges do not overlap
 * (lat 37–46, lng 56–73), so the order can be read off the values.
 */
function ordered(a: number, b: number, lngFirst = false): Point | null {
  const asLatLng = { lat: a, lng: b }, asLngLat = { lat: b, lng: a }
  if (inUzbekistan(asLatLng)) return asLatLng
  if (inUzbekistan(asLngLat)) return asLngLat
  const p = lngFirst ? asLngLat : asLatLng
  return valid(p.lat, p.lng) ? p : null
}

const NUM = '[-+]?\\d{1,3}(?:[.,]\\d+)?'

/** 41°18'40.5"N 69°16'47"E, with or without the symbols; hemisphere letters decide the sign. */
function parseDms(text: string): Point | null {
  const re = /(\d{1,3})\s*[°ºd]\s*(?:(\d{1,2})\s*['′’m]\s*(?:(\d{1,2}(?:[.,]\d+)?)\s*(?:["″”s]|''))?)?\s*([NSEWnsew])?/g
  const found: number[] = []
  const hemi: string[] = []
  for (const m of text.matchAll(re)) {
    if (m[1] === undefined) continue
    const v = Number(m[1]) + (m[2] ? Number(m[2]) / 60 : 0) + (m[3] ? Number(m[3].replace(',', '.')) / 3600 : 0)
    const h = (m[4] ?? '').toUpperCase()
    found.push(h === 'S' || h === 'W' ? -v : v)
    hemi.push(h)
  }
  if (found.length !== 2) return null
  // With hemisphere letters the order is explicit: N/S is latitude.
  const [a, b] = found as [number, number]
  if (hemi[0] === 'E' || hemi[0] === 'W') return valid(b, a) ? { lat: b, lng: a } : null
  return ordered(a, b)
}

/** Hemisphere-prefixed or -suffixed decimals: "N41.3111 E69.2797", "41.3111N, 69.2797E". */
function parseHemisphere(text: string): Point | null {
  const m = new RegExp(`([NSEW])\\s*(${NUM})[^\\dNSEW]+([NSEW])\\s*(${NUM})`, 'i').exec(text)
    ?? new RegExp(`(${NUM})\\s*°?\\s*([NSEW])[^\\dNSEW]+(${NUM})\\s*°?\\s*([NSEW])`, 'i').exec(text)
  if (!m) return null
  const pre = /^[NSEW]$/i.test(m[1]!)
  const [h1, v1, h2, v2] = pre ? [m[1]!, m[2]!, m[3]!, m[4]!] : [m[2]!, m[1]!, m[4]!, m[3]!]
  const val = (h: string, v: string) => (/[SW]/i.test(h) ? -1 : 1) * Number(v.replace(',', '.'))
  const a = val(h1, v1), b = val(h2, v2)
  const north = /[NS]/i.test(h1)
  const p = north ? { lat: a, lng: b } : { lat: b, lng: a }
  return valid(p.lat, p.lng) ? p : null
}

/** "41.3111, 69.2797" — comma, semicolon, space or slash between. A comma may also be the decimal mark. */
function parseDecimal(text: string): Point | null {
  const t = text.trim()
  // "41,3111 69,2797": commas as decimal marks, a space between.
  const eu = new RegExp(`^(${NUM.replace('[.,]', ',')})\\s+(${NUM.replace('[.,]', ',')})$`).exec(t)
  if (eu && /,/.test(eu[1]!) && /,/.test(eu[2]!)) return ordered(Number(eu[1]!.replace(',', '.')), Number(eu[2]!.replace(',', '.')))
  const m = /(-?\d{1,3}\.\d+|-?\d{1,3})\s*[,;/ ]\s*(-?\d{1,3}\.\d+|-?\d{1,3})/.exec(t)
  if (!m) return null
  // Bare integers such as "12, 34" are not coordinates; at least one number needs a fraction.
  if (!/\./.test(m[1]!) && !/\./.test(m[2]!)) return null
  return ordered(Number(m[1]), Number(m[2]))
}

const SHORT = /(?:^|\/\/)(?:maps\.app\.goo\.gl|goo\.gl\/maps|g\.co\/kgs|yandex\.[a-z]+\/maps\/-\/|yandex\.[a-z]+\/maps\/org\/[^?]*\?si=|2gis\.[a-z]+\/[^/]*\/(?:firm|geo)\/\d+$|bit\.ly|t\.co)/i

function fromUrl(raw: string): Parsed | null {
  let url: URL
  try { url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : `https://${raw}`) } catch { return null }
  const host = url.hostname.replace(/^www\./, '')
  const q = url.searchParams
  const zoomOf = (s?: string | null) => { const z = Number(s); return Number.isFinite(z) && z > 0 && z < 23 ? z : undefined }
  const ok = (p: Point | null, source: string, zoom?: number): Parsed | null => (p && valid(p.lat, p.lng) ? { ok: true, point: p, source, ...(zoom ? { zoom } : {}) } : null)

  if (url.protocol === 'geo:') {
    const m = /^(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/.exec(url.pathname)
    return m ? ok({ lat: Number(m[1]), lng: Number(m[2]) }, 'geo') : null
  }

  // yalp's own: ?ll=lat,lng&z=
  if (q.has('ll') && /(^|\.)yalp\.uz$/.test(host)) {
    const [a, b] = (q.get('ll') ?? '').split(',').map(Number)
    return ok(a !== undefined && b !== undefined ? { lat: a, lng: b } : null, 'yalp', zoomOf(q.get('z')))
  }

  if (/(^|\.)google\.[a-z.]+$|^goo\.gl$/.test(host) || host === 'maps.google.com') {
    // !3d<lat>!4d<lng> is the pin itself; @lat,lng is the view, which may be offset from the pin.
    const pin = /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/.exec(url.href)
    if (pin) return ok({ lat: Number(pin[1]), lng: Number(pin[2]) }, 'google')
    for (const key of ['q', 'query', 'll', 'center', 'destination', 'daddr']) {
      const v = q.get(key)
      const m = v && /^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/.exec(v)
      if (m) return ok({ lat: Number(m[1]), lng: Number(m[2]) }, 'google', zoomOf(q.get('z')))
    }
    const at = /@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)(?:,(\d+(?:\.\d+)?)z)?/.exec(url.pathname + url.hash)
    if (at) return ok({ lat: Number(at[1]), lng: Number(at[2]) }, 'google', zoomOf(at[3]))
    return null
  }

  if (/(^|\.)yandex\.[a-z.]+$/.test(host)) {
    // Yandex writes longitude first.
    for (const key of ['pt', 'll']) {
      const m = /^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)/.exec(q.get(key) ?? '')
      if (m) return ok({ lat: Number(m[2]), lng: Number(m[1]) }, 'yandex', zoomOf(q.get('z')))
    }
    return null
  }

  if (/openstreetmap\.org$/.test(host)) {
    const ml = Number(q.get('mlat')), mo = Number(q.get('mlon'))
    if (q.has('mlat') && q.has('mlon') && Number.isFinite(ml) && Number.isFinite(mo)) return ok({ lat: ml, lng: mo }, 'osm', zoomOf(/map=(\d+)/.exec(url.hash)?.[1]))
    const h = /map=(\d+)\/(-?\d+(?:\.\d+)?)\/(-?\d+(?:\.\d+)?)/.exec(url.hash)
    return h ? ok({ lat: Number(h[2]), lng: Number(h[3]) }, 'osm', zoomOf(h[1])) : null
  }

  if (/(^|\.)2gis\.[a-z]+$/.test(host)) {
    // 2GIS: m=lng,lat/zoom
    const m = /^(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)(?:\/(\d+(?:\.\d+)?))?/.exec(q.get('m') ?? '')
    return m ? ok({ lat: Number(m[2]), lng: Number(m[1]) }, '2gis', zoomOf(m[3])) : null
  }

  if (/^maps\.apple\.com$/.test(host)) {
    for (const key of ['ll', 'q', 'sll']) {
      const m = /^\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*$/.exec(q.get(key) ?? '')
      if (m) return ok({ lat: Number(m[1]), lng: Number(m[2]) }, 'apple')
    }
    return null
  }
  return null
}

/** What the visitor pasted or typed → a place on the map. */
export function parseLocation(input: string): Parsed {
  const text = (input ?? '').trim()
  if (!text) return { ok: false, reason: 'empty' }

  if (/^[a-z][a-z0-9+.-]*:|^(?:www\.)?[a-z0-9.-]+\.[a-z]{2,}\//i.test(text)) {
    const u = text.match(/(?:geo:|https?:\/\/)\S+|(?:www\.)?[a-z0-9.-]+\.[a-z]{2,}\/\S*/i)?.[0] ?? text
    const hit = fromUrl(u)
    if (hit) return hit
    if (SHORT.test(u)) return { ok: false, reason: 'short-link' }
    // A link we do not recognise may still carry plain coordinates in it.
  }

  const p = parseDms(text) ?? parseHemisphere(text) ?? parseDecimal(text.replace(/[()[\]]/g, ' '))
  if (p) return valid(p.lat, p.lng) ? { ok: true, point: p, source: 'text' } : { ok: false, reason: 'out-of-range' }
  return { ok: false, reason: 'no-coordinates' }
}

const fix = (n: number, d = 5) => n.toFixed(d)

/** "41.31110, 69.27970" — the form people copy. */
export const formatCoords = (p: Point, digits = 5) => `${fix(p.lat, digits)}, ${fix(p.lng, digits)}`

/** The links for one point: ours first, then what other apps open. */
export function shareLinks(p: Point, opts: { origin?: string; zoom?: number; label?: string } = {}) {
  const z = opts.zoom ?? 16
  const ll = `${fix(p.lat)},${fix(p.lng)}`
  const label = opts.label ? encodeURIComponent(opts.label) : ''
  return {
    yalp: `${opts.origin ?? ''}/xarita?ll=${ll}&z=${z}${label ? `&n=${label}` : ''}`,
    geo: `geo:${ll}${label ? `?q=${ll}(${label})` : ''}`,
    google: `https://www.google.com/maps?q=${ll}`,
    yandex: `https://yandex.com/maps/?pt=${fix(p.lng)},${fix(p.lat)}&z=${z}&l=map`,
    osm: `https://www.openstreetmap.org/?mlat=${fix(p.lat)}&mlon=${fix(p.lng)}#map=${z}/${fix(p.lat)}/${fix(p.lng)}`,
  }
}
