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
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { districtAt, type BoundaryFeature } from '../lib/geomap'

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

const NAME_FIXES: Record<string, string> = {
  'Алмас': 'Almas',
  'Ozbekiston': "O'zbekiston",
  'Mustaqillik maydoni (metro bekati)': 'Mustaqillik maydoni',
}

/** Old official spelling → the site's alphabet (ö ğ ç ş). */
const fold = (s: string) => s
  .replace(/([oOgG])['’ʻʼ‘`´]/g, (_, c: string) => ({ o: 'ö', O: 'Ö', g: 'ğ', G: 'Ğ' } as Record<string, string>)[c]!)
  .replace(/sh/g, 'ş').replace(/Sh/g, 'Ş').replace(/ch/g, 'ç').replace(/Ch/g, 'Ç')
  .replace(/['’ʻʼ‘`´]/g, 'ʼ')

const ascii = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/['’ʻʼ‘`´]/g, '')
  .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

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
    const name = fold(NAME_FIXES[rawName] ?? rawName)
    const d = districtAt(lng, lat, tash)
    if (!d) throw new Error(`${name} (${lat}, ${lng}) is outside every Tashkent district`)
    const st: Station = { slug: `${ascii(NAME_FIXES[rawName] ?? rawName)}-metro-bekati`, name, lat, lng, line: ref, district: d }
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
console.log(`metro: ${lines.length} liniya, ${stations.length} bekat (${wrote} fayl yozildi)`)
