import { describe, it, expect } from 'vitest'
import { metres, near, direct, withChange, around, byRef, WALK_M, TRANSFER_M, type Network, type Route, walkOf } from './transit'

/** 0.0027° of latitude ≈ 300 m. Stops every 300 m, so distances are easy to reason about. */
const STEP = 0.0027
const stop = (name: string, lat: number, lng: number) => ({ name, lat, lng })

/**
 * A tiny city:
 *
 *   East–west road (lat 41.30), stops E0…E6 going east, lng 69.20 + i*STEP*1.33
 *   North–south road (lng 69.2200), stops N0…N6 going north, lat 41.28 + i*STEP
 *   They cross near E4/N2: E4 = (41.30, 69.2200)? — built below so that they meet.
 */
const E = Array.from({ length: 7 }, (_, i) => stop(`E${i}`, 41.30, 69.2000 + i * STEP * 1.33))   // 0..6 eastward
const N = Array.from({ length: 7 }, (_, i) => stop(`N${i}`, 41.2800 + i * STEP, E[3]!.lng))      // crosses at E3
// N2 = (41.2854, ·) is not on the road; make the crossing exact: N-road stop index 7 is at lat 41.30.
N[6] = stop('N6', 41.30, E[3]!.lng)
const stops = [...E, ...N]
const eIdx = (i: number) => i
const nIdx = (i: number) => 7 + i

const bus = (ref: string, idx: number[], from = 'A', to = 'B'): Route => ({ mode: 'bus', ref, from, to, stops: idx })
const net: Network = {
  stops,
  routes: [
    bus('17', [0, 1, 2, 3, 4, 5, 6].map(eIdx), 'West', 'East'),
    bus('17', [6, 5, 4, 3, 2, 1, 0].map(eIdx), 'East', 'West'),
    bus('24', [0, 1, 2, 3, 4, 5, 6].map(nIdx), 'South', 'North'),
    // The north–south road ends at the crossing, so reaching a point along it needs the southbound bus.
    bus('24', [6, 5, 4, 3, 2, 1, 0].map(nIdx), 'North', 'South'),
  ],
}
const at = (s: { lat: number; lng: number }) => ({ lat: s.lat, lng: s.lng })
const shifted = (s: { lat: number; lng: number }, dLat: number, dLng = 0) => ({ lat: s.lat + dLat, lng: s.lng + dLng })

describe('distance', () => {
  it('is zero for the same point and symmetric', () => {
    expect(metres(at(E[0]!), at(E[0]!))).toBe(0)
    expect(metres(at(E[0]!), at(E[3]!))).toBeCloseTo(metres(at(E[3]!), at(E[0]!)), 6)
  })
  it('one degree of latitude is about 111 km', () => {
    expect(metres({ lat: 41, lng: 69 }, { lat: 42, lng: 69 })).toBeGreaterThan(110_000)
    expect(metres({ lat: 41, lng: 69 }, { lat: 42, lng: 69 })).toBeLessThan(112_000)
  })
  it('a degree of longitude is shorter here (cos latitude)', () => {
    const lng = metres({ lat: 41.3, lng: 69 }, { lat: 41.3, lng: 70 })
    expect(lng).toBeGreaterThan(80_000)
    expect(lng).toBeLessThan(86_000)
  })
})

describe('near', () => {
  it('finds stops within the radius, nearest first', () => {
    const n = near(net, at(E[2]!), 700)
    expect(n[0]!.stop).toBe(eIdx(2))
    expect(n.every((x, i) => i === 0 || x.dist >= n[i - 1]!.dist)).toBe(true)
    expect(n.length).toBeGreaterThan(1)
  })
  it('nothing in the middle of nowhere', () => {
    expect(near(net, { lat: 45, lng: 60 }, 5000)).toEqual([])
  })
})

describe('direct routes', () => {
  it('rides the right way: east to east, and the reverse route for west', () => {
    const eastbound = direct(net, at(E[0]!), at(E[4]!))
    expect(eastbound).toHaveLength(1)
    expect(eastbound[0]!.legs[0]!.route.to).toBe('East')
    expect(eastbound[0]!.legs[0]!.rides).toBe(4)

    const westbound = direct(net, at(E[5]!), at(E[1]!))
    expect(westbound[0]!.legs[0]!.route.to).toBe('West')
  })
  it('boards and alights at the right stops, with the walks', () => {
    const o = direct(net, shifted(E[0]!, 0.0009), shifted(E[4]!, -0.0009))[0]!
    expect(o.legs[0]!.board.name).toBe('E0')
    expect(o.legs[0]!.alight.name).toBe('E4')
    expect(o.walkIn).toBeGreaterThan(50)
    expect(o.walkIn).toBeLessThan(150)
    expect(o.walkChange).toBe(0)
  })
  it('does not offer a route that only goes the wrong way', () => {
    const net1: Network = { stops, routes: [bus('99', [0, 1, 2, 3, 4].map(eIdx))] }
    expect(direct(net1, at(E[4]!), at(E[0]!))).toEqual([])
  })
  it('a bus stop too far to walk to does not count', () => {
    const far = shifted(E[0]!, (WALK_M.bus + 400) / 111_000) // ~1 km north of E0
    expect(direct(net, far, at(E[4]!))).toEqual([])
  })
  it('but walking up to the limit still does', () => {
    const justOk = shifted(E[0]!, (WALK_M.bus - 100) / 111_000)
    expect(direct(net, justOk, at(E[4]!)).length).toBe(1)
  })
  it('a metro is worth a longer walk than a bus', () => {
    const metroStops = [stop('M0', 41.30, 69.20), stop('M1', 41.30, 69.22), stop('M2', 41.30, 69.24)]
    const m: Network = { stops: metroStops, routes: [{ mode: 'subway', ref: '1', from: 'M0', to: 'M2', stops: [0, 1, 2] }] }
    const walk = 900 // too far for a bus, fine for a metro
    const from = shifted(metroStops[0]!, walk / 111_000)
    expect(direct(m, from, at(metroStops[2]!))).toHaveLength(1)
    const asBus: Network = { stops: metroStops, routes: [{ mode: 'bus', ref: '1', from: 'M0', to: 'M2', stops: [0, 1, 2] }] }
    expect(direct(asBus, from, at(metroStops[2]!))).toEqual([])
  })
  it('one answer per route number, not one per direction', () => {
    const r = direct(net, at(E[2]!), at(E[3]!))
    expect(r.filter((o) => o.legs[0]!.route.ref === '17')).toHaveLength(1)
  })
  it('the cheaper of two routes comes first', () => {
    const slow = bus('88', [0, 1, 2, 3, 4, 5, 6].map(eIdx))               // all the stops
    const quick: Route = { mode: 'bus', ref: '5', from: 'W', to: 'E', stops: [0, 4].map(eIdx) } // skips the middle
    const both: Network = { stops, routes: [slow, quick] }
    const r = direct(both, at(E[0]!), at(E[4]!))
    expect(r[0]!.legs[0]!.route.ref).toBe('5')
  })
  it('an empty network answers nothing', () => {
    expect(direct({ stops: [], routes: [] }, at(E[0]!), at(E[4]!))).toEqual([])
  })
})

describe('one change', () => {
  // From the west end of the east–west road to the north end of the north–south road:
  // no single route does it, but 17 then 24 does, changing where they cross at E3 / N3.
  const origin = at(E[0]!), dest = at(N[5]!)
  it('there is no direct route', () => {
    expect(direct(net, origin, dest)).toEqual([])
  })
  it('finds 17 then 24', () => {
    const r = withChange(net, origin, dest)
    expect(r.length).toBeGreaterThan(0)
    expect(r[0]!.legs.map((l) => l.route.ref)).toEqual(['17', '24'])
    expect(r[0]!.legs[1]!.rides).toBeGreaterThan(0)
  })
  it('rides in order on both legs', () => {
    const [o] = withChange(net, origin, dest)
    for (const l of o!.legs) expect(l.to).toBeGreaterThan(l.from)
  })
  it('costs more than a direct ride would, so a direct one always wins', () => {
    const d = direct(net, at(E[0]!), at(E[4]!))[0]!
    const c = withChange(net, at(E[0]!), at(E[4]!))
    // A change is only offered where it is not the same route; if offered, it never beats the direct ride.
    for (const o of c) expect(o.score).toBeGreaterThan(d.score)
  })
  it('refuses a change when the stops are too far apart to walk between', () => {
    const apart: Network = {
      stops: [stop('a0', 41.30, 69.20), stop('a1', 41.30, 69.21), stop('b0', 41.35, 69.30), stop('b1', 41.36, 69.31)],
      routes: [bus('1', [0, 1]), bus('2', [2, 3])],
    }
    expect(withChange(apart, at(apart.stops[0]!), at(apart.stops[3]!))).toEqual([])
  })
  it('allows it at exactly the transfer distance', () => {
    const lat = 41.30
    const dLng = (TRANSFER_M - 20) / (111_320 * Math.cos((lat * Math.PI) / 180))
    const close: Network = {
      stops: [stop('a0', lat, 69.20), stop('a1', lat, 69.21), stop('b0', lat, 69.21 + dLng), stop('b1', lat, 69.22)],
      routes: [bus('1', [0, 1]), bus('2', [2, 3])],
    }
    const r = withChange(close, at(close.stops[0]!), at(close.stops[3]!))
    expect(r).toHaveLength(1)
    expect(r[0]!.walkChange).toBeLessThanOrEqual(TRANSFER_M)
  })
})

describe('around a place', () => {
  it('lists the buses that stop nearby, nearest first, one per number', () => {
    const a = around(net, shifted(E[3]!, 0.0004))
    const refs = a.buses.map((b) => b.ref)
    expect(refs).toContain('17')
    expect(refs).toContain('24') // the north–south road crosses at E3
    expect(new Set(refs).size).toBe(refs.length)
    expect(a.buses.every((b, i) => i === 0 || b.dist >= a.buses[i - 1]!.dist)).toBe(true)
    expect(a.metro).toBeNull()
  })
  it('finds the nearest metro station', () => {
    const m: Network = { stops: [stop('Chorsu', 41.326, 69.235), stop('Beruniy', 41.33, 69.22)], routes: [{ mode: 'subway', ref: '1', from: 'x', to: 'y', stops: [0, 1] }] }
    const a = around(m, { lat: 41.3261, lng: 69.2351 })
    expect(a.metro!.stop.name).toBe('Chorsu')
    expect(a.metro!.dist).toBeLessThan(50)
  })
  it('says nothing for a place with no transport near it', () => {
    const a = around(net, { lat: 45, lng: 60 })
    expect(a.buses).toEqual([])
    expect(a.metro).toBeNull()
  })
})

describe('ordering bus numbers', () => {
  it('2 before 17, 17 before 17A, numerically', () => {
    expect(['17A', '2', '101', '17'].sort(byRef)).toEqual(['2', '17', '17A', '101'])
  })
})

describe('a network that maps only the two ends of each route (Khorezm)', () => {
  // Hub H is shared: A—H and H—B. A rider is 1 km from A, not at it.
  const net: Network = {
    walk: 1500,
    stops: [
      { lat: 41.55, lng: 60.60, name: 'A' }, { lat: 41.56, lng: 60.63, name: 'Hub' }, { lat: 41.38, lng: 60.36, name: 'B' },
    ],
    routes: [
      { mode: 'minibus', ref: 'M1', from: 'A', to: 'Hub', stops: [0, 1] },
      { mode: 'bus', ref: 'B2', from: 'Hub', to: 'B', stops: [1, 2] },
    ],
  }
  const nearA = { lat: 41.558, lng: 60.60 }   // ~900 m from A
  it('finds a direct route from a point a kilometre from its end', () => {
    const o = direct(net, nearA, { lat: 41.56, lng: 60.63 })
    expect(o[0]?.legs[0]?.route.ref).toBe('M1')
  })
  it('changes at the shared hub', () => {
    const o = withChange(net, nearA, { lat: 41.381, lng: 60.361 })
    expect(o[0]?.legs.map((l) => l.route.ref)).toEqual(['M1', 'B2'])
  })
  it('a normal network keeps its short walking limits', () => {
    expect(walkOf({ stops: [], routes: [] }, 'bus')).toBe(600)
    expect(walkOf(net, 'subway')).toBe(1100)
    expect(walkOf(net, 'minibus')).toBe(1500)
  })
})
