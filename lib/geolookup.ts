/**
 * Which region and district is a point in? — over the country boundaries
 * (public/geo/uz-*.geojson). Smallest containing district wins, as in
 * lib/geomap.ts, so a city of regional status inside a district's outline
 * is found as the city.
 */
import { inRing, type Ring } from './geomap'
import type { Point } from './geoshare'

interface PolyFeature { properties: { s: string; n: string; r?: string; a?: number; en?: string }; geometry: { type: string; coordinates: Ring[][] } }
export interface Fc { features: PolyFeature[] }

const inside = (p: Point, f: PolyFeature) =>
  f.geometry.type === 'MultiPolygon' && f.geometry.coordinates.some(([outer, ...holes]) =>
    outer !== undefined && inRing(p.lng, p.lat, outer) && !holes.some((h) => inRing(p.lng, p.lat, h)))

export interface Where { region?: { s: string; n: string; en?: string }; district?: { s: string; n: string; en?: string } }

export function whereIs(p: Point, regions: Fc, districts: Fc): Where {
  const d = districts.features.filter((f) => inside(p, f)).sort((x, y) => (x.properties.a ?? Infinity) - (y.properties.a ?? Infinity))[0]
  // Tashkent city is an enclave inside Tashkent region's outline: the smaller region wins.
  const r = regions.features.filter((f) => inside(p, f)).sort((x, y) => (x.properties.a ?? Infinity) - (y.properties.a ?? Infinity))[0]
    ?? (d ? regions.features.find((f) => f.properties.s === d.properties.r) : undefined)
  return {
    ...(r ? { region: { s: r.properties.s, n: r.properties.n, en: r.properties.en } } : {}),
    ...(d ? { district: { s: d.properties.s, n: d.properties.n, en: d.properties.en } } : {}),
  }
}
