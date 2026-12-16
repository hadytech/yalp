import { describe, it, expect } from 'vitest'
import { estimate, km, hm, CITIES, ROADS, RAILS, AIRPORTS } from './eta'

const P = (id: string) => { const c = CITIES.find((x) => x.id === id)!; return { lat: c.lat, lng: c.lng } }
const of = (r: ReturnType<typeof estimate>, mode: string) => r.estimates.find((e) => e.mode === mode)!

describe('the skeleton is consistent', () => {
  it('every road and rail endpoint is a known city', () => {
    const ids = new Set(CITIES.map((c) => c.id))
    for (const [a, b] of [...ROADS, ...RAILS]) { expect(ids.has(a), a).toBe(true); expect(ids.has(b), b).toBe(true) }
  })
  it('every airport is in Uzbekistan', () => {
    for (const a of AIRPORTS) { expect(a.lat).toBeGreaterThan(37); expect(a.lat).toBeLessThan(46); expect(a.lng).toBeGreaterThan(55); expect(a.lng).toBeLessThan(74) }
  })
  it('the road network is connected', () => {
    const seen = new Set<string>(['tas']), q = ['tas']
    while (q.length) { const u = q.pop()!; for (const [a, b] of ROADS) { const o = a === u ? b : b === u ? a : null; if (o && !seen.has(o)) { seen.add(o); q.push(o) } } }
    expect(seen.size).toBe(CITIES.length)
  })
})

describe('Tashkent to Samarkand, a known trip', () => {
  const r = estimate(P('tas'), P('sam'))
  it('is about 300 km by road and takes a few hours by car', () => {
    const car = of(r, 'car')
    expect(car.km).toBeGreaterThan(270); expect(car.km).toBeLessThan(380)
    expect(car.minutes).toBeGreaterThan(3 * 60); expect(car.minutes).toBeLessThan(5.5 * 60)
  })
  it('by fast train takes about 2 to 3 hours, and beats the bus', () => {
    const t = of(r, 'train'), b = of(r, 'bus')
    expect(t.available).toBe(true)
    expect(t.minutes).toBeGreaterThan(2 * 60); expect(t.minutes).toBeLessThan(3.6 * 60)
    expect(t.minutes).toBeLessThan(b.minutes)
  })
  it('is too far to walk in a day but cyclable', () => {
    expect(of(r, 'walk').available).toBe(false)
    expect(of(r, 'bike').available).toBe(true)
  })
  it('a flight between the two cities is offered', () => { expect(of(r, 'plane').available).toBe(true) })
})

describe('Tashkent to Urgench: the road is not the straight line', () => {
  const r = estimate(P('tas'), P('uru'))
  it('the straight line is about 720 km but the road bends south through Bukhara', () => {
    expect(r.straight).toBeGreaterThan(680); expect(r.straight).toBeLessThan(760)
    const car = of(r, 'car')
    expect(car.km).toBeGreaterThan(950); expect(car.km).toBeLessThan(1500)
    expect(car.via).toContain('Buxoro')
    expect(car.minutes).toBeGreaterThan(11 * 60); expect(car.minutes).toBeLessThan(22 * 60)
  })
  it('a plane is far faster than the road', () => {
    const p = of(r, 'plane'), c = of(r, 'car')
    expect(p.available).toBe(true)
    expect(p.minutes).toBeGreaterThan(2.5 * 60); expect(p.minutes).toBeLessThan(5 * 60)
    expect(p.minutes).toBeLessThan(c.minutes / 2)
    expect(p.via).toEqual(['Toşkent', 'Urganç'])
  })
  it('there is a train, and it takes the longer way round', () => {
    const t = of(r, 'train')
    expect(t.available).toBe(true)
    expect(t.minutes).toBeGreaterThan(8 * 60)
  })
})

describe('short trips', () => {
  const a = { lat: 41.3262, lng: 69.2358 }, b = { lat: 41.3111, lng: 69.2797 } // Chorsu to Amir Temur square, ~4 km
  const r = estimate(a, b)
  it('are done on the street: walking is a reasonable answer', () => {
    const w = of(r, 'walk')
    expect(w.available).toBe(true)
    expect(w.minutes).toBeGreaterThan(40); expect(w.minutes).toBeLessThan(100)
  })
  it('have no train and no plane', () => {
    expect(of(r, 'train').available).toBe(false)
    expect(of(r, 'plane').available).toBe(false)
  })
  it('the same point is zero', () => { expect(estimate(a, a).straight).toBe(0) })
})

describe('Khiva and Urgench, the trolleybus pair', () => {
  const r = estimate(P('xiv'), P('uru'))
  it('are about 30 km apart and a car takes under an hour', () => {
    expect(of(r, 'car').km).toBeGreaterThan(28); expect(of(r, 'car').km).toBeLessThan(55)
    expect(of(r, 'car').minutes).toBeLessThan(80)
  })
})

describe('a place with no airport nearby', () => {
  it('says so rather than inventing a flight', () => {
    const r = estimate({ lat: 42.9, lng: 56.5 }, P('uru')) // the Ustyurt plateau
    const p = of(r, 'plane')
    expect(p.available).toBe(false)
  })
})

describe('formatting minutes', () => {
  it('splits into days, hours and minutes, rounding to five', () => {
    expect(hm(200)).toEqual({ d: 0, h: 3, m: 20 })
    expect(hm(1500)).toEqual({ d: 1, h: 1, m: 0 })
    expect(hm(61)).toEqual({ d: 0, h: 1, m: 0 })
  })
  it('knows the distance function', () => { expect(Math.round(km(P('tas'), P('sam')))).toBeGreaterThan(260) })
})
