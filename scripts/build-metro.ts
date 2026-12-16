/**
 * Tashkent's metro: station pages and the map data.  `npm run metro`
 *
 * Reads data/osm/tashkent-subway.json — an extract of the OpenStreetMap
 * route relations for the four lines, kept in the repository so this runs
 * offline and the data has a date and an origin — and writes:
 *
 *   public/geo/metro.json                the lines and stations, for /metro
 *   data/businesses/<station>.yaml       one place per station
 *
 * A station's district comes from its coordinates and the district
 * boundaries (lib/geomap.ts), not from a guess. Names are converted to the
 * site's alphabet; the few that OpenStreetMap writes in Cyrillic or
 * without the Uzbek apostrophe are corrected in NAME_FIXES.
 */
import { readFileSync, writeFileSync, existsSync, readdirSync, unlinkSync } from 'node:fs'
import { join } from 'node:path'
import { districtAt, type BoundaryFeature } from '../lib/geomap'
import { officialName, fold, ascii } from '../lib/metronames'

const ROOT = process.cwd()
const raw = JSON.parse(readFileSync(join(ROOT, 'data/osm/tashkent-subway.json'), 'utf8')) as {
  fetchedAt?: string
  relations: { id: number; tags: Record<string, string>; members: { t: string; ref: number; role: string }[] }[]
  nodes: Record<string, [number, number, string, string]>
}
const geo = JSON.parse(readFileSync(join(ROOT, 'public/geo/districts.json'), 'utf8')) as { features: BoundaryFeature[] }
const districts = readFileSync(join(ROOT, 'data/districts.yaml'), 'utf8')
const districtName = (slug: string) => new RegExp(`- slug: ${slug}\\n  name: (.+)`).exec(districts)?.[1] ?? slug

/** Line number → what to call it and what colour to draw it. */
const LINES: Record<string, { name: string; short: string; colour: string }> = {
  '1': { name: 'Çilonzor liniyasi', short: 'Çilonzor', colour: '#D6322B' },
  '2': { name: 'Özbekiston liniyasi', short: 'Özbekiston', colour: '#1F6FD0' },
  '3': { name: 'Yunusobod liniyasi', short: 'Yunusobod', colour: '#1E9E4A' },
  '4': { name: 'Halqa liniyasi', short: 'Halqa', colour: '#9933FF' },
}

const tash = geo.features.filter((f) => f.properties.city === 'toshkent')
const q = (s: string) => JSON.stringify(s)

interface Station { slug: string; name: string; lat: number; lng: number; line: string; district: string }
const stations: Station[] = []
const seen = new Set<number>()
const lineStations: Record<string, Station[]> = {}

// One direction per line is enough to list its stations in order.
for (const ref of Object.keys(LINES)) {
  const rel = raw.relations.find((r) => r.tags.ref === ref)
  if (!rel) throw new Error(`line ${ref} missing from the extract`)
  lineStations[ref] = []
  for (const m of rel.members) {
    if (m.t !== 'n' || !m.role.startsWith('stop')) continue
    const n = raw.nodes[String(m.ref)]
    if (!n) continue
    const [lat, lng, rawName] = n
    const name = fold(officialName(rawName))
    const d = districtAt(lng, lat, tash)
    if (!d) throw new Error(`${name} (${lat}, ${lng}) is outside every Tashkent district`)
    const st: Station = { slug: `${ascii(officialName(rawName))}-metro-bekati`, name, lat, lng, line: ref, district: d }
    lineStations[ref]!.push(st)
    if (!seen.has(m.ref)) { seen.add(m.ref); stations.push(st) }
  }
}

// ---- the map data
const lines = Object.entries(LINES).map(([ref, info]) => ({
  ref, ...info,
  stations: lineStations[ref]!.map(({ slug, name, lat, lng }) => ({ slug, name, lat, lng })),
}))
writeFileSync(join(ROOT, 'public/geo/metro.json'), JSON.stringify({
  source: 'OpenStreetMap', fetchedAt: raw.fetchedAt ?? null, lines,
}))

// ---- a place per station
let wrote = 0
for (const s of stations) {
  const file = join(ROOT, 'data/businesses', `${s.slug}.yaml`)
  const body = [
    `name: ${q(`${s.name} metro bekati`)}`,
    'category: "transport/metro"',
    `district: ${s.district}`,
    `address: ${q(`${LINES[s.line]!.name}, ${districtName(s.district)} tumani, Toşkent`)}`,
    'location:',
    `  lat: ${s.lat.toFixed(5)}`,
    `  lng: ${s.lng.toFixed(5)}`,
    `description: ${q(`Toşkent metropolitenining ${LINES[s.line]!.name}dagi bekat.`)}`,
    'status: published',
    `note: ${q('generated: metro. Manba: OpenStreetMap (ODbL), marşrut munosabatlari; npm run metro bilan qayta yaratiladi. Iş vaqti tekşirilmagan.')}`,
  ].join('\n') + '\n'
  if (existsSync(file) && !readFileSync(file, 'utf8').includes('generated: metro')) continue // hand-edited: leave it
  writeFileSync(file, body)
  wrote++
}
// A station that was renamed leaves its old file behind; remove generated files this run did not write.

const keep = new Set(stations.map((x) => `${x.slug}.yaml`))
let removed = 0
for (const f of readdirSync(join(ROOT, 'data/businesses')).filter((x) => x.endsWith('-metro-bekati.yaml') && !keep.has(x))) {
  const p = join(ROOT, 'data/businesses', f)
  if (readFileSync(p, 'utf8').includes('generated: metro')) { unlinkSync(p); removed++ }
}
console.log(`metro: ${lines.length} liniya, ${stations.length} bekat (${wrote} fayl yozildi, ${removed} eskisi öçirildi)`)
