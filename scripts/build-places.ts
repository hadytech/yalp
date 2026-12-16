/**
 * The points for the map, one file per city.  `npm run places`
 *
 * public/geo/places-<city>.json holds only the places that belong to one of
 * the map's layers (lib/mapgroups.ts), in a compact shape, so the home page
 * can fetch one small file instead of asking the API for every listing.
 */
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { loadBusinesses, publishedOnly } from '../lib/load'
import { groupOf, type PlacePoint } from '../lib/mapgroups'

const { businesses } = loadBusinesses()
const byCity: Record<string, PlacePoint[]> = {}
for (const b of publishedOnly(businesses)) {
  const g = groupOf(b.category, b.name)
  if (!g) continue
  ;(byCity[b.city] ??= []).push({
    s: b.slug, n: b.name, la: +b.location.lat.toFixed(5), lo: +b.location.lng.toFixed(5), g, c: b.category,
    ...(b.logo ? { l: b.logo } : {}),
  })
}
for (const [city, points] of Object.entries(byCity)) {
  points.sort((a, b) => a.s.localeCompare(b.s))
  writeFileSync(join(process.cwd(), 'public/geo', `places-${city}.json`), JSON.stringify(points))
  console.log(`places-${city}.json: ${points.length}`)
}
