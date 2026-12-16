/**
 * "How do I get there by bus or metro?" — from route data alone.
 *
 * The data is every bus and subway route as an ordered list of stops
 * (public/geo/transit.json, built from OpenStreetMap). There is no live
 * timetable: this answers WHICH routes get you from here to there and where
 * to get on and off — not when the next one comes.
 *
 * Three questions, all pure functions:
 *   - what is near this point                      (`near`)
 *   - which routes run from A to B directly        (`direct`)
 *   - and if none do, which two routes with one change (`withChange`)
 *
 * Distances are straight-line metres. That is honest for "is this stop a
 * short walk" and wrong for "is there a river in the way"; the results say
 * "about" and never promise a walking route.
 */

export type Mode = 'subway' | 'bus' | 'trolleybus' | 'minibus'

export interface Stop { lat: number; lng: number; name: string }
export interface Route {
  mode: Mode
  /** The number or line the passenger sees: "17", "1". */
  ref: string
  /** Where it starts and ends, for telling the two directions apart. */
  from: string
  to: string
  colour?: string
  /** Indices into `Network.stops`, in travel order. */
  stops: number[]
}
export interface Network {
  stops: Stop[]
  routes: Route[]
  /**
   * A network that maps only each route's two ends (Khorezm) sets this: a
   * rider lives along the route, not at its terminus, so the walk to the
   * nearest end that counts is longer. Subway keeps its own limit.
   */
  walk?: number
}
export interface Point { lat: number; lng: number }

/** Great-circle distance in metres. */
export function metres(a: Point, b: Point): number {
  const R = 6_371_000, r = (x: number) => (x * Math.PI) / 180
  const dLat = r(b.lat - a.lat), dLng = r(b.lng - a.lng)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}

/** How far a person will walk to a stop, by mode. A metro is worth a longer walk. */
export const WALK_M: Record<Mode, number> = { bus: 600, subway: 1100, trolleybus: 700, minibus: 700 }
export const walkOf = (net: Network, mode: Mode) => (mode === 'subway' ? WALK_M.subway : net.walk ?? WALK_M[mode])
/** Between two routes of a change, how far the walk between the stops may be. */
export const TRANSFER_M = 250

export interface Nearby { stop: number; dist: number }

/** Stops within `max` metres of a point, nearest first. */
export function near(net: Network, p: Point, max: number): Nearby[] {
  const out: Nearby[] = []
  for (let i = 0; i < net.stops.length; i++) {
    const d = metres(p, net.stops[i]!)
    if (d <= max) out.push({ stop: i, dist: d })
  }
  return out.sort((a, b) => a.dist - b.dist)
}

/** One leg: ride `route` from its stop number `from` to stop number `to`. */
export interface Leg {
  route: Route
  /** Positions within route.stops. */
  from: number
  to: number
  board: Stop
  alight: Stop
  /** Number of stops ridden. */
  rides: number
}

export interface Option {
  legs: Leg[]
  /** Walk from the origin to the first stop, in metres. */
  walkIn: number
  /** Walk from the last stop to the destination. */
  walkOut: number
  /** Walk between the two stops of a change, if there is one. */
  walkChange: number
  /** Lower is better. Metres of walking, with each ridden stop and each change priced in. */
  score: number
}

const STOP_COST = 45
const CHANGE_COST = 500

const stopOf = (net: Network, r: Route, i: number) => net.stops[r.stops[i]!]!

/**
 * The best way to ride `r` from near `a` to near `b`: the pair of stops, on
 * this route and in the right order, that costs the least walking and riding.
 */
function bestLeg(net: Network, r: Route, near1: Map<number, number>, near2: Map<number, number>) {
  let best: { from: number; to: number; cost: number } | null = null
  for (let i = 0; i < r.stops.length; i++) {
    const wi = near1.get(r.stops[i]!)
    if (wi === undefined) continue
    for (let j = i + 1; j < r.stops.length; j++) {
      const wj = near2.get(r.stops[j]!)
      if (wj === undefined) continue
      const cost = wi + wj + (j - i) * STOP_COST
      if (!best || cost < best.cost) best = { from: i, to: j, cost }
    }
  }
  return best
}

const leg = (net: Network, r: Route, from: number, to: number): Leg => ({
  route: r, from, to, board: stopOf(net, r, from), alight: stopOf(net, r, to), rides: to - from,
})

const nearMap = (n: Nearby[]) => new Map(n.map((x) => [x.stop, x.dist]))

/**
 * Routes that go from near `a` to near `b` without changing. One option per
 * route number and direction, best first.
 */
export function direct(net: Network, a: Point, b: Point, limit = 8): Option[] {
  const out: Option[] = []
  const seen = new Set<string>()
  const modes = [...new Set(net.routes.map((r) => r.mode))]
  const cands: { r: Route; n1: Map<number, number>; n2: Map<number, number> }[] = []
  for (const mode of modes) {
    const n1 = nearMap(near(net, a, walkOf(net, mode))), n2 = nearMap(near(net, b, walkOf(net, mode)))
    if (!n1.size || !n2.size) continue
    for (const r of net.routes) if (r.mode === mode) cands.push({ r, n1, n2 })
  }
  for (const { r, n1, n2 } of cands) {
    const best = bestLeg(net, r, n1, n2)
    if (!best) continue
    const key = `${r.mode}|${r.ref}|${r.to}`
    if (seen.has(key)) continue
    seen.add(key)
    const l = leg(net, r, best.from, best.to)
    const walkIn = n1.get(r.stops[best.from]!)!, walkOut = n2.get(r.stops[best.to]!)!
    out.push({ legs: [l], walkIn, walkOut, walkChange: 0, score: best.cost })
  }
  // One entry per route number: the two directions of 17 are not two answers.
  const byRef = new Map<string, Option>()
  for (const o of out.sort((x, y) => x.score - y.score)) {
    const k = `${o.legs[0]!.route.mode}|${o.legs[0]!.route.ref}`
    if (!byRef.has(k)) byRef.set(k, o)
  }
  return [...byRef.values()].sort((x, y) => x.score - y.score).slice(0, limit)
}

/**
 * Two routes with one change, for when nothing goes straight there. The
 * first leaves from near `a`; the second arrives near `b`; and some stop on
 * the first is within a short walk of some LATER stop on the second.
 */
export function withChange(net: Network, a: Point, b: Point, limit = 6): Option[] {
  const cacheA = new Map<Mode, Map<number, number>>(), cacheB = new Map<Mode, Map<number, number>>()
  const mapA = (m: Mode) => cacheA.get(m) ?? (cacheA.set(m, nearMap(near(net, a, walkOf(net, m)))), cacheA.get(m)!)
  const mapB = (m: Mode) => cacheB.get(m) ?? (cacheB.set(m, nearMap(near(net, b, walkOf(net, m)))), cacheB.get(m)!)
  const firsts = net.routes.filter((r) => r.stops.some((s) => mapA(r.mode).has(s)))
  const lasts = net.routes.filter((r) => r.stops.some((s) => mapB(r.mode).has(s)))
  const out: Option[] = []
  for (const r1 of firsts) {
    const n1 = mapA(r1.mode)
    for (const r2 of lasts) {
      if (r1 === r2 || (r1.mode === r2.mode && r1.ref === r2.ref)) continue
      const n2 = mapB(r2.mode)
      let best: { i: number; j: number; k: number; l: number; cost: number; wc: number } | null = null
      for (let i = 0; i < r1.stops.length; i++) {
        const wi = n1.get(r1.stops[i]!)
        if (wi === undefined) continue
        for (let j = i + 1; j < r1.stops.length; j++) {
          const sj = net.stops[r1.stops[j]!]!
          for (let k = 0; k < r2.stops.length; k++) {
            const wc = metres(sj, net.stops[r2.stops[k]!]!)
            if (wc > TRANSFER_M) continue
            for (let l = k + 1; l < r2.stops.length; l++) {
              const wl = n2.get(r2.stops[l]!)
              if (wl === undefined) continue
              const cost = wi + wl + wc + (j - i + l - k) * STOP_COST + CHANGE_COST
              if (!best || cost < best.cost) best = { i, j, k, l, cost, wc }
            }
          }
        }
      }
      if (best) {
        out.push({
          legs: [leg(net, r1, best.i, best.j), leg(net, r2, best.k, best.l)],
          walkIn: n1.get(r1.stops[best.i]!)!, walkOut: n2.get(r2.stops[best.l]!)!, walkChange: best.wc, score: best.cost,
        })
      }
    }
  }
  const byPair = new Map<string, Option>()
  for (const o of out.sort((x, y) => x.score - y.score)) {
    const k = o.legs.map((l) => `${l.route.mode}${l.route.ref}`).join('>')
    if (!byPair.has(k)) byPair.set(k, o)
  }
  return [...byPair.values()].slice(0, limit)
}

/**
 * What a visitor to this place would want to know: the nearest metro
 * station, and the bus routes that stop within a short walk.
 */
export function around(net: Network, p: Point) {
  const metroStops = near(net, p, WALK_M.subway).filter((n) => net.routes.some((r) => r.mode === 'subway' && r.stops.includes(n.stop)))
  const busNear = near(net, p, net.walk ?? WALK_M.bus)
  const refs = new Map<string, { ref: string; mode: Mode; dist: number; stop: Stop }>()
  const busStopSet = new Set(busNear.map((n) => n.stop))
  for (const r of net.routes) {
    if (r.mode === 'subway') continue
    let best: { dist: number; stop: number } | null = null
    for (const s of r.stops) {
      if (!busStopSet.has(s)) continue
      const d = busNear.find((n) => n.stop === s)!.dist
      if (!best || d < best.dist) best = { dist: d, stop: s }
    }
    if (best && (!refs.has(r.ref) || refs.get(r.ref)!.dist > best.dist)) refs.set(r.ref, { ref: r.ref, mode: r.mode, dist: best.dist, stop: net.stops[best.stop]! })
  }
  return {
    metro: metroStops[0] ? { stop: net.stops[metroStops[0].stop]!, dist: metroStops[0].dist } : null,
    buses: [...refs.values()].sort((a, b) => a.dist - b.dist),
  }
}

/** Order bus numbers the way people read them: 2 before 17, and "17A" after "17". */
export const byRef = (a: string, b: string) => a.localeCompare(b, 'en', { numeric: true })
