/**
 * The route network for the trip planner.  `npm run transit`
 *
 * Reads the OpenStreetMap extracts in data/osm/ (every bus and subway route
 * as an ordered member list, plus the stop coordinates) and writes
 * public/geo/transit.json in the compact shape lib/transit.ts reads:
 * one shared table of stops, and each route as a list of indices into it.
 *
 * What it keeps: relations with a route number, and the members that are
 * stops, in order. A route with fewer than two stops is dropped — it
 * connects nothing. A stop that appears on many routes is stored once.
 *
 * What it cannot give: timetables, fares, or live positions. OpenStreetMap
 * has the routes; it does not have the schedule.
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { officialName, fold } from '../lib/metronames'

const ROOT = process.cwd()
type Raw = {
  fetchedAt?: string
  relations: { id: number; tags: Record<string, string>; members: { t: string; ref: number; role: string }[] }[]
  nodes: Record<string, [number, number, string, string]>
}

const SOURCES: { file: string; mode: 's' | 'b' }[] = [
  { file: 'data/osm/tashkent-subway.json', mode: 's' },
  { file: 'data/osm/tashkent-bus.json', mode: 'b' },
]

const COLOURS: Record<string, string> = { red: '#D6322B', blue: '#1F6FD0', green: '#1E9E4A' }

const stops: [number, number, string][] = []
const index = new Map<string, number>()
const stopId = (lat: number, lng: number, name: string) => {
  const key = `${lat.toFixed(5)},${lng.toFixed(5)},${name}`
  let i = index.get(key)
  if (i === undefined) { i = stops.length; stops.push([+lat.toFixed(5), +lng.toFixed(5), name]); index.set(key, i) }
  return i
}

const routes: { m: 's' | 'b'; r: string; f: string; t: string; c?: string; s: number[] }[] = []
let asOf: string | null = null
for (const src of SOURCES) {
  const path = join(ROOT, src.file)
  if (!existsSync(path)) { console.warn(`skip: ${src.file} not found`); continue }
  const raw = JSON.parse(readFileSync(path, 'utf8')) as Raw
  asOf = asOf ?? raw.fetchedAt ?? null
  for (const rel of raw.relations) {
    const ref = rel.tags.ref
    if (!ref) continue
    // Stops in travel order. Some routes mark only platforms; use those if there are no stops.
    const pick = (re: RegExp) => rel.members.filter((m) => m.t === 'n' && re.test(m.role)).map((m) => raw.nodes[String(m.ref)]).filter(Boolean) as [number, number, string, string][]
    let nodes = pick(/^stop/)
    if (nodes.length < 2) nodes = pick(/^platform/)
    // A stop listed twice in a row (a stop position and its platform) is one stop.
    const ids: number[] = []
    for (const [lat, lng, name] of nodes) {
      // Subway stops carry the operator's current name; bus stops keep what the map says.
      const id = stopId(lat, lng, src.mode === 's' ? fold(officialName(name || '')) : name || '')
      if (ids[ids.length - 1] !== id) ids.push(id)
    }
    if (ids.length < 2) continue
    const colour = rel.tags.colour ? (COLOURS[rel.tags.colour] ?? rel.tags.colour) : undefined
    routes.push({
      m: src.mode, r: ref,
      f: rel.tags.from ?? '', t: rel.tags.to ?? '',
      ...(colour && /^#[0-9a-fA-F]{6}$/.test(colour) ? { c: colour } : {}),
      s: ids,
    })
  }
}

writeFileSync(join(ROOT, 'public/geo/transit.json'), JSON.stringify({ source: 'OpenStreetMap', fetchedAt: asOf, stops, routes }))
const bytes = JSON.stringify({ stops, routes }).length
console.log(`transit: ${routes.length} marşrut (${routes.filter((r) => r.m === 'b').length} avtobus, ${routes.filter((r) => r.m === 's').length} metro), ${stops.length} bekat, ${(bytes / 1024).toFixed(0)} KB`)
