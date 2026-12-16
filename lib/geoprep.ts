/**
 * Turning OpenStreetMap geometry into something a web map can afford.
 *
 * An OSM boundary is a relation of many ways, each an unordered list of
 * points; the full-resolution outline of one region is hundreds of kilobytes.
 * These functions join the ways into closed rings, drop the points that do
 * not change the shape at the scale we draw, and measure what is left. Pure
 * and tested, because a mistake here does not crash — it draws a district
 * with a spike through it.
 */
export type LngLat = [number, number]
export type Ring = LngLat[]

const same = (a: LngLat, b: LngLat) => a[0] === b[0] && a[1] === b[1]

/**
 * Join way fragments into closed rings. Fragments are matched end to end,
 * in either direction; a fragment that is already closed is a ring on its
 * own. Fragments that never close (a hole in the data) are dropped, not
 * force-closed: a straight line across a gap would be a lie.
 */
export function stitch(ways: Ring[]): Ring[] {
  const pool = ways.filter((w) => w.length >= 2).map((w) => w.slice())
  const rings: Ring[] = []
  while (pool.length) {
    let cur = pool.shift()!
    let grew = true
    while (grew && !same(cur[0]!, cur[cur.length - 1]!)) {
      grew = false
      for (let i = 0; i < pool.length; i++) {
        const w = pool[i]!
        const end = cur[cur.length - 1]!, start = cur[0]!
        if (same(end, w[0]!)) cur = cur.concat(w.slice(1))
        else if (same(end, w[w.length - 1]!)) cur = cur.concat(w.slice(0, -1).reverse())
        else if (same(start, w[w.length - 1]!)) cur = w.concat(cur.slice(1))
        else if (same(start, w[0]!)) cur = w.slice(1).reverse().concat(cur)
        else continue
        pool.splice(i, 1)
        grew = true
        break
      }
    }
    if (cur.length >= 4 && same(cur[0]!, cur[cur.length - 1]!)) rings.push(cur)
  }
  return rings
}

/** Perpendicular distance of p from the segment a–b, in degrees (planar; fine at this scale). */
function distToSegment(p: LngLat, a: LngLat, b: LngLat): number {
  const dx = b[0] - a[0], dy = b[1] - a[1]
  if (dx === 0 && dy === 0) return Math.hypot(p[0] - a[0], p[1] - a[1])
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy)))
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy))
}

/** Douglas–Peucker on an open polyline, without recursion (rivers have thousands of points). */
export function simplifyLine(pts: LngLat[], tolerance: number): LngLat[] {
  if (pts.length <= 2) return pts.slice()
  const keep = new Uint8Array(pts.length)
  keep[0] = 1; keep[pts.length - 1] = 1
  const stack: [number, number][] = [[0, pts.length - 1]]
  while (stack.length) {
    const [s, e] = stack.pop()!
    let max = 0, idx = -1
    for (let i = s + 1; i < e; i++) {
      const d = distToSegment(pts[i]!, pts[s]!, pts[e]!)
      if (d > max) { max = d; idx = i }
    }
    if (idx !== -1 && max > tolerance) { keep[idx] = 1; stack.push([s, idx], [idx, e]) }
  }
  return pts.filter((_, i) => keep[i])
}

/**
 * A closed ring, simplified. Split at the two points farthest apart first —
 * Douglas–Peucker on a closed loop with the same start and end point
 * collapses it to nothing. Returns [] if it degenerates below a triangle.
 */
export function simplifyRing(ring: Ring, tolerance: number): Ring {
  const pts = same(ring[0]!, ring[ring.length - 1]!) ? ring.slice(0, -1) : ring.slice()
  if (pts.length < 4) return []
  let a = 0, b = 0, far = -1
  for (let i = 0; i < pts.length; i += Math.max(1, Math.floor(pts.length / 200))) {
    const d = Math.hypot(pts[i]![0] - pts[0]![0], pts[i]![1] - pts[0]![1])
    if (d > far) { far = d; b = i }
  }
  const half1 = simplifyLine(pts.slice(a, b + 1), tolerance)
  const half2 = simplifyLine(pts.slice(b).concat([pts[a]!]), tolerance)
  const out = half1.concat(half2.slice(1, -1))
  if (out.length < 3) return []
  out.push(out[0]!)
  return out
}

/** Round coordinates to `digits` decimals and drop consecutive duplicates. */
export function roundRing(ring: LngLat[], digits = 3): LngLat[] {
  const f = 10 ** digits
  const out: LngLat[] = []
  for (const [x, y] of ring) {
    const p: LngLat = [Math.round(x * f) / f, Math.round(y * f) / f]
    const last = out[out.length - 1]
    if (!last || !same(last, p)) out.push(p)
  }
  return out
}

/** Area of a ring in square kilometres (spherical excess is overkill at district scale; an equirectangular patch is within a percent). */
export function ringAreaKm2(ring: Ring): number {
  if (ring.length < 4) return 0
  const lat0 = ring.reduce((s, p) => s + p[1], 0) / ring.length
  const kx = 111.32 * Math.cos((lat0 * Math.PI) / 180), ky = 110.574
  let a = 0
  for (let i = 0; i < ring.length - 1; i++) a += ring[i]![0] * kx * ring[i + 1]![1] * ky - ring[i + 1]![0] * kx * ring[i]![1] * ky
  return Math.abs(a) / 2
}

/** Area-weighted centroid of the largest ring: where to put a label. */
export function centroid(rings: Ring[]): LngLat {
  const biggest = rings.slice().sort((p, q) => ringAreaKm2(q) - ringAreaKm2(p))[0]
  if (!biggest) return [0, 0]
  let a = 0, cx = 0, cy = 0
  for (let i = 0; i < biggest.length - 1; i++) {
    const [x0, y0] = biggest[i]!, [x1, y1] = biggest[i + 1]!
    const cross = x0 * y1 - x1 * y0
    a += cross; cx += (x0 + x1) * cross; cy += (y0 + y1) * cross
  }
  if (a === 0) return [biggest[0]![0], biggest[0]![1]]
  return [cx / (3 * a), cy / (3 * a)]
}

export function bboxOf(rings: Ring[]): [number, number, number, number] {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity
  for (const r of rings) for (const [x, y] of r) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y }
  return [x0, y0, x1, y1]
}
