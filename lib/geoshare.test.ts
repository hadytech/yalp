import { describe, it, expect } from 'vitest'
import { parseLocation, shareLinks, formatCoords, inUzbekistan } from './geoshare'

const at = (s: string) => { const r = parseLocation(s); if (!r.ok) throw new Error(`${s}: ${r.reason}`); return r }
const near = (a: number, b: number) => Math.abs(a - b) < 1e-4

describe('coordinates typed or pasted', () => {
  it.each([
    ['41.3111, 69.2797'], ['41.3111 69.2797'], ['41.3111;69.2797'], ['41.3111,69.2797'], ['(41.3111, 69.2797)'], ['  41.3111 ,  69.2797  '],
  ])('reads decimal degrees: %s', (s) => { const r = at(s); expect(near(r.point.lat, 41.3111) && near(r.point.lng, 69.2797)).toBe(true) })

  it('reads longitude-first pairs by their values (Uzbekistan: lat 37–46, lng 56–73)', () => {
    const r = at('69.2797, 41.3111')
    expect(near(r.point.lat, 41.3111) && near(r.point.lng, 69.2797)).toBe(true)
  })
  it('reads comma as the decimal mark', () => {
    const r = at('41,3111 69,2797')
    expect(near(r.point.lat, 41.3111) && near(r.point.lng, 69.2797)).toBe(true)
  })
  it('reads degrees, minutes, seconds', () => {
    const r = at(`41°18'40"N 69°16'47"E`)
    expect(Math.abs(r.point.lat - 41.3111)).toBeLessThan(0.001)
    expect(Math.abs(r.point.lng - 69.2797)).toBeLessThan(0.001)
  })
  it('reads hemisphere letters before or after the number', () => {
    expect(near(at('N41.3111 E69.2797').point.lat, 41.3111)).toBe(true)
    expect(near(at('41.3111N, 69.2797E').point.lng, 69.2797)).toBe(true)
    expect(near(at('E69.2797 N41.3111').point.lat, 41.3111)).toBe(true)
  })
  it('does not take ordinary numbers for coordinates', () => {
    for (const s of ['12, 34', 'Chorsu bozori', '998901234567', '']) expect(parseLocation(s).ok).toBe(false)
  })
  it('rejects values that are not on the globe', () => {
    const r = parseLocation('141.3111, 269.2797')
    expect(r.ok).toBe(false)
  })
})

describe('map links', () => {
  it('Google: the pin beats the view', () => {
    const r = at('https://www.google.com/maps/place/Chorsu/@41.3262,69.2358,17z/data=!3m1!4b1!4m6!3m5!1s0x0:0x0!8m2!3d41.32590!4d69.23723')
    expect(near(r.point.lat, 41.3259) && near(r.point.lng, 69.23723)).toBe(true)
  })
  it('Google: @lat,lng,zoom and ?q=lat,lng', () => {
    const a = at('https://www.google.com/maps/@41.3111,69.2797,15z')
    expect(near(a.point.lat, 41.3111)).toBe(true)
    expect(a.ok && a.zoom).toBe(15)
    expect(near(at('https://maps.google.com/?q=41.3111,69.2797').point.lng, 69.2797)).toBe(true)
  })
  it('Yandex writes longitude first', () => {
    const r = at('https://yandex.uz/maps/?ll=69.2797%2C41.3111&z=16&pt=69.2797,41.3111')
    expect(near(r.point.lat, 41.3111) && near(r.point.lng, 69.2797)).toBe(true)
  })
  it('OpenStreetMap: marker and map fragment', () => {
    expect(near(at('https://www.openstreetmap.org/?mlat=41.3111&mlon=69.2797#map=17/41.31/69.27').point.lat, 41.3111)).toBe(true)
    const f = at('https://www.openstreetmap.org/#map=14/41.5503/60.6334')
    expect(near(f.point.lng, 60.6334)).toBe(true)
    expect(f.ok && f.zoom).toBe(14)
  })
  it('2GIS writes longitude first; geo: URIs; Apple Maps', () => {
    expect(near(at('https://2gis.uz/tashkent?m=69.2797%2C41.3111%2F16').point.lat, 41.3111)).toBe(true)
    expect(near(at('geo:41.3111,69.2797?z=15').point.lng, 69.2797)).toBe(true)
    expect(near(at('https://maps.apple.com/?ll=41.3111,69.2797').point.lat, 41.3111)).toBe(true)
  })
  it('a yalp link round-trips', () => {
    const p = { lat: 41.31110, lng: 69.27970 }
    const link = shareLinks(p, { origin: 'https://yalp.uz', zoom: 15 }).yalp
    const r = at(link)
    expect(near(r.point.lat, p.lat) && near(r.point.lng, p.lng)).toBe(true)
    expect(r.ok && r.zoom).toBe(15)
  })
  it('a short link carries no coordinates, and says so rather than guessing', () => {
    expect(parseLocation('https://maps.app.goo.gl/AbCdEf123')).toEqual({ ok: false, reason: 'short-link' })
    expect(parseLocation('https://goo.gl/maps/xyz')).toEqual({ ok: false, reason: 'short-link' })
  })
  it('finds a link inside surrounding text', () => {
    expect(near(at('Shu yerda: https://www.google.com/maps?q=41.3111,69.2797 kelasizmi?').point.lat, 41.3111)).toBe(true)
  })
})

describe('share links and formatting', () => {
  it('builds links other apps open', () => {
    const l = shareLinks({ lat: 41.3111, lng: 69.2797 }, { origin: 'https://yalp.uz', label: 'Chorsu bozori' })
    expect(l.yalp).toBe('https://yalp.uz/xarita?ll=41.31110,69.27970&z=16&n=Chorsu%20bozori')
    expect(l.google).toContain('41.31110,69.27970')
    expect(l.yandex).toContain('pt=69.27970,41.31110')
    expect(l.geo.startsWith('geo:41.31110,69.27970')).toBe(true)
  })
  it('formats coordinates the way people copy them', () => { expect(formatCoords({ lat: 41.3111, lng: 69.2797 })).toBe('41.31110, 69.27970') })
  it('knows Uzbekistan from elsewhere', () => {
    expect(inUzbekistan({ lat: 41.31, lng: 69.27 })).toBe(true)
    expect(inUzbekistan({ lat: 51.5, lng: -0.12 })).toBe(false)
  })
})
