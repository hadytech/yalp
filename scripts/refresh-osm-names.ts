/**
 * Bring imported listings up to date with OpenStreetMap's current names.
 *   tsx scripts/refresh-osm-names.ts            # report what would change
 *   tsx scripts/refresh-osm-names.ts --write    # change the files
 *
 * Every listing imported from OpenStreetMap records its element ("OpenStreetMap
 * node/123") in its note. This re-reads those elements, computes the name with
 * the importer's own rule (lib/osmname.ts) and, where it differs from the
 * listing, changes the listing's `name`. Only the name: the file name (and so
 * the address of the page), the category, the coordinates and everything a
 * person edited stay as they are. A place that is gone from OpenStreetMap, or
 * that has lost its name, is reported and left alone — absence is not a rename.
 */
import { readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { nameFromTags } from '../lib/osmname'

const write = process.argv.includes('--write')
const DIR = join(process.cwd(), 'data/businesses')
const MIRRORS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter', 'https://overpass.private.coffee/api/interpreter']
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

async function run(q: string): Promise<{ type: string; id: number; tags?: Record<string, string> }[]> {
  for (let round = 0; round < 8; round++) {
    for (const url of MIRRORS) {
      try {
        const res = await fetch(url, { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'content-type': 'application/x-www-form-urlencoded', 'user-agent': 'yalp-refresh/1.0 (+https://github.com/hadytech/yalp)' }, signal: AbortSignal.timeout(120_000) })
        if (res.ok) return ((await res.json()) as { elements: never[] }).elements
      } catch { /* next mirror */ }
    }
    await sleep(6000 * (round + 1))
  }
  throw new Error('Overpass unavailable')
}

interface Row { file: string; kind: 'node' | 'way' | 'relation'; id: number; current: string }
const rows: Row[] = []
for (const f of readdirSync(DIR).filter((x) => x.endsWith('.yaml'))) {
  const text = readFileSync(join(DIR, f), 'utf8')
  const m = /OpenStreetMap (node|way|relation)\/(\d+)/.exec(text)
  const raw = /^name: (".*")$/m.exec(text)?.[1]
  // Only listings this tool's sibling generated. A hand-curated listing (an Uzbek name chosen by a person) is never overwritten by whatever the map holds today.
  if (!m || !raw || !/generated: osm/.test(text)) continue
  let current: string
  try { current = JSON.parse(raw) as string } catch { continue }
  rows.push({ file: f, kind: m[1] as Row['kind'], id: Number(m[2]), current })
}
console.log(rows.length, 'listings come from OpenStreetMap')

const tags = new Map<string, Record<string, string>>()
// A cache, so a second run (--write after the dry run) does not ask the map for 5,000 elements again.
const CACHE = process.env.NAMES_CACHE
if (CACHE && existsSync(CACHE)) for (const [k, v] of Object.entries(JSON.parse(readFileSync(CACHE, 'utf8')) as Record<string, Record<string, string>>)) tags.set(k, v)
for (const kind of ['node', 'way', 'relation'] as const) {
  const ids = rows.filter((r) => r.kind === kind && !tags.has(`${r.kind}/${r.id}`)).map((r) => r.id)
  for (let i = 0; i < ids.length; i += 400) {
    const els = await run(`[out:json][timeout:90];${kind}(id:${ids.slice(i, i + 400).join(',')});out tags;`)
    for (const e of els) tags.set(`${kind}/${e.id}`, e.tags ?? {})
    process.stdout.write(`${kind} ${Math.min(i + 400, ids.length)}/${ids.length}\r`)
  }
}
console.log()
if (CACHE) writeFileSync(CACHE, JSON.stringify(Object.fromEntries(tags)))

let changed = 0, gone = 0, unnamed = 0
const skipped: string[] = []
const log: string[] = []
for (const r of rows) {
  const t = tags.get(`${r.kind}/${r.id}`)
  if (!t) { gone++; continue }
  const n = nameFromTags(t)
  if (!n) { unnamed++; continue }
  // Chains keep their brand label; their name is not the map's raw name.
  if (/^(Korzinka|Makro|Havas|Carrefour|Magnit|Baraka|Evos|Oqtepa Lavash|KFC|Les Ailes|MaxWay|Bellissimo|Chopar Pizza|Papa John's|Dodo Pizza|Black Star Burger|Safia|Bon!)$/.test(r.current)) continue
  if (n.name === r.current) continue
  // The map is edited by many hands and sometimes loses information: "27 MAKTAB OXUNBOBOEV" becomes "maktab". An update that is
  // much shorter, drops the words, or runs words together is not "latest", it is worse — report it, do not apply it.
  const words = (x: string) => x.split(/\s+/).filter(Boolean).length
  if (n.name.length < r.current.length * 0.6 || words(n.name) < words(r.current) - 1 || /[a-zçşğö][A-ZÇŞĞÖ][a-zçşğö]/.test(n.name) || !/\p{L}{3}/u.test(n.name)) { skipped.push(`${r.file}: "${r.current}" ⇢ "${n.name}" (kept)`); continue }
  changed++
  log.push(`${r.file}: "${r.current}" → "${n.name}"`)
  if (write) {
    const p = join(DIR, r.file)
    const text = readFileSync(p, 'utf8')
    writeFileSync(p, text.replace(/^name: ".*"$/m, () => `name: ${JSON.stringify(n.name)}`).replace(/(Manba: OpenStreetMap [^.]*\.)/, '$1 Nomi 2026-12-17 holatiga yangilandi.'))
  }
}
console.log(log.slice(0, 40).join('\n'))
console.log(`\n${skipped.length} yangilanish rad etildi (ma'lumot yöqotadi):\n${skipped.join('\n')}`)
console.log(`\n${changed} nomi özgargan, ${gone} ta OpenStreetMap'da topilmadi, ${unnamed} tasida nom yöq${write ? ' — yozildi' : ' — hali yozilmadi (--write bilan yozing)'}`)
