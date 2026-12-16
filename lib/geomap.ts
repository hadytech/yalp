/**
 * Turning boundaries into an SVG, with no map library and no tiles.
 *
 * The district and metro maps are drawn as plain SVG: the production site
 * ships no map tiles, a tile map is 264 KB before it draws anything, and a
 * boundary is just a polygon. Equirectangular projection with the
 * longitude squeezed by cos(latitude) is exact enough at city scale — a
 * degree of longitude here is ~83 km against ~111 km of latitude, and
 * skipping that squeeze draws every district visibly too wide.
 */

export type Ring = [number, number][]
export interface BoundaryFeature {
  properties: { slug: string; city?: string; areaKm2?: number; center?: [number, number]; bbox?: number[] }
  geometry: { type: 'MultiPolygon'; coordinates: Ring[][] }
}

export interface Projection {
  /** `0 0 W H`, for the svg's viewBox. */
  viewBox: string
  width: number
  height: number
  /** lng/lat → x/y in the viewBox. */
  xy: (lng: number, lat: number) => [number, number]
}

/** Smallest box holding every point. */
export function bounds(points: [number, number][]): [number, number, number, number] {
  let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity
  for (const [x, y] of points) { if (x < a) a = x; if (x > c) c = x; if (y < b) b = y; if (y > d) d = y }
  return [a, b, c, d]
}

/** A projection that fits the given box into `width` pixels, with a margin. */
export function fit(box: [number, number, number, number], width = 600, pad = 10): Projection {
  const [minLng, minLat, maxLng, maxLat] = box
  const k = Math.cos(((minLat + maxLat) / 2) * Math.PI / 180)
  const spanX = Math.max((maxLng - minLng) * k, 1e-9)
  const spanY = Math.max(maxLat - minLat, 1e-9)
  const scale = (width - pad * 2) / spanX
  const height = Math.round(spanY * scale + pad * 2)
  return {
    viewBox: `0 0 ${width} ${height}`,
    width,
    height,
    xy: (lng, lat) => [
      +(pad + (lng - minLng) * k * scale).toFixed(1),
      +(pad + (maxLat - lat) * scale).toFixed(1),
    ],
  }
}

/** The SVG path for one MultiPolygon. Use fill-rule="evenodd": holes are rings too. */
export function pathOf(f: BoundaryFeature, p: Projection): string {
  return f.geometry.coordinates
    .map((poly) => poly
      .map((ring) => ring.map(([lng, lat], i) => `${i ? 'L' : 'M'}${p.xy(lng, lat).join(' ')}`).join('') + 'Z')
      .join(''))
    .join('')
}

/** Every vertex of a set of features, for fitting a projection around them. */
export const allPoints = (features: BoundaryFeature[]): [number, number][] =>
  features.flatMap((f) => f.geometry.coordinates.flatMap((poly) => poly.flatMap((ring) => ring)))

/** Ray casting: is the point inside the ring? */
export function inRing(lng: number, lat: number, ring: Ring): boolean {
  let inside = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i]!, [xj, yj] = ring[j]!
    if ((yi > lat) !== (yj > lat) && lng < ((xj - xi) * (lat - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}

/** Inside a MultiPolygon: inside an outer ring and not inside one of its holes. */
export function inFeature(lng: number, lat: number, f: BoundaryFeature): boolean {
  return f.geometry.coordinates.some(([outer, ...holes]) =>
    outer !== undefined && inRing(lng, lat, outer) && !holes.some((h) => inRing(lng, lat, h)))
}

/**
 * Which district a point is in. The smallest containing boundary wins, so a
 * city that sits inside a district's outline (Urgench in Urganch district)
 * is found as the city, not as the district around it.
 */
export function districtAt(lng: number, lat: number, features: BoundaryFeature[]): string | null {
  const hits = features.filter((f) => inFeature(lng, lat, f))
  if (!hits.length) return null
  hits.sort((a, b) => (a.properties.areaKm2 ?? Infinity) - (b.properties.areaKm2 ?? Infinity))
  return hits[0]!.properties.slug
}
