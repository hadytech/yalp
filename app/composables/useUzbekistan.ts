import type { Fc } from '../../lib/geolookup'

export interface UzItem {
  s: string; n: string; en?: string; t: 'region' | 'district'; r?: string
  c: [number, number]; a: number; p?: number; py?: number; alt?: string
}
export interface UzIndex { items: UzItem[]; capitals: Record<string, string> }

let indexP: Promise<UzIndex | null> | null = null
let boundsP: Promise<{ regions: Fc; districts: Fc } | null> | null = null

/**
 * The country's regions and districts, fetched when something asks and kept.
 * `index` is small (names, centres, areas, populations); `boundaries` is the
 * outlines, for finding which district a point is in.
 */
export function useUzbekistan() {
  const asset = useAssetUrl()
  const index = () => (indexP ??= $fetch<UzIndex>(asset('geo/uz-index.json')).catch(() => null))
  const boundaries = () => (boundsP ??= Promise.all([
    $fetch<Fc>(asset('geo/uz-regions.geojson')), $fetch<Fc>(asset('geo/uz-districts.geojson')),
  ]).then(([regions, districts]) => ({ regions, districts })).catch(() => null))
  return { index, boundaries }
}
