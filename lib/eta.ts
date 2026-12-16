/**
 * How far, and how long, between two places in Uzbekistan — on foot, by bike,
 * car, bus, train and plane.
 *
 * There is no routing server behind this, and none is wanted: sending a
 * visitor's start and destination to a third party for every question is a
 * privacy cost this site has refused elsewhere. So these are ESTIMATES made
 * from a coarse picture of the country:
 *
 *   • a skeleton of the main roads between cities (ROADS), each a straight
 *     line stretched by a curve factor and given a typical speed — slow over
 *     mountain passes, faster on the plains;
 *   • a skeleton of the railway (RAILS), with fast (Afrosiyob-class) and
 *     ordinary sections;
 *   • the airports with scheduled passenger service (AIRPORTS);
 *   • and for short trips, a straight line stretched by 1.3 for streets.
 *
 * The result says "about". It does not know about traffic, roadworks, border
 * queues, timetables or whether a train or flight runs on a given day — the
 * interface says so beside every number. Every constant is here, named, so
 * that a better figure is a one-line change.
 */

export interface Point { lat: number; lng: number }
export type Mode = 'walk' | 'bike' | 'car' | 'bus' | 'train' | 'plane'

export interface Estimate {
  mode: Mode
  available: boolean
  /** Why not, when unavailable ("no airport within reach"). A code the interface translates. */
  reason?: 'far' | 'no-station' | 'no-airport' | 'same-airport'
  /** Distance travelled by this mode, in kilometres. */
  km: number
  /** Door to door, in minutes. */
  minutes: number
  /** Places the route passes through, when it follows the skeleton. */
  via: string[]
}

export interface Result {
  /** Straight line, in km. */
  straight: number
  estimates: Estimate[]
}

// ---------------------------------------------------------------- tuning
export const WALK_KMH = 4.8
export const BIKE_KMH = 15
/** Streets are longer than the crow flies. */
export const STREET_FACTOR = 1.3
/** Within a town and its outskirts. */
export const LOCAL_KMH = 36
/** A trip shorter than this is done on local streets, not over the skeleton. */
export const LOCAL_MAX_KM = 40
/** The curve of a main road, over its straight line. */
export const ROAD_CURVE = 1.18
export const RAIL_CURVE = 1.12
/** A rest of this many minutes for every three hours at the wheel. */
export const REST_MIN_PER_3H = 20
/** A bus is slower than a car (stops, speed limits) and waits at both ends. */
export const BUS_SLOWDOWN = 1.28
export const BUS_STOP_MIN_PER_100KM = 9
export const BUS_WAIT_MIN = 25
export const TRAIN_WAIT_MIN = 35
/** Cruise speed with climb and descent averaged in, and the fixed time at an airport. */
export const PLANE_KMH = 680
export const PLANE_FIXED_MIN = 25
export const AIRPORT_OVERHEAD_MIN = 110
/** How far from a station or an airport a person still counts it as "reachable". */
export const STATION_REACH_KM = 60
export const AIRPORT_REACH_KM = 130
export const AIR_MIN_KM = 180

// ---------------------------------------------------------------- geometry
export function metres(a: Point, b: Point): number {
  const R = 6_371_000, r = (x: number) => (x * Math.PI) / 180
  const dLat = r(b.lat - a.lat), dLng = r(b.lng - a.lng)
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLng / 2) ** 2
  return 2 * R * Math.asin(Math.sqrt(h))
}
export const km = (a: Point, b: Point) => metres(a, b) / 1000

// ---------------------------------------------------------------- the skeleton
interface Node { id: string; name: string; lat: number; lng: number }
const n = (id: string, name: string, lat: number, lng: number): Node => ({ id, name, lat, lng })

/** Cities that the main roads and railways join. Coordinates are city centres. */
export const CITIES: Node[] = [
  n('tas', 'Toşkent', 41.2995, 69.2401), n('chi', 'Çirçiq', 41.4689, 69.5822), n('ang', 'Angren', 41.0167, 70.1436),
  n('gul', 'Guliston', 40.4897, 68.7842), n('jiz', 'Jizzax', 40.1158, 67.8422), n('sam', 'Samarqand', 39.6542, 66.9597),
  n('nav', 'Navoiy', 40.0844, 65.3792), n('nur', 'Nurota', 40.5614, 65.69), n('zar', 'Zarafşon', 41.5667, 64.2),
  n('uch', 'Uçquduq', 42.1558, 63.5), n('buk', 'Buxoro', 39.7747, 64.4286), n('gaz', 'Gazli', 40.1333, 63.45),
  n('qar', 'Qarşi', 38.8606, 65.7891), n('shk', 'Şahrisabz', 39.0578, 66.8342), n('guz', 'Ğuzor', 38.6167, 66.25),
  n('ter', 'Termiz', 37.2242, 67.2783), n('uru', 'Urganç', 41.5503, 60.6334), n('xiv', 'Xiva', 41.3786, 60.36),
  n('ber', 'Beruniy', 41.6911, 60.7525), n('nuk', 'Nukus', 42.4531, 59.6103), n('qon', 'Qönğirot', 43.0689, 58.9039),
  n('moy', 'Möynoq', 43.7681, 59.0222), n('quq', 'Qöqon', 40.5286, 70.9425), n('far', 'Farğona', 40.3842, 71.7843),
  n('and', 'Andijon', 40.7821, 72.3442), n('nam', 'Namangan', 41.0011, 71.6726), n('bek', 'Bekobod', 40.2208, 69.2697),
]
const city = (id: string) => CITIES.find((c) => c.id === id)!

/** [from, to, typical speed km/h]. Slow where a pass or a town street slows it. */
export const ROADS: [string, string, number][] = [
  ['tas', 'chi', 55], ['tas', 'bek', 75], ['bek', 'gul', 75], ['tas', 'gul', 80], ['gul', 'jiz', 85], ['jiz', 'sam', 85],
  ['sam', 'nav', 85], ['nav', 'buk', 85], ['buk', 'gaz', 80], ['gaz', 'uru', 75], ['uru', 'xiv', 55], ['uru', 'ber', 60],
  ['ber', 'nuk', 65], ['uru', 'nuk', 65], ['nuk', 'qon', 65], ['nuk', 'moy', 60],
  ['sam', 'shk', 55], ['shk', 'qar', 70], ['buk', 'qar', 80], ['qar', 'guz', 70], ['guz', 'ter', 62],
  ['nav', 'nur', 70], ['nur', 'zar', 70], ['zar', 'uch', 65], ['nav', 'zar', 70], ['zar', 'gaz', 65],
  // Over the Kamchik pass to the Fergana valley, then along it.
  ['tas', 'ang', 60], ['ang', 'quq', 42], ['quq', 'far', 65], ['far', 'and', 70], ['quq', 'nam', 65], ['nam', 'and', 70],
]

/** Railway: [from, to, 'fast' | 'regular']. Fast is Afrosiyob-class running. */
export const RAILS: [string, string, 'fast' | 'regular'][] = [
  ['tas', 'gul', 'fast'], ['gul', 'jiz', 'fast'], ['jiz', 'sam', 'fast'], ['sam', 'nav', 'fast'], ['nav', 'buk', 'fast'],
  ['sam', 'shk', 'fast'], ['shk', 'qar', 'fast'], ['buk', 'qar', 'regular'], ['qar', 'guz', 'regular'], ['guz', 'ter', 'regular'],
  ['buk', 'uru', 'regular'], ['uru', 'xiv', 'regular'], ['uru', 'nuk', 'regular'], ['nuk', 'qon', 'regular'],
  ['nav', 'uch', 'regular'], ['uch', 'nuk', 'regular'],
  ['tas', 'ang', 'regular'], ['ang', 'quq', 'regular'], ['quq', 'far', 'regular'], ['far', 'and', 'regular'], ['quq', 'nam', 'regular'], ['nam', 'and', 'regular'],
]
export const RAIL_KMH = { fast: 150, regular: 52 }

/** Airports with scheduled passenger service. */
export const AIRPORTS: Node[] = [
  n('TAS', 'Toşkent', 41.2579, 69.2811), n('SKD', 'Samarqand', 39.7005, 66.9838), n('BHK', 'Buxoro', 39.775, 64.4833),
  n('UGC', 'Urganç', 41.5843, 60.6417), n('NCU', 'Nukus', 42.4884, 59.6233), n('NVI', 'Navoiy', 40.1172, 65.1708),
  n('AZN', 'Andijon', 40.7277, 72.2939), n('NMA', 'Namangan', 40.9846, 71.5567), n('FEG', 'Farğona', 40.3588, 71.745),
  n('KSQ', 'Qarşi', 38.8336, 65.9215), n('TMJ', 'Termiz', 37.2867, 67.31),
]

// ---------------------------------------------------------------- graph search
interface Hop { to: string; km: number; min: number }
function graph<T>(edges: [string, string, T][], per: (a: Node, b: Node, extra: T) => { km: number; min: number }): Map<string, Hop[]> {
  const g = new Map<string, Hop[]>()
  for (const [a, b, extra] of edges) {
    const A = city(a), B = city(b), { km: k, min } = per(A, B, extra)
    ;(g.get(a) ?? g.set(a, []).get(a)!).push({ to: b, km: k, min })
    ;(g.get(b) ?? g.set(b, []).get(b)!).push({ to: a, km: k, min })
  }
  return g
}
const roadGraph = graph(ROADS, (a, b, kmh) => { const k = km(a, b) * ROAD_CURVE; return { km: k, min: (k / kmh) * 60 } })
const railGraph = graph(RAILS, (a, b, cls) => { const k = km(a, b) * RAIL_CURVE; return { km: k, min: (k / RAIL_KMH[cls]) * 60 } })

interface Found { km: number; min: number; path: string[] }

/**
 * Cheapest way over a graph between two points, entering at any nearby node
 * and leaving at any nearby node. `reach` is how far a person will go to join
 * the network; the entry and exit legs run on local streets.
 */
function overNetwork(g: Map<string, Hop[]>, a: Point, b: Point, reach: number): Found | null {
  const near = (p: Point) => CITIES.filter((c) => g.has(c.id)).map((c) => ({ c, d: km(p, c) })).filter((x) => x.d <= reach).sort((x, y) => x.d - y.d).slice(0, 4)
  const starts = near(a), ends = near(b)
  if (!starts.length || !ends.length) return null
  const leg = (d: number) => ({ km: d * STREET_FACTOR, min: ((d * STREET_FACTOR) / LOCAL_KMH) * 60 })

  const dist = new Map<string, { km: number; min: number; prev?: string }>()
  const queue: string[] = []
  for (const s of starts) { const l = leg(s.d); dist.set(s.c.id, { km: l.km, min: l.min }); queue.push(s.c.id) }
  const done = new Set<string>()
  while (queue.length) {
    queue.sort((x, y) => dist.get(x)!.min - dist.get(y)!.min)
    const u = queue.shift()!
    if (done.has(u)) continue
    done.add(u)
    for (const h of g.get(u) ?? []) {
      const cur = dist.get(u)!, cand = { km: cur.km + h.km, min: cur.min + h.min, prev: u }
      const old = dist.get(h.to)
      if (!old || cand.min < old.min) { dist.set(h.to, cand); queue.push(h.to) }
    }
  }
  let best: { id: string; km: number; min: number } | null = null
  for (const e of ends) {
    const at = dist.get(e.c.id)
    if (!at) continue
    const l = leg(e.d)
    const total = { id: e.c.id, km: at.km + l.km, min: at.min + l.min }
    if (!best || total.min < best.min) best = total
  }
  if (!best) return null
  const path: string[] = []
  for (let id: string | undefined = best.id; id; id = dist.get(id)?.prev) path.unshift(city(id).name)
  return { km: best.km, min: best.min, path }
}

// ---------------------------------------------------------------- the estimates
const withRests = (driveMin: number) => driveMin + Math.floor(driveMin / 180) * REST_MIN_PER_3H

function localOrRoad(a: Point, b: Point, straight: number): Found {
  const direct = { km: straight * STREET_FACTOR, min: ((straight * STREET_FACTOR) / LOCAL_KMH) * 60, path: [] as string[] }
  if (straight <= LOCAL_MAX_KM) return direct
  const via = overNetwork(roadGraph, a, b, 120)
  // A network answer that is worse than the straight street estimate is not an improvement.
  return via && via.min < direct.min * 2.2 ? via : (via ?? direct)
}

function nearestAirport(p: Point) {
  return AIRPORTS.map((x) => ({ x, d: km(p, x) })).sort((u, v) => u.d - v.d)[0]!
}

export function estimate(a: Point, b: Point): Result {
  const straight = km(a, b)
  const out: Estimate[] = []

  const walkKm = straight * STREET_FACTOR
  out.push({ mode: 'walk', available: walkKm <= 60, reason: walkKm <= 60 ? undefined : 'far', km: walkKm, minutes: (walkKm / WALK_KMH) * 60, via: [] })
  const bikeKm = straight * STREET_FACTOR
  out.push({ mode: 'bike', available: bikeKm <= 500, reason: bikeKm <= 500 ? undefined : 'far', km: bikeKm, minutes: (bikeKm / BIKE_KMH) * 60, via: [] })

  const road = localOrRoad(a, b, straight)
  out.push({ mode: 'car', available: true, km: road.km, minutes: withRests(road.min), via: road.path })

  const busMin = straight <= LOCAL_MAX_KM
    ? road.min * 1.5 + 12
    : road.min * BUS_SLOWDOWN + (road.km / 100) * BUS_STOP_MIN_PER_100KM + BUS_WAIT_MIN
  out.push({ mode: 'bus', available: true, km: road.km, minutes: withRests(busMin) , via: road.path })

  const rail = straight > LOCAL_MAX_KM ? overNetwork(railGraph, a, b, STATION_REACH_KM) : null
  out.push(rail
    ? { mode: 'train', available: true, km: rail.km, minutes: rail.min + TRAIN_WAIT_MIN, via: rail.path }
    : { mode: 'train', available: false, reason: straight <= LOCAL_MAX_KM ? 'far' : 'no-station', km: 0, minutes: 0, via: [] })

  const A = nearestAirport(a), B = nearestAirport(b)
  if (straight < AIR_MIN_KM) out.push({ mode: 'plane', available: false, reason: 'far', km: 0, minutes: 0, via: [] })
  else if (A.d > AIRPORT_REACH_KM || B.d > AIRPORT_REACH_KM) out.push({ mode: 'plane', available: false, reason: 'no-airport', km: 0, minutes: 0, via: [] })
  else if (A.x.id === B.x.id) out.push({ mode: 'plane', available: false, reason: 'same-airport', km: 0, minutes: 0, via: [] })
  else {
    const flight = km(A.x, B.x) * 1.04
    const access = (d: number) => ((d * STREET_FACTOR) / LOCAL_KMH) * 60
    out.push({
      mode: 'plane', available: true, km: flight,
      minutes: access(A.d) + access(B.d) + AIRPORT_OVERHEAD_MIN + PLANE_FIXED_MIN + (flight / PLANE_KMH) * 60,
      via: [A.x.name, B.x.name],
    })
  }
  return { straight, estimates: out }
}

/** "3 soat 20 daqiqa" pieces, for the interface to word in the visitor's language. */
export function hm(minutes: number): { d: number; h: number; m: number } {
  const total = Math.max(0, Math.round(minutes / 5) * 5 || Math.round(minutes))
  return { d: Math.floor(total / 1440), h: Math.floor((total % 1440) / 60), m: total % 60 }
}
